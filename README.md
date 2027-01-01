# BLACKSITE

BLACKSITE is a local-first desktop workspace for digital investigation and event
intelligence. It is built for defensive, educational and authorised investigative
work: organising investigation records, collecting events, reviewing evidence
provenance, importing logs and network captures, correlating activity and
generating reports.

The workspace is implemented across eleven modules: Overview, Investigations,
Event Explorer, Timeline, Evidence, Log Analysis, Network Analysis, File Analysis,
Correlation Engine, Reports and Settings. Data stays on the local machine. The
interface talks only to the local FastAPI backend over loopback HTTP.

## Stack

| Layer      | Technology                                        |
| ---------- | ------------------------------------------------- |
| Desktop    | Tauri 2 (Rust)                                    |
| UI         | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide |
| Backend    | Python 3.11+, FastAPI, Pydantic, SQLAlchemy 2     |
| Database   | SQLite (WAL, foreign keys enforced)               |

The interface never talks to the database directly. It calls the local backend
over HTTP at `http://127.0.0.1:8756`.

## Prerequisites

- **Node.js 20+** and npm
- **Python 3.11+** with the `venv` module
- **Rust** (stable toolchain) and **WebView2**  -  required only for the desktop
  shell (`npm run dev:desktop`, `npm run build:desktop`). The browser-based
  development mode does not need Rust.

Windows note: Tauri needs a working linker. The desktop shell was built with the
GNU toolchain (`rustup default stable-x86_64-pc-windows-gnu`) plus WinLibs
binutils (`dlltool.exe`, `gcc`, `ld`) on `PATH`; alternatively install
"Desktop development with C++" from the Visual Studio Build Tools and use the
default MSVC toolchain. The library crate type is `rlib` because MinGW cannot
link Tauri's default `staticlib`/`cdylib` output (export table overflow);
mobile targets would add those crate types.

## Installation (first time only)

```bash
npm run setup
```

`setup` creates `backend/.venv`, installs the backend Python dependencies, and
installs the frontend and desktop Node dependencies.

## Start the server and the client

The quickest way  -  one command starts the backend server and the browser client
together:

```bash
npm run dev
```

Wait until both lines `[api]` and `[web]` show that they are ready, then open:

- Client (UI): <http://127.0.0.1:1420>
- Server (API): <http://127.0.0.1:8756>
- API documentation: <http://127.0.0.1:8756/api/docs>

Stop both processes with `Ctrl+C` in the terminal.

If you want two separate terminals (for example to restart only one side):

```bash
# Terminal 1  -  backend server only
npm run dev:backend

# Terminal 2  -  web client only
npm run dev:web
```

Start the backend first, then the client. The client shows `OFFLINE` in the
header until the backend answers at `http://127.0.0.1:8756`.

Desktop shell (optional, needs Rust):

```bash
npm run dev:desktop   # Tauri shell + backend
npm run desktop       # Tauri shell only (expects the backend to be running)
```

## Verification

```bash
npm run typecheck                     # TypeScript, strict mode
npm run lint:backend                  # Ruff
npm run build:web                     # Production UI build
npm run verify                        # typecheck + UI build
npm run build:desktop                 # Tauri installers (Windows/MSI/NSIS)
```

The repository currently contains no automated test suite. The backend `pytest`
run collects zero tests and the frontend has no test script. `npm run build:desktop`
was not run during the last check because it needs a Rust toolchain.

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
│   └── requirements*.txt
├── frontend/                React interface
│   └── src/
│       ├── components/      Layout and design-system primitives
│       ├── features/        Feature modules
│       ├── lib/             API clients, formatting, navigation
│       ├── providers/       Backend status context
│       └── styles/          Design tokens (Tailwind theme)
├── src-tauri/               Tauri 2 desktop shell
├── scripts/                 Development and setup scripts
└── DEVELOPMENT_STATUS.md    Module status and known limitations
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
| `BLACKSITE_EVIDENCE_MAX_BYTES` | `52428800` (50 MiB per evidence file) |
| `BLACKSITE_EVIDENCE_TEXT_PREVIEW_BYTES` | `200000` (text preview limit) |

The SQLite database is created on first launch at:

- Windows: `%APPDATA%\BLACKSITE\blacksite.db`
- macOS: `~/Library/Application Support/BLACKSITE/blacksite.db`
- Linux: `~/.local/share/BLACKSITE/blacksite.db`

