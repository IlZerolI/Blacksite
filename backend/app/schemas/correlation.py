from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class CorrelationNode(BaseModel):
    kind: str
    id: str
    label: str
    occurred_at: datetime | None = None
    severity: str | None = None


class CorrelationLink(BaseModel):
    source_kind: str
    source_id: str
    target_kind: str
    target_id: str
    reason: str
    score: float = Field(ge=0, le=1)


class CorrelationCluster(BaseModel):
    id: str
    nodes: list[CorrelationNode]
    links: list[CorrelationLink]
    summary: str


class CorrelationResponse(BaseModel):
    investigation_id: str | None = None
    clusters: list[CorrelationCluster]
    links: list[CorrelationLink]
    total_nodes: int
    total_links: int
