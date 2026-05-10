# Architect Agent

Multi-agent orchestrator powered by Claude. Give it a high-level goal; it
decomposes the goal into a coordinated swarm of specialized sub-agents, runs
them in parallel (with proper dependency ordering), and synthesizes a final
report.

> **Status:** alpha. Honest about scope: this orchestrates LLM-only sub-agents.
> It does not autonomously make money, run ads, or operate accounts on your
> behalf. It produces *plans, copy, code, research, and analysis* that you (or
> code-writing agents downstream) can act on.

## Architecture

```
                       ┌──────────────────────┐
   user goal  ───────► │  Architect (Opus)    │  ── produces ──►  Plan (JSON)
                       └──────────────────────┘                       │
                                                                      ▼
                                                    ┌─────────────────────────────┐
                                                    │  Dispatcher (asyncio)       │
                                                    │  topological layers,        │
                                                    │  bounded parallelism        │
                                                    └─────────────────────────────┘
                                                                      │
                  ┌──────────────────┬──────────────┴──────────────┬──────────────────┐
                  ▼                  ▼                             ▼                  ▼
            Strategist         Builder                       Marketing             Monitor
            sub-agents         sub-agents                    sub-agents            sub-agents
            (Sonnet)           (Sonnet)                      (Sonnet)              (Sonnet)
                  └──────────────────┴──────────────┬──────────────┴──────────────────┘
                                                    ▼
                                          ┌─────────────────────┐
                                          │  Architect synth    │ ── final report ──► user
                                          └─────────────────────┘
                                                    │
                                       (optional Telegram mirror)
```

- **Architect** uses `claude-opus-4-7` (Anthropic's most capable model) to
  decompose the goal into a `Plan`: a DAG of `AgentSpec` objects with roles,
  objectives, instructions, dependencies, and KPIs.
- **Dispatcher** runs the plan layer by layer. Within a layer, agents run
  concurrently (bounded by `MAX_PARALLEL_WORKERS`). Outputs from upstream
  agents are stitched into downstream agents' system prompts.
- **Workers** default to `claude-sonnet-4-6` for cost/throughput.
- **Telegram** integration is optional: set `TELEGRAM_BOT_TOKEN` and
  `TELEGRAM_CHAT_ID` and per-agent status is mirrored into the chat.

## Install

```bash
git clone https://github.com/<you>/architect-agent.git
cd architect-agent

# With uv (recommended)
uv venv
uv pip install -e ".[dev]"

# Or with pip
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
```

## Configure

```bash
cp .env.example .env
# Edit .env, at minimum set ANTHROPIC_API_KEY=sk-ant-...
```

Available env vars:

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | _(required for live runs)_ | Claude API key |
| `ARCHITECT_MODEL` | `claude-opus-4-7` | Model used for planning + synthesis |
| `WORKER_MODEL` | `claude-sonnet-4-6` | Model used for sub-agent execution |
| `MAX_PARALLEL_WORKERS` | `8` | Max concurrent sub-agents |
| `TELEGRAM_BOT_TOKEN` | _(empty)_ | Optional Telegram bot token |
| `TELEGRAM_CHAT_ID` | _(empty)_ | Optional Telegram chat to mirror progress to |
| `ARTIFACTS_DIR` | `./runs` | Where plan/report JSON is saved |

## Usage

### 1. Offline demo (no API key needed)

```bash
architect demo
```

This runs a hand-crafted plan ("Launch a paid newsletter") through the
dispatcher with simulated worker output. Useful as a smoke test.

### 2. Plan only (no execution)

```bash
architect plan "Build and validate a Telegram bot that summarizes PDF papers, reach 50 active users in 30 days"
```

The Architect emits a `Plan` JSON with 5–25 agents, success criteria, risks.
Saved to `./runs/<timestamp>/plan.json`.

### 3. Plan + execute

```bash
architect run "Build a one-page Stripe-powered store for a $19 digital product, with a launch checklist"
```

This will:

1. Plan the swarm
2. Execute it layer-by-layer with up to `MAX_PARALLEL_WORKERS` concurrent
   sub-agents
3. Save `plan.json` and `report.json` under `./runs/<timestamp>/`
4. Print a synthesis report
5. Mirror per-agent status to Telegram if configured

### 4. Web dashboard (browser)

```bash
architect serve
# open http://127.0.0.1:8000
```

A single-page dashboard where you type a goal, see the agent plan rendered as a
table, click **Run**, and watch each agent's status flip in real time (via SSE)
as the swarm executes. The final synthesis is shown at the bottom. The page
works offline (without an API key) via the **Offline demo** button.

Use `--host 0.0.0.0 --port 8000` to expose it over your LAN.

### 5. Telegram bot

```bash
# Set TELEGRAM_BOT_TOKEN in .env (no chat ID required for the bot)
architect bot
```

In Telegram, send your bot:

- `/help` — show commands
- `/demo` — run the offline mock demo
- `/plan <goal>` — generate a plan only
- `/run <goal>` — plan + execute the swarm; per-agent status arrives as messages

The bot uses long-polling, so it works behind NAT — no webhook setup required.

### 6. Programmatic use

```python
import asyncio
from architect_agent import Architect
from architect_agent.config import load_settings
from architect_agent.dispatcher import Dispatcher

async def main() -> None:
    settings = load_settings()
    plan = await Architect(settings).plan("Launch a paid newsletter")
    report = await Dispatcher(settings).run(plan)
    print(report.final_summary)

asyncio.run(main())
```

## What this is NOT

- It does **not** autonomously transact (no real ads buying, no Stripe writes
  on your behalf, no posting to social platforms). Workers produce text
  artifacts: copy, code, plans, keyword lists, dashboards. You (or a
  follow-on tool) execute them.
- It will **refuse** plans that involve spam, fraud, scraping PII, credential
  harvesting, or other deceptive practices, and substitute the closest
  legitimate alternative.

## Development

```bash
# run tests
pytest -v

# lint
ruff check src tests
ruff format --check src tests

# typecheck
mypy src
```

## License

MIT
