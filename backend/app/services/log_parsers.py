"""Parsers for common log formats.

Each parser returns a list of dictionaries with the normalized fields that could
be extracted, plus any fields that did not map. Parsers never raise on a single
bad record: they record a warning and continue.
"""

from __future__ import annotations

import csv
import io
import json
import re
from datetime import UTC, datetime
from typing import Any

from app.db.models.enums import LogSeverity

# Common timestamp patterns.
TIMESTAMP_PATTERNS = [
    re.compile(r"\b(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\b"),
    re.compile(r"\b(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\b"),
    re.compile(r"\b(\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\b"),
]

SEVERITY_KEYWORDS = {
    "trace": LogSeverity.TRACE,
    "debug": LogSeverity.DEBUG,
    "info": LogSeverity.INFO,
    "information": LogSeverity.INFO,
    "notice": LogSeverity.NOTICE,
    "warn": LogSeverity.WARNING,
    "warning": LogSeverity.WARNING,
    "error": LogSeverity.ERROR,
    "err": LogSeverity.ERROR,
    "critical": LogSeverity.CRITICAL,
    "crit": LogSeverity.CRITICAL,
    "fatal": LogSeverity.CRITICAL,
    "alert": LogSeverity.ALERT,
    "emergency": LogSeverity.EMERGENCY,
    "emerg": LogSeverity.EMERGENCY,
    "panic": LogSeverity.EMERGENCY,
}

LEVEL_PATTERN = re.compile(r"\b(TRACE|DEBUG|INFO|INFORMATION|NOTICE|WARN(?:ING)?|ERROR|ERR|CRITICAL|CRIT|FATAL|ALERT|EMERGENCY|EMERG|PANIC)\b", re.I)

SYSLOG_PATTERN = re.compile(
    r"^(\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(\S+)\s+(\S+?)(?:\[\d+\])?:\s*(.*)$"
)

COMMON_LOG_PATTERN = re.compile(
    r"^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+"
    r"(\w+)\s+(.*)$"
)


def detect_encoding(data: bytes) -> str:
    # BOM handling.
    if data.startswith(b"\xef\xbb\xbf"):
        return "utf-8-sig"
    if data.startswith(b"\xff\xfe"):
        return "utf-16"
    if data.startswith(b"\xfe\xff"):
        return "utf-16"
    try:
        data.decode("utf-8")
        return "utf-8"
    except UnicodeDecodeError:
        try:
            data.decode("latin-1")
            return "latin-1"
        except UnicodeDecodeError:
            return "utf-8"


def detect_format(filename: str, sample: str) -> str:
    lower = (filename or "").lower()
    if lower.endswith(".jsonl") or lower.endswith(".ndjson"):
        return "jsonl"
    if lower.endswith(".json"):
        return "json"
    if lower.endswith(".csv"):
        return "csv"
    # Content sniffing.
    stripped = sample.lstrip()
    if stripped.startswith("[") or stripped.startswith("{"):
        try:
            json.loads(stripped.splitlines()[0] if "\n" in stripped else stripped)
            # Could be jsonl if multiple lines each parse.
            lines = [ln for ln in stripped.splitlines() if ln.strip()]
            if len(lines) > 1 and all(_looks_json(ln) for ln in lines[:5]):
                return "jsonl"
            return "json"
        except (json.JSONDecodeError, ValueError):
            pass
    if "," in sample.splitlines()[0] if sample.splitlines() else False:
        # Heuristic: CSV if first line has multiple commas and looks like header.
        first = sample.splitlines()[0] if sample.splitlines() else ""
        if first.count(",") >= 2 and not first.strip().startswith("{"):
            return "csv"
    return "text"


def _looks_json(line: str) -> bool:
    line = line.strip()
    if not line:
        return False
    try:
        json.loads(line)
        return True
    except (json.JSONDecodeError, ValueError):
        return False


