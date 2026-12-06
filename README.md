# BLACKSITE

BLACKSITE is a local-first desktop workspace for digital investigation and event
intelligence. It is built for defensive, educational and authorised investigative
work: organising investigation records, collecting events, reviewing evidence
provenance and correlating activity.

This repository currently contains **Phase 1 — Project Foundation** and
**Phase 2 — Investigation Management**: a working desktop shell, a local FastAPI
backend, a migrated SQLite workspace, live health/diagnostics reporting, and
full investigation case management (create, search, filter, edit, archive,
restore and delete) with counts feeding the workspace overview.

## Stack

| Layer      | Technology                                        |
| ---------- | ------------------------------------------------- |
| Desktop    | Tauri 2 (Rust)                                    |
| UI         | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide |
| Backend    | Python 3.11+, FastAPI, Pydantic, SQLAlchemy 2     |
| Database   | SQLite (WAL, foreign keys enforced)               |
| Tests      | Pytest (backend), Vitest + React Testing Library  |

The interface never talks to the database directly. It calls the local backend
over HTTP at `http://127.0.0.1:8756`.

## Prerequisites

- **Node.js 20+** and npm
- **Python 3.11+** with the `venv` module
- **Rust** (stable toolchain) and **WebView2** — required only for the desktop
  shell (`npm run dev:desktop`, `npm run build:desktop`). The browser-based
  development mode does not need Rust.

Windows note: Tauri needs a working linker. This repository was built and
verified with the GNU toolchain (`rustup default stable-x86_64-pc-windows-gnu`)
plus WinLibs binutils (`dlltool.exe`, `gcc`, `ld`) on `PATH`; alternatively
install "Desktop development with C++" from the Visual Studio Build Tools and use
the default MSVC toolchain. The library crate type is `rlib` because MinGW
cannot link Tauri's default `staticlib`/`cdylib` output (export table overflow);
mobile targets would add those crate types.

## Installation

```bash
npm run setup
```

`setup` creates `backend/.venv`, installs the backend Python dependencies, and
installs the frontend and desktop Node dependencies.

## Running

```bash
# FastAPI backend + Vite UI (browser development)
npm run dev

# Tauri desktop shell + backend
npm run dev:desktop
```

- UI (dev server): <http://127.0.0.1:1420>
- Backend API: <http://127.0.0.1:8756>
- API documentation: <http://127.0.0.1:8756/api/docs>

Individual processes:

```bash
npm run dev:backend   # FastAPI only
npm run dev:web       # Vite only
npm run desktop       # Tauri only (expects the backend to be running)
```

## Verification

```bash
npm run typecheck                     # TypeScript, strict mode
npm run test:backend                  # Pytest
npm run test:web                      # Vitest + React Testing Library
npm run lint:backend                  # Ruff
npm run build:web                     # Production UI build
npm run build:desktop                 # Tauri installers (Windows/MSI/NSIS)
npm run verify                        # typecheck + both test suites + UI build
```

## Project structure

```
blacksite/
├── backend/                 FastAPI service
│   ├── app/
│   │   ├── api/             Route modules and response schemas
│   │   ├── core/            Settings, logging, errors, middleware
│   │   ├── db/              Engine, session, models, migrations
│   │   ├── schemas/         Pydantic request/response contracts
│   │   ├── services/        Business logic behind the routes
│   │   └── main.py          Application factory
│   ├── tests/               Pytest suite
│   └── requirements*.txt
├── frontend/                React interface
│   └── src/
│       ├── components/      Layout and design-system primitives
│       ├── features/        Feature modules (overview, investigations)
│       ├── lib/             API clients, formatting, navigation
│       ├── providers/       Backend status context
│       └── styles/          Design tokens (Tailwind theme)
├── src-tauri/               Tauri 2 desktop shell
├── scripts/                 Development and setup scripts
└── DEVELOPMENT_STATUS.md    Phase progress and verification log
```

## Configuration

Backend settings use the `BLACKSITE_` prefix and can be supplied through
`backend/.env` (see `backend/.env.example`):

| Variable                | Default                                   |
| ----------------------- | ----------------------------------------- |
| `BLACKSITE_ENVIRONMENT` | `development`                             |
| `BLACKSITE_API_HOST`    | `127.0.0.1` (loopback only, enforced)     |
| `BLACKSITE_API_PORT`    | `8756`                                    |
| `BLACKSITE_LOG_LEVEL`   | `INFO`                                    |
| `BLACKSITE_LOG_FORMAT`  | `text` (`json` for machine-readable logs) |
| `BLACKSITE_DATABASE_URL`| `sqlite:///<data dir>/blacksite.db`       |
| `BLACKSITE_DATA_DIR`    | Platform application data directory       |

