import { request } from "./client";
import type {
  EventCategory,
  EventConfidence,
  EventRecord,
  EventSeverity,
  EventSourceType,
} from "./events";
import type { SortOrder } from "./investigations";

export type TimelineBucketWidth = "hour" | "day" | "week" | "month";
export type TimelineBucketRequest = "auto" | TimelineBucketWidth;

export interface TimelineBucket {
  key: string;
  count: number;
}

export interface TimelineResponse {
  events: EventRecord[];
  total: number;
  returned: number;
  truncated: boolean;
  range_start: string | null;
  range_end: string | null;
  bucket: TimelineBucketWidth;
  buckets: TimelineBucket[];
  undated: number;
}

export interface TimelineParams {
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
  order?: SortOrder;
  bucket?: TimelineBucketRequest;
  limit?: number;
}

interface CallOptions {
  signal?: AbortSignal;
}

export function toTimelineQuery(params: TimelineParams): string {
  const query = new URLSearchParams();

  if (params.investigation_id) query.set("investigation_id", params.investigation_id);
  if (params.search?.trim()) query.set("search", params.search.trim());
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
  if (params.order) query.set("order", params.order);
  if (params.bucket) query.set("bucket", params.bucket);
  if (params.limit) query.set("limit", String(params.limit));

  const serialised = query.toString();
  return serialised ? `?${serialised}` : "";
}

export const timelineApi = {
  get: (params: TimelineParams = {}, options: CallOptions = {}) =>
    request<TimelineResponse>(`/api/timeline${toTimelineQuery(params)}`, {
      signal: options.signal,
    }),
};
