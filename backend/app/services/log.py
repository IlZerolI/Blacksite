"""Log analysis operations.

Owns ingestion, normalization, filtering, statistics and conversion into
investigation events.
"""

from __future__ import annotations

import hashlib
from datetime import datetime
from typing import Any

from fastapi import UploadFile
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, NotFoundError
from app.core.logging import get_logger
from app.db.base import utc_now
from app.db.models.enums import (
    EventCategory,
    EventConfidence,
    EventSeverity,
    EventSourceType,
    LogSeverity,
)
from app.db.models.event import Event
from app.db.models.investigation import Investigation
from app.db.models.log import LogImport, LogRecord
from app.schemas.event import EventCreate
from app.schemas.log import LogImportRead, LogRecordRead, LogStatsResponse
from app.services import events as event_service
from app.services.log_parsers import (
    detect_encoding,
    detect_format,
    parse,
)

logger = get_logger(__name__)

MAX_LOG_BYTES = 25 * 1024 * 1024


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _import_to_read(item: LogImport) -> LogImportRead:
    return LogImportRead.model_validate(item)


def _record_to_read(item: LogRecord) -> LogRecordRead:
    return LogRecordRead.model_validate(item)


def ingest_log(
    session: Session,
    *,
    investigation: Investigation,
    upload: UploadFile,
) -> LogImport:
    if investigation.archived_at is not None:
        raise BadRequestError("Archived investigations are read-only.", code="investigation_archived")

    data = upload.file.read(MAX_LOG_BYTES + 1)
    if len(data) > MAX_LOG_BYTES:
        raise BadRequestError("Log file exceeds the 25 MiB limit.", code="file_too_large")
    if not data:
        raise BadRequestError("Uploaded file is empty.", code="empty_file")

    encoding = detect_encoding(data)
    try:
        content = data.decode(encoding)
    except (UnicodeDecodeError, LookupError):
        content = data.decode("utf-8", errors="replace")
        encoding = "utf-8"

    filename = upload.filename or "upload.log"
    sha256 = hashlib.sha256(data).hexdigest()
    sample = content[:4096]
    fmt = detect_format(filename, sample)

    import_batch = LogImport(
        investigation_id=investigation.id,
        filename=filename,
        file_size=len(data),
        encoding=encoding,
        detected_format=fmt,
        sha256=sha256,
        status="processing",
    )
    session.add(import_batch)
    session.commit()
    session.refresh(import_batch)

    records, warnings = parse(content, fmt)

    # Cap warnings.
    if len(warnings) > 50:
        warnings = warnings[:50] + [f"... {len(warnings) - 50} additional warnings omitted."]

    imported = 0
    failed = 0
    for rec in records:
        try:
            log_record = LogRecord(
                investigation_id=investigation.id,
                import_id=import_batch.id,
                timestamp=rec.get("timestamp"),
                severity=rec.get("severity", LogSeverity.UNKNOWN),
                source=rec.get("source", ""),
                host=rec.get("host", ""),
                application=rec.get("application", ""),
                category=rec.get("category", "general"),
                message=rec.get("message", ""),
                original_record=rec.get("original_record", ""),
                parsed_fields=rec.get("parsed_fields", {}),
            )
            session.add(log_record)
            imported += 1
        except Exception as exc:  # noqa: BLE001
            failed += 1
            logger.warning("failed to store log record: %s", exc)

    import_batch.total_records = len(records)
    import_batch.imported_records = imported
    import_batch.failed_records = failed
    import_batch.warnings = warnings
    import_batch.status = "completed"
    import_batch.completed_at = utc_now()
    session.commit()
    session.refresh(import_batch)
    logger.info(
        "log import id=%s investigation=%s format=%s records=%s",
        import_batch.id,
        investigation.id,
        fmt,
        imported,
    )
    return import_batch