def _severity_from_value(value: Any) -> LogSeverity:
    if value is None:
        return LogSeverity.UNKNOWN
    text = str(value).strip().lower()
    if text in SEVERITY_KEYWORDS:
        return SEVERITY_KEYWORDS[text]
    for key, sev in SEVERITY_KEYWORDS.items():
        if key in text:
            return sev
    # Numeric syslog levels.
    try:
        num = int(text)
        if 0 <= num <= 7:
            mapping = {0: LogSeverity.EMERGENCY, 1: LogSeverity.ALERT, 2: LogSeverity.CRITICAL,
                       3: LogSeverity.ERROR, 4: LogSeverity.WARNING, 5: LogSeverity.NOTICE,
                       6: LogSeverity.INFO, 7: LogSeverity.DEBUG}
            return mapping.get(num, LogSeverity.UNKNOWN)
    except ValueError:
        pass
    return LogSeverity.UNKNOWN


def _parse_timestamp(value: Any) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        # epoch seconds or ms
        try:
            ts = float(value)
            if ts > 1e12:
                ts /= 1000.0
            return datetime.fromtimestamp(ts, tz=UTC)
        except (ValueError, OSError, OverflowError):
            return None
    text = str(value).strip()
    if not text:
        return None
    # ISO
    for fmt in ("%Y-%m-%dT%H:%M:%S.%f%z", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%S.%f", "%Y-%m-%dT%H:%M:%S",
                "%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M:%S"):
        try:
            dt = datetime.strptime(text, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=UTC)
            return dt.astimezone(UTC)
        except ValueError:
            continue
    # Syslog style (no year) - assume current year.
    m = re.match(r"^(\w{3})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})$", text)
    if m:
        try:
            now = datetime.now(UTC)
            dt = datetime.strptime(f"{now.year} {text}", "%Y %b %d %H:%M:%S")
            return dt.replace(tzinfo=UTC)
        except ValueError:
            pass
    # Search embedded.
    for pat in TIMESTAMP_PATTERNS:
        m = pat.search(text)
        if m:
            return _parse_timestamp(m.group(1))
    return None


def _normalize_record(raw: dict[str, Any], original: str) -> dict[str, Any]:
    # Field name aliases.
    def get(*names: str) -> Any:
        for name in names:
            if name in raw:
                return raw[name]
            # case-insensitive
            for k, v in raw.items():
                if k.lower() == name.lower():
                    return v
        return None

    timestamp = _parse_timestamp(get("timestamp", "time", "datetime", "@timestamp", "date", "occurred_at", "ts"))
    severity = _severity_from_value(get("severity", "level", "log_level", "priority", "lvl"))
    source = get("source", "logger", "service", "component", "app", "application")
    host = get("host", "hostname", "node", "server")
    application = get("application", "app", "service", "program", "process")
    category = get("category", "type", "event_type") or "general"
    message = get("message", "msg", "text", "content", "log")

    if message is None:
        # Fall back to original line.
        message = original.strip()[:2000]

    parsed_fields = {k: v for k, v in raw.items()}

    return {
        "timestamp": timestamp,
        "severity": severity,
        "source": str(source or "").strip()[:300],
        "host": str(host or "").strip()[:200],
        "application": str(application or "").strip()[:200],
        "category": str(category or "general").strip()[:80],
        "message": str(message).strip()[:5000],
        "original_record": original,
        "parsed_fields": parsed_fields,
    }


