"""Tests for the offline demo runner."""

from __future__ import annotations

import pytest

from architect_agent.demo import build_demo_plan, run_demo


def test_demo_plan_is_valid() -> None:
    plan = build_demo_plan()
    layers = plan.topological_layers()
    assert sum(len(layer) for layer in layers) == len(plan.agents)


@pytest.mark.asyncio
async def test_demo_run_completes_without_api() -> None:
    plan, report = await run_demo()
    assert report.mode == "mock"
    assert report.succeeded == len(plan.agents)
    assert report.final_summary
