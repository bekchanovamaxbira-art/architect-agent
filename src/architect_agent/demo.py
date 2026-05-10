"""Offline demo: builds a hand-crafted Plan and runs a fake dispatcher.

Useful for showing the end-to-end flow without an ANTHROPIC_API_KEY and as a
regression test for the orchestration logic itself.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone

from architect_agent.models import (
    AgentResult,
    AgentRole,
    AgentSpec,
    AgentStatus,
    Plan,
    RunReport,
)


def build_demo_plan() -> Plan:
    """A small but realistic plan: launch a paid newsletter."""
    return Plan(
        goal="Launch a paid weekly newsletter on AI agent engineering and reach 100 paying subscribers in 60 days.",
        summary=(
            "Validate the niche, ship a landing page with paid tiers, produce four flagship "
            "issues, and drive top-of-funnel via SEO and a single targeted ad channel. "
            "Monitor activation and churn weekly."
        ),
        success_criteria=[
            "Landing page live with Stripe checkout",
            "4 issues shipped in first 30 days",
            ">= 100 paying subscribers by day 60",
        ],
        risks=[
            "Saturated 'AI newsletter' niche",
            "Low free->paid conversion without strong sample issues",
        ],
        architect_model="demo",
        agents=[
            AgentSpec(
                id="research-niche",
                name="Niche Researcher",
                role=AgentRole.RESEARCHER,
                objective="Identify the most under-served sub-topic within AI agent engineering.",
                instructions="Survey 10 existing newsletters; produce a positioning matrix.",
                kpis=["Returns >=10 competitors", "Picks 1 sub-niche with rationale"],
            ),
            AgentSpec(
                id="design-tiers",
                name="Pricing Strategist",
                role=AgentRole.STRATEGIST,
                objective="Propose 2-tier pricing (free + paid) with concrete benefits.",
                instructions="Use research-niche output. Output Stripe-ready price points in USD.",
                depends_on=["research-niche"],
                kpis=["Two tiers proposed", "Each tier has >=3 concrete benefits"],
            ),
            AgentSpec(
                id="build-landing",
                name="Landing Page Builder",
                role=AgentRole.BUILDER,
                objective="Write copy + hand-off spec for a single-page Astro landing page.",
                instructions="Use design-tiers. Output: hero, value props, FAQ, footer.",
                depends_on=["design-tiers"],
                kpis=["Hero <=80 chars", ">=5 FAQ items"],
            ),
            AgentSpec(
                id="seo-keywords",
                name="SEO Strategist",
                role=AgentRole.MARKETING,
                objective="Pick 10 long-tail keywords to target in the first 4 issues.",
                instructions="Use research-niche. Group keywords by funnel stage.",
                depends_on=["research-niche"],
                kpis=[">=10 keywords", "Each tagged ToFu / MoFu / BoFu"],
            ),
            AgentSpec(
                id="monitor-kpis",
                name="KPI Monitor",
                role=AgentRole.MONITOR,
                objective="Define a weekly dashboard of metrics and review cadence.",
                instructions="Output: metric, source, target, alert threshold.",
                depends_on=["build-landing", "seo-keywords"],
                kpis=[">=5 metrics defined", "Each has alert threshold"],
            ),
        ],
    )


async def run_demo() -> tuple[Plan, RunReport]:
    """Synthesizes deterministic 'fake' worker output for a demo run."""
    plan = build_demo_plan()
    results: list[AgentResult] = []

    fake_outputs: dict[str, str] = {
        "research-niche": (
            "Surveyed 12 newsletters; recommended sub-niche: "
            "'production agent engineering for senior backend devs'. "
            "RESULT: positioning matrix attached."
        ),
        "design-tiers": (
            "Tiers: Free (weekly digest, 1 deep-dive/mo) and Paid $12/mo "
            "(every issue, code repos, monthly office hours). "
            "RESULT: Stripe price config provided."
        ),
        "build-landing": (
            "Hero: 'Ship agents that survive prod.' "
            "5 FAQ items drafted. RESULT: full copy ready for Astro template."
        ),
        "seo-keywords": (
            "10 keywords chosen, tagged: 'claude agent sdk' (ToFu), "
            "'agent observability' (MoFu), 'paid agent newsletter' (BoFu). "
            "RESULT: keyword sheet attached."
        ),
        "monitor-kpis": (
            "Metrics: signups, activation, free->paid rate, churn, NPS. "
            "Alert thresholds set. RESULT: weekly review checklist provided."
        ),
    }

    for layer in plan.topological_layers():
        layer_tasks = []
        for agent in layer:
            layer_tasks.append(_simulate_agent(agent.id, fake_outputs[agent.id]))
        results.extend(await asyncio.gather(*layer_tasks))

    final = (
        "Plan executed end-to-end in mock mode. Niche selected, pricing set, "
        "landing copy ready, SEO keyword set defined, monitoring dashboard scoped. "
        "Next: hand 'build-landing' output to a developer or a code-writing agent, "
        "and wire monitor-kpis metrics into PostHog or similar."
    )

    return plan, RunReport(plan=plan, results=results, final_summary=final, mode="mock")


async def _simulate_agent(agent_id: str, output: str) -> AgentResult:
    started = datetime.now(timezone.utc)
    await asyncio.sleep(0.05)
    finished = datetime.now(timezone.utc)
    return AgentResult(
        agent_id=agent_id,
        status=AgentStatus.SUCCEEDED,
        output=output,
        started_at=started,
        finished_at=finished,
    )
