"""Health, diagnostics and error-envelope tests."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.testclient import TestClient


def test_liveness_reports_ok(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200

    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "BLACKSITE"
    assert body["version"] == "0.1.0"
    assert body["environment"] == "test"
    assert body["uptime_seconds"] >= 0
    assert body["started_at"]


def test_request_id_header_is_returned(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.headers["X-Request-ID"]


def test_request_id_is_preserved_when_supplied(client: TestClient) -> None:
    response = client.get("/api/health", headers={"X-Request-ID": "abc123"})
    assert response.headers["X-Request-ID"] == "abc123"


def test_database_health_reports_connected_sqlite(client: TestClient, settings) -> None:
    response = client.get("/api/health/database")
    assert response.status_code == 200

    body = response.json()
    assert body["status"] == "ok"
    database = body["database"]
    assert database["connected"] is True
    assert database["engine"] == "sqlite"
    assert database["schema_version"] == "0006"
    assert "app_metadata" in database["tables"]
    assert "events" in database["tables"]
    assert "investigations" in database["tables"]
    assert database["location"].endswith("blacksite.db")
    assert database["latency_ms"] >= 0
    assert database["size_bytes"] > 0
    assert database["error"] is None


def test_system_info_exposes_runtime_and_configuration(client: TestClient) -> None:
    response = client.get("/api/system/info")
    assert response.status_code == 200

    body = response.json()
    assert body["name"] == "BLACKSITE"
    assert body["api_version"] == "1"
    assert body["runtime"]["python_version"].startswith("3.")
    assert body["runtime"]["desktop_shell"] == "browser"
    assert body["configuration"]["host"] == "127.0.0.1"
    assert body["configuration"]["port"] == 8756
    assert body["configuration"]["cors_origins"] == ["http://127.0.0.1:1420"]
    assert body["database"]["connected"] is True


def test_unknown_route_uses_error_envelope(client: TestClient) -> None:
    response = client.get("/api/does-not-exist")
    assert response.status_code == 404

    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["message"]
    assert error["request_id"] == response.headers["X-Request-ID"]


def test_validation_errors_use_error_envelope(app: FastAPI) -> None:
    from fastapi import Query

    @app.get("/api/_test/validate")
    def _validated(limit: int = Query(ge=1)) -> dict[str, int]:
        return {"limit": limit}

    with TestClient(app) as client:
        response = client.get("/api/_test/validate", params={"limit": 0})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"][0]["location"] == ["query", "limit"]


def test_cors_allows_configured_origin(client: TestClient) -> None:
    response = client.get(
        "/api/health", headers={"Origin": "http://127.0.0.1:1420"}
    )
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:1420"


def test_cors_rejects_foreign_origin(client: TestClient) -> None:
    response = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in response.headers


def test_api_root_describes_service(client: TestClient) -> None:
    response = client.get("/api")
    assert response.status_code == 200
    assert response.json()["name"] == "BLACKSITE API"
