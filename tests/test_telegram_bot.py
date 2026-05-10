"""Tests for the Telegram bot dispatcher and notifier."""

from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock

import httpx
import pytest

from architect_agent.architect import Architect
from architect_agent.config import Settings
from architect_agent.models import (
    AgentResult,
    AgentRole,
    AgentSpec,
    AgentStatus,
    Plan,
    RunReport,
)
from architect_agent.telegram import TelegramBot, TelegramNotifier, _format_plan, _format_report


def _settings(token: str | None = "tg-test-token", chat: str | None = "12345") -> Settings:
    return Settings(
        anthropic_api_key="sk-test",
        telegram_bot_token=token,
        telegram_chat_id=chat,
    )


def _make_plan() -> Plan:
    return Plan(
        goal="g",
        summary="s",
        agents=[
            AgentSpec(
                id="alpha",
                name="Alpha",
                role=AgentRole.RESEARCHER,
                objective="research",
                instructions="i",
            ),
            AgentSpec(
                id="beta",
                name="Beta",
                role=AgentRole.BUILDER,
                objective="build",
                instructions="i",
                depends_on=["alpha"],
            ),
        ],
    )


def test_format_plan_includes_agents() -> None:
    text = _format_plan(_make_plan())
    assert "alpha" in text
    assert "beta" in text
    assert "Plan" in text


def test_format_report_summarises_results() -> None:
    plan = _make_plan()
    report = RunReport(
        plan=plan,
        results=[
            AgentResult(agent_id="alpha", status=AgentStatus.SUCCEEDED, output="x"),
            AgentResult(agent_id="beta", status=AgentStatus.FAILED, error="boom"),
        ],
        final_summary="all done",
        mode="live",
    )
    text = _format_report(report)
    assert "1/2 succeeded" in text
    assert "alpha" in text
    assert "boom" in text
    assert "all done" in text


def test_bot_requires_token() -> None:
    with pytest.raises(RuntimeError, match="TELEGRAM_BOT_TOKEN"):
        TelegramBot(_settings(token=None))


@pytest.mark.asyncio
async def test_bot_help_command_replies(monkeypatch: pytest.MonkeyPatch) -> None:
    bot = TelegramBot(_settings())
    bot.send = AsyncMock()  # type: ignore[method-assign]
    await bot.process_update(
        {
            "update_id": 1,
            "message": {
                "message_id": 1,
                "chat": {"id": 555},
                "text": "/help",
            },
        }
    )
    bot.send.assert_awaited()
    assert "Architect Agent" in bot.send.await_args.args[1]
    await bot.aclose()


@pytest.mark.asyncio
async def test_bot_demo_command_runs_offline() -> None:
    bot = TelegramBot(_settings())
    bot.send = AsyncMock()  # type: ignore[method-assign]
    await bot.process_update(
        {
            "update_id": 2,
            "message": {
                "message_id": 2,
                "chat": {"id": 555},
                "text": "/demo",
            },
        }
    )
    # Demo should send: plan summary, then run report
    assert bot.send.await_count == 2
    plan_msg = bot.send.await_args_list[0].args[1]
    report_msg = bot.send.await_args_list[1].args[1]
    assert "Plan" in plan_msg
    assert "succeeded" in report_msg
    await bot.aclose()


@pytest.mark.asyncio
async def test_bot_plan_command_routes_to_architect() -> None:
    bot = TelegramBot(_settings())
    bot.send = AsyncMock()  # type: ignore[method-assign]

    # Stub the architect's plan() to return a fixed Plan without hitting API.
    fake_plan = _make_plan()
    bot._architect = Architect(_settings())  # type: ignore[attr-defined]
    bot._architect.plan = AsyncMock(return_value=fake_plan)  # type: ignore[method-assign]

    await bot.process_update(
        {
            "update_id": 3,
            "message": {
                "message_id": 3,
                "chat": {"id": 555},
                "text": "/plan launch a tg bot in 10 days",
            },
        }
    )
    bot.send.assert_awaited_once()
    assert "alpha" in bot.send.await_args.args[1]
    bot._architect.plan.assert_awaited_once_with("launch a tg bot in 10 days")
    await bot.aclose()


@pytest.mark.asyncio
async def test_bot_plan_without_goal_shows_usage() -> None:
    bot = TelegramBot(_settings())
    bot.send = AsyncMock()  # type: ignore[method-assign]
    await bot.process_update(
        {
            "update_id": 4,
            "message": {
                "message_id": 4,
                "chat": {"id": 555},
                "text": "/plan",
            },
        }
    )
    bot.send.assert_awaited_once()
    assert "Usage" in bot.send.await_args.args[1]
    await bot.aclose()


@pytest.mark.asyncio
async def test_notifier_send_uses_correct_endpoint() -> None:
    captured: dict[str, Any] = {}

    async def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["json"] = request.read().decode()
        return httpx.Response(200, json={"ok": True})

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as client:
        notifier = TelegramNotifier(_settings(), client=client)
        await notifier.send("hello")
        await notifier.aclose()

    assert "tg-test-token" in captured["url"]
    assert "/sendMessage" in captured["url"]
    assert "hello" in captured["json"]
    assert "12345" in captured["json"]
