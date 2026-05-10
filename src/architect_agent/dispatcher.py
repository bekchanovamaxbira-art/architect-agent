"""Parallel sub-agent dispatcher.

Runs the agents in a `Plan` in topological layers. Within each layer agents run
concurrently (bounded by `Settings.max_parallel_workers`). Results from upstream
agents are stitched into downstream agents' prompts.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone

from anthropic import AsyncAnthropic

from architect_agent._anthropic_utils import extract_text
from architect_agent.config import Settings
from architect_agent.models import (
    AgentResult,
    AgentSpec,
    AgentStatus,
    Plan,
    RunReport,
)
from architect_agent.prompts import SYNTHESIS_PROMPT, render_worker_prompt

logger = logging.getLogger(__name__)


ProgressCallback = Callable[[AgentResult], Awaitable[None]]


class Dispatcher:
    """Runs a `Plan` against the Anthropic API."""

    def __init__(
        self,
        settings: Settings,
        *,
        client: AsyncAnthropic | None = None,
        progress: ProgressCallback | None = None,
    ) -> None:
        self.settings = settings
        self._client = client
        self._progress = progress

    @property
    def client(self) -> AsyncAnthropic:
        if self._client is None:
            if not self.settings.anthropic_api_key:
                raise RuntimeError("ANTHROPIC_API_KEY is not set. Cannot run live dispatch.")
            self._client = AsyncAnthropic(api_key=self.settings.anthropic_api_key)
        return self._client

    async def run(self, plan: Plan) -> RunReport:
        """Execute the plan layer by layer and return a consolidated report."""
        results: dict[str, AgentResult] = {
            a.id: AgentResult(agent_id=a.id, status=AgentStatus.PENDING) for a in plan.agents
        }
        sem = asyncio.Semaphore(self.settings.max_parallel_workers)

        for layer in plan.topological_layers():
            tasks = [
                asyncio.create_task(self._run_one(plan, agent, results, sem)) for agent in layer
            ]
            await asyncio.gather(*tasks)

        final_summary = await self._synthesize(plan, list(results.values()))
        return RunReport(
            plan=plan,
            results=list(results.values()),
            final_summary=final_summary,
            mode="live",
        )

    async def _run_one(
        self,
        plan: Plan,
        agent: AgentSpec,
        results: dict[str, AgentResult],
        sem: asyncio.Semaphore,
    ) -> None:
        result = results[agent.id]
        async with sem:
            result.status = AgentStatus.RUNNING
            result.started_at = datetime.now(timezone.utc)
            await self._notify(result)

            # If any dependency failed, skip this agent. We surface this as a
            # SKIPPED result rather than silently dropping the work.
            failed_deps = [d for d in agent.depends_on if results[d].status == AgentStatus.FAILED]
            if failed_deps:
                result.status = AgentStatus.SKIPPED
                result.error = f"Skipped due to failed upstream agents: {failed_deps}"
                result.finished_at = datetime.now(timezone.utc)
                await self._notify(result)
                return

            upstream_context = self._build_upstream_context(agent, results)
            system_prompt = render_worker_prompt(
                agent_name=agent.name,
                role=agent.role.value,
                goal=plan.goal,
                objective=agent.objective,
                instructions=agent.instructions,
                kpis=agent.kpis,
                upstream_context=upstream_context,
                inputs=agent.inputs,
            )

            try:
                output = await self._call_worker(system_prompt, agent)
                result.output = output
                result.status = AgentStatus.SUCCEEDED
            except Exception as e:  # noqa: BLE001 - we want to capture all failures per-agent
                logger.exception("Agent %s failed", agent.id)
                result.status = AgentStatus.FAILED
                result.error = f"{type(e).__name__}: {e}"
            finally:
                result.finished_at = datetime.now(timezone.utc)
                await self._notify(result)

    async def _call_worker(self, system_prompt: str, agent: AgentSpec) -> str:
        message = await self.client.messages.create(
            model=self.settings.worker_model,
            max_tokens=4096,
            system=system_prompt,
            messages=[
                {
                    "role": "user",
                    "content": (
                        f"Execute your objective now. "
                        f"You have at most {agent.max_turns} reasoning turns; be efficient."
                    ),
                }
            ],
        )
        return extract_text(message)

    def _build_upstream_context(self, agent: AgentSpec, results: dict[str, AgentResult]) -> str:
        if not agent.depends_on:
            return ""
        chunks: list[str] = []
        for dep_id in agent.depends_on:
            dep = results.get(dep_id)
            if dep is None or dep.status != AgentStatus.SUCCEEDED:
                continue
            chunks.append(f"### From agent `{dep_id}`\n{dep.output}")
        return "\n\n".join(chunks)

    async def _synthesize(self, plan: Plan, results: list[AgentResult]) -> str:
        results_block = "\n\n".join(
            f"### {r.agent_id} — {r.status.value}\n{(r.output or r.error or '').strip()[:1500]}"
            for r in results
        )
        prompt = SYNTHESIS_PROMPT.format(
            goal=plan.goal,
            n_agents=len(plan.agents),
            results_block=results_block,
        )
        message = await self.client.messages.create(
            model=self.settings.architect_model,
            max_tokens=4096,
            messages=[{"role": "user", "content": prompt}],
        )
        return extract_text(message)

    async def _notify(self, result: AgentResult) -> None:
        if self._progress is None:
            return
        try:
            await self._progress(result)
        except Exception:  # noqa: BLE001 - progress sink must never break the run
            logger.exception("Progress callback raised; ignoring.")