def _base_query(
    *,
    investigation_id: str | None = None,
    search: str | None = None,
    severity: LogSeverity | None = None,
    source: str | None = None,
    host: str | None = None,
    application: str | None = None,
    category: str | None = None,
    import_id: str | None = None,
    timestamp_from: datetime | None = None,
    timestamp_to: datetime | None = None,
) -> Select[tuple[LogRecord]]:
    statement = select(LogRecord)
    if investigation_id:
        statement = statement.where(LogRecord.investigation_id == investigation_id)
    if severity is not None:
        statement = statement.where(LogRecord.severity == severity)
    if source:
        statement = statement.where(LogRecord.source.ilike(f"%{_escape_like(source)}%", escape="\\"))
    if host:
        statement = statement.where(LogRecord.host.ilike(f"%{_escape_like(host)}%", escape="\\"))
    if application:
        statement = statement.where(LogRecord.application.ilike(f"%{_escape_like(application)}%", escape="\\"))
    if category:
        statement = statement.where(LogRecord.category == category)
    if import_id:
        statement = statement.where(LogRecord.import_id == import_id)
    if timestamp_from is not None:
        statement = statement.where(LogRecord.timestamp >= timestamp_from)
    if timestamp_to is not None:
        statement = statement.where(LogRecord.timestamp <= timestamp_to)
    if search:
        term = _escape_like(search.strip())
        if term:
            pattern = f"%{term}%"
            statement = statement.where(
                LogRecord.message.ilike(pattern, escape="\\")
                | LogRecord.original_record.ilike(pattern, escape="\\")
                | LogRecord.source.ilike(pattern, escape="\\")
                | LogRecord.host.ilike(pattern, escape="\\")
            )
    return statement


SORT_EXPRESSIONS = {
    "timestamp": LogRecord.timestamp,
    "created_at": LogRecord.created_at,
    "severity": LogRecord.severity,
    "source": LogRecord.source,
    "host": LogRecord.host,
}


def list_logs(
    session: Session,
    *,
    investigation_id: str | None = None,
    search: str | None = None,
    severity: LogSeverity | None = None,
    source: str | None = None,
    host: str | None = None,
    application: str | None = None,
    category: str | None = None,
    import_id: str | None = None,
    timestamp_from: datetime | None = None,
    timestamp_to: datetime | None = None,
    sort: str = "timestamp",
    order: str = "desc",
    page: int = 1,
    page_size: int = 25,
) -> tuple[list[LogRecord], int]:
    statement = _base_query(
        investigation_id=investigation_id,
        search=search,
        severity=severity,
        source=source,
        host=host,
        application=application,
        category=category,
        import_id=import_id,
        timestamp_from=timestamp_from,
        timestamp_to=timestamp_to,
    )
    total = session.scalar(select(func.count()).select_from(statement.subquery())) or 0

    column = SORT_EXPRESSIONS.get(sort, LogRecord.timestamp)
    # Null timestamps sort last in both directions for readability.
    ordered = column.asc() if order == "asc" else column.desc()
    statement = statement.order_by(ordered, LogRecord.created_at.desc(), LogRecord.id.asc())
    statement = statement.offset((page - 1) * page_size).limit(page_size)
    items = list(session.scalars(statement).all())
    return items, total


