"""Investigation report generation."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.db.models.event import Event
from app.db.models.evidence import Evidence
from app.db.models.investigation import Investigation
from app.db.models.log import LogRecord
from app.db.models.network import NetworkRecord

MAX_ITEMS = 200


def build_report(session: Session, *, investigation_id: str | None = None) -> dict[str, Any]:
    investigation = None
    if investigation_id:
        investigation = session.get(Investigation, investigation_id)

    title = f"Investigation Report: {investigation.title}" if investigation else "BLACKSITE Workspace Report"

    lines: list[str] = []
    lines.append(f"# {title}")
    lines.append("")
    lines.append(f"Generated: {datetime.now(UTC).isoformat(timespec='seconds')}")
    lines.append("")

    if investigation:
        lines.append("## Case details")
        lines.append(f"- **Title:** {investigation.title}")
        lines.append(f"- **Status:** {investigation.status}")
        lines.append(f"- **Priority:** {investigation.priority}")
        if investigation.description:
            lines.append(f"- **Description:** {investigation.description}")
        lines.append("")

    # Events
    eq = session.query(Event)
    if investigation_id:
        eq = eq.filter(Event.investigation_id == investigation_id)
    events = eq.order_by(Event.occurred_at.desc()).limit(MAX_ITEMS).all()
    lines.append(f"## Events ({len(events)})")
    lines.append("")
    for event in events:
        lines.append(f"- **{event.title}** ({event.severity.value if hasattr(event.severity,'value') else event.severity}) — {event.occurred_at}")
        if event.description:
            lines.append(f"  - {event.description}")
    lines.append("")

    # Evidence
    evq = session.query(Evidence)
    if investigation_id:
        evq = evq.filter(Evidence.investigation_id == investigation_id)
    evidence = evq.order_by(Evidence.created_at.desc()).limit(MAX_ITEMS).all()
    lines.append(f"## Evidence ({len(evidence)})")
    lines.append("")
    for item in evidence:
        lines.append(f"- **{item.title}** ({item.evidence_type}) — hash `{item.sha256}`")
    lines.append("")

    # Logs
    lq = session.query(LogRecord)
    if investigation_id:
        lq = lq.filter(LogRecord.investigation_id == investigation_id)
    logs = lq.order_by(LogRecord.timestamp.desc()).limit(MAX_ITEMS).all()
    lines.append(f"## Log records ({len(logs)})")
    lines.append("")
    for rec in logs:
        ts = rec.timestamp.isoformat() if rec.timestamp else "no timestamp"
        lines.append(f"- [{rec.severity.value if hasattr(rec.severity,'value') else rec.severity}] {ts} — {rec.message[:160]}")
    lines.append("")

    # Network
    nq = session.query(NetworkRecord)
    if investigation_id:
        nq = nq.filter(NetworkRecord.investigation_id == investigation_id)
    net = nq.order_by(NetworkRecord.timestamp.desc()).limit(MAX_ITEMS).all()
    lines.append(f"## Network observations ({len(net)})")
    lines.append("")
    for rec in net:
        ts = rec.timestamp.isoformat() if rec.timestamp else "no timestamp"
        lines.append(f"- {ts} {rec.src_ip} -> {rec.dst_ip} ({rec.protocol}) {rec.info}")
    lines.append("")

    markdown = "\n".join(lines)
    return {
        "title": title,
        "investigation_id": investigation_id,
        "markdown": markdown,
        "counts": {
            "events": len(events),
            "evidence": len(evidence),
            "logs": len(logs),
            "network": len(net),
        },
    }
