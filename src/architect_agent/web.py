"""FastAPI web dashboard for the architect agent.

Mounts a single-page UI on `/` and exposes:

    GET  /                       — dashboard HTML
    POST /api/plan               — body: {"goal": "..."} -> Plan JSON
    POST /api/run                — body: {"goal": "..."} -> RunReport JSON (final)
    POST /api/run/stream         — body: {"goal": "..."} -> SSE: per-agent updates + final report
    GET  /api/demo               — runs the offline mock demo, returns Plan + Report

The CLI exposes this via `architect serve` (uvicorn).
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from architect_agent.architect import Architect, ArchitectError
from architect_agent.config import Settings, load_settings
from architect_agent.demo import run_demo
from architect_agent.dispatcher import Dispatcher
from architect_agent.models import AgentResult, Plan, RunReport

logger = logging.getLogger(__name__)


STATIC_DIR = Path(__file__).parent / "static"


class GoalRequest(BaseModel):
    goal: str = Field(min_length=1, max_length=4000)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the FastAPI app. Settings can be injected for tests."""
    settings_ = settings or load_settings()

    app = FastAPI(
        title="Architect Agent",
        description="Web dashboard for the multi-agent architect.",
        version="0.2.0",
    )

    if STATIC_DIR.exists():
        app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

    @app.get("/", include_in_schema=False)
    async def index() -> FileResponse:
        index_path = STATIC_DIR / "index.html"
        if not index_path.exists():
            raise HTTPException(500, "Dashboard HTML not found.")
        return FileResponse(str(index_path))

    @app.get("/api/health")
    async def health() -> dict[str, Any]:
        return {
            "ok": True,
            "has_api_key": settings_.has_api_key,
            "telegram_enabled": settings_.telegram_enabled,
            "architect_model": settings_.architect_model,
            "worker_model": settings_.worker_model,
        }

    @app.get("/api/demo")
    async def api_demo() -> dict[str, Any]:
        plan, report = await run_demo()
        return {"plan": plan.model_dump(mode="json"), "report": report.model_dump(mode="json")}

    @app.post("/api/plan")
    async def api_plan(body: GoalRequest) -> dict[str, Any]:
        if not settings_.has_api_key:
            raise HTTPException(
                400,
                "ANTHROPIC_API_KEY is not set. Use /api/demo for an offline preview.",
            )
        try:
            architect = Architect(settings_)
            plan = await architect.plan(body.goal)
        except ArchitectError as e:
            raise HTTPException(502, f"Architect failed: {e}") from e
        return plan.model_dump(mode="json")

    @app.post("/api/run")
    async def api_run(body: GoalRequest) -> dict[str, Any]:
        if not settings_.has_api_key:
            raise HTTPException(
                400,
                "ANTHROPIC_API_KEY is not set. Use /api/demo for an offline preview.",
            )
        try:
            architect = Architect(settings_)
            plan = await architect.plan(body.goal)
            dispatcher = Dispatcher(settings_)
            report = await dispatcher.run(plan)
        except ArchitectError as e:
            raise HTTPException(502, f"Architect failed: {e}") from e
        return report.model_dump(mode="json")

    @app.post("/api/run/stream")
    async def api_run_stream(body: GoalRequest) -> StreamingResponse:
        if not settings_.has_api_key:
            raise HTTPException(
                400,
                "ANTHROPIC_API_KEY is not set. Use /api/demo for an offline preview.",
            )

        async def gen() -> AsyncIterator[bytes]:
            queue: asyncio.Queue[tuple[str, Any]] = asyncio.Queue()

            async def progress(result: AgentResult) -> None:
                await queue.put(("agent", result.model_dump(mode="json")))

            async def driver() -> None:
                try:
                    architect = Architect(settings_)
                    plan = await architect.plan(body.goal)
                    await queue.put(("plan", plan.model_dump(mode="json")))

                    dispatcher = Dispatcher(settings_, progress=progress)
                    report = await dispatcher.run(plan)
                    await queue.put(("report", report.model_dump(mode="json")))
                except Exception as e:  # noqa: BLE001
                    logger.exception("Streaming run failed")
                    await queue.put(("error", {"message": f"{type(e).__name__}: {e}"}))
                finally:
                    await queue.put(("done", {}))

            task = asyncio.create_task(driver())
            try:
                while True:
                    event, payload = await queue.get()
                    yield _sse(event, payload)
                    if event == "done":
                        break
            finally:
                if not task.done():
                    task.cancel()

        return StreamingResponse(gen(), media_type="text/event-stream")

    return app


def _sse(event: str, data: Any) -> bytes:
    """Format a single Server-Sent Event."""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n".encode()


__all__ = ["create_app", "GoalRequest", "Plan", "RunReport"]
