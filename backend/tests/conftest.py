"""Shared pytest fixtures: isolated SQLite workspace and API client."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.fixture()
def settings(tmp_path: Path) -> Settings:
    data_dir = tmp_path / "workspace"
    return Settings(
        environment="test",
        data_dir=data_dir,
        database_url=None,
        log_level="WARNING",
        cors_origins=["http://127.0.0.1:1420"],
    )


@pytest.fixture()
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


@pytest.fixture()
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client