The frontend reads `VITE_API_BASE_URL` (see `frontend/.env.example`) and falls
back to `http://127.0.0.1:8756`.

## Database schema and migrations

Schema changes are applied by an in-process, ordered migration runner
(`backend/app/db/migrations.py`) and recorded in `schema_migrations`. Each step
is a small idempotent DDL operation, applied once per workspace, and failures
abort startup instead of leaving a half-upgraded database.

| Version | Contents                                                    |
| ------- | ----------------------------------------------------------- |
| `0001`  | `app_metadata` (schema version, initialisation timestamp)   |
| `0002`  | `investigations` table and its indexes                      |
| `0003`  | `events` and `event_tags` tables with their indexes         |
| `0004`  | `evidence` and `evidence_tags` tables with their indexes    |
| `0005`  | `log_imports` table and its indexes                         |
| `0006`  | `log_records` table and its indexes                         |
| `0007`  | `network_datasets` table and its indexes                    |
| `0008`  | `network_records` table and its indexes                     |

Older workspaces are baselined automatically and upgraded step by step on the
next start without data loss; existing records and metadata are retained.
Timeline, correlation, reports and File Analysis add no tables. The timeline is
a read-only projection over `events`, correlation is computed on demand from
stored records, reports are generated on demand, and File Analysis runs in the
browser without uploading or storing files.

## API overview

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
| GET    | `/api/investigations/{id}/events`      | Events belonging to one investigation             |
| POST   | `/api/investigations/{id}/events`      | Record an event inside an investigation (201)     |
| GET    | `/api/events`                          | Global list with search, filters, sorting, pages  |
| GET    | `/api/events/stats`                    | Event counts for the overview and case workspace  |
| GET    | `/api/events/{id}`                     | Retrieve one event with its investigation         |
| PATCH  | `/api/events/{id}`                     | Update an event (investigation is immutable)      |
| DELETE | `/api/events/{id}`                     | Permanently delete an event (204)                 |
| GET    | `/api/timeline`                        | Chronological projection with density buckets     |
| GET    | `/api/evidence`                        | Evidence list with search, filters, sorting, pages |
| GET    | `/api/evidence/stats`                  | Evidence counts and integrity overview            |
| GET    | `/api/evidence/{id}`                   | Retrieve one evidence record                      |
| POST   | `/api/investigations/{id}/evidence`    | Import evidence into a case (multipart, 201)      |
| GET    | `/api/evidence/{id}/content`           | Controlled inline preview (text/image only)       |
| GET    | `/api/evidence/{id}/download`          | Download the stored original file                 |
| POST   | `/api/evidence/{id}/verify`            | Recompute SHA-256 and report integrity            |
| DELETE | `/api/evidence/{id}`                   | Permanently delete evidence and stored file (204) |
| POST   | `/api/logs/import`                     | Import a log file into a case (multipart, 201)    |
| GET    | `/api/logs`                            | Log records with filters, sorting, pagination     |
| GET    | `/api/logs/stats`                      | Log volume, severity and source statistics        |
| GET    | `/api/logs/{id}`                       | Retrieve one log record                           |
| POST   | `/api/logs/{id}/convert-to-event`      | Convert a log record into an event (201)          |
| POST   | `/api/network/import`                  | Import a PCAP/PCAPNG dataset (multipart, 201)     |
| GET    | `/api/network/datasets`                | List imported network datasets                    |
| GET    | `/api/network`                         | Network records with filters and pagination       |
| GET    | `/api/network/stats`                   | Protocol, endpoint and volume statistics          |
| GET    | `/api/network/{id}`                    | Retrieve one network record                       |
| POST   | `/api/network/{id}/convert-to-event`   | Convert a network record into an event (201)      |
| GET    | `/api/correlation`                     | Explainable links and clusters across records     |
| GET    | `/api/reports`                         | Markdown report for one case or the workspace     |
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

`GET /api/events` query parameters:

