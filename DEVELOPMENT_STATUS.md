# BLACKSITE — Development Status

**Current milestone:** Phase 2 — Investigation Management (complete)
**Application version:** 0.1.0
**API version:** 1
**Database schema:** 0002

Phase 1 (foundation) and Phase 2 (investigation management) are implemented and
verified. Events, timelines, evidence and analysis modules are **not** started.

---

## Phase 2 summary

BLACKSITE now manages real investigations end to end: SQLite persistence with a
versioned migration, a validated REST API, and a registry + case workspace in the
desktop interface whose overview counts come from the database.

### Database

- New table `investigations`:
  - `id` — UUID primary key (string, 36)
  - `title` — required, 1–200 characters
  - `description` — required text, default empty, max 5000 characters
  - `status` — enum `open | active | paused | closed`
  - `priority` — enum `low | medium | high | critical`
  - `created_at`, `updated_at` — UTC timestamps, `updated_at` maintained on write
  - `archived_at` — nullable UTC timestamp
  - Indexes on `archived_at`, `status`, `priority`, `created_at`, `updated_at`
- New table `schema_migrations` — ordered migration ledger.
- Migration runner (`app/db/migrations.py`): `0001` (system metadata) and `0002`
  (investigations). Existing Phase 1 workspaces are baselined at `0001` and
  upgraded in place; failures abort startup instead of leaving partial DDL.
- Timestamps are stored in UTC; response models normalise SQLite's naive values to
  timezone-aware ISO-8601 (`…Z`) so the UI never renders a local-time misread.

### API

Implemented in `backend/app/api/routes/investigations.py` on top of
`backend/app/services/investigations.py` (query construction, transitions,
transaction boundaries) and `backend/app/schemas/investigation.py` (validation,
`extra="forbid"`).

| Method | Path                               | Behaviour |
| ------ | ---------------------------------- | --------- |
| GET    | `/api/investigations`              | Search (title + description, wildcards escaped), status/priority filters, archived inclusion, sorting (`created_at`, `updated_at`, `priority`, `title`), ordering, pagination with `total`/`total_pages` |
| GET    | `/api/investigations/stats`        | Non-archived counts by status plus archived count |
| POST   | `/api/investigations`              | Create, 201 |
| GET    | `/api/investigations/{id}`         | Retrieve one |
| PATCH  | `/api/investigations/{id}`         | Partial update; rejects empty/null payloads and invalid status transitions (409) |
| POST   | `/api/investigations/{id}/archive` | Archive, idempotent; hides from default list, keeps all fields |
| POST   | `/api/investigations/{id}/restore` | Reopen, idempotent |
| DELETE | `/api/investigations/{id}`         | Permanent delete, 204 |

- Archived cases are read-only (`409 investigation_archived`) until restored.
- Status transitions: open/active/paused may move between each other and close;
  `closed` may only stay closed or reopen to `open` (`409 invalid_status_transition`
  with `details.allowed`).
- All errors use the Phase 1 envelope with `code`, `message`, `details` and
  `request_id`; missing cases return `404 investigation_not_found`.

### Frontend

- Navigation: **Investigations** is now an available module (Phase 2); the
  remaining modules stay disabled with milestone labels. Header and sidebar
  highlight nested case routes.
- **Registry** (`/investigations`): live table with status/priority badges,
  description snippet, created/updated timestamps, debounced search, status and
  priority filters, four sort modes, archived toggle, manual reload, pagination,
  record count, loading skeleton, error state with retry, and distinct empty
  states for "no records" and "no matches".
- **Creation dialog**: accessible modal (focus trap, Escape, backdrop, restored
  focus), client validation, mapped backend field errors, and list refresh on
  success.
- **Case workspace** (`/investigations/:id`): metadata panel (id, status,
  priority, created, modified, archived), case notes, inline edit form with the
  same validation and backend error mapping, status options constrained to the
  allowed transitions, archive with confirmation, restore, and permanent delete
  with a destructive confirmation. Archived cases render a read-only banner and
  disable editing.
- **Overview**: the placeholder investigations panel is gone. It now shows real
  total/open/active/paused/closed/archived counts, the five most recently
  modified cases as links, a real empty state, and an error state with retry.
- Shared primitives added: `Modal`, `ConfirmDialog`, `Field`, `DetailRows`
  (moved out of the overview feature for reuse).

---

## Files created or changed

**Backend (new)**

- `app/db/models/enums.py`, `app/db/models/investigation.py`
- `app/db/migrations.py`
- `app/schemas/__init__.py`, `app/schemas/investigation.py`
- `app/services/__init__.py`, `app/services/investigations.py`
- `app/api/routes/investigations.py`
- `tests/test_investigations.py`

**Backend (changed)**

