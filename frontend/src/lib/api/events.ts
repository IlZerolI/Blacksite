import { request } from "./client";
import type { SortOrder } from "./investigations";

export type EventCategory =
  | "general"
  | "digital"
  | "network"
  | "system"
  | "communication"
  | "financial"
  | "location"
  | "document"
  | "other";

export type EventSeverity = "informational" | "low" | "medium" | "high" | "critical";
export type EventConfidence = "unverified" | "low" | "medium" | "high" | "confirmed";
export type EventSourceType = "manual" | "imported" | "other";
export type EventSortField = "occurred_at" | "created_at" | "updated_at" | "severity";

export interface EventInvestigation {
  id: string;
  title: string;
}

export interface EventRecord {
  id: string;
  investigation_id: string;
  investigation: EventInvestigation;
  title: string;
  description: string;
  category: EventCategory;
  event_type: string;
  occurred_at: string;
  severity: EventSeverity;
  confidence: EventConfidence;
  source_type: EventSourceType;
  source_name: string;
  source_reference: string;
  location: string;
  tags: string[];
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface EventListResponse {
  items: EventRecord[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface EventTagCount {
  tag: string;
  count: number;
}

export interface EventStats {
  total: number;
  recent_7_days: number;
  high: number;
  critical: number;
  by_severity: Partial<Record<EventSeverity, number>>;
  by_category: Partial<Record<EventCategory, number>>;
  top_tags: EventTagCount[];
}

export interface EventCreateInput {
  title: string;
  description?: string;
  category?: EventCategory;
  event_type?: string;
  occurred_at: string;
  severity?: EventSeverity;
  confidence?: EventConfidence;
  source_type?: EventSourceType;
  source_name?: string;
  source_reference?: string;
  location?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export type EventUpdateInput = Partial<EventCreateInput>;

export interface EventListParams {
  investigation_id?: string;
  search?: string;
  category?: EventCategory | "";
  event_type?: string;
  severity?: EventSeverity | "";
  confidence?: EventConfidence | "";
  source_type?: EventSourceType | "";
  tags?: string[];
  occurred_from?: string;
  occurred_to?: string;
  sort?: EventSortField;
  order?: SortOrder;
  page?: number;
  page_size?: number;
}

interface CallOptions {
  signal?: AbortSignal;
}

export function toEventQuery(params: EventListParams): string {
  const query = new URLSearchParams();

  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.investigation_id) query.set("investigation_id", params.investigation_id);
  if (params.category) query.set("category", params.category);
  if (params.event_type?.trim()) query.set("event_type", params.event_type.trim());
  if (params.severity) query.set("severity", params.severity);
  if (params.confidence) query.set("confidence", params.confidence);
  if (params.source_type) query.set("source_type", params.source_type);
  for (const tag of params.tags ?? []) {
    if (tag.trim()) query.append("tag", tag.trim());
  }
  if (params.occurred_from) query.set("occurred_from", params.occurred_from);
  if (params.occurred_to) query.set("occurred_to", params.occurred_to);
  if (params.sort) query.set("sort", params.sort);
  if (params.order) query.set("order", params.order);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));

  const serialised = query.toString();
  return serialised ? `?${serialised}` : "";
}

function eventPath(id: string): string {
  return `/api/events/${encodeURIComponent(id)}`;
}

export const eventsApi = {
  list: (params: EventListParams = {}, options: CallOptions = {}) =>
    request<EventListResponse>(`/api/events${toEventQuery(params)}`, {
      signal: options.signal,
    }),

  stats: (investigationId?: string, options: CallOptions = {}) => {
    const query = investigationId
      ? `?investigation_id=${encodeURIComponent(investigationId)}`
      : "";
    return request<EventStats>(`/api/events/stats${query}`, { signal: options.signal });
  },

  get: (id: string, options: CallOptions = {}) =>
    request<EventRecord>(eventPath(id), { signal: options.signal }),

  create: (investigationId: string, input: EventCreateInput) =>
    request<EventRecord>(
      `/api/investigations/${encodeURIComponent(investigationId)}/events`,
      { method: "POST", body: input },
    ),

  update: (id: string, patch: EventUpdateInput) =>
    request<EventRecord>(eventPath(id), { method: "PATCH", body: patch }),

  remove: (id: string) => request<null>(eventPath(id), { method: "DELETE" }),
};