| Parameter          | Values                                                        |
| ------------------ | ------------------------------------------------------------- |
| `investigation_id` | Restrict to one case (also used by `/stats`)                   |
| `search`           | Case-insensitive title/description match (wildcards literal)   |
| `category`         | `general`, `digital`, `network`, `system`, `communication`, `financial`, `location`, `document`, `other` |
| `event_type`       | Free-form type, matched case-insensitively                     |
| `severity`         | `informational`, `low`, `medium`, `high`, `critical`           |
| `confidence`       | `unverified`, `low`, `medium`, `high`, `confirmed`             |
| `source_type`      | `manual`, `imported`, `other`                                  |
| `tag`              | Repeatable; matches events carrying any listed tag             |
| `occurred_from`    | ISO-8601 lower bound on the event time                         |
| `occurred_to`      | ISO-8601 upper bound on the event time                         |
| `sort`             | `occurred_at`, `created_at`, `updated_at`, `severity`          |
| `order`            | `asc`, `desc`                                                  |
| `page`, `page_size`| 1-based page; page size 1–100 (default 20)                     |

Event rules:

- Every event belongs to an existing investigation. The association is set on
  creation and cannot be changed by an update.
- Titles are required (1–200 characters), event types 1–80, descriptions up to
  5000; tags are normalised to lower case, deduplicated and limited to 20 × 32
  characters.
- Structured metadata must be a JSON object of at most 25 keys, nested no deeper
  than three levels and no larger than 8 KB; it is stored as descriptive data
  only and never interpreted or executed.
- Source information distinguishes manual, imported and other documented
  sources. Source names and references are metadata; BLACKSITE does not open,
  parse or execute imported content.
- Severity and confidence are independent: severity describes impact, confidence
  describes how well supported the record is.
- Archived investigations are read-only for events; their existing events remain
  readable. Deleting an investigation deletes its events through the database
  foreign key.

`GET /api/timeline` query parameters:

| Parameter          | Values                                                        |
| ------------------ | ------------------------------------------------------------- |
| `investigation_id` | Restrict to one case (404 when it does not exist)             |
| `search`           | Title/description match (wildcards literal)                   |
| `category`, `event_type`, `severity`, `confidence`, `source_type` | Same vocabularies as `/api/events` |
| `tag`              | Repeatable; matches events carrying any listed tag            |
| `occurred_from`, `occurred_to` | ISO-8601 bounds; an inverted range is rejected (`invalid_date_range`) |
| `order`            | `asc` (default) or `desc`                                     |
| `bucket`           | `auto`, `hour`, `day`, `week`, `month`                        |
| `limit`            | 1–2000, default 1000; a larger match is reported as truncated |

Timeline rules:

- Every timeline entry is a real event record; the timeline never invents,
  merges or rewrites entries and never changes `occurred_at`.
- Events with identical timestamps are ordered by their stable id, so repeated
  requests return the same sequence in either direction.
- `occurred_at` is required by the event schema, so undated events cannot exist;
  the response reports `undated: 0` explicitly rather than guessing a time.
- Buckets are counts over all matching events, not only the returned page. The
  client may click a bucket to narrow the range, and it caps rendered rows with
  an explicit "show more" control instead of mounting thousands of nodes.
- `auto` chooses hourly buckets for spans up to two days, daily up to 62 days,
  weekly up to 400 days, and monthly beyond that.

Feature limits and behaviour:

- **Evidence** files default to a 50 MiB limit (`BLACKSITE_EVIDENCE_MAX_BYTES`).
  Files are stored under generated names in the BLACKSITE data directory.
  Text previews are limited to 200,000 bytes and images to PNG, JPEG, GIF and
  WebP. Other types are download-only.
- **Log Analysis** accepts plain text, JSON Lines, JSON, CSV and common
  syslog/application formats, with a 25 MiB limit per import. Malformed lines
  become warnings instead of aborting the import.
- **Network Analysis** parses classic PCAP and PCAPNG in pure Python, with a
  100 MiB limit per import and a 200,000 packet cap. It stores packet metadata
  only and never executes payloads.
- **Correlation** is heuristic and explainable: links come from direct
  conversions, shared IP addresses, shared domains, shared tags and temporal
  proximity, and each link reports its reason and score.
- **Reports** are generated in Markdown on demand. Each section includes up to
  200 of the most recent items.
- **File Analysis** runs entirely in the browser. It shows file metadata,
  SHA-256 hashes and small text previews for selected files. Nothing is uploaded
  or stored in the workspace database.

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

All eleven modules are available: Overview, Investigations, Event Explorer,
Timeline, Evidence, Log Analysis, Network Analysis, File Analysis, Correlation
Engine, Reports and Settings. See `DEVELOPMENT_STATUS.md` for module details and
known limitations.

Use BLACKSITE only with data you own or are authorised to examine.
