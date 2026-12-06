"""Investigation management API tests."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.init_db import init_database
from app.db.migrations import SCHEMA_VERSION, SCHEMA_VERSION_KEY, SchemaMigration
from app.db.models import AppMetadata
from app.db.session import create_engine_for
from app.main import create_app


def payload(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "title": "Operation Nightfall",
        "description": "Review of authentication failures on the file server.",
        "status": "active",
        "priority": "high",
    }
    base.update(overrides)
    return base


def create(client: TestClient, **overrides: object) -> dict[str, object]:
    response = client.post("/api/investigations", json=payload(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


def items(client: TestClient, **params: object) -> list[dict[str, object]]:
    response = client.get("/api/investigations", params=params)
    assert response.status_code == 200, response.text
    return response.json()["items"]


def test_create_returns_persisted_investigation(client: TestClient) -> None:
    body = create(client)

    assert body["title"] == "Operation Nightfall"
    assert body["status"] == "active"
    assert body["priority"] == "high"
    assert body["archived_at"] is None

    created = datetime.fromisoformat(str(body["created_at"]))
    updated = datetime.fromisoformat(str(body["updated_at"]))
    assert created.tzinfo is not None
    assert updated.tzinfo is not None

    fetched = client.get(f"/api/investigations/{body['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == body["id"]


def test_create_applies_defaults_and_trims_text(client: TestClient) -> None:
    different = TestClient(client.app)
    with different:
        response = different.post(
            "/api/investigations",
            json={"title": "  Border device audit  ", "description": "  Collect logs.  "},
        )

    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "Border device audit"
    assert body["description"] == "Collect logs."
    assert body["status"] == "open"
    assert body["priority"] == "medium"


def test_create_rejects_invalid_titles(client: TestClient) -> None:
    for title in ["", "   ", "x" * 201]:
        response = client.post("/api/investigations", json=payload(title=title))
        assert response.status_code == 422, title
        error = response.json()["error"]
        assert error["code"] == "validation_error"
        assert error["details"][0]["location"] == ["body", "title"]


def test_create_rejects_invalid_enum_and_unknown_fields(client: TestClient) -> None:
    bad_status = client.post("/api/investigations", json=payload(status="archived"))
    assert bad_status.status_code == 422

    bad_priority = client.post("/api/investigations", json=payload(priority="urgent"))
    assert bad_priority.status_code == 422

    unknown = client.post("/api/investigations", json={**payload(), "owner": "analyst"})
    assert unknown.status_code == 422
    assert unknown.json()["error"]["code"] == "validation_error"


def test_create_rejects_oversized_description(client: TestClient) -> None:
    response = client.post("/api/investigations", json=payload(description="x" * 5001))
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["location"] == ["body", "description"]


def test_list_pagination(client: TestClient) -> None:
    for index in range(5):
        create(client, title=f"Case {index}")

    first = client.get("/api/investigations", params={"page": 1, "page_size": 2}).json()
    assert len(first["items"]) == 2
    assert first["total"] == 5
    assert first["total_pages"] == 3

    third = client.get("/api/investigations", params={"page": 3, "page_size": 2}).json()
    assert len(third["items"]) == 1

    beyond = client.get("/api/investigations", params={"page": 9, "page_size": 2}).json()
    assert beyond["items"] == []
    assert beyond["total"] == 5


def test_search_matches_title_and_description_case_insensitively(
    client: TestClient,
) -> None:
    create(client, title="Ransomware staging", description="Endpoint telemetry")
    create(client, title="Phishing wave", description="RANSOMWARE lure documents")
    create(client, title="Unrelated case", description="Nothing to see")

    results = items(client, search="ransomware")
    assert len(results) == 2

    by_description = items(client, search="lure")
    assert [item["title"] for item in by_description] == ["Phishing wave"]


def test_search_treats_wildcards_literally(client: TestClient) -> None:
    create(client, title="Coverage 100% verified")
    create(client, title="Coverage 100x verified")

    results = items(client, search="100%")
    assert [item["title"] for item in results] == ["Coverage 100% verified"]


def test_filter_by_status_and_priority(client: TestClient) -> None:
    create(client, title="Open critical", status="open", priority="critical")
    create(client, title="Active critical", status="active", priority="critical")
    create(client, title="Active low", status="active", priority="low")

    active = items(client, status="active")
    assert {item["title"] for item in active} == {"Active critical", "Active low"}

    critical = items(client, priority="critical")
    assert {item["title"] for item in critical} == {"Open critical", "Active critical"}

    combined = items(client, status="active", priority="critical")
    assert [item["title"] for item in combined] == ["Active critical"]


def test_sort_by_priority(client: TestClient) -> None:
    for priority in ["medium", "critical", "low", "high"]:
        create(client, title=f"Case {priority}", priority=priority)

    descending = [item["priority"] for item in items(client, sort="priority", order="desc")]
    assert descending == ["critical", "high", "medium", "low"]

    ascending = [item["priority"] for item in items(client, sort="priority", order="asc")]
    assert ascending == ["low", "medium", "high", "critical"]


def test_sort_by_created_at(client: TestClient) -> None:
    for index in range(3):
        create(client, title=f"Case {index}")

    ascending = items(client, sort="created_at", order="asc")
    assert [item["title"] for item in ascending] == ["Case 0", "Case 1", "Case 2"]


def test_invalid_query_parameters_are_rejected(client: TestClient) -> None:
    assert client.get("/api/investigations", params={"page": 0}).status_code == 422
    assert client.get("/api/investigations", params={"page_size": 500}).status_code == 422
    assert client.get("/api/investigations", params={"sort": "owner"}).status_code == 422
    assert client.get("/api/investigations", params={"order": "sideways"}).status_code == 422


def test_archive_hides_from_default_list_and_restores(client: TestClient) -> None:
    body = create(client, title="Archived case")

    archived = client.post(f"/api/investigations/{body['id']}/archive")
    assert archived.status_code == 200
    assert archived.json()["archived_at"] is not None

    assert items(client) == []
    assert len(items(client, include_archived=True)) == 1

    again = client.post(f"/api/investigations/{body['id']}/archive")
    assert again.status_code == 200
    assert again.json()["archived_at"] == archived.json()["archived_at"]

    restored = client.post(f"/api/investigations/{body['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["archived_at"] is None
    assert len(items(client)) == 1


def test_archived_investigation_is_read_only(client: TestClient) -> None:
    body = create(client)
    client.post(f"/api/investigations/{body['id']}/archive")

    response = client.patch(
        f"/api/investigations/{body['id']}", json={"title": "Renamed"}
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "investigation_archived"


def test_update_fields_and_timestamps(client: TestClient) -> None:
    body = create(client, status="open")
    response = client.patch(
        f"/api/investigations/{body['id']}",
        json={"title": "Operation Daybreak", "description": "Updated scope"},
    )

    assert response.status_code == 200
    updated = response.json()
    assert updated["title"] == "Operation Daybreak"
    assert updated["description"] == "Updated scope"
    assert updated["status"] == "open"
    assert updated["created_at"] == body["created_at"]
    assert updated["updated_at"] >= body["updated_at"]


def test_status_transitions(client: TestClient) -> None:
    body = create(client, status="open")

    active = client.patch(f"/api/investigations/{body['id']}", json={"status": "active"})
    assert active.status_code == 200
    assert active.json()["status"] == "active"

    closed = client.patch(f"/api/investigations/{body['id']}", json={"status": "closed"})
    assert closed.status_code == 200

    invalid = client.patch(
        f"/api/investigations/{body['id']}", json={"status": "active"}
    )
    assert invalid.status_code == 409
    error = invalid.json()["error"]
    assert error["code"] == "invalid_status_transition"
    assert error["details"]["from"] == "closed"
    assert error["details"]["to"] == "active"
    assert "open" in error["details"]["allowed"]

    reopened = client.patch(f"/api/investigations/{body['id']}", json={"status": "open"})
    assert reopened.status_code == 200


def test_update_rejects_empty_or_null_payload(client: TestClient) -> None:
    body = create(client)

    empty = client.patch(f"/api/investigations/{body['id']}", json={})
    assert empty.status_code == 422

    null_title = client.patch(f"/api/investigations/{body['id']}", json={"title": None})
    assert null_title.status_code == 422


def test_missing_investigations_return_not_found_envelope(client: TestClient) -> None:
    missing = "00000000-0000-0000-0000-000000000000"

    for response in [
        client.get(f"/api/investigations/{missing}"),
        client.patch(f"/api/investigations/{missing}", json={"title": "x"}),
        client.post(f"/api/investigations/{missing}/archive"),
        client.post(f"/api/investigations/{missing}/restore"),
        client.delete(f"/api/investigations/{missing}"),
    ]:
        assert response.status_code == 404
        error = response.json()["error"]
        assert error["code"] == "investigation_not_found"
        assert error["request_id"]


def test_delete_removes_investigation(client: TestClient) -> None:
    body = create(client)

    deleted = client.delete(f"/api/investigations/{body['id']}")
    assert deleted.status_code == 204
    assert deleted.content == b""

    assert client.get(f"/api/investigations/{body['id']}").status_code == 404
    assert items(client) == []


def test_stats_reflect_stored_investigations(client: TestClient) -> None:
    create(client, status="open")
    create(client, status="active")
    create(client, status="paused")
    create(client, status="closed")
    archived = create(client, status="active")
    client.post(f"/api/investigations/{archived['id']}/archive")

    stats = client.get("/api/investigations/stats").json()

    assert stats == {
        "total": 4,
        "archived": 1,
        "open": 1,
        "active": 1,
        "paused": 1,
        "closed": 1,
    }


def test_investigations_persist_across_application_restarts(settings: Settings) -> None:
    first_app = create_app(settings)
    with TestClient(first_app) as first_client:
        created = create(first_client, title="Persistent case")

    second_app = create_app(settings)
    with TestClient(second_app) as second_client:
        response = second_client.get(f"/api/investigations/{created['id']}")

    assert response.status_code == 200
    assert response.json()["title"] == "Persistent case"


def test_phase1_workspace_is_migrated(tmp_path: Path) -> None:
    settings = Settings(environment="test", data_dir=tmp_path / "legacy")
    engine = create_engine_for(settings)

    AppMetadata.__table__.create(engine)
    with Session(engine) as session:
        session.add(AppMetadata(key=SCHEMA_VERSION_KEY, value="0001"))
        session.commit()
    engine.dispose()

    upgraded_engine = create_engine_for(settings)
    report = init_database(upgraded_engine)

    assert report.connected is True
    assert report.schema_version == SCHEMA_VERSION
    assert "investigations" in report.tables
    assert "schema_migrations" in report.tables

    with Session(upgraded_engine) as session:
        versions = [row.version for row in session.query(SchemaMigration).order_by(SchemaMigration.version)]
    assert versions == ["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008"]

    # Re-running must not reapply anything.
    second = init_database(upgraded_engine)
    assert second.schema_version == SCHEMA_VERSION
    upgraded_engine.dispose()
