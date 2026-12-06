"""Application configuration.

All settings can be overridden with ``BLACKSITE_``-prefixed environment
variables or a local ``backend/.env`` file. The backend is a local component:
it refuses to bind anything other than a loopback interface.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

APP_NAME = "BLACKSITE"
API_VERSION = "1"
DEFAULT_API_HOST = "127.0.0.1"
DEFAULT_API_PORT = 8756
DEFAULT_DATABASE_FILENAME = "blacksite.db"

LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})

Environment = Literal["development", "test", "production"]

# Origins the desktop shell and the Vite dev server are served from.
DESKTOP_ORIGINS = (
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
)
DEV_SERVER_ORIGINS = (
    "http://127.0.0.1:1420",
    "http://localhost:1420",
)


def default_data_dir() -> Path:
    """Return the platform-appropriate directory for BLACKSITE local data."""
    override = os.environ.get("BLACKSITE_DATA_DIR")
    if override:
        return Path(override).expanduser()

    if os.name == "nt":
        base = os.environ.get("APPDATA")
        if base:
            return Path(base) / APP_NAME
        return Path.home() / "AppData" / "Roaming" / APP_NAME

    if os.sys.platform == "darwin":  # pragma: no cover - platform specific
        return Path.home() / "Library" / "Application Support" / APP_NAME

    base = os.environ.get("XDG_DATA_HOME")
    if base:
        return Path(base) / APP_NAME
    return Path.home() / ".local" / "share" / APP_NAME


class Settings(BaseSettings):
    """Runtime configuration for the local backend."""

    model_config = SettingsConfigDict(
        env_prefix="BLACKSITE_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    environment: Environment = "development"
    api_host: str = DEFAULT_API_HOST
    api_port: int = Field(default=DEFAULT_API_PORT, ge=1024, le=65535)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    log_format: Literal["text", "json"] = "text"
    database_url: str | None = None
    data_dir: Path = Field(default_factory=default_data_dir)
    cors_origins: list[str] = Field(default_factory=list)
    evidence_max_bytes: int = Field(default=50 * 1024 * 1024, ge=1024, le=1024**3)
    evidence_text_preview_bytes: int = Field(default=200_000, ge=1024, le=2 * 1024**2)

    @field_validator("api_host")
    @classmethod
    def _require_loopback_host(cls, value: str) -> str:
        normalised = value.strip().lower()
        if normalised not in LOOPBACK_HOSTS:
            raise ValueError(
                "BLACKSITE only binds to loopback interfaces "
                f"({', '.join(sorted(LOOPBACK_HOSTS))}); got {value!r}"
            )
        return normalised

    @field_validator("database_url")
    @classmethod
    def _require_sqlite_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        scheme = urlparse(value).scheme
        if scheme != "sqlite":
            raise ValueError(
                f"Only SQLite database URLs are supported, got scheme {scheme!r}"
            )
        return value

    @field_validator("data_dir")
    @classmethod
    def _expand_data_dir(cls, value: Path) -> Path:
        return Path(value).expanduser()

    @model_validator(mode="after")
    def _guard_production_cors(self) -> Settings:
        if self.environment != "production" and not self.cors_origins:
            object.__setattr__(
                self,
                "cors_origins",
                list(DESKTOP_ORIGINS) + list(DEV_SERVER_ORIGINS),
            )
        return self

    @property
    def database_path(self) -> Path:
        """Filesystem location of the SQLite database file."""
        if self.database_url:
            return Path(self.database_url.split("sqlite:///", 1)[-1])
        return self.data_dir / DEFAULT_DATABASE_FILENAME

    @property
    def resolved_database_url(self) -> str:
        if self.database_url:
            return self.database_url
        return f"sqlite:///{self.database_path.as_posix()}"

    @property
    def evidence_dir(self) -> Path:
        """Application-controlled directory for ingested evidence files."""
        return self.data_dir / "evidence"

    @property
    def is_test(self) -> bool:
        return self.environment == "test"

    def ensure_directories(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self.evidence_dir.mkdir(parents=True, exist_ok=True)
