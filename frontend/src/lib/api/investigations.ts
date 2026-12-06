import { request } from "./client";

export type InvestigationStatus = "open" | "active" | "paused" | "closed";
export type InvestigationPriority = "low" | "medium" | "high" | "critical";
export type InvestigationSortField = "created_at" | "updated_at" | "priority" | "title";
export type SortOrder = "asc" | "desc";

export interface Investigation {
  id: string;
  title: string;
  description: string;
  status: InvestigationStatus;
  priority: InvestigationPriority;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface InvestigationListResponse {
  items: Investigation[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface InvestigationStats {
  total: number;
  archived: number;
  open: number;
  active: number;
  paused: number;
  closed: number;
}

export interface InvestigationCreateInput {
  title: string;
  description?: string;
  status?: InvestigationStatus;
  priority?: InvestigationPriority;
}

export interface InvestigationUpdateInput {
  title?: string;
  description?: string;
  status?: InvestigationStatus;
  priority?: InvestigationPriority;
}

export interface InvestigationListParams {
  search?: string;
  status?: InvestigationStatus | "";
  priority?: InvestigationPriority | "";
  include_archived?: boolean;
  sort?: InvestigationSortField;
  order?: SortOrder;
  page?: number;
  page_size?: number;
}

interface CallOptions {
  signal?: AbortSignal;
}

function toQuery(params: InvestigationListParams): string {
  const query = new URLSearchParams();

  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.status) query.set("status", params.status);
  if (params.priority) query.set("priority", params.priority);
  if (params.include_archived) query.set("include_archived", "true");
  if (params.sort) query.set("sort", params.sort);
  if (params.order) query.set("order", params.order);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));

  const serialised = query.toString();
  return serialised ? `?${serialised}` : "";
}

function investigationPath(id: string, suffix = ""): string {
  return `/api/investigations/${encodeURIComponent(id)}${suffix}`;
}

export const investigationsApi = {
  list: (params: InvestigationListParams = {}, options: CallOptions = {}) =>
    request<InvestigationListResponse>(`/api/investigations${toQuery(params)}`, {
      signal: options.signal,
    }),

  stats: (options: CallOptions = {}) =>
    request<InvestigationStats>("/api/investigations/stats", { signal: options.signal }),

  get: (id: string, options: CallOptions = {}) =>
    request<Investigation>(investigationPath(id), { signal: options.signal }),

  create: (input: InvestigationCreateInput) =>
    request<Investigation>("/api/investigations", { method: "POST", body: input }),

  update: (id: string, patch: InvestigationUpdateInput) =>
    request<Investigation>(investigationPath(id), { method: "PATCH", body: patch }),

  archive: (id: string) =>
    request<Investigation>(investigationPath(id, "/archive"), { method: "POST" }),

  restore: (id: string) =>
    request<Investigation>(investigationPath(id, "/restore"), { method: "POST" }),

  remove: (id: string) => request<null>(investigationPath(id), { method: "DELETE" }),
};
