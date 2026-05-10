"""Tests for the parallel Dispatcher.

We stub the Anthropic client so we can simulate per-agent latency, success,
and failure deterministically.
"""

from __future__ import annotations

import asyncio
from typing import Any

import pytest

from architect_agent.config import Settings
from architect_agent.dispatcher import Dispatcher
from architect_agent.models import AgentResult, AgentRole, AgentSpec, AgentStatus, Plan


class _Block:
    def __init__(self, text: str) -> None:
        self.type = "text"
        self.text = text


class _Msg:
    def __init__(self, text: str) -> None:
        self.content = [_Block(text)]


class _RecordingMessages:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    async def create(self, **kwargs: Any) -> _Msg:
        self.calls.append(kwargs)
        sys = kwargs.get("system", "")
        if "FAIL_ME" in sys:
            raise RuntimeError("simulated worker failure")
        # Echo back the agent name so we can assert routing
        if "Alpha" in sys:
            return _Msg("alpha did it")
        if "Beta" in sys:
            return _Msg("beta consumed: alpha did it")
        if "Gamma" in sys:
            return _Msg("gamma synthesis")
        return _Msg("synthesis report: ok")


class _Client:
    def __init__(self) -> None:
        self.messages = _RecordingMessages()


def _settings() -> Settings:
    return Settings(anthropic_api_key="sk-test", max_parallel_workers=4)


def _simple_plan() -> Plan:
    return Plan(
        goal="g",
        summary="s",
        agents=[
            AgentSpec(
                id="alpha",
                name="Alpha",
                role=AgentRole.RESEARCHER,
                objective="o",
                instructions="i",
                kpis=["k"],
            ),
            AgentSpec(
                id="beta",
                name="Beta",
                role=AgentRole.BUILDER,
                objective="o",
                instructions="i",
                depends_on=["alpha"],
            ),
        ],
    )


@pytest.mark.asyncio
async def test_run_executes_in_topological_order() -> None:
    client = _Client()
    dispatcher = Dispatcher(_settings(), client=client)  # type: ignore[arg-type]
    report = await dispatcher.run(_simple_plan())

    assert report.succeeded == 2
    assert report.failed == 0
    by_id = {r.agent_id: r for r in report.results}
    assert by_id["alpha"].status == AgentStatus.SUCCEEDED
    assert by_id["beta"].status == AgentStatus.SUCCEEDED
    # beta's prompt should embed alpha's output as upstream context
    beta_call = next(c for c in client.messages.calls if "Beta" in c["system"])
    assert "alpha did it" in beta_call["system"]


@pytest.mark.asyncio
async def test_run_skips_when_dependency_fails() -> None:
    plan = Plan(
        goal="g",
        summary="s",
        agents=[
            AgentSpec(
                id="alpha",
                name="Alpha",
                role=AgentRole.RESEARCHER,
                objective="o",
                instructions="FAIL_ME",
            ),
            AgentSpec(
                id="beta",
                name="Beta",
                role=AgentRole.BUILDER,
                objective="o",
                instructions="i",
                depends_on=["alpha"],
            ),
        ],
    )
    dispatcher = Dispatcher(_settings(), client=_Client())  # type: ignore[arg-type]
    report = await dispatcher.run(plan)

    by_id = {r.agent_id: r for r in report.results}
    assert by_id["alpha"].status == AgentStatus.FAILED
    assert by_id["beta"].status == AgentStatus.SKIPPED
    assert "alpha" in (by_id["beta"].error or "")


@pytest.mark.asyncio
async def test_progress_callback_is_called() -> None:
    seen: list[tuple[str, AgentStatus]] = []

    async def progress(r: AgentResult) -> None:
        seen.append((r.agent_id, r.status))

    dispatcher = Dispatcher(_settings(), client=_Client(), progress=progress)  # type: ignore[arg-type]
    await dispatcher.run(_simple_plan())

    # Each agent goes RUNNING -> SUCCEEDED, so we expect at least 4 events.
    statuses = [s for _, s in seen]
    assert statuses.count(AgentStatus.RUNNING) == 2
    assert statuses.count(AgentStatus.SUCCEEDED) == 2


@pytest.mark.asyncio
async def test_concurrency_is_bounded() -> None:
    """With max_parallel_workers=1, two independent agents must run sequentially."""
    plan = Plan(
        goal="g",
        summary="s",
        agents=[
            AgentSpec(
                id="alpha",
                name="Alpha",
                role=AgentRole.RESEARCHER,
                objective="o",
                instructions="i",
            ),
            AgentSpec(
                id="gamma",
                name="Gamma",
                role=AgentRole.RESEARCHER,
                objective="o",
                instructions="i",
            ),
        ],
    )

    in_flight = 0
    peak = 0

    class _SlowMessages(_RecordingMessages):
        async def create(self, **kwargs: Any) -> _Msg:  # type: ignore[override]
            nonlocal in_flight, peak
            in_flight += 1
            peak = max(peak, in_flight)
            try:
                await asyncio.sleep(0.05)
                return await super().create(**kwargs)
            finally:
                in_flight -= 1

    class _SlowClient:
        def __init__(self) -> None:
            self.messages = _SlowMessages()

    settings = Settings(anthropic_api_key="sk-test", max_parallel_workers=1)
    dispatcher = Dispatcher(settings, client=_SlowClient())  # type: ignore[arg-type]
    await dispatcher.run(plan)
    assert peak == 1
