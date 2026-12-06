import { vi } from "vitest";

import type {
  DatabaseInfo,
  DatabaseHealthResponse,
  HealthResponse,
  SystemInfoResponse,
} from "../lib/api/types";

export function createDatabaseInfo(overrides: Partial<DatabaseInfo> = {}): DatabaseInfo {
  return {
    connected: true,
    engine: "sqlite",
    location: "C:/Users/analyst/AppData/Roaming/BLACKSITE/blacksite.db",
    schema_version: "0001",
    tables: ["app_metadata"],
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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export interface MockBackendOptions {
  database?: Partial<DatabaseInfo>;
}

/** Install a fetch mock that answers the three overview endpoints. */
export function mockBackendFetch(options: MockBackendOptions = {}) {
  const database = createDatabaseInfo(options.database);
  const databaseHealth: DatabaseHealthResponse = {
    status: database.connected ? "ok" : "degraded",
    database,
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();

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