def parse_text(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    records: list[dict[str, Any]] = []
    warnings: list[str] = []
    for line in content.splitlines():
        if not line.strip():
            continue
        rec: dict[str, Any] | None = None
        # Try syslog.
        m = SYSLOG_PATTERN.match(line)
        if m:
            ts, host, app, msg = m.groups()
            sev = LogSeverity.UNKNOWN
            lm = LEVEL_PATTERN.search(msg)
            if lm:
                sev = _severity_from_value(lm.group(1))
            rec = {
                "timestamp": _parse_timestamp(ts),
                "severity": sev,
                "source": app,
                "host": host,
                "application": app,
                "category": "general",
                "message": msg.strip(),
                "original_record": line,
                "parsed_fields": {"syslog": True},
            }
        else:
            m = COMMON_LOG_PATTERN.match(line)
            if m:
                ts, level, msg = m.groups()
                rec = {
                    "timestamp": _parse_timestamp(ts),
                    "severity": _severity_from_value(level),
                    "source": "",
                    "host": "",
                    "application": "",
                    "category": "general",
                    "message": msg.strip(),
                    "original_record": line,
                    "parsed_fields": {"pattern": "common"},
                }
            else:
                # Try embedded timestamp/severity.
                ts = None
                for pat in TIMESTAMP_PATTERNS:
                    mm = pat.search(line)
                    if mm:
                        ts = _parse_timestamp(mm.group(1))
                        break
                sev = LogSeverity.UNKNOWN
                lm = LEVEL_PATTERN.search(line)
                if lm:
                    sev = _severity_from_value(lm.group(1))
                rec = {
                    "timestamp": ts,
                    "severity": sev,
                    "source": "",
                    "host": "",
                    "application": "",
                    "category": "general",
                    "message": line.strip()[:5000],
                    "original_record": line,
                    "parsed_fields": {},
                }
        if rec is not None:
            records.append(rec)
    if not records and content.strip():
        warnings.append("No records could be parsed from the text file.")
    return records, warnings


def parse_jsonl(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    records: list[dict[str, Any]] = []
    warnings: list[str] = []
    for line_no, line in enumerate(content.splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError as exc:
            warnings.append(f"Line {line_no}: invalid JSON ({exc.msg}).")
            continue
        if isinstance(obj, dict):
            records.append(_normalize_record(obj, line))
        elif isinstance(obj, list):
            for item in obj:
                if isinstance(item, dict):
                    records.append(_normalize_record(item, json.dumps(item)))
                else:
                    warnings.append(f"Line {line_no}: non-object array element skipped.")
        else:
            warnings.append(f"Line {line_no}: unsupported JSON value skipped.")
    return records, warnings


def parse_json(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    warnings: list[str] = []
    try:
        data = json.loads(content)
    except json.JSONDecodeError as exc:
        return [], [f"Invalid JSON: {exc.msg}."]
    records: list[dict[str, Any]] = []
    if isinstance(data, list):
        for item in data:
            if isinstance(item, dict):
                records.append(_normalize_record(item, json.dumps(item)))
            else:
                warnings.append("Non-object array element skipped.")
    elif isinstance(data, dict):
        # Look for a list field.
        candidate = None
        for key in ("logs", "events", "records", "entries", "items", "data"):
            if isinstance(data.get(key), list):
                candidate = data[key]
                break
        if candidate is not None:
            for item in candidate:
                if isinstance(item, dict):
                    records.append(_normalize_record(item, json.dumps(item)))
                else:
                    warnings.append("Non-object array element skipped.")
        else:
            records.append(_normalize_record(data, json.dumps(data)))
    else:
        warnings.append("Unsupported JSON top-level value.")
    if not records:
        warnings.append("No records could be parsed from the JSON file.")
    return records, warnings


def parse_csv(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    warnings: list[str] = []
    records: list[dict[str, Any]] = []
    try:
        reader = csv.DictReader(io.StringIO(content))
    except csv.Error as exc:
        return [], [f"CSV parse error: {exc}."]
    if not reader.fieldnames:
        return [], ["CSV file has no header row."]
    for row in reader:
        if not any((v or "").strip() for v in row.values()):
            continue
        raw = {k: v for k, v in row.items() if k is not None}
        original = ",".join(str(v or "") for v in row.values())
        records.append(_normalize_record(raw, original))
    if not records:
        warnings.append("No records could be parsed from the CSV file.")
    return records, warnings


def parse(content: str, fmt: str) -> tuple[list[dict[str, Any]], list[str]]:
    if fmt == "jsonl":
        return parse_jsonl(content)
    if fmt == "json":
        return parse_json(content)
    if fmt == "csv":
        return parse_csv(content)
    return parse_text(content)


def normalize_severity_for_event(severity: LogSeverity) -> str:
    mapping = {
        LogSeverity.TRACE: "informational",
        LogSeverity.DEBUG: "informational",
        LogSeverity.INFO: "informational",
        LogSeverity.NOTICE: "low",
        LogSeverity.WARNING: "medium",
        LogSeverity.ERROR: "high",
        LogSeverity.CRITICAL: "critical",
        LogSeverity.ALERT: "critical",
        LogSeverity.EMERGENCY: "critical",
        LogSeverity.UNKNOWN: "informational",
    }
    return mapping.get(severity, "informational")
