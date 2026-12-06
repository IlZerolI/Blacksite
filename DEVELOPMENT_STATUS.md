# BLACKSITE — Development Status

**Current milestone:** Phase 1 — Project Foundation (complete)
**Application version:** 0.1.0
**API version:** 1

Phase 1 is complete and verified: the Tauri desktop shell launches, the local
FastAPI backend serves the API on loopback, SQLite is initialised and reported
through the interface, and the design system, scripts, tests and documentation
are in place. No Phase 2 functionality has been started.

---

## Milestone log

### M1.1 — Repository and environment inspection

- Repository: empty (no source, no git history) with only tooling metadata.
- Environment: Windows 11 (Git Bash), Node 24.18, npm 11.16, Bun 1.4.2,
  Python 3.13.14, git 2.56, WebView2 runtime present.
- Rust was **not** installed. Installed rustup via winget and added the
  `stable-x86_64-pc-windows-gnu` toolchain because no MSVC C++ build tools are
  present. The GNU toolchain needed binutils: installed WinLibs (POSIX threads,
  UCRT) to supply `dlltool.exe` and the MinGW linker.

### M1.2 — Backend foundation

- FastAPI application factory (`app.main:create_app`) with lifespan-managed
  database bootstrap and disposal.
- Configuration: pydantic-settings, `BLACKSITE_` env prefix, `.env` support,
  loopback-only host validation, SQLite-only database URL validation,
  platform data directory resolution.
- Structured logging: text or JSON formatter, request-id context variable,
  uvicorn access logs replaced by own request logging.
- Error handling: `ApiError` hierarchy plus handlers for validation, HTTP and
  unexpected errors, all returning one JSON envelope with a request id.
- Middleware: request id propagation (`X-Request-ID`), timing and access logs.
- Persistence: SQLAlchemy 2 declarative base with constraint naming convention,
  SQLite engine with `foreign_keys`, WAL, `synchronous=NORMAL`, busy timeout,
  idempotent schema initialisation, `app_metadata` schema-version table,
  connectivity inspection (round-trip query, tables, file size, latency).
- API: `/api/health`, `/api/health/database`, `/api/system/info`, `/api`,
  OpenAPI at `/api/docs`; CORS restricted to desktop origins and the Vite dev
  server.

### M1.3 — Frontend foundation and design system

- Vite + React 19 + TypeScript (strict, `noUncheckedIndexedAccess`) + Tailwind
  CSS v4 with a token-based dark workstation theme (near-black surfaces,
  charcoal panels, hairline borders, restrained crimson accent, signal colours).
- Application shell: fixed sidebar with grouped navigation, technical header
  with section context, live UTC clock, build/phase chip and connection
  indicator, scrollable dense content area.
- Reusable primitives: Panel, Badge, Button, Alert, EmptyState, PageHeader,
  Spinner, StatusDot, ErrorBoundary.
- Navigation model covering all eleven target modules with explicit phase and
  status; only Overview is active, every planned module is rendered disabled
  (`aria-disabled`, no link) with its milestone label.
- API client: typed fetch wrapper, 8s timeout, abort support, error
  normalisation into `ApiError` (network, timeout, HTTP envelope).
- `BackendStatusProvider`: parallel health/database/system polling every 15s,
  focus/visibility refresh, stale-response protection, online/degraded/offline
  derivation.
- Overview page: live status tiles, system information, database diagnostics,
  module readiness matrix and an honest empty investigations state.

### M1.4 — Desktop shell

- Tauri 2 application (`src-tauri`) with a 1440×900 dark window (min 1024×640),
  strict CSP limited to the app origin plus the local backend, minimal
  capability set (`core:default` only — no shell/filesystem permissions),
  generated icon set and a release profile tuned for size.
- Dev/build pipeline wired to Vite (`beforeDevCommand`, `beforeBuildCommand`,
  `devUrl`, `frontendDist`).
