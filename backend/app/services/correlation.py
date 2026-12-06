"""Explainable correlation across investigation records."""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.db.models.event import Event, EventTag
from app.db.models.evidence import Evidence, EvidenceTag
from app.db.models.log import LogRecord
from app.db.models.network import NetworkRecord
from app.schemas.correlation import (
    CorrelationCluster,
    CorrelationLink,
    CorrelationNode,
    CorrelationResponse,
)

IP_PATTERN = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
DOMAIN_PATTERN = re.compile(r"\b(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}\b")


def _text(value: Any) -> str:
    return str(value or "").lower()


def _node(kind: str, item: Any) -> CorrelationNode:
    if kind == "event":
        return CorrelationNode(kind=kind, id=item.id, label=item.title or item.id, occurred_at=_as_dt(item.occurred_at), severity=item.severity.value if hasattr(item.severity, "value") else str(item.severity))
    if kind == "log":
        return CorrelationNode(kind=kind, id=item.id, label=(item.message or "")[:80], occurred_at=item.timestamp, severity=item.severity.value if hasattr(item.severity, "value") else str(item.severity))
    if kind == "network":
        return CorrelationNode(kind=kind, id=item.id, label=f"{item.src_ip} -> {item.dst_ip}", occurred_at=item.timestamp, severity=None)
    if kind == "evidence":
        return CorrelationNode(kind=kind, id=item.id, label=item.title or item.id, occurred_at=item.collected_at if hasattr(item, "collected_at") else None, severity=None)
    return CorrelationNode(kind=kind, id=item.id, label=str(item.id))


def _as_dt(value: Any) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def _gather(session: Session, investigation_id: str | None) -> dict[str, list[Any]]:
    events_q = session.query(Event)
    logs_q = session.query(LogRecord)
    net_q = session.query(NetworkRecord)
    ev_q = session.query(Evidence)
    if investigation_id:
        events_q = events_q.filter(Event.investigation_id == investigation_id)
        logs_q = logs_q.filter(LogRecord.investigation_id == investigation_id)
        net_q = net_q.filter(NetworkRecord.investigation_id == investigation_id)
        ev_q = ev_q.filter(Evidence.investigation_id == investigation_id)
    return {
        "event": events_q.all(),
        "log": logs_q.all(),
        "network": net_q.all(),
        "evidence": ev_q.all(),
    }


def _ips(record_kind: str, item: Any) -> set[str]:
    values: set[str] = set()
    if record_kind == "network":
        if item.src_ip:
            values.add(item.src_ip)
        if item.dst_ip:
            values.add(item.dst_ip)
    text = " ".join(
        str(getattr(item, f, "") or "") for f in ("message", "description", "title", "original_record")
    )
    # parsed fields
    if hasattr(item, "parsed_fields") and isinstance(item.parsed_fields, dict):
        text += " " + " ".join(str(v) for v in item.parsed_fields.values())
    values.update(IP_PATTERN.findall(text))
    return values


def _domains(record_kind: str, item: Any) -> set[str]:
    values: set[str] = set()
    if record_kind == "network":
        for f in ("dns_query", "http_host", "tls_sni"):
            v = getattr(item, f, "")
            if v:
                values.add(str(v).lower())
    text = " ".join(str(getattr(item, f, "") or "") for f in ("message", "description", "title", "original_record"))
    values.update(d.lower() for d in DOMAIN_PATTERN.findall(text))
    return values


def _tags(record_kind: str, item: Any, session: Session) -> set[str]:
    values: set[str] = set()
    if record_kind == "event":
        for tag in session.query(EventTag).filter(EventTag.event_id == item.id).all():
            values.add(tag.tag.lower())
    if record_kind == "evidence":
        for tag in session.query(EvidenceTag).filter(EvidenceTag.evidence_id == item.id).all():
            values.add(tag.tag.lower())
    return values


