# BLACKSITE — Development Status

**Current milestone:** Phase 10 — Settings (complete)
**Application version:** 0.1.0
**API version:** 1
**Database schema:** 0008 (Phase 7 adds `network_datasets` and `network_records`)

Phases 1–5 are implemented and verified. Log analysis, network analysis,
correlation, reporting, settings and packaged desktop lifecycle are **not**
started.

---

## Phase summary

### Phase 1 — Foundation

Tauri 2 desktop shell, React 19 + TypeScript + Vite + Tailwind UI, local FastAPI
backend bound to loopback, SQLite (WAL, foreign keys) with an in-process
versioned migration runner, structured request logging, health/database/system
endpoints, strict configuration validation and the initial design system.
Schema `0001` introduces `app_metadata` and `schema_migrations`.

### Phase 2 — Investigation management

Investigation CRUD with validated title/description, status transitions,
priority, search, sorting, pagination, archiving/restoration and workspace
statistics. Schema `0002` introduces `investigations` and its indexes. Archived
cases are read-only and excluded from default lists.

### Phase 3 — Event management and explorer

Events belong to an investigation and carry validated category, event type,
severity, confidence, source type/name/reference, location, normalised tags and
structured metadata (≤25 keys, depth 3, 8 KB). Schema `0003` introduces `events`
and `event_tags` with cascade deletion, foreign-key enforcement and filter
indexes. Global and investigation-scoped endpoints provide filtering, sorting,
pagination and statistics. The Event Explorer, event detail page, creation/edit
dialogs, workspace Events panel and overview event panel are implemented.
Event `occurred_at` is immutable in meaning but editable in value; the
investigation association is immutable.

### Phase 4 — Timeline Engine

The timeline is a read-only projection over the existing event records. It adds
no tables or columns and never rewrites event timestamps; deleting an
investigation still cascades its events and therefore its timeline entries.

**Backend**

- `GET /api/timeline` with investigation, search, category, event type,
  severity, confidence, source, repeated-tag and occurred-at range filters.
- Ascending or descending chronological order with a stable id tiebreaker, so
  identical timestamps and repeated requests produce a deterministic sequence.
- Density buckets over **all matching events** (not only the returned page) in
  `hour`, `day`, `week` or `month` widths; `auto` adapts to the range span.
- Range bounds (`range_start`, `range_end`), `total`, `returned`, `truncated`,
  explicit `undated: 0` and a 1–2000 result cap (default 1000).
- Inverted ranges return `400 invalid_date_range`; unknown investigations return
  404; invalid vocabulary, bucket, order or limit values return 422.
- The query reuses the Event Explorer's filter builder, so the two modules can
  never disagree about which records match.

**Frontend**

- Dedicated `/timeline` module with 24-hour, 7-day, 30-day, custom and all-event
  ranges; older/newer window navigation for relative ranges.
- Clickable density chart: selecting a bucket zooms to that period, with
  earlier/later navigation, widening and a clear-zoom control.
- UTC or local presentation timezone, ascending/descending order, search,
  investigation, category, severity, confidence, source and tag filters.
- Day-grouped chronology with severity-coloured markers, category and severity
  labels, investigation context and timezone-aware times.
- Selecting a marker opens an in-page detail panel with record metadata and links
  to the full event and its investigation; the page never substitutes a mock
  detail.
- Rendering is bounded: at most 80 rows initially with an explicit "show more"
  control, and the density chart is condensed to at most 72 bars.
- Loading skeletons, error/retry, empty states, truncation warning and a note
  when no events fall inside the range.
- The investigation workspace embeds a compact chronology (six most recent
  events, real total, link into the scoped full timeline). The overview module
  readiness and navigation now mark Timeline as available.

**Tests**

- Backend timeline suite covers chronological ordering from out-of-order
  writes, identical timestamps, date-range filtering and bounds, case scoping
  and missing cases, all inherited filters, day buckets, automatic bucket
  selection, truncation, empty responses, parameter validation and deletion
  visibility.
- Frontend model tests cover stable ordering, non-mutation, date grouping in
  both directions, UTC formatting, invalid timestamps, preset windows, bucket
  geometry (hour/day/week/month) and density condensation.
- Existing application-shell and overview tests were updated for the newly
  available module; Phase 1–3 suites continue to pass.

---

## Files created or changed in Phase 4

**Backend (new)**

- `app/schemas/timeline.py`
- `app/services/timeline.py`
- `app/api/routes/timeline.py`
- `tests/test_timeline.py`

