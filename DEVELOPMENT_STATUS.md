# BLACKSITE — Development Status

**Current milestone:** Phase 3 — Event Management & Explorer (complete)
**Application version:** 0.1.0
**API version:** 1
**Database schema:** 0003

Phases 1 (foundation), 2 (investigation management) and 3 (event management and
explorer) are implemented and verified. Timelines, evidence, correlation and
reporting are **not** started.

---

## Phase 3 summary

Events are now first-class records inside investigations. They are stored in
SQLite with validated categories, severities, confidence levels, sources, tags
and structured metadata, exposed through a filtered API, and reviewed in a
dedicated Event Explorer, on each investigation workspace and on the overview.

### Database

- New `events` table:
  - `id` — UUID primary key (string, 36)
  - `investigation_id` — foreign key to `investigations.id`, `ON DELETE CASCADE`
  - `title`, `description`, `event_type`
  - `category`, `severity`, `confidence`, `source_type` — string enums with
    CHECK constraints
  - `occurred_at`, `created_at`, `updated_at` — UTC timestamps
  - `source_name`, `source_reference`, `location`
  - `metadata` — JSON object, validated before storage
  - Indexes on investigation, occurred/created/updated timestamps, category,
    severity, confidence, source type, and a composite
    `(investigation_id, occurred_at)` index
- New `event_tags` table — normalised tags (`event_id`, `tag`) with cascade
  deletion and an index on `tag`, so tag filtering is exact and indexable.
- Migration `0003` creates both tables. Migration `0002` workspaces upgrade in
  place; no workspace is ever recreated or wiped. Foreign-key enforcement makes
  orphan events impossible and cascades event deletion when an investigation is
  deleted.

### API

Implemented in `backend/app/api/routes/events.py`, `services/events.py` and
`schemas/event.py`. Business logic (filtering, sorting, stats, writability
checks, transactions) lives in the service layer.

| Method | Path                               | Behaviour |
| ------ | ---------------------------------- | --------- |
| GET    | `/api/investigations/{id}/events`  | Scoped list; 404 for an unknown investigation |
| POST   | `/api/investigations/{id}/events`  | Create inside a case (201); rejects archived cases |
| GET    | `/api/events`                      | Global list with all filters, sorting and pagination |
| GET    | `/api/events/stats`                | Total, last 7 days, high, critical, severity/category counts, top tags; optional `investigation_id` |
| GET    | `/api/events/{id}`                 | Event with its investigation summary |
| PATCH  | `/api/events/{id}`                 | Partial update; rejects nulls, empty payloads and investigation reassignment |
| DELETE | `/api/events/{id}`                 | Permanent delete (204) |

Filters: investigation, search (title + description, wildcards escaped), category,
event type (case-insensitive), severity, confidence, source type, repeated tags
(any match), and an occurred-at date range. Sorting: occurred at, created at,
updated at, severity. Pagination matches Phase 2 (`page`, `page_size`, `total`,
`total_pages`).

Validation: UTC timestamps (naive input treated as UTC), plausible year range
1970–2100, trimmed required fields, enum rejection, normalised tags (lower case,
deduplicated, 20 × 32 characters, restricted character set), and structured
metadata (JSON object, ≤25 keys, depth ≤3, ≤8 KB). Errors use the shared
envelope (`validation_error`, `investigation_not_found`, `event_not_found`,
`investigation_archived`, `invalid_date_range`).

Archived investigations are read-only for event writes (409
`investigation_archived`) while their events remain readable. Tags are loaded
with `selectinload` and lists join investigations up front to avoid N+1 queries.

### Frontend

- **Event Explorer** (`/events`): dense registry with search, investigation,
  category, severity, confidence, source, tag and date-range filters; five sort
  modes; pagination; severity quick-filter chips with live counts; top-tag chips;
  loading skeletons; error and retry; empty states for both "no events" and "no
  matches"; notice after a successful creation.
- **Record event dialog**: investigation selection (locked when launched from a
  case), title, description, category, event type with suggestions, local
  date/time (stored as UTC), severity, confidence, source type/name/reference,
  location, tags and JSON metadata. Client validation, per-field server error
  mapping, focus trap, Escape handling and focus restoration.
- **Event detail** (`/events/:id`): description, event metadata, investigation
  link, occurred/created/updated timestamps, source provenance, tags, severity,
  confidence, expandable structured metadata, inline editing that preserves
  creation time and unsaved input on failure, and permanent delete with
  confirmation.
- **Investigation workspace**: an Events panel with real totals, high+critical
  count, records added in the last 7 days, category distribution with
  proportional bars, severity distribution, five most recent events, a record
  button pre-bound to the case, and a link into the explorer scoped to that
  investigation. Archived cases show the panel as read-only.
- **Overview**: real event totals, events added in the last 7 days, high and
  critical counts, and the five most recent events with links to event and case.
- Navigation: Event Explorer is an available Phase 3 module; Timeline and later
  modules remain visibly disabled.
- Reused the existing `Modal`, `ConfirmDialog`, `Field`, `Panel`, `Badge`,
  `DetailRows` primitives and the shared API error handling. No new dependencies.

---

## Files created or changed in Phase 3

**Backend (new)**

- `app/db/models/event.py`
- `app/schemas/event.py`
- `app/services/events.py`
- `app/api/routes/events.py`
- `tests/test_events.py`

**Backend (changed)**