def correlate(session: Session, *, investigation_id: str | None = None) -> CorrelationResponse:
    data = _gather(session, investigation_id)
    nodes_by_key: dict[tuple[str, str], Any] = {}
    for kind, items in data.items():
        for item in items:
            nodes_by_key[(kind, item.id)] = item

    links: list[CorrelationLink] = []

    # Direct conversion links.
    for log in data["log"]:
        if getattr(log, "converted_event_id", None) and ("event", log.converted_event_id) in nodes_by_key:
                links.append(CorrelationLink(
                    source_kind="log", source_id=log.id,
                    target_kind="event", target_id=log.converted_event_id,
                    reason="Log record was converted into this event.",
                    score=1.0,
                ))

    # Shared IPs.
    ip_index: dict[str, list[tuple[str, str]]] = {}
    for kind, items in data.items():
        for item in items:
            for ip in _ips(kind, item):
                ip_index.setdefault(ip, []).append((kind, item.id))
    for ip, refs in ip_index.items():
        if len(refs) < 2:
            continue
        for i in range(len(refs)):
            for j in range(i + 1, len(refs)):
                a, b = refs[i], refs[j]
                if a == b:
                    continue
                links.append(CorrelationLink(
                    source_kind=a[0], source_id=a[1],
                    target_kind=b[0], target_id=b[1],
                    reason=f"Shared IP address {ip}.",
                    score=0.75,
                ))

    # Shared domains.
    domain_index: dict[str, list[tuple[str, str]]] = {}
    for kind, items in data.items():
        for item in items:
            for domain in _domains(kind, item):
                if domain and len(domain) > 3:
                    domain_index.setdefault(domain, []).append((kind, item.id))
    for domain, refs in domain_index.items():
        if len(refs) < 2:
            continue
        for i in range(len(refs)):
            for j in range(i + 1, len(refs)):
                a, b = refs[i], refs[j]
                if a == b:
                    continue
                links.append(CorrelationLink(
                    source_kind=a[0], source_id=a[1],
                    target_kind=b[0], target_id=b[1],
                    reason=f"Shared domain or hostname {domain}.",
                    score=0.7,
                ))

    # Shared tags.
    tag_index: dict[str, list[tuple[str, str]]] = {}
    for kind in ("event", "evidence"):
        for item in data[kind]:
            for tag in _tags(kind, item, session):
                tag_index.setdefault(tag, []).append((kind, item.id))
    for tag, refs in tag_index.items():
        if len(refs) < 2:
            continue
        for i in range(len(refs)):
            for j in range(i + 1, len(refs)):
                a, b = refs[i], refs[j]
                links.append(CorrelationLink(
                    source_kind=a[0], source_id=a[1],
                    target_kind=b[0], target_id=b[1],
                    reason=f"Shared tag '{tag}'.",
                    score=0.6,
                ))

    # Temporal proximity (within 2 minutes) only between different kinds.
    all_items: list[tuple[str, str, Any, datetime | None]] = []
    for kind, items in data.items():
        for item in items:
            dt = None
            if kind == "event":
                dt = _as_dt(item.occurred_at)
            elif kind in ("log", "network"):
                dt = item.timestamp
            elif kind == "evidence":
                dt = getattr(item, "collected_at", None)
            all_items.append((kind, item.id, item, dt))

    for i in range(len(all_items)):
        for j in range(i + 1, len(all_items)):
            ka, ia, _, da = all_items[i]
            kb, ib, _, db = all_items[j]
            if ka == kb:
                continue
            if da is None or db is None:
                continue
            if abs((da - db).total_seconds()) <= 120:
                links.append(CorrelationLink(
                    source_kind=ka, source_id=ia,
                    target_kind=kb, target_id=ib,
                    reason="Events occurred within two minutes of each other.",
                    score=0.35,
                ))

    # Deduplicate links.
    seen: set[tuple[str, str, str, str, str]] = set()
    unique_links: list[CorrelationLink] = []
    for link in links:
        key = (link.source_kind, link.source_id, link.target_kind, link.target_id, link.reason)
        if key in seen:
            continue
        seen.add(key)
        unique_links.append(link)

    # Build connected components.
    adjacency: dict[tuple[str, str], set[tuple[str, str]]] = {}
    for (kind, item_id) in nodes_by_key:
        adjacency.setdefault((kind, item_id), set())
    for link in unique_links:
        a = (link.source_kind, link.source_id)
        b = (link.target_kind, link.target_id)
        if a in adjacency and b in adjacency:
            adjacency[a].add(b)
            adjacency[b].add(a)

    visited: set[tuple[str, str]] = set()
    clusters: list[CorrelationCluster] = []
    for start in adjacency:
        if start in visited:
            continue
        # BFS
        stack = [start]
        component: set[tuple[str, str]] = set()
        while stack:
            cur = stack.pop()
            if cur in component:
                continue
            component.add(cur)
            for nb in adjacency.get(cur, ()):
                if nb not in component:
                    stack.append(nb)
        if len(component) < 2:
            visited.update(component)
            continue
        visited.update(component)
        cluster_nodes = [_node(k, nodes_by_key[(k, i)]) for (k, i) in component if (k, i) in nodes_by_key]
        cluster_links = [
            link for link in unique_links
            if (link.source_kind, link.source_id) in component and (link.target_kind, link.target_id) in component
        ]
        # summary: top reason
        reasons = {}
        for link in cluster_links:
            reasons[link.reason] = reasons.get(link.reason, 0) + 1
        summary = max(reasons.items(), key=lambda x: x[1])[0] if reasons else "Correlated records."
        clusters.append(CorrelationCluster(
            id=str(uuid.uuid4()),
            nodes=cluster_nodes,
            links=cluster_links,
            summary=summary,
        ))

    return CorrelationResponse(
        investigation_id=investigation_id,
        clusters=clusters,
        links=unique_links,
        total_nodes=len(nodes_by_key),
        total_links=len(unique_links),
    )
