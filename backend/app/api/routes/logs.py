"""Log analysis endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Path, Query, UploadFile, status

from app.api.deps import SessionDep
from app.core.errors import NotFoundError
from app.db.models.enums import LOG_SORTABLE_FIELDS, LogSeverity
from app.db.models.investigation import Investigation
from app.db.models.log import LogRecord
from app.schemas.event import EventRead
from app.schemas.log import (
    LogConvertRequest,
    LogImportRead,
    LogListResponse,
    LogRecordRead,
    LogStatsResponse,
)
from app.services import log as service

router = APIRouter(prefix="/logs", tags=["logs"])

LogId = Annotated[str, Path(min_length=1, max_length=64, description="Log record id")]


def _require_log(session, log_id: str) -> LogRecord:
    record = session.get(LogRecord, log_id)
    if record is None:
        raise NotFoundError(f"Log record '{log_id}' was not found.", code="log_not_found")
    return record


def _require_investigation(session, investigation_id: str) -> Investigation:
    investigation = session.get(Investigation, investigation_id)
    if investigation is None:
        raise NotFoundError(
            f"Investigation '{investigation_id}' was not found.", code="investigation_not_found"
        )
    return investigation


@router.post(
    "/import",
    response_model=LogImportRead,
    status_code=status.HTTP_201_CREATED,
    summary="Import a log file into an investigation",
)
async def import_log(
    session: SessionDep,
    investigation_id: Annotated[str, Form()],
    file: Annotated[UploadFile, File(...)],
) -> LogImportRead:
    investigation = _require_investigation(session, investigation_id)
    imported = service.ingest_log(session, investigation=investigation, upload=file)
    return LogImportRead.model_validate(imported)


@router.get("", response_model=LogListResponse, summary="List log records")
def list_logs(
    session: SessionDep,
    investigation_id: Annotated[str | None, Query()] = None,
    search: Annotated[str | None, Query(max_length=200)] = None,
    severity: Annotated[LogSeverity | None, Query()] = None,
    source: Annotated[str | None, Query(max_length=200)] = None,
    host: Annotated[str | None, Query(max_length=200)] = None,
    application: Annotated[str | None, Query(max_length=200)] = None,
    category: Annotated[str | None, Query(max_length=80)] = None,
    import_id: Annotated[str | None, Query()] = None,
    occurred_from: Annotated[datetime | None, Query()] = None,
    occurred_to: Annotated[datetime | None, Query()] = None,
    sort: Annotated[Literal["timestamp", "created_at", "severity", "source", "host"], Query()] = "timestamp",
    order: Annotated[Literal["asc", "desc"], Query()] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> LogListResponse:
    assert sort in LOG_SORTABLE_FIELDS
    items, total = service.list_logs(
        session,
        investigation_id=investigation_id,
        search=search,
        severity=severity,
        source=source,
        host=host,
        application=application,
        category=category,
        import_id=import_id,
        timestamp_from=occurred_from,
        timestamp_to=occurred_to,
        sort=sort,
        order=order,
        page=page,
        page_size=page_size,
    )
    total_pages = (total + page_size - 1) // page_size if total else 0
    return LogListResponse(
        items=[LogRecordRead.model_validate(item) for item in items],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=total_pages,
    )


@router.get("/stats", response_model=LogStatsResponse, summary="Log statistics")
def log_stats(
    session: SessionDep,
    investigation_id: Annotated[str | None, Query()] = None,
) -> LogStatsResponse:
    return service.log_stats(session, investigation_id=investigation_id)


@router.get("/{log_id}", response_model=LogRecordRead, summary="Retrieve one log record")
def get_log(log_id: LogId, session: SessionDep) -> LogRecordRead:
    record = _require_log(session, log_id)
    return LogRecordRead.model_validate(record)


@router.post(
    "/{log_id}/convert-to-event",
    response_model=EventRead,
    status_code=status.HTTP_201_CREATED,
    summary="Convert a log record into an investigation event",
)
def convert_to_event(
    log_id: LogId,
    payload: LogConvertRequest,
    session: SessionDep,
) -> EventRead:
    record = _require_log(session, log_id)
    overrides = payload.model_dump(exclude_none=True)
    event = service.convert_to_event(session, log_record=record, overrides=overrides)
    return EventRead.model_validate(event)
