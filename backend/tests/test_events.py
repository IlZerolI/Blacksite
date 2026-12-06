"""Event management API tests."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.init_db import init_database
from app.db.migrations import (
    SCHEMA_VERSION,
    SCHEMA_VERSION_KEY,
    SchemaMigration,
)
from app.db.models import AppMetadata, Event, EventTag, Investigation
from app.db.session import create_engine_for
from app.main import create_app


def make_investigation(client: TestClient, title: str = "Operation Nightfall") -> dict:
    response = client.post(
        "/api/investigations", json={"title": title, "description": "Case scope."}
    )
    assert response.status_code == 201, response.text
    return response.json()


def payload(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "title": "VPN login from unknown host",
        "description": "Successful authentication from an unrecognised address.",
        "occurred_at": "2026-12-04T21:15:00Z",
    }
    base.update(overrides)
    return base


def create_event(client: TestClient, investigation_id: str, **overrides: object) -> dict:
    response = client.post(
        f"/api/investigations/{investigation_id}/events", json=payload(**overrides)
    )
    assert response.status_code == 201, response.text
    return response.json()


def items(client: TestClient, **params: object) -> list[dict]:
    response = client.get("/api/events", params=params)
    assert response.status_code == 200, response.text
    return response.json()["items"]


def test_create_event_defaults_and_persistence(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = create_event(client, investigation["id"])

    assert body["investigation_id"] == investigation["id"]
    assert body["investigation"] == {
        "id": investigation["id"],
        "title": "Operation Nightfall",
    }
    assert body["title"] == "VPN login from unknown host"
    assert body["description"] == "Successful authentication from an unrecognised address."
    assert body["category"] == "general"
    assert body["event_type"] == "general"
    assert body["severity"] == "informational"
    assert body["confidence"] == "unverified"
    assert body["source_type"] == "manual"
    assert body["source_name"] == ""
    assert body["source_reference"] == ""
    assert body["location"] == ""
    assert body["tags"] == []
    assert body["metadata"] == {}

    for key in ["occurred_at", "created_at", "updated_at"]:
        parsed = datetime.fromisoformat(str(body[key]))
        assert parsed.tzinfo is not None, key

    fetched = client.get(f"/api/events/{body['id']}")
    assert fetched.status_code == 200
    assert fetched.json() == body


def test_create_event_with_full_fields(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = create_event(
        client,
        investigation["id"],
        title="  Credential dump staged  ",
        category="digital",
        event_type="File Created",
        severity="high",
        confidence="confirmed",
        source_type="imported",
        source_name="  Autopsy export  ",
        source_reference="export/2026-12-04/triage.csv#row=18",
        location="WS-042 / C:\\Users\\analyst\\Temp",
        tags=["Lateral Movement", " lateral movement ", "Credentials"],
        metadata={"tool": "triage", "rows": [1, 2], "nested": {"severity": "high"}},
    )

    assert body["title"] == "Credential dump staged"
    assert body["category"] == "digital"
    assert body["event_type"] == "File Created"
    assert body["severity"] == "high"
    assert body["confidence"] == "confirmed"
    assert body["source_type"] == "imported"
    assert body["source_name"] == "Autopsy export"
    assert body["source_reference"] == "export/2026-12-04/triage.csv#row=18"
    assert body["location"] == "WS-042 / C:\\Users\\analyst\\Temp"
    assert body["tags"] == ["credentials", "lateral movement"]
    assert body["metadata"]["nested"] == {"severity": "high"}


def test_create_event_requires_existing_investigation(client: TestClient) -> None:
    missing = "11111111-2222-3333-4444-555555555555"
    response = client.post(f"/api/investigations/{missing}/events", json=payload())

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "investigation_not_found"
    assert error["request_id"]
    assert client.get("/api/events").json()["total"] == 0


def test_create_event_validates_scalars(client: TestClient) -> None:
    investigation = make_investigation(client)
    invalid_payloads = [
        {"title": ""},
        {"title": "x" * 201},
        {"description": "x" * 5001},
        {"event_type": ""},
        {"category": "malware"},
        {"severity": "urgent"},
        {"confidence": "probable"},
        {"source_type": "scraped"},
        {"owner": "analyst"},
    ]

    for overrides in invalid_payloads:
        response = client.post(
            f"/api/investigations/{investigation['id']}/events",
            json=payload(**overrides),
        )
        assert response.status_code == 422, overrides
        assert response.json()["error"]["code"] == "validation_error"


def test_occurred_at_validation(client: TestClient) -> None:
    investigation = make_investigation(client)

    for value in ["not-a-date", "1969-12-31T23:59:59Z", "2101-01-01T00:00:00Z"]:
        response = client.post(
            f"/api/investigations/{investigation['id']}/events",
            json=payload(occurred_at=value),
        )
        assert response.status_code == 422, value

    naive = create_event(client, investigation["id"], occurred_at="2026-12-04T21:15:00")
    assert naive["occurred_at"].endswith("Z") or "+00:00" in naive["occurred_at"]


def test_tag_validation(client: TestClient) -> None:
    investigation = make_investigation(client)

    too_many = [f"tag-{index}" for index in range(21)]
    too_long = ["x" * 33]
    illegal = ["lateral movement!"]

    for tags in [too_many, too_long, illegal]:
        response = client.post(
            f"/api/investigations/{investigation['id']}/events",
            json=payload(tags=tags),
        )
        assert response.status_code == 422, tags


def test_metadata_validation(client: TestClient) -> None:
    investigation = make_investigation(client)
    deep: dict[str, object] = {"value": "leaf"}
    for _ in range(4):
        deep = {"level": deep}

    invalid_metadata: list[object] = [
        ["not", "an", "object"],
        {f"key-{index}": index for index in range(26)},
        deep,
        {"note": "x" * 2001},
    ]

    for metadata in invalid_metadata:
        response = client.post(
            f"/api/investigations/{investigation['id']}/events",
            json=payload(metadata=metadata),
        )
        assert response.status_code == 422, metadata


def test_scoped_list_only_returns_investigation_events(client: TestClient) -> None:
    first = make_investigation(client, "First case")
    second = make_investigation(client, "Second case")
    create_event(client, first["id"], title="First event")
    create_event(client, second["id"], title="Second event")

    scoped = client.get(f"/api/investigations/{first['id']}/events")
    assert scoped.status_code == 200
    body = scoped.json()
    assert body["total"] == 1
    assert body["items"][0]["title"] == "First event"

    missing = client.get("/api/investigations/does-not-exist/events")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "investigation_not_found"


def test_global_list_filters_by_investigation(client: TestClient) -> None:
    first = make_investigation(client, "First case")
    second = make_investigation(client, "Second case")
    create_event(client, first["id"], title="First event")
    create_event(client, second["id"], title="Second event")

    all_items = items(client)
    assert len(all_items) == 2

    filtered = items(client, investigation_id=first["id"])
    assert [item["title"] for item in filtered] == ["First event"]


def test_search_matches_title_and_description(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(client, investigation["id"], title="Ransomware staging", description="")
    create_event(
        client,
        investigation["id"],
        title="Phishing wave",
        description="RANSOMWARE lure document opened",
    )
    create_event(client, investigation["id"], title="Unrelated", description="Nothing")

    assert len(items(client, search="ransomware")) == 2
    by_description = items(client, search="lure")
    assert [item["title"] for item in by_description] == ["Phishing wave"]

    literal = items(client, search="100%")
    assert literal == []


def test_filter_by_category_severity_confidence_and_source(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(
        client,
        investigation["id"],
        title="Network critical",
        category="network",
        severity="critical",
        confidence="high",
        source_type="imported",
    )
    create_event(
        client,
        investigation["id"],
        title="Financial low",
        category="financial",
        severity="low",
        confidence="unverified",
        source_type="manual",
    )

    def titles(**params: object) -> set[str]:
        return {item["title"] for item in items(client, **params)}

    assert titles(category="network") == {"Network critical"}
    assert titles(severity="critical") == {"Network critical"}
    assert titles(confidence="high") == {"Network critical"}
    assert titles(source_type="imported") == {"Network critical"}
    assert titles(category="network", severity="low") == set()


def test_filter_by_event_type_is_case_insensitive(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(client, investigation["id"], title="A", event_type="Process Start")
    create_event(client, investigation["id"], title="B", event_type="File Deleted")

    results = items(client, event_type="process start")
    assert [item["title"] for item in results] == ["A"]


def test_filter_by_tags_matches_any_requested_tag(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(client, investigation["id"], title="Tagged A", tags=["alpha"])
    create_event(client, investigation["id"], title="Tagged B", tags=["beta", "gamma"])
    create_event(client, investigation["id"], title="Untagged")

    first = items(client, tag="alpha")
    assert [item["title"] for item in first] == ["Tagged A"]

    either = client.get("/api/events", params=[("tag", "alpha"), ("tag", "beta")])
    assert either.status_code == 200
    assert {item["title"] for item in either.json()["items"]} == {"Tagged A", "Tagged B"}

    assert items(client, tag="alph") == []


def test_date_range_filter(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(client, investigation["id"], title="Early", occurred_at="2026-01-10T00:00:00Z")
    create_event(client, investigation["id"], title="Middle", occurred_at="2026-06-10T00:00:00Z")
    create_event(client, investigation["id"], title="Late", occurred_at="2026-12-10T00:00:00Z")

    ranged = items(
        client,
        occurred_from="2026-03-01T00:00:00Z",
        occurred_to="2026-09-01T00:00:00Z",
    )
    assert [item["title"] for item in ranged] == ["Middle"]

    invalid = client.get(
        "/api/events",
        params={
            "occurred_from": "2026-09-01T00:00:00Z",
            "occurred_to": "2026-03-01T00:00:00Z",
        },
    )
    assert invalid.status_code == 400
    assert invalid.json()["error"]["code"] == "invalid_date_range"


def test_sort_by_occurred_at(client: TestClient) -> None:
    investigation = make_investigation(client)
    for title, occurred in [
        ("Middle", "2026-06-10T00:00:00Z"),
        ("Late", "2026-12-10T00:00:00Z"),
        ("Early", "2026-01-10T00:00:00Z"),
    ]:
        create_event(client, investigation["id"], title=title, occurred_at=occurred)

    ascending = [item["title"] for item in items(client, sort="occurred_at", order="asc")]
    assert ascending == ["Early", "Middle", "Late"]

    descending = [item["title"] for item in items(client, sort="occurred_at", order="desc")]
    assert descending == ["Late", "Middle", "Early"]


def test_sort_by_severity(client: TestClient) -> None:
    investigation = make_investigation(client)
    for severity in ["medium", "critical", "informational", "high"]:
        create_event(client, investigation["id"], title=severity, severity=severity)

    descending = [item["severity"] for item in items(client, sort="severity", order="desc")]
    assert descending == ["critical", "high", "medium", "informational"]

    ascending = [item["severity"] for item in items(client, sort="severity", order="asc")]
    assert ascending == ["informational", "medium", "high", "critical"]


def test_sort_by_updated_at(client: TestClient) -> None:
    investigation = make_investigation(client)
    first = create_event(client, investigation["id"], title="First")
    create_event(client, investigation["id"], title="Second")
    client.patch(f"/api/events/{first['id']}", json={"title": "First touched"})

    newest = items(client, sort="updated_at", order="desc")
    assert newest[0]["title"] == "First touched"


def test_pagination(client: TestClient) -> None:
    investigation = make_investigation(client)
    for index in range(5):
        create_event(client, investigation["id"], title=f"Event {index}")

    first = client.get("/api/events", params={"page": 1, "page_size": 2}).json()
    assert len(first["items"]) == 2
    assert first["total"] == 5
    assert first["total_pages"] == 3

    beyond = client.get("/api/events", params={"page": 9, "page_size": 2}).json()
    assert beyond["items"] == []
    assert beyond["total"] == 5


def test_missing_event_returns_not_found_envelope(client: TestClient) -> None:
    missing = "99999999-8888-7777-6666-555555555555"

    for response in [
        client.get(f"/api/events/{missing}"),
        client.patch(f"/api/events/{missing}", json={"title": "x"}),
        client.delete(f"/api/events/{missing}"),
    ]:
        assert response.status_code == 404
        error = response.json()["error"]
        assert error["code"] == "event_not_found"
        assert error["request_id"]


def test_update_preserves_creation_and_replaces_collections(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = create_event(
        client,
        investigation["id"],
        tags=["alpha", "beta"],
        metadata={"origin": "manual"},
    )

    response = client.patch(
        f"/api/events/{body['id']}",
        json={
            "title": "  Revised title  ",
            "severity": "critical",
            "confidence": "high",
            "tags": ["beta", "Delta"],
            "metadata": {"origin": "manual", "reviewed": True},
        },
    )

    assert response.status_code == 200
    updated = response.json()
    assert updated["title"] == "Revised title"
    assert updated["severity"] == "critical"
    assert updated["confidence"] == "high"
    assert updated["tags"] == ["beta", "delta"]
    assert updated["metadata"] == {"origin": "manual", "reviewed": True}
    assert updated["created_at"] == body["created_at"]
    assert updated["updated_at"] >= body["updated_at"]
    assert updated["investigation_id"] == investigation["id"]


def test_update_rejects_invalid_payloads_and_reassociation(client: TestClient) -> None:
    investigation = make_investigation(client)
    other = make_investigation(client, "Other case")
    body = create_event(client, investigation["id"])

    empty = client.patch(f"/api/events/{body['id']}", json={})
    assert empty.status_code == 422

    null_title = client.patch(f"/api/events/{body['id']}", json={"title": None})
    assert null_title.status_code == 422

    reassign = client.patch(
        f"/api/events/{body['id']}", json={"investigation_id": other["id"]}
    )
    assert reassign.status_code == 422

    bad_severity = client.patch(f"/api/events/{body['id']}", json={"severity": "urgent"})
    assert bad_severity.status_code == 422


def test_invalid_query_parameters_are_rejected(client: TestClient) -> None:
    assert client.get("/api/events", params={"page": 0}).status_code == 422
    assert client.get("/api/events", params={"page_size": 500}).status_code == 422
    assert client.get("/api/events", params={"sort": "title"}).status_code == 422
    assert client.get("/api/events", params={"order": "sideways"}).status_code == 422
    assert client.get("/api/events", params={"category": "malware"}).status_code == 422


def test_archived_investigation_blocks_event_changes(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = create_event(client, investigation["id"])
    client.post(f"/api/investigations/{investigation['id']}/archive")

    create = client.post(
        f"/api/investigations/{investigation['id']}/events", json=payload()
    )
    update = client.patch(f"/api/events/{body['id']}", json={"title": "Renamed"})
    delete = client.delete(f"/api/events/{body['id']}")

    for response in [create, update, delete]:
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "investigation_archived"

    # Reading archived investigation events remains possible.
    assert client.get(f"/api/events/{body['id']}").status_code == 200
    assert len(items(client)) == 1


def test_delete_event_removes_tag_rows(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = create_event(client, investigation["id"], tags=["alpha", "beta"])

    deleted = client.delete(f"/api/events/{body['id']}")
    assert deleted.status_code == 204
    assert client.get(f"/api/events/{body['id']}").status_code == 404

    with Session(client.app.state.engine) as session:
        assert session.scalar(select(func.count()).select_from(Event)) == 0
        assert session.scalar(select(func.count()).select_from(EventTag)) == 0


def test_deleting_investigation_cascades_events(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(client, investigation["id"], title="One")
    create_event(client, investigation["id"], title="Two")

    assert client.delete(f"/api/investigations/{investigation['id']}").status_code == 204

    assert client.get("/api/events").json()["total"] == 0
    with Session(client.app.state.engine) as session:
        assert session.scalar(select(func.count()).select_from(Event)) == 0
        assert session.scalar(select(func.count()).select_from(EventTag)) == 0


def test_event_stats_global_and_scoped(client: TestClient) -> None:
    first = make_investigation(client, "First case")
    second = make_investigation(client, "Second case")

    create_event(
        client,
        first["id"],
        title="Critical network",
        category="network",
        severity="critical",
        tags=["perimeter"],
    )
    create_event(
        client,
        first["id"],
        title="High digital",
        category="digital",
        severity="high",
        tags=["perimeter", "endpoint"],
    )
    create_event(
        client,
        second["id"],
        title="Low financial",
        category="financial",
        severity="low",
    )

    global_stats = client.get("/api/events/stats").json()
    assert global_stats["total"] == 3
    assert global_stats["recent_7_days"] == 3
    assert global_stats["critical"] == 1
    assert global_stats["high"] == 1
    assert global_stats["by_severity"]["informational"] == 0
    assert global_stats["by_category"]["network"] == 1
    assert {entry["tag"] for entry in global_stats["top_tags"]} == {"perimeter", "endpoint"}
    assert global_stats["top_tags"][0]["tag"] == "perimeter"

    scoped = client.get(
        "/api/events/stats", params={"investigation_id": first["id"]}
    ).json()
    assert scoped["total"] == 2
    assert scoped["critical"] == 1
    assert scoped["by_category"]["financial"] == 0

    missing = client.get("/api/events/stats", params={"investigation_id": "nope"})
    assert missing.status_code == 404


def test_fresh_database_exposes_event_tables(client: TestClient) -> None:
    report = client.get("/api/health/database").json()["database"]
    assert report["schema_version"] == SCHEMA_VERSION
    assert {"events", "event_tags"} <= set(report["tables"])


def test_events_persist_across_application_restarts(settings: Settings) -> None:
    first_app = create_app(settings)
    with TestClient(first_app) as first_client:
        investigation = make_investigation(first_client)
        created = create_event(first_client, investigation["id"], title="Persistent event")

    second_app = create_app(settings)
    with TestClient(second_app) as second_client:
        response = second_client.get(f"/api/events/{created['id']}")

    assert response.status_code == 200
    assert response.json()["title"] == "Persistent event"
    assert response.json()["tags"] == []


def test_phase2_workspace_migrates_without_data_loss(tmp_path: Path) -> None:
    settings = Settings(environment="test", data_dir=tmp_path / "phase2")
    engine = create_engine_for(settings)

    AppMetadata.__table__.create(engine)
    Investigation.__table__.create(engine)
    SchemaMigration.__table__.create(engine)
    with Session(engine) as session:
        session.add(AppMetadata(key=SCHEMA_VERSION_KEY, value="0002"))
        session.add(SchemaMigration(version="0001", description="system metadata"))
        session.add(SchemaMigration(version="0002", description="investigations"))
        session.add(
            Investigation(
                id="0f4f4f4f-1111-4222-8333-444455556666",
                title="Phase 2 case",
                description="Existing records must survive the upgrade.",
                status="active",
                priority="high",
            )
        )
        session.commit()
    engine.dispose()

    upgraded = create_engine_for(settings)
    report = init_database(upgraded)

    assert report.connected is True
    assert report.schema_version == SCHEMA_VERSION
    assert {"events", "event_tags"} <= set(report.tables)

    with Session(upgraded) as session:
        versions = [
            row.version
            for row in session.query(SchemaMigration).order_by(SchemaMigration.version)
        ]
        assert versions == ["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008"]
        investigation = session.get(Investigation, "0f4f4f4f-1111-4222-8333-444455556666")
        assert investigation is not None
        assert investigation.title == "Phase 2 case"
        assert session.scalar(select(func.count()).select_from(Event)) == 0

    again = init_database(upgraded)
    assert again.schema_version == SCHEMA_VERSION
    upgraded.dispose()


def test_foreign_key_integrity_is_enforced(client: TestClient) -> None:
    with Session(client.app.state.engine) as session:
        session.add(
            Event(
                investigation_id="does-not-exist",
                title="Orphan",
                occurred_at=datetime.now(UTC) - timedelta(minutes=1),
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()
