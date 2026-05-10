"""Internal helpers for the Anthropic SDK."""

from __future__ import annotations

from typing import Any


def extract_text(message: Any) -> str:
    """Concatenate all `text`-type content blocks of a Message-like object.

    Stays type-loose on purpose: in real runs `message` is an `anthropic.types.Message`,
    but in tests we pass a tiny stub with `.content = [block_with_text]`. The Anthropic
    Python SDK exposes content blocks as a discriminated union; only `TextBlock` has
    `.text`, so we filter on the runtime `type` discriminator and read `.text` only
    when present.
    """
    parts: list[str] = []
    for block in getattr(message, "content", []) or []:
        if getattr(block, "type", None) == "text":
            text = getattr(block, "text", None)
            if isinstance(text, str):
                parts.append(text)
    return "".join(parts)
