"""Tests for the Plan / AgentSpec data model and topological layering."""

from __future__ import annotations

import pytest

from architect_agent.models import AgentRole, AgentSpec, Plan


def _agent(agent_id: str, *deps: str, role: AgentRole = AgentRole.BUILDER) -> AgentSpec:
    return AgentSpec(
        id=agent_id,
        name=agent_id.title(),
        role=role,
        objective="x",
        instructions="x",
        depends_on=list(deps),
    )


def test_topological_layers_simple_chain() -> None:
    plan = Plan(
        goal="g",
        summary="s",
        agents=[_agent("c", "b"), _agent("b", "a"), _agent("a")],
    )
    layers = plan.topological_layers()
    assert [[a.id for a in layer] for layer in layers] == [["a"], ["b"], ["c"]]


def test_topological_layers_diamond() -> None:
    plan = Plan(
        goal="g",
        summary="s",
        agents=[
            _agent("d", "b", "c"),
            _agent("b", "a"),
            _agent("c", "a"),
            _agent("a"),
        ],
    )
    layers = plan.topological_layers()
    layer_ids = [sorted(a.id for a in layer) for layer in layers]
    assert layer_ids == [["a"], ["b", "c"], ["d"]]


def test_topological_layers_detects_cycle() -> None:
    plan = Plan(
        goal="g",
        summary="s",
        agents=[_agent("a", "b"), _agent("b", "a")],
    )
    with pytest.raises(ValueError, match="unresolvable dependencies"):
        plan.topological_layers()


def test_agent_by_id_roundtrip_and_missing() -> None:
    plan = Plan(goal="g", summary="s", agents=[_agent("only")])
    assert plan.agent_by_id("only").id == "only"
    with pytest.raises(KeyError):
        plan.agent_by_id("missing")
