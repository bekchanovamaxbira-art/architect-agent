"""Typer CLI for the architect agent.

Commands:
    architect plan "<goal>"        Plan an agent army (no execution)
    architect run  "<goal>"        Plan + execute the swarm in parallel
    architect demo                 Run a built-in mock plan offline (no API key)
    architect show-plan <file>     Pretty-print a saved plan.json
    architect serve                Start the web dashboard
    architect bot                  Start the Telegram bot (long-polling)
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import Annotated

import typer
from rich.console import Console
from rich.table import Table

from architect_agent.architect import Architect, ArchitectError
from architect_agent.config import Settings, load_settings
from architect_agent.dispatcher import Dispatcher
from architect_agent.models import Plan, RunReport
from architect_agent.telegram import TelegramBot, TelegramNotifier

app = typer.Typer(
    no_args_is_help=True,
    add_completion=False,
    help="Architect Agent — multi-agent orchestrator powered by Claude.",
)
console = Console()


def _configure_logging(verbose: bool) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
    )


def _print_plan(plan: Plan) -> None:
    console.rule(f"[bold cyan]Plan for: {plan.goal}")
    console.print(f"[bold]Summary:[/bold] {plan.summary}\n")

    if plan.success_criteria:
        console.print("[bold]Success criteria:[/bold]")
        for s in plan.success_criteria:
            console.print(f"  - {s}")
    if plan.risks:
        console.print("\n[bold]Risks:[/bold]")
        for r in plan.risks:
            console.print(f"  - {r}")

    table = Table(title=f"\nAgents ({len(plan.agents)})", show_lines=False)
    table.add_column("ID", style="cyan", no_wrap=True)
    table.add_column("Role", style="magenta")
    table.add_column("Objective")
    table.add_column("Depends on", style="yellow")
    for a in plan.agents:
        table.add_row(
            a.id,
            a.role.value,
            a.objective,
            ", ".join(a.depends_on) or "-",
        )
    console.print(table)


def _print_report(report: RunReport) -> None:
    console.rule(f"[bold green]Run report — {report.succeeded}/{report.total} succeeded")
    console.print(f"[bold]Mode:[/bold] {report.mode}")

    table = Table(show_lines=False)
    table.add_column("Agent", style="cyan")
    table.add_column("Status")
    table.add_column("Duration (s)", justify="right")
    table.add_column("Error", style="red")
    for r in report.results:
        table.add_row(
            r.agent_id,
            r.status.value,
            f"{r.duration_seconds:.1f}" if r.duration_seconds else "-",
            (r.error or "")[:60],
        )
    console.print(table)

    if report.final_summary:
        console.rule("[bold]Final synthesis")
        console.print(report.final_summary)


def _save_artifacts(settings: Settings, plan: Plan, report: RunReport | None) -> Path:
    stamp = plan.created_at.strftime("%Y%m%d-%H%M%S")
    out_dir = settings.artifacts_dir / stamp
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "plan.json").write_text(plan.model_dump_json(indent=2))
    if report is not None:
        (out_dir / "report.json").write_text(report.model_dump_json(indent=2))
    return out_dir


@app.command()
def plan(
    goal: Annotated[str, typer.Argument(help="High-level goal in plain language.")],
    verbose: Annotated[bool, typer.Option("--verbose", "-v")] = False,
) -> None:
    """Generate a Plan (no agents are executed)."""
    _configure_logging(verbose)
    settings = load_settings()

    async def _go() -> Plan:
        architect = Architect(settings)
        return await architect.plan(goal)

    try:
        result_plan = asyncio.run(_go())
    except ArchitectError as e:
        console.print(f"[red]Architect error:[/red] {e}")
        raise typer.Exit(code=2) from e

    _print_plan(result_plan)
    out_dir = _save_artifacts(settings, result_plan, report=None)
    console.print(f"\n[green]Plan saved to:[/green] {out_dir / 'plan.json'}")


@app.command()
def run(
    goal: Annotated[str, typer.Argument(help="High-level goal in plain language.")],
    verbose: Annotated[bool, typer.Option("--verbose", "-v")] = False,
) -> None:
    """Plan and execute the swarm in parallel."""
    _configure_logging(verbose)
    settings = load_settings()

    async def _go() -> tuple[Plan, RunReport]:
        notifier = TelegramNotifier(settings) if settings.telegram_enabled else None
        progress = notifier.on_agent_update if notifier else None

        architect = Architect(settings)
        plan_obj = await architect.plan(goal)
        if notifier:
            await notifier.send(
                f"<b>Architect</b> planned <b>{len(plan_obj.agents)}</b> agents for goal: {goal}"
            )

        dispatcher = Dispatcher(settings, progress=progress)
        report = await dispatcher.run(plan_obj)

        if notifier:
            await notifier.send(f"<b>Run finished</b>: {report.succeeded}/{report.total} succeeded")
            await notifier.aclose()
        return plan_obj, report

    try:
        plan_obj, report = asyncio.run(_go())
    except ArchitectError as e:
        console.print(f"[red]Architect error:[/red] {e}")
        raise typer.Exit(code=2) from e

    _print_plan(plan_obj)
    _print_report(report)
    out_dir = _save_artifacts(settings, plan_obj, report)
    console.print(f"\n[green]Artifacts saved to:[/green] {out_dir}")


@app.command()
def demo(
    verbose: Annotated[bool, typer.Option("--verbose", "-v")] = False,
) -> None:
    """Run a built-in mock plan offline (does not call any API)."""
    _configure_logging(verbose)
    from architect_agent.demo import run_demo

    plan_obj, report = asyncio.run(run_demo())
    _print_plan(plan_obj)
    _print_report(report)


@app.command(name="show-plan")
def show_plan(
    path: Annotated[Path, typer.Argument(help="Path to a previously saved plan.json")],
) -> None:
    """Pretty-print a saved Plan JSON file."""
    data = json.loads(path.read_text())
    plan_obj = Plan.model_validate(data)
    _print_plan(plan_obj)


@app.command()
def serve(
    host: Annotated[str, typer.Option("--host", help="Bind host")] = "127.0.0.1",
    port: Annotated[int, typer.Option("--port", help="Bind port")] = 8000,
    verbose: Annotated[bool, typer.Option("--verbose", "-v")] = False,
) -> None:
    """Start the web dashboard at http://host:port."""
    _configure_logging(verbose)
    try:
        import uvicorn
    except ImportError as e:  # pragma: no cover
        console.print("[red]uvicorn is not installed. Run:[/red] pip install -e '.[web]'")
        raise typer.Exit(code=2) from e

    from architect_agent.web import create_app

    settings = load_settings()
    fastapi_app = create_app(settings)
    console.print(f"[green]Architect dashboard:[/green] http://{host}:{port}")
    if not settings.has_api_key:
        console.print(
            "[yellow]ANTHROPIC_API_KEY is not set; only the offline demo will work.[/yellow]"
        )
    uvicorn.run(fastapi_app, host=host, port=port, log_level="info" if verbose else "warning")


@app.command()
def bot(
    verbose: Annotated[bool, typer.Option("--verbose", "-v")] = False,
) -> None:
    """Start the Telegram bot (long-polling). Requires TELEGRAM_BOT_TOKEN."""
    _configure_logging(verbose)
    settings = load_settings()
    if not settings.telegram_bot_token:
        console.print("[red]TELEGRAM_BOT_TOKEN is not set in .env[/red]")
        raise typer.Exit(code=2)
    if not settings.has_api_key:
        console.print(
            "[yellow]ANTHROPIC_API_KEY is not set; /demo will work but /plan and /run will fail.[/yellow]"
        )

    async def _go() -> None:
        bot_ = TelegramBot(settings)
        try:
            await bot_.run_polling()
        finally:
            await bot_.aclose()

    console.print("[green]Telegram bot polling started.[/green] Send /help to your bot.")
    try:
        asyncio.run(_go())
    except KeyboardInterrupt:
        console.print("\n[yellow]Bot stopped.[/yellow]")


def main() -> None:  # entrypoint used by `architect` script
    app()


if __name__ == "__main__":
    main()