- `app/db/models/enums.py` — event categories, severities, confidence levels,
  source types and ranks
- `app/db/models/__init__.py` — registers `Event`, `EventTag`
- `app/db/migrations.py` — schema `0003`, event tables
- `app/main.py` — mounts global and investigation-scoped event routers
- `tests/test_health.py`, `tests/test_investigations.py` — schema `0003` and
  migration ledger expectations

**Frontend (new)**

- `lib/api/events.ts`, `lib/datetime.ts`
- `features/events/{EventsExplorerPage,EventDetailPage}.tsx`
- `features/events/{meta,errors,form,hooks}.ts`
- `features/events/components/{EventTable,EventFields,CreateEventDialog,EventEditForm,InvestigationEventsPanel}.tsx`
- `features/overview/components/EventsPanel.tsx`
- Tests: `EventsExplorerPage.test.tsx`, `EventDetailPage.test.tsx`,
  `InvestigationEvents.test.tsx`, `test/eventBackend.ts`

**Frontend (changed)**

- `App.tsx` — `/events` and `/events/:eventId` routes
- `lib/navigation.ts` — Event Explorer available (Phase 3)
- `lib/version.ts` — milestone label
- `features/overview/OverviewPage.tsx` — event panel
- `features/investigations/InvestigationDetailPage.tsx` — events section
- `test/mockBackend.ts`, `test/investigationBackend.ts` — event endpoints
- `App.test.tsx`, `features/overview/OverviewPage.test.tsx` — updated
  expectations and event coverage

**Docs**

- `README.md` — phase scope, schema `0003`, event endpoints and rules
- `DEVELOPMENT_STATUS.md` — this file

---

## Tests executed

| Command | Result |
| --- | --- |
| `pytest` (backend) | **Pass** — 75 tests |
| `ruff check .` (backend) | **Pass** |
| `tsc --noEmit` (frontend, strict) | **Pass** |
| `vitest run` (frontend) | **Pass** — 8 files, 40 tests |
| `vite build` | **Pass** — 407.31 kB JS / 32.04 kB CSS (120 kB / 6.8 kB gzip) |
| `npm run verify` | **Pass** — exit 0 |

New backend coverage (30 tests): create defaults/full payloads and persistence,
missing investigation, archived investigation rejection, scalar/enum/unknown
field validation, date parsing and bounds, tag normalisation and limits, metadata
shape/size/depth validation, investigation-scoped listing, global investigation
filter, search, category/severity/confidence/source/event-type filters, tag
filtering (including repeated tags), date range and invalid range, occurred and
severity sorting, updated-at sorting, pagination, 404 envelopes, update semantics
(created_at preserved, tags/metadata replaced, reassignment refused, null/empty
patch refused), archived read-only behaviour, tag cleanup on delete, cascade
delete with investigations, global and scoped stats, fresh database tables,
restart persistence, Phase 2 → Phase 3 migration without data loss, and direct
foreign-key rejection of orphan events.

New frontend coverage (15 tests): registry rendering with all classifications,
empty state, severity quick filter, workspace pre-filter link, creation with
client validation and persistence, server field errors, load failure retry,
pagination, detail metadata/metadata JSON/source display, edit preserving
creation time, delete confirmation and navigation, missing event, workspace
counts and recent events, and recording an event pre-bound to a case.

Regression: all Phase 1 and Phase 2 tests still pass; module readiness and
database summaries were updated for schema `0003`.

## Live verification

- The real workspace migrated on startup: `applying migration 0003 (events)`
  against the existing Phase 2 database; schema `0003` with tables
  `app_metadata, event_tags, events, investigations, schema_migrations`.
- Created a case and event through the Event Explorer dialog; verified
  classification, source, tags and metadata were stored, event time converted to
  UTC, and the registry, severity chips and top-tag chips updated.
- Opened the event detail page; edited title, severity and location; confirmed
  `created_at` was preserved, `updated_at` advanced, and the notice appeared.
- Created a second event from the investigation workspace with a locked
  investigation; confirmed counts, category distribution, severity distribution
  and recent list updated.
- Overview showed `2 recorded across the workspace`, high 1 / critical 0, and
  both recent events with links.
- Deleted an event from its detail page and returned to the explorer with one
  event remaining.
- Archived the case: event reads still worked (200) while a patch returned 409
  `investigation_archived`. Restored the case, then deleted it; its events
  cascaded to zero (`/api/events/stats` total 0). No verification records remain.

## Known limitations

1. The Event Explorer caps investigation selection at 100 cases (the existing
   investigations list limit) when choosing a parent case.
2. Event types are free-form strings rather than a managed vocabulary; this keeps
   ingestion flexible but permits inconsistent naming.
3. Events cannot be moved between investigations by design; correcting a mistake
   requires deleting and re-recording the event.
4. There is no event history/audit trail; edits overwrite the previous values.
5. Search covers title and description only, not metadata or tags (tags have a
   dedicated filter).
6. `recent_7_days` counts records created in the last week, not events whose
   occurred-at timestamp is in the last week.
7. Deleting an investigation permanently deletes its events, as required for
   referential integrity; the delete confirmation names this behaviour implicitly
   but does not list the event count.
8. The desktop bundle still does not start the backend itself (Phase 10 sidecar
   work); installer artifacts were not produced in this phase.

## Next phase (not started)

Phase 4 — Timeline. Awaiting authorisation.
