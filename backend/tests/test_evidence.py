"""Evidence management API tests."""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.init_db import init_database
from app.db.migrations import SCHEMA_VERSION, SCHEMA_VERSION_KEY, SchemaMigration
from app.db.models import (
    AppMetadata,
    Event,
    EventTag,
    Evidence,
    EvidenceTag,
    Investigation,
)
from app.db.session import create_engine_for
from app.main import create_app
from app.services.evidence_storage import EvidenceStorage

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def make_investigation(client: TestClient, title: str = "Evidence case") -> dict:
    response = client.post("/api/investigations", json={"title": title})
    assert response.status_code == 201, response.text
    return response.json()


def upload(
    client: TestClient,
    investigation_id: str,
    *,
    filename: str = "notes.txt",
    content: bytes = b"line one\nline two\n",
    content_type: str = "text/plain",
    **fields: object,
) -> dict:
    response = client.post(
        f"/api/investigations/{investigation_id}/evidence",
        files={"file": (filename, content, content_type)},
        data={
            key: ",".join(value) if isinstance(value, list) else str(value)
            for key, value in fields.items()
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def stored_files(client: TestClient) -> list[Path]:
    directory = client.app.state.settings.evidence_dir
    return sorted(path for path in directory.iterdir() if path.is_file())


def test_import_streams_file_and_records_sha256(client: TestClient) -> None:
    investigation = make_investigation(client)
    content = b"2026-12-01T10:00:00Z auth failure\n"

    body = upload(
        client,
        investigation["id"],
        filename="auth.log",
        content=content,
        title="Authentication log",
        description="Exported authentication records.",
        source="File server export",
        tags=["Baseline", " auth "],
        metadata='{"tool": "export", "rows": 1}',
    )

    assert body["investigation_id"] == investigation["id"]
    assert body["investigation"]["title"] == "Evidence case"
    assert body["title"] == "Authentication log"
    assert body["original_filename"] == "auth.log"
    assert body["file_size"] == len(content)
    assert body["sha256"] == hashlib.sha256(content).hexdigest()
    assert body["evidence_type"] == "log"
    assert body["status"] == "collected"
    assert body["integrity_status"] == "unverified"
    assert body["last_verified_at"] is None
    assert body["preview_kind"] == "text"
    assert body["tags"] == ["auth", "baseline"]
    assert body["metadata"] == {"tool": "export", "rows": 1}
    assert body["duplicate_of_id"] is None
    assert "stored_filename" not in body

    files = stored_files(client)
    assert len(files) == 1
    assert files[0].read_bytes() == content
    assert files[0].name != "auth.log"

    fetched = client.get(f"/api/evidence/{body['id']}")
    assert fetched.status_code == 200
    assert fetched.json() == body


def test_duplicate_files_are_kept_and_linked(client: TestClient) -> None:
    investigation = make_investigation(client)
    content = b"identical evidence payload"

    first = upload(client, investigation["id"], content=content, title="First copy")
    second = upload(client, investigation["id"], content=content, title="Second copy")

    assert first["duplicate_of_id"] is None
    assert second["duplicate_of_id"] == first["id"]
    assert len(stored_files(client)) == 2

    stats = client.get("/api/evidence/stats").json()
    assert stats["total"] == 2
    assert stats["duplicates"] == 1
    assert stats["total_bytes"] == len(content) * 2


def test_verify_reports_verified_modified_and_missing(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = upload(client, investigation["id"], content=b"original bytes")
    path = stored_files(client)[0]

    verified = client.post(f"/api/evidence/{body['id']}/verify")
    assert verified.status_code == 200
    payload = verified.json()
    assert payload["integrity_status"] == "verified"
    assert payload["hash_matches"] is True
    assert payload["size_matches"] is True
    assert payload["actual_sha256"] == body["sha256"]
    assert payload["verified_at"]
    assert "does not establish" in payload["limitation"]

    path.write_bytes(b"tampered bytes!")
    modified = client.post(f"/api/evidence/{body['id']}/verify").json()
    assert modified["integrity_status"] == "modified"
    assert modified["hash_matches"] is False
    assert client.get(f"/api/evidence/{body['id']}").json()["integrity_status"] == "modified"

    path.unlink()
    missing = client.post(f"/api/evidence/{body['id']}/verify").json()
    assert missing["integrity_status"] == "missing"
    assert missing["actual_sha256"] is None
    assert missing["hash_matches"] is False


def test_safe_previews_and_unsupported_types(client: TestClient) -> None:
    investigation = make_investigation(client)

    text = upload(client, investigation["id"], content=b"hello preview\n")
    response = client.get(f"/api/evidence/{text['id']}/content")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    assert response.text == "hello preview\n"
    assert response.headers["x-content-type-options"] == "nosniff"

    image = upload(
        client,
        investigation["id"],
        filename="capture.png",
        content=PNG_BYTES,
        content_type="image/png",
    )
    image_response = client.get(f"/api/evidence/{image['id']}/content")
    assert image_response.status_code == 200
    assert image_response.headers["content-type"].startswith("image/png")

    # An executable renamed to .txt is detected from its bytes and never previewed.
    disguised = upload(
        client,
        investigation["id"],
        filename="invoice.txt",
        content=b"MZ" + b"\x00" * 64,
        title="Disguised binary",
    )
    assert disguised["evidence_type"] == "other"
    assert disguised["preview_kind"] is None
    assert "portable executable" in disguised["detected_type"]
    assert client.get(f"/api/evidence/{disguised['id']}/content").status_code == 415

    download = client.get(f"/api/evidence/{disguised['id']}/download")
    assert download.status_code == 200
    assert download.headers["content-disposition"].startswith("attachment")
    assert download.content == b"MZ" + b"\x00" * 64


def test_filename_traversal_is_reduced_to_a_display_name(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = upload(
        client,
        investigation["id"],
        filename="../../evil path/notes.txt",
        content=b"safe",
    )

    assert body["original_filename"] == "notes.txt"
    files = stored_files(client)
    assert len(files) == 1
    assert files[0].parent == client.app.state.settings.evidence_dir
    assert ".." not in files[0].name
    assert len(files[0].name) == 32

    storage = EvidenceStorage(
        client.app.state.settings.evidence_dir, max_bytes=1024, preview_bytes=1024
    )
    for candidate in ["../escape", "..\\escape", "sub/file", "", "NOTHEX"]:
        try:
            storage.path_for(candidate)
        except Exception as exc:  # noqa: BLE001 - asserting refusal type
            assert "invalid" in str(exc).lower() or "unsafe" in str(exc).lower()
        else:  # pragma: no cover - must never succeed
            raise AssertionError(f"unsafe stored name accepted: {candidate!r}")


def test_oversized_upload_is_rejected_and_cleaned_up(tmp_path: Path) -> None:
    settings = Settings(
        environment="test",
        data_dir=tmp_path / "oversize",
        evidence_max_bytes=1024,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        investigation = make_investigation(client)
        response = client.post(
            f"/api/investigations/{investigation['id']}/evidence",
            files={"file": ("large.bin", b"x" * 2048, "application/octet-stream")},
        )

        assert response.status_code == 413
        error = response.json()["error"]
        assert error["code"] == "file_too_large"
        assert error["details"]["max_bytes"] == 1024
        assert client.get("/api/evidence").json()["total"] == 0
        assert stored_files(client) == []


def test_investigation_scoping_and_filters(client: TestClient) -> None:
    first = make_investigation(client, "First case")
    second = make_investigation(client, "Second case")

    log = upload(
        client,
        first["id"],
        filename="auth.log",
        content=b"authentication failure",
        tags=["perimeter"],
    )
    image = upload(
        client,
        first["id"],
        filename="screen.png",
        content=PNG_BYTES,
        content_type="image/png",
        title="Screen capture",
    )
    other = upload(client, second["id"], title="Other case evidence")

    scoped = client.get(f"/api/investigations/{first['id']}/evidence")
    assert scoped.status_code == 200
    assert scoped.json()["total"] == 2
    assert {item["id"] for item in scoped.json()["items"]} == {log["id"], image["id"]}

    assert client.get("/api/investigations/nope/evidence").status_code == 404

    global_list = client.get("/api/evidence").json()
    assert global_list["total"] == 3
    assert {item["id"] for item in global_list["items"]} == {
        log["id"],
        image["id"],
        other["id"],
    }

    def ids(**params: object) -> set[str]:
        response = client.get("/api/evidence", params=params)
        assert response.status_code == 200, response.text
        return {item["id"] for item in response.json()["items"]}

    assert ids(evidence_type="image") == {image["id"]}
    assert ids(investigation_id=second["id"]) == {other["id"]}
    assert ids(tag="perimeter") == {log["id"]}
    assert ids(search="screen") == {image["id"]}
    assert ids(integrity="unverified") == {log["id"], image["id"], other["id"]}
    assert ids(status="reviewed") == set()


def test_archived_investigation_blocks_writes_but_allows_reads(
    client: TestClient,
) -> None:
    investigation = make_investigation(client)
    body = upload(client, investigation["id"], content=b"archived evidence")
    client.post(f"/api/investigations/{investigation['id']}/archive")

    upload_response = client.post(
        f"/api/investigations/{investigation['id']}/evidence",
        files={"file": ("later.txt", b"later", "text/plain")},
    )
    delete_response = client.delete(f"/api/evidence/{body['id']}")

    for response in [upload_response, delete_response]:
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "investigation_archived"

    assert client.get(f"/api/evidence/{body['id']}").status_code == 200
    assert client.get(f"/api/evidence/{body['id']}/content").status_code == 200


def test_metadata_validation(client: TestClient) -> None:
    investigation = make_investigation(client)
    base = f"/api/investigations/{investigation['id']}/evidence"

    bad_json = client.post(
        base,
        files={"file": ("notes.txt", b"data", "text/plain")},
        data={"metadata": "{not json"},
    )
    assert bad_json.status_code == 400
    assert bad_json.json()["error"]["code"] == "validation_error"

    array_metadata = client.post(
        base,
        files={"file": ("notes.txt", b"data", "text/plain")},
        data={"metadata": "[1, 2]"},
    )
    assert array_metadata.status_code == 400

    bad_type = client.post(
        base,
        files={"file": ("notes.txt", b"data", "text/plain")},
        data={"evidence_type": "malware"},
    )
    assert bad_type.status_code == 400

    too_many_tags = ",".join(f"tag-{index}" for index in range(21))
    bad_tags = client.post(
        base,
        files={"file": ("notes.txt", b"data", "text/plain")},
        data={"tags": too_many_tags},
    )
    assert bad_tags.status_code == 400
    assert stored_files(client) == []


def test_delete_evidence_removes_its_file(client: TestClient) -> None:
    investigation = make_investigation(client)
    body = upload(client, investigation["id"], content=b"remove me")
    assert len(stored_files(client)) == 1

    assert client.delete(f"/api/evidence/{body['id']}").status_code == 204
    assert client.get(f"/api/evidence/{body['id']}").status_code == 404
    assert stored_files(client) == []

    with Session(client.app.state.engine) as session:
        assert session.scalar(select(func.count()).select_from(Evidence)) == 0
        assert session.scalar(select(func.count()).select_from(EvidenceTag)) == 0


def test_deleting_investigation_removes_evidence_rows_and_files(
    client: TestClient,
) -> None:
    investigation = make_investigation(client)
    upload(client, investigation["id"], content=b"one")
    upload(client, investigation["id"], filename="two.txt", content=b"two")
    assert len(stored_files(client)) == 2

    assert client.delete(f"/api/investigations/{investigation['id']}").status_code == 204

    assert client.get("/api/evidence").json()["total"] == 0
    assert stored_files(client) == []


def test_evidence_stats_global_and_scoped(client: TestClient) -> None:
    first = make_investigation(client, "First case")
    second = make_investigation(client, "Second case")
    log = upload(client, first["id"], filename="a.log", content=b"log data")
    upload(client, first["id"], filename="b.png", content=PNG_BYTES, content_type="image/png")
    upload(client, second["id"], filename="c.txt", content=b"text data")
    client.post(f"/api/evidence/{log['id']}/verify")

    global_stats = client.get("/api/evidence/stats").json()
    assert global_stats["total"] == 3
    assert global_stats["recent_7_days"] == 3
    assert global_stats["by_type"]["log"] == 1
    assert global_stats["by_type"]["image"] == 1
    assert global_stats["by_integrity"]["verified"] == 1
    assert global_stats["by_integrity"]["unverified"] == 2

    scoped = client.get(
        "/api/evidence/stats", params={"investigation_id": first["id"]}
    ).json()
    assert scoped["total"] == 2
    assert scoped["by_type"]["image"] == 1
    assert scoped["by_type"]["log"] == 1

    missing = client.get("/api/evidence/stats", params={"investigation_id": "nope"})
    assert missing.status_code == 404


def test_missing_evidence_and_file_errors_use_envelopes(client: TestClient) -> None:
    missing = "99999999-8888-7777-6666-555555555555"
    for response in [
        client.get(f"/api/evidence/{missing}"),
        client.post(f"/api/evidence/{missing}/verify"),
        client.get(f"/api/evidence/{missing}/content"),
        client.get(f"/api/evidence/{missing}/download"),
        client.delete(f"/api/evidence/{missing}"),
    ]:
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "evidence_not_found"

    investigation = make_investigation(client)
    body = upload(client, investigation["id"], content=b"gone soon")
    stored_files(client)[0].unlink()

    content = client.get(f"/api/evidence/{body['id']}/content")
    assert content.status_code == 404
    assert content.json()["error"]["code"] == "evidence_file_missing"

    download = client.get(f"/api/evidence/{body['id']}/download")
    assert download.status_code == 404


def test_evidence_persists_across_application_restarts(settings: Settings) -> None:
    first_app = create_app(settings)
    with TestClient(first_app) as first_client:
        investigation = make_investigation(first_client)
        created = upload(first_client, investigation["id"], content=b"persistent")

    second_app = create_app(settings)
    with TestClient(second_app) as second_client:
        response = second_client.get(f"/api/evidence/{created['id']}")

    assert response.status_code == 200
    assert response.json()["sha256"] == created["sha256"]
    assert len(stored_files(second_client)) == 1


def test_phase3_workspace_migrates_without_data_loss(tmp_path: Path) -> None:
    settings = Settings(environment="test", data_dir=tmp_path / "phase3")
    engine = create_engine_for(settings)

    AppMetadata.__table__.create(engine)
    Investigation.__table__.create(engine)
    Event.__table__.create(engine)
    EventTag.__table__.create(engine)
    SchemaMigration.__table__.create(engine)
    with Session(engine) as session:
        session.add(AppMetadata(key=SCHEMA_VERSION_KEY, value="0003"))
        for version, description in [
            ("0001", "system metadata"),
            ("0002", "investigations"),
            ("0003", "events"),
        ]:
            session.add(SchemaMigration(version=version, description=description))
        session.add(
            Investigation(
                id="1a1a1a1a-1111-4222-8333-444455556666",
                title="Phase 3 case",
                description="Existing records must survive the upgrade.",
                status="active",
                priority="high",
            )
        )
        session.add(
            Event(
                id="2b2b2b2b-1111-4222-8333-444455556666",
                investigation_id="1a1a1a1a-1111-4222-8333-444455556666",
                title="Phase 3 event",
                occurred_at=datetime.now(UTC),
            )
        )
        session.commit()
    engine.dispose()

    upgraded = create_engine_for(settings)
    report = init_database(upgraded)

    assert report.connected is True
    assert report.schema_version == SCHEMA_VERSION == "0008"
    assert {"evidence", "evidence_tags"} <= set(report.tables)

    with Session(upgraded) as session:
        versions = [
            row.version
            for row in session.query(SchemaMigration).order_by(SchemaMigration.version)
        ]
        assert versions == ["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008"]
        assert session.get(Investigation, "1a1a1a1a-1111-4222-8333-444455556666") is not None
        assert session.get(Event, "2b2b2b2b-1111-4222-8333-444455556666") is not None
        assert session.scalar(select(func.count()).select_from(Evidence)) == 0

    again = init_database(upgraded)
    assert again.schema_version == SCHEMA_VERSION
    upgraded.dispose()
