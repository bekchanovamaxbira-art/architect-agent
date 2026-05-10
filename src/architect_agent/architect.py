"""The Architect: turns a high-level goal into an executable Plan."""

from __future__ import annotations

import json
import re
from typing import Any

from anthropic import AsyncAnthropic
from pydantic import ValidationError

from architect_agent._anthropic_utils import extract_text
from architect_agent.config import Settings
from architect_agent.models import Plan
from architect_agent.prompts import ARCHITECT_SYSTEM_PROMPT


class ArchitectError(RuntimeError):
    """Raised when the Architect cannot produce a valid Plan."""


def _extract_json(text: str) -> str:
    """Pull the first JSON object out of a model response."""
    fenced = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
    if fenced:
        return fenced.group(1)
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ArchitectError("Architect did not return a JSON object.")
    return text[start : end + 1]


class Architect:
    """High-level planner that emits a `Plan` for a goal.

    Construction is cheap; an `AsyncAnthropic` client is created lazily so
    tests can inject a stub via the `client` argument.
    """

    def __init__(
        self,
        settings: Settings,
        *,
        client: AsyncAnthropic | None = None,
    ) -> None:
        self.settings = settings
        self._client = client

    @property
    def client(self) -> AsyncAnthropic:
        if self._client is None:
            if not self.settings.anthropic_api_key:
                raise ArchitectError(
                    "ANTHROPIC_API_KEY is not set. "
                    "Provide it via .env or use --dry-run for offline planning."
                )
            self._client = AsyncAnthropic(api_key=self.settings.anthropic_api_key)
        return self._client

    async def plan(self, goal: str, *, max_tokens: int = 16_000) -> Plan:
        """Ask Claude Opus to design an agent army for this goal."""
        if not goal.strip():
            raise ArchitectError("Goal cannot be empty.")

        message = await self.client.messages.create(
            model=self.settings.architect_model,
            max_tokens=max_tokens,
            system=ARCHITECT_SYSTEM_PROMPT,
            messages=[
                {
                    "role": "user",
                    "content": f"GOAL:\n{goal}\n\nReturn the Plan JSON now.",
                }
            ],
        )

        return self._parse_plan(extract_text(message), goal=goal)

    def _parse_plan(self, text: str, *, goal: str) -> Plan:
        raw_json = _extract_json(text)
        try:
            data: dict[str, Any] = json.loads(raw_json)
        except json.JSONDecodeError as e:
            raise ArchitectError(f"Architect returned invalid JSON: {e}") from e

        data.setdefault("goal", goal)
        data["architect_model"] = self.settings.architect_model

        try:
            plan = Plan.model_validate(data)
        except ValidationError as e:
            raise ArchitectError(f"Architect plan failed schema validation:\n{e}") from e

        # Sanity: dependency closure must be valid before we ever try to run it.
        plan.topological_layers()
        return plan
