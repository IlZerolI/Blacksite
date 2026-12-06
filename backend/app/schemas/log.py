from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.db.models.enums import LogSeverity


class LogRecordRead(BaseModel):
    id: str
    investigation_id: str
    import_id: str
    timestamp: datetime | None = None
    severity: LogSeverity
    source: str
    host: str
    application: str
    category: str
    message: str
    original_record: str
    parsed_fields: dict[str, Any] = Field(default_factory=dict)
    converted_event_id: str | None = None
    created_at: datetime


class LogImportRead(BaseModel):
    id: str
    investigation_id: str
    filename: str
    file_size: int
    encoding: str
    detected_format: str
    sha256: str
    total_records: int
    imported_records: int
    failed_records: int
    warnings: list[str] = Field(default_factory=list)
    status: str
    started_at: datetime
    completed_at: datetime | None = None


class LogListResponse(BaseModel):
    items: list[LogRecordRead]
    page: int
    page_size: int
    total: int
    total_pages: int


class LogStatsResponse(BaseModel):
    total: int
    by_severity: dict[str, int] = Field(default_factory=dict)
    top_sources: list[dict[str, Any]] = Field(default_factory=list)
    top_hosts: list[dict[str, Any]] = Field(default_factory=list)
    top_messages: list[dict[str, Any]] = Field(default_factory=list)
    volume: list[dict[str, Any]] = Field(default_factory=list)
    parse_warnings: int = 0
    imports: int = 0


class LogConvertRequest(BaseModel):
    title: str | None = None
    description: str | None = None
    category: str | None = None
    event_type: str | None = None
    occurred_at: str | None = None
    severity: str | None = None
    confidence: str | None = None
    source_name: str | None = None
    source_reference: str | None = None
    location: str | None = None
    tags: list[str] | None = None
    metadata: dict[str, Any] | None = None