- `app/db/init_db.py` — bootstrap now runs migrations; re-exports schema constants
- `app/db/models/__init__.py` — registers `Investigation`
- `app/main.py` — mounts the investigations router
- `tests/test_health.py` — expects schema `0002` and the new table

**Frontend (new)**

- `lib/api/investigations.ts`
- `features/investigations/{InvestigationsPage,InvestigationDetailPage}.tsx`
- `features/investigations/hooks.ts`, `meta.ts`, `errors.ts`
- `features/investigations/components/{InvestigationTable,InvestigationFields,CreateInvestigationDialog,InvestigationEditForm}.tsx`
- `features/overview/components/InvestigationsPanel.tsx`
- `components/ui/{Modal,ConfirmDialog,Field,DetailRows}.tsx`
- Tests: `features/investigations/InvestigationsPage.test.tsx`,
  `features/investigations/InvestigationDetailPage.test.tsx`,
  `test/investigationBackend.ts`

**Frontend (changed)**

- `lib/navigation.ts` — investigations available, prefix-aware route lookup
- `components/layout/Sidebar.tsx` — nested routes keep the module active
- `App.tsx` — registry and case routes
- `features/overview/OverviewPage.tsx` — live investigations panel
- `features/overview/components/{SystemPanel,DatabasePanel}.tsx` — shared DetailRows
- `lib/version.ts` — milestone label
- `test/mockBackend.ts` — investigation fixtures and endpoints
- `App.test.tsx`, `features/overview/OverviewPage.test.tsx` — updated expectations

**Removed**

- `features/overview/components/DetailRows.tsx` (moved to `components/ui`)

No new dependencies were added.

---

## Tests executed

| Command | Result |
| --- | --- |
| `pytest` (backend) | **Pass** — 45 tests (23 foundation + 22 investigation tests), 1 third-party deprecation warning |
| `ruff check .` (backend) | **Pass** |
| `tsc --noEmit` (frontend, strict) | **Pass** |
| `vitest run` (frontend) | **Pass** — 5 files, 25 tests |
| `vite build` | **Pass** — 355.85 kB JS / 30.33 kB CSS (110 kB / 6.5 kB gzip) |
| `npm run verify` | see final run below |

New backend coverage: creation defaults/trimming, required/oversized/unknown-field
validation, enum rejection, pagination and totals, title/description search and
wildcard escaping, status and priority filters, priority and creation sorting,
invalid query parameters, 404 envelopes for every verb, update + timestamp
advance, status transitions (including closed→active rejection), empty/null patch
rejection, archive idempotency and read-only behaviour, restore, permanent delete,
stats counts, persistence across a new app instance, and migration of a synthetic
Phase 1 workspace (schema `0001` → `0002`, ledger rows, no re-application).

New frontend coverage: rendering API records, empty registry, filter request and
no-match state, debounced search, creation with client validation, creation
success refreshing the list, backend field errors inside the dialog, load failure
with retry, detail metadata, inline edit persisting through PATCH, archive with
confirmation then read-only state, delete confirmation returning to the registry,
missing case, real overview counts/recent cases, and the overview empty state.

## Live verification

- Restarting the backend against the existing Phase 1 workspace logged
  `baselined existing workspace at schema version 0001` →
  `applying migration 0002 (investigations)` and reported schema `0002` with
  tables `app_metadata, investigations, schema_migrations`.
- Real API flow executed against `127.0.0.1:8756`: create → patch (title/status) →
  invalid enum rejected → archive (absent from default list, present with
  `include_archived=true`) → restore → stats → delete (204) → stats back to zero.
- Real UI flow in the preview browser: opened the registry, created a case through
  the dialog (list refreshed with real data), opened its workspace, edited the
  title (modified timestamp advanced), archived it (banner shown, edit disabled,
  archived timestamp recorded), then deleted it permanently (redirected to the
  registry).
- Overview checked with two real cases: `2 open in workspace`, total 2, active 1,
  paused 1, and both cases listed under "Recently modified". Those verification
  records were deleted afterwards; the workspace is back to zero records.

## Known limitations

1. Deleting an investigation is permanent and cascades nothing yet because no
   child records exist. When events/evidence arrive they must define explicit
   delete behaviour rather than relying on this endpoint.
2. Investigation metadata only: no events, evidence, tags, owners or attachments.
3. Status transitions are enforced but not auditable — there is no history table
   yet; that belongs with the event/timeline phases.
4. The desktop bundle still does not start the backend itself (Phase 10 sidecar
   work), and installer artifacts were not produced in this phase.
5. `pytest` still emits one third-party `StarletteDeprecationWarning` about
   `httpx2`; it does not affect behaviour.
6. Backend sorting by priority uses an explicit `CASE` expression; new severities
   must be added there as well as in the enum.

## Next phase (not started)

Phase 3 — Event Management and Event Explorer. Awaiting authorisation.
