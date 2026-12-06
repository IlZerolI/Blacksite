"""Pydantic schemas for evidence management."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.db.models.enums import (
    EvidenceStatus,
    EvidenceType,
    IntegrityStatus,
)
from app.schemas.event import (
    DESCRIPTION_MAX,
    MAX_TAGS,
    TAG_MAX,
    InvestigationSummary,
    TagCount,
    normalise_tags,
    validate_metadata,
)
from app.services.evidence_storage import IMAGE_MIME_TYPES

TITLE_MAX = 200
SOURCE_MAX = 300
NOTES_MAX = 5000
DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100


class EvidenceImportMeta(BaseModel):
    """Validated metadata submitted with an uploaded file."""

    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, Field(min_length=1, max_length=TITLE_MAX)]
    description: Annotated[str, Field(max_length=DESCRIPTION_MAX)] = ""
    evidence_type: EvidenceType | None = None
    status: EvidenceStatus = EvidenceStatus.COLLECTED
    source: Annotated[str, Field(max_length=SOURCE_MAX)] = ""
    notes: Annotated[str, Field(max_length=NOTES_MAX)] = ""
    tags: Annotated[list[str], Field(max_length=MAX_TAGS)] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("title", "description", "source", "notes", mode="before")
    @classmethod
    def _strip_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("tags")
    @classmethod
    def _valid_tags(cls, value: list[str]) -> list[str]:
        return normalise_tags(value)

    @field_validator("metadata")
    @classmethod
    def _valid_metadata(cls, value: dict[str, Any]) -> dict[str, Any]:
        return validate_metadata(value)


class EvidenceRead(BaseModel):
    id: str
    investigation_id: str
    investigation: InvestigationSummary
    title: str
    description: str
    evidence_type: EvidenceType
    status: EvidenceStatus
    original_filename: str
    file_size: int
    mime_type: str
    detected_type: str
    sha256: str
    source: str
    notes: str
    tags: list[str]
    metadata: dict[str, Any]
    imported_at: datetime
    created_at: datetime
    updated_at: datetime
    integrity_status: IntegrityStatus
    last_verified_at: datetime | None = None
    duplicate_of_id: str | None = None
    preview_kind: Literal["text", "image"] | None = None

    @field_validator(
        "imported_at", "created_at", "updated_at", "last_verified_at"
    )
    @classmethod
    def _as_utc(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)

    @classmethod
    def from_evidence(cls, evidence) -> EvidenceRead:  # type: ignore[no-untyped-def]
        preview: Literal["text", "image"] | None = None
        if evidence.evidence_type in (EvidenceType.TEXT, EvidenceType.LOG):
            preview = "text"
        elif (
            evidence.evidence_type == EvidenceType.IMAGE
            and evidence.mime_type in IMAGE_MIME_TYPES
        ):
            preview = "image"

        return cls(
            id=evidence.id,
            investigation_id=evidence.investigation_id,
            investigation=InvestigationSummary(
                id=evidence.investigation_id,
                title=evidence.investigation.title if evidence.investigation else "",
            ),
            title=evidence.title,
            description=evidence.description,
            evidence_type=evidence.evidence_type,
            status=evidence.status,
            original_filename=evidence.original_filename,
            file_size=evidence.file_size,
            mime_type=evidence.mime_type,
            detected_type=evidence.detected_type,
            sha256=evidence.sha256,
            source=evidence.source,
            notes=evidence.notes,
            tags=evidence.tags,
            metadata=evidence.evidence_metadata or {},
            imported_at=evidence.imported_at,
            created_at=evidence.created_at,
            updated_at=evidence.updated_at,
            integrity_status=evidence.integrity_status,
            last_verified_at=evidence.last_verified_at,
            duplicate_of_id=evidence.duplicate_of_id,
            preview_kind=preview,
        )


class EvidenceListResponse(BaseModel):
    items: list[EvidenceRead]
    page: int
    page_size: int
    total: int
    total_pages: int


class EvidenceStatsResponse(BaseModel):
    total: int
    total_bytes: int
    recent_7_days: int
    duplicates: int
    by_type: dict[str, int] = Field(default_factory=dict)
    by_integrity: dict[str, int] = Field(default_factory=dict)
    top_tags: list[TagCount] = Field(default_factory=list)


class EvidenceVerificationResponse(BaseModel):
    id: str
    integrity_status: IntegrityStatus
    expected_sha256: str
    actual_sha256: str | None
    expected_size: int
    actual_size: int | None
    size_matches: bool
    hash_matches: bool
    verified_at: datetime
    limitation: str = (
        "A matching hash shows the stored bytes are unchanged since import; it "
        "does not establish where the file came from or that it is authentic."
    )


__all__ = [
    "DEFAULT_PAGE_SIZE",
    "EvidenceImportMeta",
    "EvidenceListResponse",
    "EvidenceRead",
    "EvidenceStatsResponse",
    "EvidenceVerificationResponse",
    "MAX_PAGE_SIZE",
    "TAG_MAX",
]
