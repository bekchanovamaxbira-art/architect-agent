"""Tests for the Architect.

We stub the Anthropic client so these tests are hermetic and don't need an API key.
"""

from __future__ import annotations

import json
from typing import Any

import pytest

from architect_agent.architect import Architect, ArchitectError, _extract_json
from architect_agent.config import Settings


class _FakeContentBlock:
    def __init__(self, text: str) -> None:
        self.type = "text"
        self.text = text


class _FakeMessage:
    def __init__(self, text: str) -> None:
        self.content = [_FakeContentBlock(text)]


class _FakeMessages:
    def __init__(self, payload: str) -> None:
        self._payload = payload
        self.calls: list[dict[str, Any]] = []

    async def create(self, **kwargs: Any) -> _FakeMessage:
        self.calls.append(kwargs)
        return _FakeMessage(self._payload)


class _FakeClient:
    def __init__(self, payload: str) -> None:
        self.messages = _FakeMessages(payload)


def _settings() -> Settings:
    return Settings(anthropic_api_key="sk-test", architect_model="claude-opus-4-7")


def _valid_plan_json() -> str:
    return json.dumps(
        {
            "goal": "Test goal",
            "summary": "Stub summary.",
            "success_criteria": ["c1", "c2"],
            "risks": ["r1"],
            "agents": [
                {
                    "id": "alpha",
                    "name": "Alpha",
                    "role": "researcher",
                    "objective": "obj",
                    "instructions": "instr",
                    "depends_on": [],
                    "kpis": ["k1"],
                    "max_turns": 4,
                },
                {
                    "id": "beta",
                    "name": "Beta",
                    "role": "builder",
                    "objective": "obj2",
                    "instructions": "instr2",
                    "depends_on": ["alpha"],
                    "kpis": ["k2"],
                    "max_turns": 4,
                },
            ],
        }
    )


@pytest.mark.asyncio
async def test_plan_parses_valid_json() -> None:
    client = _FakeClient(_valid_plan_json())
    architect = Architect(_settings(), client=client)  # type: ignore[arg-type]

    plan = await architect.plan("Test goal")

    assert plan.goal == "Test goal"
    assert [a.id for a in plan.agents] == ["alpha", "beta"]
    assert plan.architect_model == "claude-opus-4-7"
    layers = plan.topological_layers()
    assert [[a.id for a in layer] for layer in layers] == [["alpha"], ["beta"]]


@pytest.mark.asyncio
async def test_plan_handles_fenced_json() -> None:
    fenced = f"Here is the plan:\n```json\n{_valid_plan_json()}\n```\n"
    architect = Architect(_settings(), client=_FakeClient(fenced))  # type: ignore[arg-type]
    plan = await architect.plan("Test goal")
    assert len(plan.agents) == 2


@pytest.mark.asyncio
async def test_plan_rejects_invalid_json() -> None:
    architect = Architect(_settings(), client=_FakeClient("not json at all"))  # type: ignore[arg-type]
    with pytest.raises(ArchitectError):
        await architect.plan("Test goal")


@pytest.mark.asyncio
async def test_plan_rejects_empty_goal() -> None:
    architect = Architect(_settings(), client=_FakeClient(_valid_plan_json()))  # type: ignore[arg-type]
    with pytest.raises(ArchitectError):
        await architect.plan("   ")


def test_extract_json_prefers_fenced_block() -> None:
    text = 'intro\n```json\n{"a": 1}\n```\nouter {ignored}'
    assert _extract_json(text) == '{"a": 1}'


def test_extract_json_falls_back_to_braces() -> None:
    text = 'noise {"a": 1, "b": [1,2]} trailing'
    assert _extract_json(text) == '{"a": 1, "b": [1,2]}'


def test_extract_json_raises_when_no_object() -> None:
    with pytest.raises(ArchitectError):
        _extract_json("totally plain text")