The SQLite database is created on first launch at:

- Windows: `%APPDATA%\BLACKSITE\blacksite.db`
- macOS: `~/Library/Application Support/BLACKSITE/blacksite.db`
- Linux: `~/.local/share/BLACKSITE/blacksite.db`

The frontend reads `VITE_API_BASE_URL` (see `frontend/.env.example`) and falls
back to `http://127.0.0.1:8756`.

## Database schema and migrations

Schema changes are applied by an in-process, ordered migration runner
(`backend/app/db/migrations.py`) and recorded in `schema_migrations`. It replaces
a migration framework: each step is a small idempotent DDL operation, applied once
per workspace, and failures abort startup instead of leaving a half-upgraded
database.

| Version | Contents                                                    |
| ------- | ----------------------------------------------------------- |
| `0001`  | `app_metadata` (schema version, initialisation timestamp)   |
| `0002`  | `investigations` table and its indexes                      |

Phase 1 workspaces (schema `0001`) are baselined automatically and upgraded to
`0002` on the next start without data loss.

## API foundation

| Method | Path                                   | Purpose                                           |
| ------ | -------------------------------------- | ------------------------------------------------- |
| GET    | `/api/health`                          | Liveness, version, uptime                         |
| GET    | `/api/health/database`                 | SQLite connectivity, schema, tables, latency      |
| GET    | `/api/system/info`                     | Runtime, configuration and database details       |
| GET    | `/api/investigations`                  | List with search, filters, sorting, pagination    |
| POST   | `/api/investigations`                  | Create an investigation (201)                     |
| GET    | `/api/investigations/{id}`             | Retrieve one investigation                        |
| PATCH  | `/api/investigations/{id}`             | Update metadata; validates status transitions     |
| POST   | `/api/investigations/{id}/archive`     | Archive (read-only, retained)                     |
| POST   | `/api/investigations/{id}/restore`     | Reopen an archived investigation                  |
| DELETE | `/api/investigations/{id}`             | Permanently delete (204)                          |
| GET    | `/api/investigations/stats`            | Counts used by the workspace overview             |
| GET    | `/api/docs`                            | OpenAPI documentation (interactive)               |

`GET /api/investigations` query parameters:

| Parameter          | Values                                                       |
| ------------------ | ------------------------------------------------------------ |
| `search`           | Case-insensitive title/description match (wildcards literal) |
| `status`           | `open`, `active`, `paused`, `closed`                         |
| `priority`         | `low`, `medium`, `high`, `critical`                          |
| `include_archived` | `true` to include archived cases                             |
| `sort`             | `created_at`, `updated_at`, `priority`, `title`              |
| `order`            | `asc`, `desc`                                                |
| `page`, `page_size`| 1-based page; page size 1–100 (default 20)                   |

Investigation rules:

- Titles are required (1–200 characters), descriptions up to 5000 characters,
  and both are trimmed.
- Status changes are validated: a `closed` case may only be reopened to `open`
  or stay closed; other statuses may move between `open`, `active`, `paused` and
  `closed`.
- Archived cases are read-only until restored; they are excluded from the
  default list and from status counts, and are reported separately in stats.
- `updated_at` advances on every accepted change; all timestamps are UTC and
  returned as ISO-8601 with `Z`.

Errors use one envelope everywhere:

```json
{
  "error": {
    "code": "not_found",
    "message": "The requested resource was not found.",
    "details": null,
    "request_id": "0f2c…"
  }
}
```

Every response carries `X-Request-ID`, and requests are logged with method,
path, status and duration.

## Security posture

- The backend refuses to bind anything except loopback addresses.
- CORS allows only the Tauri origins and the local Vite dev server.
- Database access is parameterised through SQLAlchemy; the schema is created
  with a stable constraint naming convention.
- SQLite runs with `foreign_keys=ON`, WAL journaling and a busy timeout.
- No shell, filesystem or process capabilities are granted to the desktop
  webview; `src-tauri/capabilities/default.json` contains `core:default` only.
- The desktop shell applies a Content-Security-Policy limiting scripts to the
  application origin and network access to the local backend.
- No telemetry, no remote calls, no hardcoded secrets.

## Scope

Phase 2 implements investigation records only. Events, timelines, evidence, log
analysis, network analysis, correlation and reporting are not implemented;
their navigation entries are visibly disabled and labelled with their milestone
so the interface never implies unimplemented capabilities. See
`DEVELOPMENT_STATUS.md` for the current milestone and the roadmap.
