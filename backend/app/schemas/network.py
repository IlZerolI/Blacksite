from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class NetworkRecordRead(BaseModel):
    id: str
    dataset_id: str
    investigation_id: str
    timestamp: datetime | None = None
    src_ip: str
    dst_ip: str
    src_port: int | None = None
    dst_port: int | None = None
    protocol: str
    length: int
    info: str
    dns_query: str = ""
    http_method: str = ""
    http_host: str = ""
    http_path: str = ""
    tls_sni: str = ""
    extra: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class NetworkDatasetRead(BaseModel):
    id: str
    investigation_id: str
    filename: str
    file_size: int
    sha256: str
    link_type: int
    packet_count: int
    started_at: datetime | None = None
    ended_at: datetime | None = None
    warnings: list[str] = Field(default_factory=list)
    status: str
    created_at: datetime


class NetworkListResponse(BaseModel):
    items: list[NetworkRecordRead]
    page: int
    page_size: int
    total: int
    total_pages: int


class NetworkStatsResponse(BaseModel):
    total: int
    by_protocol: dict[str, int] = Field(default_factory=dict)
    top_sources: list[dict[str, Any]] = Field(default_factory=list)
    top_destinations: list[dict[str, Any]] = Field(default_factory=list)
    top_ports: list[dict[str, Any]] = Field(default_factory=list)
    volume: list[dict[str, Any]] = Field(default_factory=list)
    datasets: int = 0
