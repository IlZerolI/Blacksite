"""Passive network analysis operations."""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime
from typing import Any

from fastapi import UploadFile
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, NotFoundError
from app.core.logging import get_logger
from app.db.base import utc_now
from app.db.models.enums import EventCategory, EventConfidence, EventSeverity, EventSourceType
from app.db.models.event import Event
from app.db.models.investigation import Investigation
from app.db.models.network import NetworkDataset, NetworkRecord
from app.schemas.event import EventCreate
from app.schemas.network import (
    NetworkStatsResponse,
)
from app.services import events as event_service
from app.services.pcap_parser import parse_capture

logger = get_logger(__name__)

MAX_BYTES = 100 * 1024 * 1024


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def ingest_dataset(
    session: Session,
    *,
    investigation: Investigation,
    upload: UploadFile,
) -> NetworkDataset:
    if investigation.archived_at is not None:
        raise BadRequestError("Archived investigations are read-only.", code="investigation_archived")

    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise BadRequestError("Capture file exceeds the 100 MiB limit.", code="file_too_large")
    if not data:
        raise BadRequestError("Uploaded file is empty.", code="empty_file")

    filename = upload.filename or "capture.pcap"
    sha256 = hashlib.sha256(data).hexdigest()

    linktype, records, warnings, ts_first, ts_last = parse_capture(data, filename)

    dataset = NetworkDataset(
        investigation_id=investigation.id,
        filename=filename,
        file_size=len(data),
        sha256=sha256,
        link_type=linktype,
        packet_count=len(records),
        started_at=datetime.fromtimestamp(ts_first, tz=UTC) if ts_first else None,
        ended_at=datetime.fromtimestamp(ts_last, tz=UTC) if ts_last else None,
        warnings=warnings,
        status="completed",
    )
    session.add(dataset)
    session.commit()
    session.refresh(dataset)

    for rec in records:
        nr = NetworkRecord(
            dataset_id=dataset.id,
            investigation_id=investigation.id,
            timestamp=rec.get("timestamp"),
            src_ip=rec.get("src_ip", ""),
            dst_ip=rec.get("dst_ip", ""),
            src_port=rec.get("src_port"),
            dst_port=rec.get("dst_port"),
            protocol=rec.get("protocol", "unknown"),
            length=rec.get("length", 0),
            info=rec.get("info", ""),
            dns_query=rec.get("dns_query", ""),
            http_method=rec.get("http_method", ""),
            http_host=rec.get("http_host", ""),
            http_path=rec.get("http_path", ""),
            tls_sni=rec.get("tls_sni", ""),
            extra=rec.get("extra", {}),
        )
        session.add(nr)
    session.commit()
    session.refresh(dataset)
    logger.info("network import id=%s packets=%s", dataset.id, len(records))
    return dataset


def _base_query(
    *,
    dataset_id: str | None = None,
    investigation_id: str | None = None,
    protocol: str | None = None,
    src_ip: str | None = None,
    dst_ip: str | None = None,
    port: int | None = None,
    search: str | None = None,
    timestamp_from: datetime | None = None,
    timestamp_to: datetime | None = None,
) -> Select[tuple[NetworkRecord]]:
    statement = select(NetworkRecord)
    if dataset_id:
        statement = statement.where(NetworkRecord.dataset_id == dataset_id)
    if investigation_id:
        statement = statement.where(NetworkRecord.investigation_id == investigation_id)
    if protocol:
        statement = statement.where(NetworkRecord.protocol == protocol)
    if src_ip:
        statement = statement.where(NetworkRecord.src_ip == src_ip)
    if dst_ip:
        statement = statement.where(NetworkRecord.dst_ip == dst_ip)
    if port is not None:
        statement = statement.where(
            (NetworkRecord.src_port == port) | (NetworkRecord.dst_port == port)
        )
    if timestamp_from is not None:
        statement = statement.where(NetworkRecord.timestamp >= timestamp_from)
    if timestamp_to is not None:
        statement = statement.where(NetworkRecord.timestamp <= timestamp_to)
    if search:
        term = _escape_like(search.strip())
        if term:
            pattern = f"%{term}%"
            statement = statement.where(
                NetworkRecord.info.ilike(pattern, escape="\\")
                | NetworkRecord.dns_query.ilike(pattern, escape="\\")
                | NetworkRecord.http_host.ilike(pattern, escape="\\")
                | NetworkRecord.tls_sni.ilike(pattern, escape="\\")
                | NetworkRecord.src_ip.ilike(pattern, escape="\\")
                | NetworkRecord.dst_ip.ilike(pattern, escape="\\")
            )
    return statement


def list_records(
    session: Session,
    *,
    dataset_id: str | None = None,
    investigation_id: str | None = None,
    protocol: str | None = None,
    src_ip: str | None = None,
    dst_ip: str | None = None,
    port: int | None = None,
    search: str | None = None,
    timestamp_from: datetime | None = None,
    timestamp_to: datetime | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[NetworkRecord], int]:
    statement = _base_query(
        dataset_id=dataset_id,
        investigation_id=investigation_id,
        protocol=protocol,
        src_ip=src_ip,
        dst_ip=dst_ip,
        port=port,
        search=search,
        timestamp_from=timestamp_from,
        timestamp_to=timestamp_to,
    )
    total = session.scalar(select(func.count()).select_from(statement.subquery())) or 0
    statement = statement.order_by(NetworkRecord.timestamp.asc(), NetworkRecord.id.asc())
    statement = statement.offset((page - 1) * page_size).limit(page_size)
    return list(session.scalars(statement).all()), int(total)


