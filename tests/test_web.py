"""Tests for the FastAPI web dashboard."""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from architect_agent.config import Settings
from architect_agent.web import create_app


@pytest.fixture
def client_no_key() -> TestClient:
    return TestClient(create_app(Settings(anthropic_api_key=None)))


@pytest.fixture
def client_with_key() -> TestClient:
    return TestClient(create_app(Settings(anthropic_api_key="sk-test")))


def test_index_serves_html(client_no_key: TestClient) -> None:
    resp = client_no_key.get("/")
    assert resp.status_code == 200
    assert "Architect Agent" in resp.text
    assert "/static/style.css" in resp.text


def test_static_assets_load(client_no_key: TestClient) -> None:
    js = client_no_key.get("/static/app.js")
    css = client_no_key.get("/static/style.css")
    assert js.status_code == 200
    assert css.status_code == 200
    assert 'fetch("/api/plan"' in js.text
    assert ".panel" in css.text


def test_health_reports_state(client_no_key: TestClient, client_with_key: TestClient) -> None:
    j = client_no_key.get("/api/health").json()
    assert j["ok"] is True
    assert j["has_api_key"] is False
    assert j["telegram_enabled"] is False
    assert j["architect_model"]
    assert j["worker_model"]

    j2 = client_with_key.get("/api/health").json()
    assert j2["has_api_key"] is True


def test_demo_endpoint_runs_offline(client_no_key: TestClient) -> None:
    resp = client_no_key.get("/api/demo")
    assert resp.status_code == 200
    j = resp.json()
    assert j["plan"]["goal"]
    assert len(j["plan"]["agents"]) == 5
    assert j["report"]["mode"] == "mock"
    assert all(r["status"] == "succeeded" for r in j["report"]["results"])


def test_plan_requires_api_key(client_no_key: TestClient) -> None:
    resp = client_no_key.post("/api/plan", json={"goal": "anything"})
    assert resp.status_code == 400
    assert "ANTHROPIC_API_KEY" in resp.text


def test_plan_validates_input(client_with_key: TestClient) -> None:
    resp = client_with_key.post("/api/plan", json={"goal": ""})
    assert resp.status_code == 422  # pydantic validation


def test_run_requires_api_key(client_no_key: TestClient) -> None:
    resp = client_no_key.post("/api/run", json={"goal": "a"})
    assert resp.status_code == 400


def test_stream_requires_api_key(client_no_key: TestClient) -> None:
    resp = client_no_key.post("/api/run/stream", json={"goal": "a"})
    assert resp.status_code == 400


def test_demo_payload_shape(client_no_key: TestClient) -> None:
    """Round-trip the demo response and check downstream-friendly fields."""
    j: dict[str, Any] = client_no_key.get("/api/demo").json()
    plan = j["plan"]
    report = j["report"]
    # Plan structure
    assert {"goal", "summary", "agents", "success_criteria", "risks"} <= set(plan)
    # Each agent has the fields the JS UI relies on
    for a in plan["agents"]:
        assert {"id", "name", "role", "objective", "depends_on"} <= set(a)
    # Report structure
    assert report["mode"] == "mock"
    for r in report["results"]:
        assert {"agent_id", "status", "output"} <= set(r)
    assert json.dumps(j)  # serialises cleanly
