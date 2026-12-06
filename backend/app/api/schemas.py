"""Pydantic response models for the system/health API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str
    version: str
    environment: str
    api_version: str
    started_at: str
    uptime_seconds: float


class DatabaseHealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    database: DatabaseInfo


class DatabaseInfo(BaseModel):
    connected: bool
    engine: Literal["sqlite"] = "sqlite"
    location: str
    schema_version: str | None = None
    tables: list[str] = Field(default_factory=list)
    size_bytes: int = 0
    latency_ms: float = 0.0
    error: str | None = None


class RuntimeInfo(BaseModel):
    python_version: str
    platform: str
    started_at: str
    uptime_seconds: float
    desktop_shell: str


class ConfigurationInfo(BaseModel):
    host: str
    port: int
    log_level: str
    log_format: str
    data_dir: str
    cors_origins: list[str] = Field(default_factory=list)


class SystemInfoResponse(BaseModel):
    name: str
    version: str
    environment: str
    api_version: str
    runtime: RuntimeInfo
    configuration: ConfigurationInfo
    database: DatabaseInfo
