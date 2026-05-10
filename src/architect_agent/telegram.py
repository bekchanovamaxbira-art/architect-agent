"""Optional Telegram progress sink.

Activated when both `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set.
Failures here are logged and swallowed — they must never break a run.
"""

from __future__ import annotations

import logging

import httpx

from architect_agent.config import Settings
from architect_agent.models import AgentResult, AgentStatus

logger = logging.getLogger(__name__)


class TelegramNotifier:
    """Tiny async wrapper around the Telegram Bot `sendMessage` endpoint."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client = httpx.AsyncClient(timeout=10.0)

    @property
    def enabled(self) -> bool:
        return self.settings.telegram_enabled

    async def aclose(self) -> None:
        await self._client.aclose()

    async def send(self, text: str) -> None:
        if not self.enabled:
            return
        url = f"https://api.telegram.org/bot{self.settings.telegram_bot_token}/sendMessage"
        try:
            resp = await self._client.post(
                url,
                json={
                    "chat_id": self.settings.telegram_chat_id,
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
