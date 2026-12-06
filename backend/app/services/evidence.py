"""Evidence operations.

Business logic stays here: filtering, statistics, duplicate detection,
integrity transitions, transaction boundaries and file cleanup. The route layer
translates HTTP and multipart form data.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.logging import get_logger
from app.db.base import utc_now
from app.db.models.enums import (
    EvidenceStatus,
    EvidenceType,
    IntegrityStatus,
)
from app.db.models.evidence import Evidence, EvidenceTag
from app.db.models.investigation import Investigation
from app.schemas.event import TagCount
from app.schemas.evidence import (
    EvidenceImportMeta,
    EvidenceStatsResponse,
    EvidenceVerificationResponse,
)
from app.services.evidence_storage import EvidenceStorage

logger = get_logger(__name__)

RECENT_WINDOW = timedelta(days=7)

SORT_EXPRESSIONS = {
    "imported_at": Evidence.imported_at,
    "created_at": Evidence.created_at,
    "title": func.lower(Evidence.title),
    "file_size": Evidence.file_size,
}


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def require_investigation(session: Session, investigation_id: str) -> Investigation:
    investigation = session.get(Investigation, investigation_id)
    if investigation is None:
        raise NotFoundError(
            f"Investigation '{investigation_id}' was not found.",
            code="investigation_not_found",
        )
    return investigation


def require_evidence(session: Session, evidence_id: str) -> Evidence:
    evidence = session.get(Evidence, evidence_id)
    if evidence is None:
        raise NotFoundError(
            f"Evidence '{evidence_id}' was not found.", code="evidence_not_found"
        )
    return evidence


def _ensure_writable(investigation: Investigation) -> None:
    if investigation.archived_at is not None:
        raise ConflictError(
            "Archived investigations are read-only. Restore the investigation before "
            "changing its evidence.",
            code="investigation_archived",
        )


async def ingest_evidence_async(
    session: Session,
    storage: EvidenceStorage,
    investigation: Investigation,
    upload,  # type: ignore[no-untyped-def]
    meta: EvidenceImportMeta,
) -> Evidence:
    _ensure_writable(investigation)
    result = await storage.ingest(upload)

    duplicate = session.scalar(
        select(Evidence)
        .where(
            Evidence.investigation_id == investigation.id,
            Evidence.sha256 == result.sha256,
        )
        .order_by(Evidence.imported_at.asc(), Evidence.id.asc())
        .limit(1)
    )

    evidence = Evidence(
        investigation_id=investigation.id,
        title=meta.title,
        description=meta.description,
        evidence_type=meta.evidence_type or result.evidence_type,
        status=meta.status,
        original_filename=result.original_filename,
        stored_filename=result.stored_filename,
        file_size=result.file_size,
        mime_type=result.mime_type,
        detected_type=result.detected_type,
        sha256=result.sha256,
        source=meta.source,
        notes=meta.notes,
        evidence_metadata=meta.metadata,
        integrity_status=IntegrityStatus.UNVERIFIED,
        duplicate_of_id=duplicate.id if duplicate else None,
        tag_links=[EvidenceTag(tag=tag) for tag in meta.tags],
    )
    session.add(evidence)
    try:
        session.commit()
    except Exception:
        session.rollback()
        storage.delete(result.stored_filename)
        raise

    session.refresh(evidence)
    logger.info(
        "evidence ingested id=%s investigation=%s bytes=%s type=%s duplicate=%s",
        evidence.id,
        evidence.investigation_id,
        evidence.file_size,
        evidence.evidence_type.value,
        evidence.duplicate_of_id,
    )
    return evidence


def build_filtered_query(
    *,
    investigation_id: str | None = None,
    search: str | None = None,
    evidence_type: EvidenceType | None = None,
    status: EvidenceStatus | None = None,
    integrity: IntegrityStatus | None = None,
    tags: list[str] | None = None,
    imported_from: datetime | None = None,
    imported_to: datetime | None = None,
) -> Select[tuple[Evidence]]:
    statement = select(Evidence).options(
        selectinload(Evidence.investigation), selectinload(Evidence.tag_links)
    )
    if investigation_id is not None:
        statement = statement.where(Evidence.investigation_id == investigation_id)
    if evidence_type is not None:
        statement = statement.where(Evidence.evidence_type == evidence_type)
    if status is not None:
        statement = statement.where(Evidence.status == status)
    if integrity is not None:
        statement = statement.where(Evidence.integrity_status == integrity)
    if search:
        term = _escape_like(search.strip())
        if term:
            pattern = f"%{term}%"
            statement = statement.where(
                or_(
                    Evidence.title.ilike(pattern, escape="\\"),
                    Evidence.description.ilike(pattern, escape="\\"),
                    Evidence.original_filename.ilike(pattern, escape="\\"),
                    Evidence.source.ilike(pattern, escape="\\"),
                    Evidence.sha256.ilike(pattern, escape="\\"),
                )
            )
    if tags:
        wanted = sorted({tag.strip().lower() for tag in tags if tag.strip()})
        if wanted:
            statement = statement.where(
                Evidence.id.in_(
                    select(EvidenceTag.evidence_id).where(
                        EvidenceTag.tag.in_(wanted)
                    )
                )
            )
    if imported_from is not None:
        statement = statement.where(Evidence.imported_at >= _as_utc(imported_from))
    if imported_to is not None:
        statement = statement.where(Evidence.imported_at <= _as_utc(imported_to))
    if (
        imported_from is not None
        and imported_to is not None
        and _as_utc(imported_from) > _as_utc(imported_to)
    ):
        raise BadRequestError(
            "The start of the date range must not be after its end.",
            code="invalid_date_range",
        )
    return statement


def list_evidence(
    session: Session,
    *,
    investigation_id: str | None = None,
    search: str | None = None,
    evidence_type: EvidenceType | None = None,
    status: EvidenceStatus | None = None,
    integrity: IntegrityStatus | None = None,
    tags: list[str] | None = None,
    imported_from: datetime | None = None,
    imported_to: datetime | None = None,
    sort: str = "imported_at",
    order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Evidence], int]:
    statement = build_filtered_query(
        investigation_id=investigation_id,
        search=search,
        evidence_type=evidence_type,
        status=status,
        integrity=integrity,
        tags=tags,
        imported_from=imported_from,
        imported_to=imported_to,
    )
    total = session.scalar(select(func.count()).select_from(statement.subquery())) or 0
    column = SORT_EXPRESSIONS.get(sort, Evidence.imported_at)
    ordered = column.asc() if order == "asc" else column.desc()
    statement = (
        statement.order_by(ordered, Evidence.created_at.desc(), Evidence.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list(session.scalars(statement).unique().all()), total


def verify_evidence(
    session: Session, storage: EvidenceStorage, evidence: Evidence
) -> EvidenceVerificationResponse:
    result = storage.verify(
        evidence.stored_filename,
        expected_sha256=evidence.sha256,
        expected_size=evidence.file_size,
    )
    if not result.exists:
        status = IntegrityStatus.MISSING
    elif result.hash_matches and result.size_matches:
        status = IntegrityStatus.VERIFIED
    else:
        status = IntegrityStatus.MODIFIED

    evidence.integrity_status = status
    evidence.last_verified_at = utc_now()
    session.commit()
    session.refresh(evidence)
    logger.info("evidence verified id=%s status=%s", evidence.id, status.value)

    return EvidenceVerificationResponse(
        id=evidence.id,
        integrity_status=status,
        expected_sha256=evidence.sha256,
        actual_sha256=result.actual_sha256,
        expected_size=evidence.file_size,
        actual_size=result.actual_size,
        size_matches=result.size_matches,
        hash_matches=result.hash_matches,
        verified_at=evidence.last_verified_at,
    )


def delete_evidence(
    session: Session, storage: EvidenceStorage, evidence: Evidence
) -> None:
    _ensure_writable(evidence.investigation)
    evidence_id = evidence.id
    stored = evidence.stored_filename
    session.delete(evidence)
    session.commit()
    storage.delete(stored)
    logger.info("evidence deleted id=%s", evidence_id)


def delete_investigation_files(
    session: Session, storage: EvidenceStorage, investigation_id: str
) -> int:
    """Remove files belonging to an investigation before its rows cascade."""
    stored_names = list(
        session.scalars(
            select(Evidence.stored_filename).where(
                Evidence.investigation_id == investigation_id
            )
        ).all()
    )
    for name in stored_names:
        storage.delete(name)
    return len(stored_names)


def evidence_stats(
    session: Session, *, investigation_id: str | None = None
) -> EvidenceStatsResponse:
    if investigation_id is not None:
        require_investigation(session, investigation_id)

    def scoped(statement):  # type: ignore[no-untyped-def]
        if investigation_id is not None:
            return statement.where(Evidence.investigation_id == investigation_id)
        return statement

    total = session.scalar(scoped(select(func.count()).select_from(Evidence))) or 0
    total_bytes = session.scalar(scoped(select(func.coalesce(func.sum(Evidence.file_size), 0)))) or 0
    recent_cutoff = utc_now() - RECENT_WINDOW
    recent = (
        session.scalar(
            scoped(
                select(func.count())
                .select_from(Evidence)
                .where(Evidence.imported_at >= recent_cutoff)
            )
        )
        or 0
    )
    duplicates = (
        session.scalar(
            scoped(
                select(func.count())
                .select_from(Evidence)
                .where(Evidence.duplicate_of_id.is_not(None))
            )
        )
        or 0
    )

    type_rows = session.execute(
        scoped(select(Evidence.evidence_type, func.count()).select_from(Evidence)).group_by(
            Evidence.evidence_type
        )
    ).all()
    integrity_rows = session.execute(
        scoped(
            select(Evidence.integrity_status, func.count()).select_from(Evidence)
        ).group_by(Evidence.integrity_status)
    ).all()

    by_type = {value.value: 0 for value in EvidenceType}
    for evidence_type, count in type_rows:
        key = (
            evidence_type.value
            if isinstance(evidence_type, EvidenceType)
            else str(evidence_type)
        )
        by_type[key] = by_type.get(key, 0) + int(count)

    by_integrity = {value.value: 0 for value in IntegrityStatus}
    for integrity, count in integrity_rows:
        key = (
            integrity.value if isinstance(integrity, IntegrityStatus) else str(integrity)
        )
        by_integrity[key] = by_integrity.get(key, 0) + int(count)

    tag_rows = session.execute(
        scoped(
            select(EvidenceTag.tag, func.count())
            .select_from(EvidenceTag)
            .join(Evidence, Evidence.id == EvidenceTag.evidence_id)
        )
        .group_by(EvidenceTag.tag)
        .order_by(func.count().desc(), EvidenceTag.tag.asc())
        .limit(8)
    ).all()

    return EvidenceStatsResponse(
        total=int(total),
        total_bytes=int(total_bytes),
        recent_7_days=int(recent),
        duplicates=int(duplicates),
        by_type=by_type,
        by_integrity=by_integrity,
        top_tags=[TagCount(tag=tag, count=int(count)) for tag, count in tag_rows],
    )


__all__ = [
    "build_filtered_query",
    "delete_evidence",
    "delete_investigation_files",
    "evidence_stats",
    "ingest_evidence_async",
    "list_evidence",
    "require_evidence",
    "require_investigation",
    "verify_evidence",
]