def network_stats(session: Session, *, dataset_id: str | None = None, investigation_id: str | None = None) -> NetworkStatsResponse:
    from app.schemas.network import NetworkStatsResponse

    base = select(NetworkRecord)
    if dataset_id:
        base = base.where(NetworkRecord.dataset_id == dataset_id)
    if investigation_id:
        base = base.where(NetworkRecord.investigation_id == investigation_id)

    total = session.scalar(select(func.count()).select_from(base.subquery())) or 0

    # protocol distribution
    proto_stmt = select(NetworkRecord.protocol, func.count()).group_by(NetworkRecord.protocol)
    if dataset_id:
        proto_stmt = proto_stmt.where(NetworkRecord.dataset_id == dataset_id)
    if investigation_id:
        proto_stmt = proto_stmt.where(NetworkRecord.investigation_id == investigation_id)
    by_protocol = {r[0]: int(r[1]) for r in session.execute(proto_stmt).all()}

    # top endpoints
    def top(col, limit=10):
        stmt = select(col, func.count()).group_by(col).order_by(func.count().desc()).limit(limit)
        if dataset_id:
            stmt = stmt.where(NetworkRecord.dataset_id == dataset_id)
        if investigation_id:
            stmt = stmt.where(NetworkRecord.investigation_id == investigation_id)
        return [{"value": r[0] or "(none)", "count": int(r[1])} for r in session.execute(stmt).all()]

    top_src = top(NetworkRecord.src_ip)
    top_dst = top(NetworkRecord.dst_ip)
    ports_stmt = select(NetworkRecord.dst_port, func.count()).where(NetworkRecord.dst_port.is_not(None)).group_by(NetworkRecord.dst_port).order_by(func.count().desc()).limit(10)
    if dataset_id:
        ports_stmt = ports_stmt.where(NetworkRecord.dataset_id == dataset_id)
    if investigation_id:
        ports_stmt = ports_stmt.where(NetworkRecord.investigation_id == investigation_id)
    top_ports = [{"value": str(r[0]), "count": int(r[1])} for r in session.execute(ports_stmt).all()]

    # volume over time by minute/hour? by day
    vol_stmt = select(func.date(NetworkRecord.timestamp), func.count()).where(NetworkRecord.timestamp.is_not(None)).group_by(func.date(NetworkRecord.timestamp)).order_by(func.date(NetworkRecord.timestamp))
    if dataset_id:
        vol_stmt = vol_stmt.where(NetworkRecord.dataset_id == dataset_id)
    if investigation_id:
        vol_stmt = vol_stmt.where(NetworkRecord.investigation_id == investigation_id)
    volume = [{"date": str(r[0]), "count": int(r[1])} for r in session.execute(vol_stmt).all()]

    datasets_count = session.scalar(
        select(func.count()).select_from(NetworkDataset).where(
            NetworkDataset.investigation_id == investigation_id
        ) if investigation_id else select(func.count()).select_from(NetworkDataset)
    ) or 0
    if dataset_id:
        datasets_count = 1

    return NetworkStatsResponse(
        total=int(total),
        by_protocol=by_protocol,
        top_sources=top_src,
        top_destinations=top_dst,
        top_ports=top_ports,
        volume=volume,
        datasets=int(datasets_count),
    )


def convert_to_event(session: Session, *, record: NetworkRecord, overrides: dict[str, Any] | None = None) -> Event:
    overrides = overrides or {}
    investigation = session.get(Investigation, record.investigation_id)
    if investigation is None:
        raise NotFoundError("Investigation not found.", code="investigation_not_found")
    if investigation.archived_at is not None:
        raise BadRequestError("Archived investigations are read-only.", code="investigation_archived")

    occurred_at = overrides.get("occurred_at")
    if not occurred_at and record.timestamp:
        occurred_at = record.timestamp.isoformat()
    if not occurred_at:
        occurred_at = utc_now().isoformat()

    title = overrides.get("title") or f"Network observation {record.src_ip} -> {record.dst_ip}"
    description = overrides.get("description") or record.info
    source_name = overrides.get("source_name") or "PCAP import"
    source_reference = overrides.get("source_reference") or f"network:{record.id}"

    payload = EventCreate(
        title=title,
        description=description,
        category=EventCategory.NETWORK,
        event_type="network_observation",
        occurred_at=occurred_at,
        severity=EventSeverity.INFORMATIONAL,
        confidence=EventConfidence.UNVERIFIED,
        source_type=EventSourceType.IMPORTED,
        source_name=source_name,
        source_reference=source_reference,
        location=overrides.get("location", ""),
        tags=overrides.get("tags", []),
        metadata=overrides.get("metadata", {"network_record_id": record.id, "dataset_id": record.dataset_id}),
    )
    event = event_service.create_event(session, investigation=investigation, payload=payload)
    return event
