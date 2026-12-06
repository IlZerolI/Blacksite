from __future__ import annotations

from pydantic import BaseModel, Field


class ReportResponse(BaseModel):
    title: str
    investigation_id: str | None = None
    markdown: str
    counts: dict[str, int] = Field(default_factory=dict)