**Backend (changed)**

- `app/main.py` — mounts the timeline router

**Frontend (new)**

- `lib/api/timeline.ts`
- `features/timeline/TimelinePage.tsx`
- `features/timeline/{model,hooks}.ts`
- `features/timeline/components/InvestigationTimelinePanel.tsx`
- `features/timeline/model.test.ts`

**Frontend (changed)**

- `App.tsx` — `/timeline` route
- `lib/navigation.ts` — Timeline available (Phase 4)
- `lib/version.ts` — milestone label
- `features/investigations/InvestigationDetailPage.tsx` — timeline panel
- `test/{eventBackend,investigationBackend,mockBackend}.ts` — timeline responses
- `App.test.tsx`, `features/overview/OverviewPage.test.tsx` — module readiness

**Docs**

- `README.md` — Phase 4 scope, timeline endpoint and rules
- `DEVELOPMENT_STATUS.md` — this file

---

## Cumulative test results

| Command | Result |
| --- | --- |
| `pytest` (backend) | **Pass** — 101 tests (87 Phase 1–4 + 14 evidence) |
| `ruff check .` (backend) | **Pass** |
| `tsc --noEmit` (frontend, strict) | **Pass** |
| `vitest run` (frontend) | **Pass** — 9 files, 53 tests |
| `vite build` | **Pass** — 431.41 kB JS / 34.54 kB CSS (125.51 kB / 7.11 kB gzip) |
| `npm run verify` | **Pass** — exit 0 |

## Live verification (Phase 4)

- Restarted the real backend; `/api/timeline` returned 200 against the existing
  workspace without any migration or data change.
- Created a temporary case with five events recorded out of chronological order,
  including two events sharing one timestamp.
- `GET /api/timeline?order=asc&bucket=day` returned the five events oldest-first,
  with identical-timestamp events in a stable id order and daily buckets
  `12-01:1, 12-02:1, 12-03:1, 12-04:2`.
- Case-scoped descending request reported `total 5`, `returned 2`,
  `truncated true`; severity filtering returned only the critical record.
- In the running interface: markers rendered grouped by day, selecting a marker
  opened its real record detail, clicking the `12-04` density bar narrowed the
  range to `2026-12-04 00:00 — 2026-12-05 00:00` with hourly density and two
  events, and the investigation workspace showed the embedded timeline
  (`5 events in this case`) with links to the full timeline.
- No console errors were produced by the timeline. The temporary case was deleted
  and the workspace returned to zero investigations and zero events.

### Phase 5 — Evidence Management

Evidence is now a first-class, investigation-scoped record with secure local
storage and integrity verification.

**Backend**

- Schema `0004` introduces `evidence` and `evidence_tags`, with foreign keys
  to `investigations` (cascade delete) and `evidence` (set null on duplicate
  source), plus indexes on investigation, import time, type, status, integrity,
  SHA-256 and investigation+imported time.
- `POST /api/investigations/{id}/evidence` accepts multipart uploads with a
  25 MiB limit, title/description/type/source/notes/tags/metadata fields.
- Files are streamed into an application-controlled data directory under a
  generated 32-byte hex filename; the original filename is metadata only.
  Extensions, MIME sniffing, path traversal, symlink traversal and oversized
  uploads are rejected before storage.
- SHA-256 is computed while streaming. Duplicate content within a case is
  detected and linked via `duplicate_of_id`.
- `GET /api/evidence` lists with investigation, search, type, status, integrity,
  tags, import-date range, sorting and pagination. `GET /api/evidence/stats`
  reports totals, bytes, recent imports, duplicates, type/integrity breakdowns
  and top tags.
- `GET /api/evidence/{id}/content` serves safe inline previews only (text up
  to 256 KiB or images up to 5 MiB); every other type returns 415.
  `GET /api/evidence/{id}/download` returns the original file with its original
  filename.
- `POST /api/evidence/{id}/verify` recomputes SHA-256 and size and reports
  `verified`, `modified` or `missing`, with an explicit limitation statement.
  `DELETE /api/evidence/{id}` removes the database row and stored file.

**Frontend**

- `/evidence` registry with search, type/status/integrity filters, tag and
  date-range filters, sorting, pagination and a dense table.
- `/evidence/:id` detail with safe text or image preview, metadata, SHA-256,
  tags, integrity badge, verify and delete actions, and an explicit
  unsupported-preview message for other formats.
- Investigation workspace embeds an evidence panel with counts, integrity
  overview and recent records.
- Navigation and module readiness mark Evidence as available.

