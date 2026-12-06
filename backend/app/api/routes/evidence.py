"""Evidence endpoints.

Files are imported through their investigation so evidence can never exist
without a parent case. Imported bytes are streamed into an application-owned
directory; the browser only ever receives them back as safe previews or as
downloads, never as executable content.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path as FilePath
from typing import Annotated, Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Path,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import ValidationError

from app.api.deps import SessionDep, SettingsDep
from app.core.errors import ApiError, BadRequestError, NotFoundError
from app.db.models.enums import (
    EVIDENCE_SORTABLE_FIELDS,
    EvidenceStatus,
    EvidenceType,
    IntegrityStatus,
)
from app.schemas.evidence import (
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    EvidenceImportMeta,
    EvidenceListResponse,
    EvidenceRead,
    EvidenceStatsResponse,
    EvidenceVerificationResponse,
)
from app.services import evidence as service
from app.services.evidence_storage import EvidenceStorage, sanitise_filename

router = APIRouter(prefix="/evidence", tags=["evidence"])
scoped_router = APIRouter(
    prefix="/investigations/{investigation_id}/evidence", tags=["evidence"]
)

InvestigationId = Annotated[
    str, Path(min_length=1, max_length=64, description="Investigation id")
]
EvidenceId = Annotated[str, Path(min_length=1, max_length=64, description="Evidence id")]

FILE_TOO_LARGE_NOTE = "The file exceeds the configured evidence size limit."


def get_evidence_storage(settings: SettingsDep) -> EvidenceStorage:
    return EvidenceStorage(
        settings.evidence_dir,
        max_bytes=settings.evidence_max_bytes,
        preview_bytes=settings.evidence_text_preview_bytes,
    )


StorageDep = Annotated[EvidenceStorage, Depends(get_evidence_storage)]


@dataclass(slots=True)
class EvidenceQuery:
    investigation_id: str | None = None
    search: str | None = None
    evidence_type: EvidenceType | None = None
    status_filter: EvidenceStatus | None = None
    integrity: IntegrityStatus | None = None
    tags: list[str] | None = None
    imported_from: datetime | None = None
    imported_to: datetime | None = None
    sort: str = "imported_at"
    order: Literal["asc", "desc"] = "desc"
    page: int = 1
    page_size: int = DEFAULT_PAGE_SIZE


def evidence_query_params(
    investigation_filter: Annotated[
        str | None, Query(alias="investigation_id", max_length=64)
    ] = None,
    search: Annotated[str | None, Query(max_length=200)] = None,
    evidence_type: Annotated[EvidenceType | None, Query()] = None,
    status_filter: Annotated[EvidenceStatus | None, Query(alias="status")] = None,
    integrity: Annotated[IntegrityStatus | None, Query()] = None,
    tag: Annotated[list[str] | None, Query(max_length=20)] = None,
    imported_from: Annotated[datetime | None, Query()] = None,
    imported_to: Annotated[datetime | None, Query()] = None,
    sort: Annotated[
        Literal["imported_at", "created_at", "title", "file_size"], Query()
    ] = "imported_at",
    order: Annotated[Literal["asc", "desc"], Query()] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
) -> EvidenceQuery:
    assert sort in EVIDENCE_SORTABLE_FIELDS
    return EvidenceQuery(
        investigation_id=investigation_filter,
        search=search,
        evidence_type=evidence_type,
        status_filter=status_filter,
        integrity=integrity,
        tags=tag,
        imported_from=imported_from,
        imported_to=imported_to,
        sort=sort,
        order=order,
        page=page,
        page_size=page_size,
    )


EvidenceQueryDep = Annotated[EvidenceQuery, Depends(evidence_query_params)]


def _list(
    session, params: EvidenceQuery, investigation_id: str | None
) -> EvidenceListResponse:  # type: ignore[no-untyped-def]
    items, total = service.list_evidence(
        session,
        investigation_id=investigation_id,
        search=params.search,
        evidence_type=params.evidence_type,
        status=params.status_filter,
        integrity=params.integrity,
        tags=params.tags,
        imported_from=params.imported_from,
        imported_to=params.imported_to,
        sort=params.sort,
        order=params.order,
        page=params.page,
        page_size=params.page_size,
    )
    return EvidenceListResponse(
        items=[EvidenceRead.from_evidence(item) for item in items],
        page=params.page,
        page_size=params.page_size,
        total=total,
        total_pages=(total + params.page_size - 1) // params.page_size,
    )


@router.get(
    "/stats",
    response_model=EvidenceStatsResponse,
    summary="Evidence counts and storage totals",
)
def evidence_stats(
    session: SessionDep,
    investigation_id: Annotated[str | None, Query(max_length=64)] = None,
) -> EvidenceStatsResponse:
    return service.evidence_stats(session, investigation_id=investigation_id)


@router.get("", response_model=EvidenceListResponse, summary="List evidence")
def list_evidence(session: SessionDep, params: EvidenceQueryDep) -> EvidenceListResponse:
    return _list(session, params, params.investigation_id)


@router.get(
    "/{evidence_id}",
    response_model=EvidenceRead,
    summary="Retrieve an evidence record",
)
def get_evidence(evidence_id: EvidenceId, session: SessionDep) -> EvidenceRead:
    return EvidenceRead.from_evidence(service.require_evidence(session, evidence_id))


@router.post(
    "/{evidence_id}/verify",
    response_model=EvidenceVerificationResponse,
    summary="Recompute the stored file hash and size",
)
def verify_evidence(
    evidence_id: EvidenceId, session: SessionDep, storage: StorageDep
) -> EvidenceVerificationResponse:
    evidence = service.require_evidence(session, evidence_id)
    return service.verify_evidence(session, storage, evidence)


def _safe_content_disposition(kind: str, filename: str) -> str:
    cleaned = filename.replace('"', "_").replace("\r", "_").replace("\n", "_")
    return f'{kind}; filename="{cleaned}"'


def _require_file(storage: EvidenceStorage, evidence) -> FilePath:  # type: ignore[no-untyped-def]
    stored = evidence.stored_filename
    path = storage.path_for(stored)
    if not path.is_file():
        raise NotFoundError(
            "The evidence file is missing from local storage.",
            code="evidence_file_missing",
        )
    return path


@router.get(
    "/{evidence_id}/content",
    summary="Safe inline preview of supported text and image evidence",
)
def preview_evidence(
    evidence_id: EvidenceId,
    session: SessionDep,
    storage: StorageDep,
) -> Response:
    evidence = service.require_evidence(session, evidence_id)
    headers = {
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
    }

    if evidence.evidence_type in (EvidenceType.TEXT, EvidenceType.LOG):
        try:
            text = storage.read_text(evidence.stored_filename)
        except BadRequestError as exc:
            raise NotFoundError(exc.message, code="evidence_file_missing") from exc
        return PlainTextResponse(
            text,
            headers={
                **headers,
                "Content-Disposition": _safe_content_disposition(
                    "inline", evidence.original_filename
                ),
            },
        )

    if evidence.mime_type in {
        "image/png",
        "image/jpeg",
        "image/gif",
        "image/webp",
    }:
        path = _require_file(storage, evidence)
        return FileResponse(
            path,
            media_type=evidence.mime_type,
            headers={
                **headers,
                "Content-Disposition": _safe_content_disposition(
                    "inline", evidence.original_filename
                ),
            },
        )

    raise ApiError(
        "This evidence type cannot be previewed safely. Download the original file instead.",
        code="preview_unsupported",
        status_code=415,
    )


@router.get(
    "/{evidence_id}/download",
    summary="Download the stored original file",
)
def download_evidence(
    evidence_id: EvidenceId,
    session: SessionDep,
    storage: StorageDep,
) -> FileResponse:
    evidence = service.require_evidence(session, evidence_id)
    path = _require_file(storage, evidence)
    return FileResponse(
        path,
        media_type="application/octet-stream",
        filename=evidence.original_filename,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.delete(
    "/{evidence_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Permanently delete an evidence record and its stored file",
)
def delete_evidence(
    evidence_id: EvidenceId, session: SessionDep, storage: StorageDep
) -> Response:
    evidence = service.require_evidence(session, evidence_id)
    service.delete_evidence(session, storage, evidence)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _parse_enum(value: str | None, enum_type, field: str):  # type: ignore[no-untyped-def]
    if value is None or not value.strip():
        return None
    try:
        return enum_type(value.strip().lower())
    except ValueError as exc:
        allowed = ", ".join(member.value for member in enum_type)
        raise BadRequestError(
            f"Unknown {field}. Allowed values: {allowed}.", code="validation_error"
        ) from exc


def _parse_tags(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [part.strip() for part in raw.split(",") if part.strip()]


def _parse_metadata(raw: str | None) -> dict:
    if not raw or not raw.strip():
        return {}
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise BadRequestError(
            "Evidence metadata must be valid JSON.", code="validation_error"
        ) from exc
    if not isinstance(parsed, dict):
        raise BadRequestError(
            "Evidence metadata must be a JSON object.", code="validation_error"
        )
    return parsed


@scoped_router.get(
    "",
    response_model=EvidenceListResponse,
    summary="List evidence for one investigation",
)
def list_investigation_evidence(
    investigation_id: InvestigationId,
    session: SessionDep,
    params: EvidenceQueryDep,
) -> EvidenceListResponse:
    service.require_investigation(session, investigation_id)
    return _list(session, params, investigation_id)


@scoped_router.post(
    "",
    response_model=EvidenceRead,
    status_code=status.HTTP_201_CREATED,
    summary="Import a file as evidence in an investigation",
)
async def import_investigation_evidence(
    investigation_id: InvestigationId,
    session: SessionDep,
    storage: StorageDep,
    file: Annotated[UploadFile, File(description="Evidence file to ingest")],
    title: Annotated[str | None, Form(max_length=200)] = None,
    description: Annotated[str | None, Form(max_length=5000)] = None,
    evidence_type: Annotated[str | None, Form()] = None,
    status_value: Annotated[str | None, Form(alias="status")] = None,
    source: Annotated[str | None, Form(max_length=300)] = None,
    notes: Annotated[str | None, Form(max_length=5000)] = None,
    tags: Annotated[str | None, Form()] = None,
    metadata: Annotated[str | None, Form()] = None,
) -> EvidenceRead:
    investigation = service.require_investigation(session, investigation_id)
    default_title = sanitise_filename(file.filename) or "Evidence"

    effective_status = status_value or EvidenceStatus.COLLECTED.value

    try:
        meta = EvidenceImportMeta(
            title=(title or default_title).strip() or default_title,
            description=description or "",
            evidence_type=_parse_enum(evidence_type, EvidenceType, "evidence type"),
            status=_parse_enum(effective_status, EvidenceStatus, "evidence status")
            or EvidenceStatus.COLLECTED,
            source=source or "",
            notes=notes or "",
            tags=_parse_tags(tags),
            metadata=_parse_metadata(metadata),
        )
    except ValidationError as exc:
        raise BadRequestError(
            "Evidence metadata failed validation.",
            code="validation_error",
            details=[
                {
                    "location": list(error.get("loc", [])),
                    "message": error.get("msg", ""),
                    "type": error.get("type", ""),
                }
                for error in exc.errors()
            ],
        ) from exc

    evidence = await service.ingest_evidence_async(
        session, storage, investigation, file, meta
    )
    return EvidenceRead.from_evidence(evidence)
