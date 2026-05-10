"""Runtime configuration loaded from environment variables / .env."""

from __future__ import annotations

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings sourced from .env and process environment."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    anthropic_api_key: str | None = Field(default=None)

    architect_model: str = Field(default="claude-opus-4-7")
    worker_model: str = Field(default="claude-sonnet-4-6")

    max_parallel_workers: int = Field(default=8, ge=1, le=64)

    telegram_bot_token: str | None = Field(default=None)
    telegram_chat_id: str | None = Field(default=None)

    artifacts_dir: Path = Field(default=Path("./runs"))

    @property
    def telegram_enabled(self) -> bool:
        return bool(self.telegram_bot_token and self.telegram_chat_id)

    @property
    def has_api_key(self) -> bool:
        return bool(self.anthropic_api_key)


def load_settings() -> Settings:
    """Load settings, ensuring artifacts dir exists."""
    settings = Settings()
    settings.artifacts_dir.mkdir(parents=True, exist_ok=True)
    return settings
