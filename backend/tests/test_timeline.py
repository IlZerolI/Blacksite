"""Timeline API tests."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi.testclient import TestClient


def make_investigation(client: TestClient, title: str = "Timeline case") -> dict:
    response = client.post("/api/investigations", json={"title": title})
    assert response.status_code == 201, response.text
    return response.json()


def create_event(
    client: TestClient,
    investigation_id: str,
    *,
    title: str,
    occurred_at: str,
    **overrides: object,
) -> dict:
    body: dict[str, object] = {
        "title": title,
        "occurred_at": occurred_at,
        **overrides,
    }
    response = client.post(
        f"/api/investigations/{investigation_id}/events", json=body
    )
    assert response.status_code == 201, response.text
    return response.json()


def timeline(client: TestClient, **params: object) -> dict:
    response = client.get("/api/timeline", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def test_timeline_orders_chronologically_without_reordering_records(
    client: TestClient,
) -> None:
    investigation = make_investigation(client)
    # Recorded deliberately out of chronological order.
    create_event(
        client, investigation["id"], title="Third", occurred_at="2026-12-03T10:00:00Z"
    )
    create_event(
        client, investigation["id"], title="First", occurred_at="2026-12-01T10:00:00Z"
    )
    create_event(
        client, investigation["id"], title="Second", occurred_at="2026-12-02T10:00:00Z"
    )

    ascending = timeline(client, order="asc")
    assert [item["title"] for item in ascending["events"]] == [
        "First",
        "Second",
        "Third",
    ]
    assert ascending["events"][0]["occurred_at"] == "2026-12-01T10:00:00Z"
    assert ascending["total"] == 3
    assert ascending["returned"] == 3
    assert ascending["truncated"] is False
    assert ascending["undated"] == 0

    descending = timeline(client, order="desc")
    assert [item["title"] for item in descending["events"]] == [
        "Third",
        "Second",
        "First",
    ]


def test_identical_timestamps_have_deterministic_order(client: TestClient) -> None:
    investigation = make_investigation(client)
    first = create_event(
        client, investigation["id"], title="Alpha", occurred_at="2026-12-01T00:00:00Z"
    )
    second = create_event(
        client, investigation["id"], title="Beta", occurred_at="2026-12-01T00:00:00Z"
    )
    assert first["id"] != second["id"]

    forward = [item["id"] for item in timeline(client, order="asc")["events"]]
    backward = [item["id"] for item in timeline(client, order="desc")["events"]]
    again = [item["id"] for item in timeline(client, order="asc")["events"]]

    assert forward == again
    assert forward == sorted(forward)
    # The id tiebreaker keeps ordering stable in both directions.
    assert backward == forward


def test_date_range_filter_scopes_timeline_and_reports_bounds(
    client: TestClient,
) -> None:
    investigation = make_investigation(client)
    create_event(
        client, investigation["id"], title="Early", occurred_at="2026-01-10T00:00:00Z"
    )
    create_event(
        client, investigation["id"], title="Middle", occurred_at="2026-06-10T00:00:00Z"
    )
    create_event(
        client, investigation["id"], title="Late", occurred_at="2026-12-10T00:00:00Z"
    )

    body = timeline(
        client,
        occurred_from="2026-03-01T00:00:00Z",
        occurred_to="2026-09-01T00:00:00Z",
    )

    assert [item["title"] for item in body["events"]] == ["Middle"]
    assert body["total"] == 1
    assert datetime.fromisoformat(body["range_start"]).replace(tzinfo=UTC) == datetime(
        2026, 6, 10, tzinfo=UTC
    )
    assert datetime.fromisoformat(body["range_end"]).replace(tzinfo=UTC) == datetime(
        2026, 6, 10, tzinfo=UTC
    )

    invalid = client.get(
        "/api/timeline",
        params={
            "occurred_from": "2026-09-01T00:00:00Z",
            "occurred_to": "2026-03-01T00:00:00Z",
        },
    )
    assert invalid.status_code == 400
    assert invalid.json()["error"]["code"] == "invalid_date_range"


def test_investigation_scoping_and_missing_case(client: TestClient) -> None:
    first = make_investigation(client, "First case")
    second = make_investigation(client, "Second case")
    create_event(
        client, first["id"], title="First event", occurred_at="2026-12-01T00:00:00Z"
    )
    create_event(
        client, second["id"], title="Second event", occurred_at="2026-12-02T00:00:00Z"
    )

    scoped = timeline(client, investigation_id=first["id"])
    assert scoped["total"] == 1
    assert [item["title"] for item in scoped["events"]] == ["First event"]

    missing = client.get("/api/timeline", params={"investigation_id": "nope"})
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "investigation_not_found"


def test_existing_filters_apply_to_timeline(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(
        client,
        investigation["id"],
        title="Critical network",
        occurred_at="2026-12-01T00:00:00Z",
        category="network",
        severity="critical",
        confidence="confirmed",
        source_type="imported",
        tags=["perimeter"],
    )
    create_event(
        client,
        investigation["id"],
        title="Low financial",
        occurred_at="2026-12-02T00:00:00Z",
        category="financial",
        severity="low",
    )

    def titles(**params: object) -> set[str]:
        return {item["title"] for item in timeline(client, **params)["events"]}

    assert titles(severity="critical") == {"Critical network"}
    assert titles(category="network", severity="critical") == {"Critical network"}
    assert titles(confidence="confirmed") == {"Critical network"}
    assert titles(source_type="imported") == {"Critical network"}
    assert titles(search="financial") == {"Low financial"}
    assert titles(tag="perimeter") == {"Critical network"}
    assert titles(severity="informational") == set()


def test_day_buckets_count_all_matching_events(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(
        client, investigation["id"], title="A", occurred_at="2026-12-01T00:30:00Z"
    )
    create_event(
        client, investigation["id"], title="B", occurred_at="2026-12-01T18:45:00Z"
    )
    create_event(
        client, investigation["id"], title="C", occurred_at="2026-12-03T09:00:00Z"
    )

    body = timeline(client, bucket="day")
    assert body["bucket"] == "day"
    assert body["buckets"] == [
        {"key": "2026-12-01", "count": 2},
        {"key": "2026-12-03", "count": 1},
    ]


def test_auto_bucket_adapts_to_range_span(client: TestClient) -> None:
    investigation = make_investigation(client)
    create_event(
        client, investigation["id"], title="A", occurred_at="2026-12-01T00:10:00Z"
    )
    create_event(
        client, investigation["id"], title="B", occurred_at="2026-12-01T06:10:00Z"
    )

    assert timeline(client)["bucket"] == "hour"
    assert timeline(client, bucket="week")["bucket"] == "week"
    assert timeline(client, bucket="month")["bucket"] == "month"


def test_truncation_reports_total_without_dropping_silently(
    client: TestClient,
) -> None:
    investigation = make_investigation(client)
    for index in range(7):
        create_event(
            client,
            investigation["id"],
            title=f"Event {index}",
            occurred_at=f"2026-12-0{index + 1}T00:00:00Z",
        )

    body = timeline(client, limit=3, order="asc")
    assert body["total"] == 7
    assert body["returned"] == 3
    assert body["truncated"] is True
    assert [item["title"] for item in body["events"]] == [
        "Event 0",
        "Event 1",
        "Event 2",
    ]

    newest = timeline(client, limit=2, order="desc")
    assert [item["title"] for item in newest["events"]] == ["Event 6", "Event 5"]


def test_empty_timeline_is_explicit(client: TestClient) -> None:
    body = timeline(client)
    assert body["events"] == []
    assert body["buckets"] == []
    assert body["total"] == 0
    assert body["range_start"] is None
    assert body["range_end"] is None
    assert body["bucket"] == "month"


def test_invalid_timeline_parameters_are_rejected(client: TestClient) -> None:
    assert client.get("/api/timeline", params={"limit": 0}).status_code == 422
    assert client.get("/api/timeline", params={"limit": 5000}).status_code == 422
    assert client.get("/api/timeline", params={"order": "sideways"}).status_code == 422
    assert client.get("/api/timeline", params={"bucket": "decade"}).status_code == 422
    assert client.get("/api/timeline", params={"severity": "urgent"}).status_code == 422


def test_timeline_ignores_deleted_events(client: TestClient) -> None:
    investigation = make_investigation(client)
    kept = create_event(
        client, investigation["id"], title="Kept", occurred_at="2026-12-01T00:00:00Z"
    )
    removed = create_event(
        client, investigation["id"], title="Removed", occurred_at="2026-12-02T00:00:00Z"
    )

    assert client.delete(f"/api/events/{removed['id']}").status_code == 204

    body = timeline(client)
    assert body["total"] == 1
    assert [item["id"] for item in body["events"]] == [kept["id"]]
    # A single timestamp spans no time, so the automatic width is hourly.
    assert body["bucket"] == "hour"
    assert body["buckets"] == [{"key": "2026-12-01T00:00:00Z", "count": 1}]
