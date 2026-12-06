"""Investigation management endpoints."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Path, Query, Response, status

from app.api.deps import SessionDep, SettingsDep
from app.core.errors import NotFoundError
from app.db.models.enums import SORTABLE_FIELDS, InvestigationPriority, InvestigationStatus
from app.schemas.investigation import (
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    InvestigationCreate,
    InvestigationListResponse,
    InvestigationRead,
    InvestigationStatsResponse,
    InvestigationUpdate,
)
from app.services import evidence as evidence_service
from app.services import investigations as service
from app.services.evidence_storage import EvidenceStorage

router = APIRouter(prefix="/investigations", tags=["investigations"])

InvestigationId = Annotated[str, Path(min_length=1, max_length=64, description="Investigation id")]


def _require(session, investigation_id: str):  # type: ignore[no-untyped-def]
    investigation = service.get_investigation(session, investigation_id)
    if investigation is None:
        raise NotFoundError(
            f"Investigation '{investigation_id}' was not found.",
            code="investigation_not_found",
        )
    return investigation


@router.get(
    "/stats",
    response_model=InvestigationStatsResponse,
    summary="Investigation counts for the workspace overview",
)
def investigation_stats(session: SessionDep) -> InvestigationStatsResponse:
    return service.investigation_stats(session)


@router.get(
    "",
    response_model=InvestigationListResponse,
    summary="List investigations",
)
def list_investigations(
    session: SessionDep,
    search: Annotated[str | None, Query(max_length=200)] = None,
    status_filter: Annotated[
        InvestigationStatus | None, Query(alias="status", description="Filter by status")
    ] = None,
    priority: Annotated[InvestigationPriority | None, Query()] = None,
    include_archived: Annotated[bool, Query()] = False,
    sort: Annotated[Literal["created_at", "updated_at", "priority", "title"], Query()] = (
        "updated_at"
    ),
    order: Annotated[Literal["asc", "desc"], Query()] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
) -> InvestigationListResponse:
    assert sort in SORTABLE_FIELDS
    items, total = service.list_investigations(
        session,
        search=search,
        status=status_filter,
        priority=priority,
        include_archived=include_archived,
        sort=sort,
        order=order,
        page=page,
        page_size=page_size,
    )
    total_pages = (total + page_size - 1) // page_size
    return InvestigationListResponse(
        items=[InvestigationRead.model_validate(item) for item in items],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=total_pages,
    )


@router.post(
    "",
    response_model=InvestigationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create an investigation",
)
def create_investigation(
    payload: InvestigationCreate, session: SessionDep
) -> InvestigationRead:
    investigation = service.create_investigation(session, payload)
    return InvestigationRead.model_validate(investigation)


@router.get(
    "/{investigation_id}",
    response_model=InvestigationRead,
    summary="Retrieve an investigation",
)
def get_investigation(investigation_id: InvestigationId, session: SessionDep) -> InvestigationRead:
    return InvestigationRead.model_validate(_require(session, investigation_id))


@router.patch(
    "/{investigation_id}",
    response_model=InvestigationRead,
    summary="Update investigation metadata",
)
def update_investigation(
    investigation_id: InvestigationId,
    payload: InvestigationUpdate,
    session: SessionDep,
) -> InvestigationRead:
    investigation = _require(session, investigation_id)
    updated = service.update_investigation(session, investigation, payload)
    return InvestigationRead.model_validate(updated)


@router.post(
    "/{investigation_id}/archive",
    response_model=InvestigationRead,
    summary="Archive an investigation",
)
def archive_investigation(
    investigation_id: InvestigationId, session: SessionDep
) -> InvestigationRead:
    investigation = _require(session, investigation_id)
    archived = service.archive_investigation(session, investigation)
    return InvestigationRead.model_validate(archived)


@router.post(
    "/{investigation_id}/restore",
    response_model=InvestigationRead,
    summary="Reopen an archived investigation",
)
def restore_investigation(
    investigation_id: InvestigationId, session: SessionDep
) -> InvestigationRead:
    investigation = _require(session, investigation_id)
    restored = service.restore_investigation(session, investigation)
    return InvestigationRead.model_validate(restored)


@router.delete(
    "/{investigation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Permanently delete an investigation",
)
def delete_investigation(
    investigation_id: InvestigationId, session: SessionDep, settings: SettingsDep
) -> Response:
    investigation = _require(session, investigation_id)
    storage = EvidenceStorage(
        settings.evidence_dir,
        max_bytes=settings.evidence_max_bytes,
        preview_bytes=settings.evidence_text_preview_bytes,
    )
    # Remove stored files before the database rows cascade away.
    evidence_service.delete_investigation_files(session, storage, investigation.id)
    service.delete_investigation(session, investigation)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
