import { vi } from "vitest";

import type {
  DatabaseInfo,
  DatabaseHealthResponse,
  HealthResponse,
  SystemInfoResponse,
} from "../lib/api/types";
import type {
  Investigation,
  InvestigationListResponse,
  InvestigationStats,
} from "../lib/api/investigations";
import type { EventListResponse, EventStats } from "../lib/api/events";
import type {
  EvidenceListResponse,
  EvidenceStats,
} from "../lib/api/evidence";
import type {
  LogListResponse,
  LogStats,
} from "../lib/api/logs";
import type {
  NetworkListResponse,
  NetworkStats,
} from "../lib/api/network";

export function createDatabaseInfo(overrides: Partial<DatabaseInfo> = {}): DatabaseInfo {
  return {
    connected: true,
    engine: "sqlite",
    location: "C:/Users/analyst/AppData/Roaming/BLACKSITE/blacksite.db",
    schema_version: "0004",
    tables: [
      "app_metadata",
      "evidence",
      "evidence_tags",
      "event_tags",
      "events",
      "investigations",
      "schema_migrations",
    ],
    size_bytes: 24576,
    latency_ms: 0.42,
    error: null,
    ...overrides,
  };
}

export const HEALTH: HealthResponse = {
  status: "ok",
  service: "BLACKSITE",
  version: "0.1.0",
  environment: "test",
  api_version: "1",
  started_at: "2026-12-06T10:00:00+00:00",
  uptime_seconds: 125,
};

export function systemInfo(database: DatabaseInfo = createDatabaseInfo()): SystemInfoResponse {
  return {
    name: "BLACKSITE",
    version: "0.1.0",
    environment: "test",
    api_version: "1",
    runtime: {
      python_version: "3.13.14",
      platform: "Windows 11 (AMD64)",
      started_at: HEALTH.started_at,
      uptime_seconds: HEALTH.uptime_seconds,
      desktop_shell: "browser",
    },
    configuration: {
      host: "127.0.0.1",
      port: 8756,
      log_level: "INFO",
      log_format: "text",
      data_dir: "C:/Users/analyst/AppData/Roaming/BLACKSITE",
      cors_origins: ["http://127.0.0.1:1420"],
    },
    database,
  };
}

export const EMPTY_STATS: InvestigationStats = {
  total: 0,
  archived: 0,
  open: 0,
  active: 0,
  paused: 0,
  closed: 0,
};

export const EMPTY_LIST: InvestigationListResponse = {
  items: [],
  page: 1,
  page_size: 20,
  total: 0,
  total_pages: 0,
};

export const EMPTY_EVENT_STATS: EventStats = {
  total: 0,
  recent_7_days: 0,
  high: 0,
  critical: 0,
  by_severity: {},
  by_category: {},
  top_tags: [],
};

export const EMPTY_EVENT_LIST: EventListResponse = {
  items: [],
  page: 1,
  page_size: 5,
  total: 0,
  total_pages: 0,
};

export const EMPTY_EVIDENCE_STATS: EvidenceStats = {
  total: 0,
  total_bytes: 0,
  recent_7_days: 0,
  duplicates: 0,
  by_type: {},
  by_integrity: {},
  top_tags: [],
};

export const EMPTY_EVIDENCE_LIST: EvidenceListResponse = {
  items: [],
  page: 1,
  page_size: 20,
  total: 0,
  total_pages: 0,
};

export const EMPTY_LOG_STATS: LogStats = {
  total: 0,
  by_severity: {},
  top_sources: [],
  top_hosts: [],
  top_messages: [],
  volume: [],
  parse_warnings: 0,
  imports: 0,
};

export const EMPTY_LOG_LIST: LogListResponse = {
  items: [],
  page: 1,
  page_size: 25,
  total: 0,
  total_pages: 0,
};

export const EMPTY_NETWORK_STATS: NetworkStats = {
  total: 0,
  by_protocol: {},
  top_sources: [],
  top_destinations: [],
  top_ports: [],
  volume: [],
  datasets: 0,
};

export const EMPTY_NETWORK_LIST: NetworkListResponse = {
  items: [],
  page: 1,
  page_size: 50,
  total: 0,
  total_pages: 0,
};

export const SAMPLE_INVESTIGATION: Investigation = {
  id: "0f4f4f4f-1111-4222-8333-444455556666",
  title: "Operation Nightfall",
  description: "Review of authentication failures on the file server.",
  status: "active",
  priority: "high",
  created_at: "2026-12-05T09:00:00+00:00",
  updated_at: "2026-12-06T10:30:00+00:00",
  archived_at: null,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export interface MockBackendOptions {
  database?: Partial<DatabaseInfo>;
  investigationStats?: InvestigationStats;
  investigationList?: InvestigationListResponse;
  eventStats?: EventStats;
  eventList?: EventListResponse;
}

/** Install a fetch mock that answers the overview's endpoints. */
export function mockBackendFetch(options: MockBackendOptions = {}) {
  const database = createDatabaseInfo(options.database);
  const databaseHealth: DatabaseHealthResponse = {
    status: database.connected ? "ok" : "degraded",
    database,
  };
  const stats = options.investigationStats ?? EMPTY_STATS;
  const list = options.investigationList ?? EMPTY_LIST;
  const eventStats = options.eventStats ?? EMPTY_EVENT_STATS;
  const eventList = options.eventList ?? EMPTY_EVENT_LIST;

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();

    if (url.includes("/api/investigations/stats")) return json(stats);
    if (url.includes("/api/investigations")) return json(list);
    if (url.includes("/api/timeline"))
      return json({
        events: [],
        total: 0,
        returned: 0,
        truncated: false,
        range_start: null,
        range_end: null,
        bucket: "month",
        buckets: [],
        undated: 0,
      });
    if (url.includes("/api/events/stats")) return json(eventStats);
    if (url.includes("/api/events")) return json(eventList);
    if (url.includes("/api/evidence/stats")) return json(EMPTY_EVIDENCE_STATS);
    if (url.includes("/api/evidence")) return json(EMPTY_EVIDENCE_LIST);
    if (url.includes("/api/logs/stats")) return json(EMPTY_LOG_STATS);
    if (url.includes("/api/logs")) return json(EMPTY_LOG_LIST);
    if (url.includes("/api/network/stats")) return json(EMPTY_NETWORK_STATS);
    if (url.includes("/api/network")) return json(EMPTY_NETWORK_LIST);
    if (url.includes("/api/correlation"))
      return json({ investigation_id: null, clusters: [], links: [], total_nodes: 0, total_links: 0 });
    if (url.includes("/api/reports"))
      return json({ title: "Report", investigation_id: null, markdown: "# Report", counts: {} });
    if (url.endsWith("/api/health/database")) return json(databaseHealth);
    if (url.endsWith("/api/health")) return json(HEALTH);
    if (url.endsWith("/api/system/info")) return json(systemInfo(database));

    return json(
      { error: { code: "not_found", message: "Not found", details: null, request_id: null } },
      404,
    );
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