- The library crate type is `rlib` (desktop only). With the MinGW toolchain the
  default `staticlib`/`cdylib` types made the linker emit a shared library whose
  export table overflows (`error: export ordinal too large`); those types are
  only needed for mobile targets.

### M1.5 — Tooling and documentation

- Root scripts: `setup`, `dev`, `dev:desktop`, `dev:web`, `dev:backend`,
  `desktop`, `test`, `test:backend`, `test:web`, `lint:backend`, `typecheck`,
  `build:web`, `build:desktop`, `verify`.
- Python venv resolution shared by the dev and task scripts; no global installs.
- README (installation, running, verification, structure, configuration, API,
  security posture) and this status file.

---

## Files created

**Backend**

- `backend/pyproject.toml`, `backend/requirements.txt`,
  `backend/requirements-dev.txt`, `backend/.env.example`
- `backend/app/__init__.py`, `backend/app/main.py`
- `backend/app/core/{config,logging,errors,middleware}.py`
- `backend/app/db/{base,session,init_db}.py`
- `backend/app/db/models/{system.py,__init__.py}`
- `backend/app/api/{schemas,deps}.py`
- `backend/app/api/routes/{health,system}.py`
- `backend/tests/{conftest,test_health,test_database,test_config}.py`

**Frontend**

- `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`,
  `frontend/index.html`, `frontend/.env.example`
- `frontend/src/{main.tsx,App.tsx,vite-env.d.ts}`
- `frontend/src/styles/globals.css`
- `frontend/src/lib/{cn,format,navigation,runtime,version}.ts`
- `frontend/src/lib/api/{client,endpoints,types}.ts`
- `frontend/src/providers/BackendStatusProvider.tsx`
- `frontend/src/hooks/useUtcClock.ts`
- `frontend/src/components/ErrorBoundary.tsx`
- `frontend/src/components/layout/{AppShell,Sidebar,Header,ConnectionStatus}.tsx`
- `frontend/src/components/ui/{Alert,Badge,Button,EmptyState,PageHeader,Panel,Spinner,StatusDot}.tsx`
- `frontend/src/features/overview/OverviewPage.tsx` and
  `features/overview/components/{StatusTile,DetailRows,SystemPanel,DatabasePanel,ModuleReadinessPanel}.tsx`
- `frontend/src/features/system/NotFoundPage.tsx`
- `frontend/src/test/{setup,mockBackend}.ts`
- Suites: `lib/api/client.test.ts`, `App.test.tsx`,
  `features/overview/OverviewPage.test.tsx`

**Desktop / tooling**

- `src-tauri/{Cargo.toml,build.rs,tauri.conf.json,app-icon.svg}`
- `src-tauri/src/{main.rs,lib.rs}`
- `src-tauri/capabilities/default.json`, `src-tauri/icons/*`
- `scripts/{setup,backend-dev,backend-task,python}.mjs`
- `package.json`, `.gitignore`, `README.md`, `DEVELOPMENT_STATUS.md`

## Dependencies added

**Backend (`requirements*.txt` ranges):** fastapi 0.165, uvicorn 0.55
(standard extras), sqlalchemy 2.1, pydantic 2.14, pydantic-settings 2.16;
dev: pytest 8.4, httpx 0.29, ruff 0.17.

**Frontend:** react 19, react-dom 19, react-router-dom 7, lucide-react, clsx,
tailwind-merge; dev: vite 8, @vitejs/plugin-react, typescript 5, tailwindcss 4,
@tailwindcss/vite, vitest 5, jsdom, @testing-library/react,
@testing-library/dom, @testing-library/user-event, @testing-library/jest-dom,
@types/react, @types/react-dom, @types/node.

**Desktop:** @tauri-apps/cli 2, concurrently; Rust: tauri 2, tauri-build 2,
serde 1, serde_json 1.

**Machine toolchain (not project dependencies):** rustup + stable GNU
toolchain, WinLibs POSIX/UCRT binutils.

## Tests executed

