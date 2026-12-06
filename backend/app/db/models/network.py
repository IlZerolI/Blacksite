"""Passive network dataset models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utc_now
from app.db.models.investigation import Investigation


def _new_id() -> str:
    return str(uuid.uuid4())


class NetworkDataset(Base):
    __tablename__ = "network_datasets"
    __table_args__ = (
        Index("ix_network_datasets_investigation_id", "investigation_id"),
        Index("ix_network_datasets_created_at", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    investigation_id: Mapped[str] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False
    )

    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    link_type: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    packet_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    warnings: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="completed")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    investigation: Mapped[Investigation] = relationship(lazy="selectin")
    records: Mapped[list[NetworkRecord]] = relationship(
        back_populates="dataset",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class NetworkRecord(Base):
    __tablename__ = "network_records"
    __table_args__ = (
        Index("ix_network_records_dataset_id", "dataset_id"),
        Index("ix_network_records_timestamp", "timestamp"),
        Index("ix_network_records_protocol", "protocol"),
        Index("ix_network_records_src_ip", "src_ip"),
        Index("ix_network_records_dst_ip", "dst_ip"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    dataset_id: Mapped[str] = mapped_column(
        ForeignKey("network_datasets.id", ondelete="CASCADE"), nullable=False
    )
    investigation_id: Mapped[str] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False
    )

    timestamp: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    src_ip: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    dst_ip: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    src_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    dst_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    protocol: Mapped[str] = mapped_column(String(16), nullable=False, default="unknown")
    length: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    info: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    dns_query: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    http_method: Mapped[str] = mapped_column(String(16), nullable=False, default="")
    http_host: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    http_path: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    tls_sni: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    extra: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    dataset: Mapped[NetworkDataset] = relationship(back_populates="records", lazy="selectin")
