import { request } from "./client";
import type {
  DatabaseHealthResponse,
  HealthResponse,
  SystemInfoResponse,
} from "./types";

interface CallOptions {
  signal?: AbortSignal;
}

export const systemApi = {
  health: (options: CallOptions = {}) =>
    request<HealthResponse>("/api/health", { signal: options.signal }),

  databaseHealth: (options: CallOptions = {}) =>
    request<DatabaseHealthResponse>("/api/health/database", {
      signal: options.signal,
    }),

  systemInfo: (options: CallOptions = {}) =>
    request<SystemInfoResponse>("/api/system/info", { signal: options.signal }),
};