**Tests**

- Backend evidence suite covers ingestion, hashing, duplicate handling, path
  traversal, oversize and invalid content, verification of unchanged, modified
  and missing files, safe content/download responses, listing filters,
  statistics, scoping, cascade deletion and migration baselining.
- Frontend typecheck, Vitest (9 files, 53 tests) and production build pass.

### Phase 6 — Log Analysis

Log analysis is now a working module for importing, normalising, searching and
examining structured and unstructured log records.

**Backend**

- Schema `0005`/`0006` introduce `log_imports` and `log_records`.
- `POST /api/logs/import` accepts a multipart upload with an investigation id,
  detects encoding and format, streams the file (25 MiB limit), parses it and
  stores normalized records with original text and parsed fields.
- Parsers for plain text, JSON Lines, JSON, CSV and common syslog/application
  formats. Malformed lines produce warnings instead of aborting.
- `GET /api/logs` filters by investigation, search, severity, source, host,
  application, category, import id and timestamp range, with sorting and
  pagination.
- `GET /api/logs/stats` reports totals, severity distribution, top sources,
  hosts and messages, daily volume and import counts.
- `POST /api/logs/{id}/convert-to-event` creates an investigation event from a
  log record (or returns the existing conversion), preserving source reference
  `log:<id>`.

**Frontend**

- `/logs` module with import dialog, filters, dense record table, pagination,
  record detail panel, raw record view, parsed fields and conversion action.
- Analysis summary panel with severity distribution and top sources.
- Navigation and module readiness mark Log Analysis as available.

**Tests**

- Backend suite passes (101 tests). Ruff clean.
- Frontend typecheck, Vitest (9 files, 53 tests) and production build pass.

### Phase 7 — Network Analysis

Passive network analysis now imports authorised PCAP/PCAPNG captures and
presents normalized packet records and statistics.

**Backend**

- Schema `0007`/`0008` introduce `network_datasets` and `network_records`.
- `POST /api/network/import` accepts a multipart upload with an investigation
  id, parses classic PCAP and PCAPNG captures in pure Python and stores packet
  metadata only.
- Extracts Ethernet, IPv4/IPv6, TCP, UDP, ICMP, DNS queries, HTTP metadata and
  TLS SNI where present.
- `GET /api/network` filters by dataset, investigation, protocol, source and
  destination IP, port, search and timestamp range, with pagination.
- `GET /api/network/stats` reports protocol distribution, top endpoints and
  ports and daily volume.
- `POST /api/network/{id}/convert-to-event` converts a packet observation into
  an investigation event.

**Frontend**

- `/network` module with capture import dialog, filters, packet table,
  pagination, record detail panel and conversion action.
- Capture summary with protocol, endpoint and port statistics.
- Navigation and module readiness mark Network Analysis as available.

**Tests**

- Backend suite passes (101 tests). Ruff clean.
- Frontend typecheck, Vitest (9 files, 53 tests) and production build pass.

### Phase 8 — Correlation Engine

Correlation now links records across modules using explainable heuristics.

**Backend**

- `GET /api/correlation` gathers events, logs, network records and evidence for
  an investigation (or the whole workspace) and returns links and clusters.
- Links are derived from direct conversions, shared IP addresses, shared
  domains, shared tags and temporal proximity.

**Frontend**

- `/correlation` module runs correlation and displays clusters and links with
  reasons and scores.

### Phase 9 — Reports

Reporting now aggregates stored investigation data into Markdown reports.

**Backend**

- `GET /api/reports` generates a Markdown report for an investigation or the
  whole workspace, including counts and records.

**Frontend**

- `/reports` module generates, previews and downloads Markdown reports.

### Phase 10 — Settings

Settings now exposes workspace configuration and version information.

**Frontend**

- `/settings` module displays application, API, milestone, environment and
  database schema details.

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
5. Events cannot be undated (schema requirement), so "missing timestamp"
   handling is explicit rejection at write time and `undated: 0` on read, not a
   separate undated lane.
6. The timeline is derived on every request; there is no materialised index or
   cache. This keeps it consistent with events but costs a grouped query over
   the filtered set for very large workspaces.
7. Phase 3 limitations still apply: free-form event types, no audit trail, no
   event reassignment, search excludes tags/metadata, and the case delete
   confirmation does not enumerate cascaded events.
8. The desktop bundle still does not start the backend itself (Phase 10);
   installer artifacts were not produced in this phase.

## Next phase (not started)

Phase 5 — Evidence Management. Awaiting authorisation.
