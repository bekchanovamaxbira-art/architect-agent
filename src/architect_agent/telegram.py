"""Telegram integration: progress sink (push) + bot (poll for commands).

`TelegramNotifier` mirrors per-agent updates into a chat. It is automatically
enabled when both `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set.

`TelegramBot` is a polling-based bot that exposes `/plan` and `/run` commands
so users can drive the architect entirely from Telegram. It needs only
`TELEGRAM_BOT_TOKEN`; chats authorise themselves the first time they message
the bot.

Both use raw httpx — no `python-telegram-bot` dependency.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import httpx

from architect_agent.architect import Architect, ArchitectError
from architect_agent.config import Settings
from architect_agent.dispatcher import Dispatcher
from architect_agent.models import AgentResult, AgentStatus, Plan, RunReport

logger = logging.getLogger(__name__)


_TG_API = "https://api.telegram.org"


def _api(token: str) -> str:
    return f"{_TG_API}/bot{token}"


class TelegramNotifier:
    """Tiny async wrapper around the Telegram Bot `sendMessage` endpoint."""

    def __init__(self, settings: Settings, *, client: httpx.AsyncClient | None = None) -> None:
        self.settings = settings
        self._owns_client = client is None
        self._client = client or httpx.AsyncClient(timeout=10.0)

    @property
    def enabled(self) -> bool:
        return self.settings.telegram_enabled

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    async def send(self, text: str, *, chat_id: str | None = None) -> None:
        token = self.settings.telegram_bot_token
        target = chat_id or self.settings.telegram_chat_id
        if not token or not target:
            return
        try:
            resp = await self._client.post(
                f"{_api(token)}/sendMessage",
                json={
                    "chat_id": target,
                    "text": text,
                    "parse_mode": "HTML",
                    "disable_web_page_preview": True,
                },
            )
            if resp.status_code >= 400:
                logger.warning("Telegram sendMessage failed: %s %s", resp.status_code, resp.text)
        except Exception:  # noqa: BLE001
            logger.exception("Telegram sendMessage raised.")

    async def on_agent_update(self, result: AgentResult) -> None:
        emoji = {
            AgentStatus.PENDING: "...",
            AgentStatus.RUNNING: "[run]",
            AgentStatus.SUCCEEDED: "[ok]",
            AgentStatus.FAILED: "[FAIL]",
            AgentStatus.SKIPPED: "[skip]",
        }[result.status]
        line = f"{emoji} <b>{result.agent_id}</b> — {result.status.value}"
        if result.error:
            line += f"\n<code>{result.error[:200]}</code>"
        await self.send(line)


HELP_TEXT = (
    "<b>Architect Agent</b>\n\n"
    "Commands:\n"
    "  /plan &lt;goal&gt; — generate a plan only\n"
    "  /run &lt;goal&gt; — plan + execute the swarm\n"
    "  /demo — run the offline mock demo\n"
    "  /help — this message\n"
)


class TelegramBot:
    """Long-poll Telegram bot exposing /plan, /run, /demo commands.

    Designed to be testable: `process_update()` is a pure dispatcher you can
    drive synchronously from tests. `run_polling()` is the production loop.
    """

    def __init__(
        self,
        settings: Settings,
        *,
        client: httpx.AsyncClient | None = None,
        architect: Architect | None = None,
        dispatcher: Dispatcher | None = None,
    ) -> None:
        if not settings.telegram_bot_token:
            raise RuntimeError("TELEGRAM_BOT_TOKEN is not set.")
        self.settings = settings
        self._owns_client = client is None
        self._client = client or httpx.AsyncClient(timeout=60.0)
        self._architect = architect
        self._dispatcher_factory = dispatcher
        self._offset = 0

    @property
    def architect(self) -> Architect:
        if self._architect is None:
            self._architect = Architect(self.settings)
        return self._architect

    def _make_dispatcher(self, progress_chat_id: str | None) -> Dispatcher:
        if self._dispatcher_factory is not None:
            return self._dispatcher_factory
        notifier = TelegramNotifier(self.settings, client=self._client)

        async def progress(result: AgentResult) -> None:
            if progress_chat_id is None:
                return
            await notifier.send(
                f"{result.agent_id}: <b>{result.status.value}</b>",
                chat_id=progress_chat_id,
            )

        return Dispatcher(self.settings, progress=progress)

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    async def send(self, chat_id: str, text: str) -> None:
        token = self.settings.telegram_bot_token
        if not token:
            return
        try:
            await self._client.post(
                f"{_api(token)}/sendMessage",
                json={
                    "chat_id": chat_id,
                    "text": text,
                    "parse_mode": "HTML",
                    "disable_web_page_preview": True,
                },
            )
        except Exception:  # noqa: BLE001
            logger.exception("Telegram bot send failed.")

    async def get_updates(self, *, timeout: int = 25) -> list[dict[str, Any]]:
        token = self.settings.telegram_bot_token
        if not token:
            return []
        params: dict[str, Any] = {"timeout": timeout, "offset": self._offset}
        resp = await self._client.get(f"{_api(token)}/getUpdates", params=params)
        if resp.status_code >= 400:
            logger.warning("getUpdates failed: %s %s", resp.status_code, resp.text)
            return []
        body = resp.json()
        if not body.get("ok"):
            return []
        updates: list[dict[str, Any]] = body.get("result", [])
        if updates:
            self._offset = updates[-1]["update_id"] + 1
        return updates

    async def process_update(self, update: dict[str, Any]) -> None:
        """Dispatch a single update payload. Public for testing."""
        message = update.get("message")
        if not message:
            return
        text = (message.get("text") or "").strip()
        chat = message.get("chat") or {}
        chat_id = str(chat.get("id"))
        if not chat_id or not text:
            return

        if text.startswith("/start") or text.startswith("/help"):
            await self.send(chat_id, HELP_TEXT)
            return

        if text.startswith("/demo"):
            from architect_agent.demo import run_demo  # avoid import cycle at module load

            plan, report = await run_demo()
            await self.send(chat_id, _format_plan(plan))
            await self.send(chat_id, _format_report(report))
            return

        if text.startswith("/plan"):
            goal = text[len("/plan") :].strip()
            if not goal:
                await self.send(chat_id, "Usage: <code>/plan your goal here</code>")
                return
            try:
                plan = await self.architect.plan(goal)
            except ArchitectError as e:
                await self.send(chat_id, f"Architect error: {e}")
                return
            await self.send(chat_id, _format_plan(plan))
            return

        if text.startswith("/run"):
            goal = text[len("/run") :].strip()
            if not goal:
                await self.send(chat_id, "Usage: <code>/run your goal here</code>")
                return
            try:
                plan = await self.architect.plan(goal)
            except ArchitectError as e:
                await self.send(chat_id, f"Architect error: {e}")
                return
            await self.send(
                chat_id,
                f"Planned <b>{len(plan.agents)}</b> agents. Running…",
            )
            dispatcher = self._make_dispatcher(progress_chat_id=chat_id)
            report = await dispatcher.run(plan)
            await self.send(chat_id, _format_report(report))
            return

        # Default: gentle hint
        await self.send(chat_id, HELP_TEXT)

    async def run_polling(self) -> None:
        """Long-polling loop. Cancel by raising CancelledError or KeyboardInterrupt."""
        logger.info("Telegram bot polling started.")
        try:
            while True:
                updates = await self.get_updates()
                for update in updates:
                    try:
                        await self.process_update(update)
                    except Exception:  # noqa: BLE001
                        logger.exception("Failed to process update %s", update.get("update_id"))
                if not updates:
                    await asyncio.sleep(0.1)
        finally:
            await self.aclose()


def _format_plan(plan: Plan) -> str:
    lines = [
        f"<b>Plan</b> for: {_clip(plan.goal, 200)}",
        f"<i>{_clip(plan.summary, 300)}</i>",
        "",
        f"<b>Agents ({len(plan.agents)})</b>:",
    ]
    for a in plan.agents:
        deps = ", ".join(a.depends_on) if a.depends_on else "—"
        lines.append(f"• <code>{a.id}</code> ({a.role.value}) ← {deps}")
        lines.append(f"   {_clip(a.objective, 160)}")
    return "\n".join(lines)


def _format_report(report: RunReport) -> str:
    head = f"<b>Run report</b> — {report.succeeded}/{report.total} succeeded · mode: {report.mode}"
    rows = [
        f"• <code>{r.agent_id}</code> — <b>{r.status.value}</b>"
        + (f" ({(r.error or '')[:120]})" if r.error else "")
        for r in report.results
    ]
    parts = [head, *rows]
    if report.final_summary:
        parts.append("")
        parts.append("<b>Synthesis:</b>")
        parts.append(_clip(report.final_summary, 1200))
    return "\n".join(parts)


def _clip(text: str, n: int) -> str:
    if len(text) <= n:
        return text
    return text[: n - 1] + "…"
