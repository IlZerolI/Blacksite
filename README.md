# BLACKSITE

BLACKSITE is a local-first desktop workspace for digital investigation and event
intelligence. It is built for defensive, educational and authorised investigative
work: organising investigation records, collecting events, reviewing evidence
provenance and correlating activity.

This repository currently contains **Phase 1 — Project Foundation**: a working
desktop shell, a local FastAPI backend, an initialised SQLite workspace database,
live health/diagnostics reporting and the BLACKSITE design system.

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
│   │   ├── db/              Engine, session, models, initialisation
│   │   └── main.py          Application factory
│   ├── tests/               Pytest suite
│   └── requirements*.txt
├── frontend/                React interface
│   └── src/
│       ├── components/      Layout and design-system primitives
│       ├── features/        Feature modules (overview, …)
│       ├── lib/             API client, formatting, navigation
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

## API foundation

| Method | Path                  | Purpose                                      |
| ------ | --------------------- | -------------------------------------------- |
| GET    | `/api/health`         | Liveness, version, uptime                    |
| GET    | `/api/health/database`| SQLite connectivity, schema, tables, latency |
| GET    | `/api/system/info`    | Runtime, configuration and database details  |
| GET    | `/api/docs`           | OpenAPI documentation (interactive)          |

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

Phase 1 deliberately implements no investigation, event, evidence or analysis
functionality. Navigation entries for later phases are visibly disabled and
labelled with their milestone so the interface never implies unimplemented
capabilities. See `DEVELOPMENT_STATUS.md` for the current milestone and the
roadmap.
