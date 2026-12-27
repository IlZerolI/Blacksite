# BLACKSITE — Development Status

**Application version:** 0.1.0
**API version:** 1
**Database schema:** 0008

All eleven workspace modules are available in the UI and backed by the local
FastAPI service. The interface no longer shows phase or milestone labels.

## Modules

### Overview

Live workspace status from the local backend: backend link, SQLite health,
schema version and tables, system information, latest investigations, latest
events and a module readiness table showing all 11 modules as available.

### Investigations

Investigation CRUD with validated title/description, status transitions,
priority, search, sorting, pagination, archiving/restoration and workspace
statistics. Schema `0002` introduces `investigations` and its indexes. Archived
cases are read-only and excluded from default lists.

### Event Explorer

Events belong to an investigation and carry validated category, event type,
severity, confidence, source type/name/reference, location, normalised tags and
structured metadata (≤25 keys, depth 3, 8 KB). Schema `0003` introduces `events`
and `event_tags` with cascade deletion, foreign-key enforcement and filter
indexes. Global and investigation-scoped endpoints provide filtering, sorting,
pagination and statistics. Includes the Event Explorer, event detail page,
creation/edit dialogs, workspace Events panel and overview event panel.

### Timeline

The timeline is a read-only projection over existing event records. It adds no
tables or columns and never rewrites event timestamps.

- `GET /api/timeline` with investigation, search, category, event type,
  severity, confidence, source, repeated-tag and occurred-at range filters.
- Ascending or descending chronological order with a stable id tiebreaker.
- Density buckets over all matching events in `hour`, `day`, `week` or `month`
  widths; `auto` adapts to the range span.
- Range bounds, `total`, `returned`, `truncated`, explicit `undated: 0` and a
  1–2000 result cap (default 1000).
- Frontend module at `/timeline` with relative and custom ranges, clickable
  density chart, UTC/local timezone toggle, filters, day grouping, bounded
  rendering and in-page detail panel. The investigation workspace embeds a
  compact chronology.

### Evidence

Schema `0004` introduces `evidence` and `evidence_tags`, with foreign keys to
`investigations` (cascade delete) and `evidence` (set null on duplicate source).

- Imports through `POST /api/investigations/{id}/evidence` (multipart, default
  50 MiB limit). Files are stored under generated 32-byte hex names; the
  original filename is metadata only. Upload validation rejects unsafe
  filenames, unsupported types and oversized files.
- SHA-256 is computed while streaming. Duplicate content within a case is linked
  via `duplicate_of_id`.
- `GET /api/evidence` and `/api/evidence/stats` provide filters, sorting,
  pagination and integrity overviews.
- Safe inline previews only: text up to 200,000 bytes and PNG/JPEG/GIF/WebP
  images. Other types return 415 to the preview route.
- `POST /api/evidence/{id}/verify` recomputes SHA-256 and size and reports
  `verified`, `modified` or `missing`. `DELETE` removes the row and stored file.
- Frontend pages at `/evidence` and `/evidence/:id`, plus an evidence panel in
  the investigation workspace.

### Log Analysis

Schema `0005`/`0006` introduce `log_imports` and `log_records`.

- `POST /api/logs/import` accepts a multipart upload (25 MiB limit), detects
  encoding and format, parses plain text, JSON Lines, JSON, CSV and common
  syslog/application logs, and stores normalised records with original text.
  Malformed lines become warnings instead of aborting the import.
- `GET /api/logs` filters by investigation, search, severity, source, host,
  application, category, import id and timestamp range, with sorting and
  pagination. `/api/logs/stats` reports totals, severity distribution, top
  sources, hosts and messages, daily volume and import counts.
- `POST /api/logs/{id}/convert-to-event` creates an investigation event from a
  log record, preserving source reference `log:<id>`.
- Frontend module at `/logs` with import dialog, filters, record table,
  pagination, detail panel and conversion action.

### Network Analysis

Schema `0007`/`0008` introduce `network_datasets` and `network_records`.

- `POST /api/network/import` parses classic PCAP and PCAPNG captures in pure
  Python (100 MiB limit, 200,000 packet cap) and stores packet metadata only.
- Extracts Ethernet, IPv4/IPv6, TCP, UDP, ICMP, DNS queries, HTTP metadata and
  TLS SNI where present.
- `GET /api/network`, `/api/network/datasets` and `/api/network/stats` provide
  filters, pagination, protocol distribution, top endpoints and ports and daily
  volume.
- `POST /api/network/{id}/convert-to-event` converts a record into an event.
- Frontend module at `/network` with import dialog, filters, packet table,
  detail panel and conversion action.

### File Analysis

Client-side page at `/files`. Selected files are read locally in the browser to
show size, MIME type, last-modified time, SHA-256 hash and a short text preview
for text-like files. No file is uploaded, executed or stored in the database.

### Correlation Engine

`GET /api/correlation` gathers events, logs, network records and evidence for
one investigation or the whole workspace and returns links and clusters. Links
are heuristic and explainable: direct conversions, shared IP addresses, shared
domains, shared tags and temporal proximity, each with a reason and score. The
`/correlation` page runs correlation and displays clusters and links.

### Reports

`GET /api/reports` generates a Markdown report for one investigation or the
whole workspace, including counts and up to 200 recent items per section. The
`/reports` page generates, previews and downloads the Markdown file.

### Settings

The `/settings` page reads `GET /api/system/info` and shows application, API,
environment, database location and schema version details.

## Validation

Last checked on 2026-12-27 against the current working tree:

| Command | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run build:web` | Pass — 502.43 kB JS / 36.75 kB CSS (138.68 kB / 7.49 kB gzip) |
| `npm run lint:backend` (`ruff check .`) | Pass |
| `python -m pytest` (backend) | 0 tests collected, exit code 5 — no test suite in the repository |

Automated tests were removed from the repository in commit `041bca7`
("Remove test suites and tooling"). No test runner is configured for the
frontend.

## Known limitations

1. The timeline caps a single response at 2000 events (default request 1000) and
   reports truncation rather than paging through an unbounded series. Narrowing
   the range is the supported way to see every event.
2. Custom ranges use whole local days (`<input type="date">`), while bucket zoom
   preserves precise hour boundaries. A custom range therefore cannot express a
   sub-day window without zooming.
3. Week buckets follow SQLite's `%W` definition (Monday-based, with the days
   before the first Monday in week `00`); the bucket-click range uses the same
   convention.
4. Presentation timezone is a UTC/local toggle, not an arbitrary IANA zone
   picker. Stored and compared timestamps are always UTC.
5. Events cannot be undated (schema requirement), so missing timestamps are
   rejected at write time and `undated: 0` is reported on read.
6. The timeline is derived on every request and correlation is computed on
   demand; neither has a materialised index or cache.
7. There is no audit trail, no event reassignment between cases, search excludes
   tags and metadata, and the case delete confirmation does not enumerate
   cascaded records.
8. The desktop production bundle does not start the backend by itself. The
   `npm run dev:desktop` script starts both together. Desktop installers were
   not built during the last check.
9. Reports include at most 200 recent items per section.
10. Log imports are limited to 25 MiB and network captures to 100 MiB /
    200,000 packets.
11. File Analysis runs only in the browser session; results are not saved to
    the workspace.