| Command | Result |
| --- | --- |
| `pytest` (backend, 23 tests) | **Pass** — 23 passed, 1 third-party deprecation warning |
| `ruff check .` (backend) | **Pass** |
| `tsc --noEmit` (frontend, strict) | **Pass** |
| `vitest run` (frontend, 12 tests) | **Pass** — 3 files, 12 tests |
| `vite build` (frontend) | **Pass** — 322.75 kB JS / 21.95 kB CSS (102 kB / 5.3 kB gzip) |
| `npm run verify` (typecheck + both suites + UI build) | **Pass** — exit 0 |
| `cargo build` (Tauri debug) | **Pass** — `src-tauri/target/debug/blacksite.exe` (37s incremental) |
| Desktop launch | **Pass** — window process started and its webview fetched `/api/health`, `/api/health/database`, `/api/system/info` (HTTP 200, 11–19 ms) |
| Backend startup + database init | **Pass** — `%APPDATA%\BLACKSITE\blacksite.db`, schema `0001`, table `app_metadata` |

Backend test coverage includes: liveness contract, request-id propagation,
database connectivity facts, system info, 404/422 error envelopes, CORS
allow/reject, schema creation and idempotency, persistence across engine
restarts, SQLite pragmas, failure reporting for an unavailable database, and
configuration guards (loopback host, SQLite-only URLs, CORS defaults, env
overrides).

Frontend test coverage includes: API client success/error/network/timeout
paths, shell + navigation rendering, disabled planned modules, live connection
indicator, overview facts from the backend, degraded database state, offline
state with retry, and the honest empty-investigations state.

## Verified behaviour

- Backend boots on `127.0.0.1:8756`, initialises
  `C:\Users\Zero\AppData\Roaming\BLACKSITE\blacksite.db` (schema `0001`,
  table `app_metadata`), logs the initialisation and reports it through the API.
- The Tauri window starts (`[blacksite] desktop shell BLACKSITE v0.1.0 starting`)
  and its webview renders the Overview from live API responses — the backend log
  shows the three calls made by the window with no CORS rejection.
- Requests are logged with method, path, status and duration; responses carry
  `X-Request-ID`.
- All displayed values come from backend responses; the only intentional
  placeholder-free areas are the module readiness table (static roadmap data)
  and the empty investigations state, which is labelled Phase 2 and has a
  disabled action.

## Known issues

1. **Bundled desktop app does not start the backend yet.** In development the
   backend is started by `npm run dev:desktop` (`dev:backend`). Packaging the
   Python runtime as a Tauri sidecar is scheduled with hardening (Phase 10).
   Until then a packaged build needs the backend running separately.
2. **GNU toolchain linker warning** during `cargo build`:
   `.rsrc merge failure: multiple non-default manifests` (Tauri's manifest plus
   MinGW's default). The resulting binary builds and launches correctly; the
   warning is a toolchain artifact, not a project defect. An MSVC toolchain
   avoids it.
3. `pytest` emits one third-party `StarletteDeprecationWarning` from FastAPI's
   test client about `httpx2`; it does not affect behaviour.
4. Installer artifacts (`tauri build` NSIS/MSI) were not produced in this pass —
   only the desktop binary was built and launched. Bundling belongs to Phase 10.

## Remaining work in Phase 1

- [x] Repository/environment inspection
- [x] Project structure, Tauri 2, React/TS/Vite, FastAPI
- [x] Frontend/backend communication and status indicator
- [x] SQLite + SQLAlchemy initialisation and connectivity check
- [x] Configuration management, structured logging, error handling
- [x] Design tokens, shell, sidebar, header, content layout
- [x] Development scripts, README, automated tests
- [x] Desktop shell build and launch verification

Phase 1 is closed. Installer packaging and backend sidecar bundling remain part
of Phase 10 (Hardening and Release) by design.

## Next phase (not started)

Phase 2 — Investigation Management: Investigation entity, CRUD API, search and
filters, investigation details page, form validation, persistence tests. Awaiting
authorisation before implementation.
