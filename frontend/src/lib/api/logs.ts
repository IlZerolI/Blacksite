import { getApiBaseUrl, request } from "./client";
import type { SortOrder } from "./investigations";

export type LogSeverity =
  | "trace"
  | "debug"
  | "info"
  | "notice"
  | "warning"
  | "error"
  | "critical"
  | "alert"
  | "emergency"
  | "unknown";

export interface LogRecord {
  id: string;
  investigation_id: string;
  import_id: string;
  timestamp: string | null;
  severity: LogSeverity;
  source: string;
  host: string;
  application: string;
  category: string;
  message: string;
  original_record: string;
  parsed_fields: Record<string, unknown>;
  converted_event_id: string | null;
  created_at: string;
}

export interface LogImport {
  id: string;
  investigation_id: string;
  filename: string;
  file_size: number;
  encoding: string;
  detected_format: string;
  sha256: string;
  total_records: number;
  imported_records: number;
  failed_records: number;
  warnings: string[];
  status: string;
  started_at: string;
  completed_at: string | null;
}

export interface LogListResponse {
  items: LogRecord[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface LogStats {
  total: number;
  by_severity: Partial<Record<LogSeverity, number>>;
  top_sources: { value: string; count: number }[];
  top_hosts: { value: string; count: number }[];
  top_messages: { value: string; count: number }[];
  volume: { date: string; count: number }[];
  parse_warnings: number;
  imports: number;
}

export interface LogListParams {
  investigation_id?: string;
  search?: string;
  severity?: LogSeverity | "";
  source?: string;
  host?: string;
  application?: string;
  category?: string;
  import_id?: string;
  occurred_from?: string;
  occurred_to?: string;
  sort?: "timestamp" | "created_at" | "severity" | "source" | "host";
  order?: SortOrder;
  page?: number;
  page_size?: number;
}

export interface LogConvertInput {
  title?: string;
  description?: string;
  category?: string;
  event_type?: string;
  occurred_at?: string;
  severity?: string;
  confidence?: string;
  source_name?: string;
  source_reference?: string;
  location?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export function toLogQuery(params: LogListParams): string {
  const query = new URLSearchParams();
  if (params.investigation_id) query.set("investigation_id", params.investigation_id);
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.severity) query.set("severity", params.severity);
  if (params.source?.trim()) query.set("source", params.source.trim());
  if (params.host?.trim()) query.set("host", params.host.trim());
  if (params.application?.trim()) query.set("application", params.application.trim());
  if (params.category?.trim()) query.set("category", params.category.trim());
  if (params.import_id) query.set("import_id", params.import_id);
  if (params.occurred_from) query.set("occurred_from", params.occurred_from);
  if (params.occurred_to) query.set("occurred_to", params.occurred_to);
  if (params.sort) query.set("sort", params.sort);
  if (params.order) query.set("order", params.order);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));
  const serialised = query.toString();
  return serialised ? `?${serialised}` : "";
}

export const logsApi = {
  list: (params: LogListParams = {}) =>
    request<LogListResponse>(`/api/logs${toLogQuery(params)}`),
  stats: (investigationId?: string) => {
    const query = investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : "";
    return request<LogStats>(`/api/logs/stats${query}`);
  },
  get: (id: string) => request<LogRecord>(`/api/logs/${encodeURIComponent(id)}`),
  import: async (investigationId: string, file: File) => {
    const form = new FormData();
    form.append("investigation_id", investigationId);
    form.append("file", file, file.name);
    return request<LogImport>("/api/logs/import", {
      method: "POST",
      formData: form,
      timeoutMs: 120_000,
    });
  },
  convert: (id: string, input: LogConvertInput = {}) =>
    request<unknown>(`/api/logs/${encodeURIComponent(id)}/convert-to-event`, {
      method: "POST",
      body: input,
    }),
};

export function logContentUrl(): string {
  return `${getApiBaseUrl()}/api/logs`;
}
