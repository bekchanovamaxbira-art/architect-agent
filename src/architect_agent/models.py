"""Pydantic models describing plans, agents, and run results."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field


class AgentRole(str, Enum):
    """Coarse buckets used by the Architect to organize a swarm."""

    STRATEGIST = "strategist"
    BUILDER = "builder"
    MARKETING = "marketing"
    SALES = "sales"
    MONITOR = "monitor"
    RESEARCHER = "researcher"
    REVIEWER = "reviewer"


class AgentSpec(BaseModel):
    """Specification for a single sub-agent the Architect wants to run."""

    id: str = Field(description="Stable, slug-like identifier, unique within a plan.")
    name: str = Field(description="Human-readable agent name.")
    role: AgentRole
    objective: str = Field(description="Single-sentence outcome the agent must deliver.")
    instructions: str = Field(
        description="Full system prompt / playbook the worker model will be given."
    )
    inputs: dict[str, str] = Field(
        default_factory=dict,
        description="Static key/value context handed to the agent at run time.",
    )
    depends_on: list[str] = Field(
        default_factory=list,
        description="IDs of agents whose results must be available before this one runs.",
    )
    kpis: list[str] = Field(
        default_factory=list,
        description="Concrete, checkable success criteria (e.g. 'returns >= 5 keyword ideas').",
    )
    allowed_tools: list[str] = Field(
        default_factory=list,
        description="Optional tool allowlist for the Claude Agent SDK (e.g. 'Read', 'WebSearch').",
    )
    max_turns: int = Field(default=8, ge=1, le=64)


class Plan(BaseModel):
    """A plan: the decomposition of a goal into a coordinated agent army."""

    goal: str
    summary: str = Field(description="One-paragraph executive summary of the strategy.")
    success_criteria: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    agents: list[AgentSpec]

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    architect_model: str = ""

    def agent_by_id(self, agent_id: str) -> AgentSpec:
        for agent in self.agents:
            if agent.id == agent_id:
                return agent
        raise KeyError(f"Unknown agent id: {agent_id}")

    def topological_layers(self) -> list[list[AgentSpec]]:
        """Group agents into dependency layers for staged parallel execution."""
        remaining = {a.id: a for a in self.agents}
        resolved: set[str] = set()
        layers: list[list[AgentSpec]] = []
        while remaining:
            ready = [a for a in remaining.values() if all(dep in resolved for dep in a.depends_on)]
            if not ready:
                raise ValueError(f"Plan has unresolvable dependencies among: {list(remaining)}")
            ready.sort(key=lambda a: a.id)
            layers.append(ready)
            for a in ready:
                resolved.add(a.id)
                remaining.pop(a.id)
        return layers


class AgentStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    SKIPPED = "skipped"


class AgentResult(BaseModel):
    """Outcome of running a single agent."""

    agent_id: str
    status: AgentStatus = AgentStatus.PENDING
    output: str = ""
    error: str | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None

    @property
    def duration_seconds(self) -> float | None:
        if self.started_at and self.finished_at:
            return (self.finished_at - self.started_at).total_seconds()
        return None


class RunReport(BaseModel):
    """Aggregate report after a Plan finishes executing."""

    plan: Plan
    results: list[AgentResult]
    final_summary: str = ""
    mode: Literal["live", "dry-run", "mock"] = "live"

    @property
    def succeeded(self) -> int:
        return sum(1 for r in self.results if r.status == AgentStatus.SUCCEEDED)

    @property
    def failed(self) -> int:
        return sum(1 for r in self.results if r.status == AgentStatus.FAILED)

    @property
    def total(self) -> int:
        return len(self.results)