def log_stats(session: Session, *, investigation_id: str | None = None) -> LogStatsResponse:
    base = select(LogRecord)
    if investigation_id:
        base = base.where(LogRecord.investigation_id == investigation_id)

    total = session.scalar(select(func.count()).select_from(base.subquery())) or 0

    # severity counts
    sev_stmt = select(LogRecord.severity, func.count()).group_by(LogRecord.severity)
    if investigation_id:
        sev_stmt = sev_stmt.where(LogRecord.investigation_id == investigation_id)
    by_severity: dict[str, int] = {}
    for sev, count in session.execute(sev_stmt).all():
        key = sev.value if hasattr(sev, "value") else str(sev)
        by_severity[key] = int(count)

    def top(field, limit=8):
        stmt = select(field, func.count()).group_by(field).order_by(func.count().desc()).limit(limit)
        if investigation_id:
            stmt = stmt.where(LogRecord.investigation_id == investigation_id)
        return [{"value": (r[0] or "(none)"), "count": int(r[1])} for r in session.execute(stmt).all()]

    top_sources = top(LogRecord.source)
    top_hosts = top(LogRecord.host)

    # Top messages: normalize by lowercasing and truncating.
    msg_stmt = select(LogRecord.message, func.count()).group_by(LogRecord.message).order_by(func.count().desc()).limit(8)
    if investigation_id:
        msg_stmt = msg_stmt.where(LogRecord.investigation_id == investigation_id)
    top_messages = [{"value": r[0][:120], "count": int(r[1])} for r in session.execute(msg_stmt).all()]

    # Volume over time by day.
    vol_stmt = select(func.date(LogRecord.timestamp), func.count()).where(LogRecord.timestamp.is_not(None)).group_by(func.date(LogRecord.timestamp)).order_by(func.date(LogRecord.timestamp))
    if investigation_id:
        vol_stmt = vol_stmt.where(LogRecord.investigation_id == investigation_id)
    volume = [{"date": str(r[0]), "count": int(r[1])} for r in session.execute(vol_stmt).all()]

    imports = session.scalar(
        select(func.count()).select_from(LogImport).where(
            LogImport.investigation_id == investigation_id
        ) if investigation_id else select(func.count()).select_from(LogImport)
    ) or 0

    warnings_count = session.scalar(
        select(func.coalesce(func.sum(LogImport.failed_records), 0))
    ) or 0

    return LogStatsResponse(
        total=int(total),
        by_severity=by_severity,
        top_sources=top_sources,
        top_hosts=top_hosts,
        top_messages=top_messages,
        volume=volume,
        parse_warnings=int(warnings_count),
        imports=int(imports),
    )


def convert_to_event(
    session: Session,
    *,
    log_record: LogRecord,
    overrides: dict[str, Any] | None = None,
) -> Event:
    if log_record.converted_event_id:
        existing = session.get(Event, log_record.converted_event_id)
        if existing is not None:
            return existing

    overrides = overrides or {}
    investigation = session.get(Investigation, log_record.investigation_id)
    if investigation is None:
        raise NotFoundError("Investigation not found.", code="investigation_not_found")
    if investigation.archived_at is not None:
        raise BadRequestError("Archived investigations are read-only.", code="investigation_archived")

    from app.services.log_parsers import normalize_severity_for_event

    occurred_at = overrides.get("occurred_at") or (
        log_record.timestamp.isoformat() if log_record.timestamp else None
    )
    if not occurred_at:
        occurred_at = utc_now().isoformat()

    severity = overrides.get("severity") or normalize_severity_for_event(log_record.severity)
    try:
        severity_enum = EventSeverity(severity)
    except ValueError:
        severity_enum = EventSeverity.INFORMATIONAL

    confidence_raw = overrides.get("confidence") or "unverified"
    try:
        confidence_enum = EventConfidence(confidence_raw)
    except ValueError:
        confidence_enum = EventConfidence.UNVERIFIED

    category = overrides.get("category") or log_record.category or "general"
    try:
        category_enum = EventCategory(category)
    except ValueError:
        category_enum = EventCategory.GENERAL

    event_type = overrides.get("event_type") or "log_import"
    title = overrides.get("title") or (log_record.message[:200] if log_record.message else f"Log record {log_record.id[:8]}")
    description = overrides.get("description") or log_record.message
    source_name = overrides.get("source_name") or log_record.source or log_record.import_batch.filename
    source_reference = overrides.get("source_reference") or f"log:{log_record.id}"
    tags = overrides.get("tags")
    if tags is None:
        tags = []
    metadata = overrides.get("metadata")
    if metadata is None:
        metadata = {"log_record_id": log_record.id, "import_id": log_record.import_id}

    payload = EventCreate(
        title=title,
        description=description,
        category=category_enum,
        event_type=event_type,
        occurred_at=occurred_at,
        severity=severity_enum,
        confidence=confidence_enum,
        source_type=EventSourceType.IMPORTED,
        source_name=source_name,
        source_reference=source_reference,
        location=overrides.get("location", ""),
        tags=tags,
        metadata=metadata,
    )

    event = event_service.create_event(session, investigation=investigation, payload=payload)
    log_record.converted_event_id = event.id
    session.commit()
    session.refresh(log_record)
    return event
