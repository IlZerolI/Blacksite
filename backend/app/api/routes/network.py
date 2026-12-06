"""Passive network analysis endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, File, Form, Path, Query, UploadFile, status

from app.api.deps import SessionDep
from app.core.errors import NotFoundError
from app.db.models.investigation import Investigation
from app.db.models.network import NetworkDataset, NetworkRecord
from app.schemas.event import EventRead
from app.schemas.network import (
    NetworkDatasetRead,
    NetworkListResponse,
    NetworkRecordRead,
    NetworkStatsResponse,
)
from app.services import network as service

router = APIRouter(prefix="/network", tags=["network"])

NetworkId = Annotated[str, Path(min_length=1, max_length=64)]


def _require_dataset(session, dataset_id: str) -> NetworkDataset:
    dataset = session.get(NetworkDataset, dataset_id)
    if dataset is None:
        raise NotFoundError(f"Network dataset '{dataset_id}' was not found.", code="network_dataset_not_found")
    return dataset


def _require_record(session, record_id: str) -> NetworkRecord:
    record = session.get(NetworkRecord, record_id)
    if record is None:
        raise NotFoundError(f"Network record '{record_id}' was not found.", code="network_record_not_found")
    return record


@router.post(
    "/import",
    response_model=NetworkDatasetRead,
    status_code=status.HTTP_201_CREATED,
    summary="Import a PCAP/PCAPNG dataset into an investigation",
)
async def import_capture(
    session: SessionDep,
    investigation_id: Annotated[str, Form()],
    file: Annotated[UploadFile, File(...)],
) -> NetworkDatasetRead:
    investigation = session.get(Investigation, investigation_id)
    if investigation is None:
        raise NotFoundError(f"Investigation '{investigation_id}' was not found.", code="investigation_not_found")
    dataset = service.ingest_dataset(session, investigation=investigation, upload=file)
    return NetworkDatasetRead.model_validate(dataset)


@router.get("/datasets", response_model=list[NetworkDatasetRead], summary="List network datasets")
def list_datasets(
    session: SessionDep,
    investigation_id: Annotated[str | None, Query()] = None,
) -> list[NetworkDatasetRead]:
    from sqlalchemy import select
    stmt = select(NetworkDataset)
    if investigation_id:
        stmt = stmt.where(NetworkDataset.investigation_id == investigation_id)
    stmt = stmt.order_by(NetworkDataset.created_at.desc())
    return [NetworkDatasetRead.model_validate(d) for d in session.scalars(stmt).all()]


@router.get("", response_model=NetworkListResponse, summary="List network records")
def list_records(
    session: SessionDep,
    dataset_id: Annotated[str | None, Query()] = None,
    investigation_id: Annotated[str | None, Query()] = None,
    protocol: Annotated[str | None, Query()] = None,
    src_ip: Annotated[str | None, Query()] = None,
    dst_ip: Annotated[str | None, Query()] = None,
    port: Annotated[int | None, Query()] = None,
    search: Annotated[str | None, Query(max_length=200)] = None,
    occurred_from: Annotated[datetime | None, Query()] = None,
    occurred_to: Annotated[datetime | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> NetworkListResponse:
    items, total = service.list_records(
        session,
        dataset_id=dataset_id,
        investigation_id=investigation_id,
        protocol=protocol,
        src_ip=src_ip,
        dst_ip=dst_ip,
        port=port,
        search=search,
        timestamp_from=occurred_from,
        timestamp_to=occurred_to,
        page=page,
        page_size=page_size,
    )
    total_pages = (total + page_size - 1) // page_size if total else 0
    return NetworkListResponse(
        items=[NetworkRecordRead.model_validate(item) for item in items],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=total_pages,
    )


@router.get("/stats", response_model=NetworkStatsResponse, summary="Network statistics")
def network_stats(
    session: SessionDep,
    dataset_id: Annotated[str | None, Query()] = None,
    investigation_id: Annotated[str | None, Query()] = None,
) -> NetworkStatsResponse:
    return service.network_stats(session, dataset_id=dataset_id, investigation_id=investigation_id)


@router.get("/{record_id}", response_model=NetworkRecordRead, summary="Retrieve one network record")
def get_record(record_id: NetworkId, session: SessionDep) -> NetworkRecordRead:
    record = _require_record(session, record_id)
    return NetworkRecordRead.model_validate(record)


@router.post(
    "/{record_id}/convert-to-event",
    response_model=EventRead,
    status_code=status.HTTP_201_CREATED,
    summary="Convert a network record into an investigation event",
)
def convert_to_event(record_id: NetworkId, session: SessionDep) -> EventRead:
    record = _require_record(session, record_id)
    event = service.convert_to_event(session, record=record)
    return EventRead.model_validate(event)
