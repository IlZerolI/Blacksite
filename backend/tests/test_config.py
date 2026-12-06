"""Configuration and security-default tests."""

from __future__ import annotations

from pathlib import Path

import pytest
from pydantic import ValidationError

from app.core.config import DESKTOP_ORIGINS, DEV_SERVER_ORIGINS, Settings


def test_defaults_bind_to_loopback() -> None:
    settings = Settings(data_dir=Path("workspace"))
    assert settings.api_host == "127.0.0.1"
    assert settings.api_port == 8756
    assert settings.database_path == Path("workspace") / "blacksite.db"
    assert settings.resolved_database_url.startswith("sqlite:///")


@pytest.mark.parametrize("host", ["0.0.0.0", "192.168.1.10", "example.com"])
def test_non_loopback_hosts_are_rejected(host: str) -> None:
    with pytest.raises(ValidationError):
        Settings(api_host=host, data_dir=Path("workspace"))


def test_non_sqlite_database_url_is_rejected() -> None:
    with pytest.raises(ValidationError):
        Settings(database_url="postgresql://user:pass@localhost/db")


def test_dev_cors_origins_cover_desktop_and_dev_server() -> None:
    settings = Settings(data_dir=Path("workspace"))
    assert set(DESKTOP_ORIGINS).issubset(settings.cors_origins)
    assert set(DEV_SERVER_ORIGINS).issubset(settings.cors_origins)


def test_explicit_cors_origins_are_respected() -> None:
    settings = Settings(
        data_dir=Path("workspace"), cors_origins=["http://127.0.0.1:9999"]
    )
    assert settings.cors_origins == ["http://127.0.0.1:9999"]


def test_environment_variable_override(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("BLACKSITE_API_PORT", "9000")
    monkeypatch.setenv("BLACKSITE_LOG_LEVEL", "DEBUG")
    settings = Settings(data_dir=tmp_path)

    assert settings.api_port == 9000
    assert settings.log_level == "DEBUG"
