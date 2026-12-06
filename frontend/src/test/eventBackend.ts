import { vi } from "vitest";

import type {
  EventCategory,
  EventConfidence,
  EventListResponse,
  EventRecord,
  EventSeverity,
  EventSourceType,
  EventStats,
} from "../lib/api/events";
import type { TimelineBucketWidth } from "../lib/api/timeline";
import type { Investigation } from "../lib/api/investigations";

let sequence = 0;

export function makeEventRecord(
  investigation: Pick<Investigation, "id" | "title">,
  overrides: Partial<EventRecord> = {},
): EventRecord {
  sequence += 1;
  const stamp = new Date(Date.UTC(2026, 11, 4, 12, 0, sequence)).toISOString();
  return {
    id: `event-${String(sequence).padStart(4, "0")}`,
    investigation_id: investigation.id,
    investigation: { id: investigation.id, title: investigation.title },
    title: `Event ${sequence}`,
    description: "Synthetic event used by the test suite.",
    category: "general",
    event_type: "general",
    occurred_at: stamp,
    severity: "informational",
    confidence: "unverified",
    source_type: "manual",
    source_name: "",
    source_reference: "",
    location: "",
    tags: [],
    metadata: {},
    created_at: stamp,
    updated_at: stamp,
    ...overrides,
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function validationError(location: string, message: string): Response {
  return json(
    {
      error: {
        code: "validation_error",
        message: "Request validation failed.",
        details: [{ location: ["body", location], message, type: "value_error" }],
        request_id: null,
      },
    },
    422,
  );
}

function notFound(kind: "event" | "investigation", id: string): Response {
  return json(
    {
      error: {
        code: `${kind}_not_found`,
        message: `${kind === "event" ? "Event" : "Investigation"} '${id}' was not found.`,
        details: null,
        request_id: null,
      },
    },
    404,
  );
}

export const SEVERITY_RANK: Record<EventSeverity, number> = {
  informational: 1,
  low: 2,
  medium: 3,
  high: 4,
  critical: 5,
};

export function statsOfEvents(events: EventRecord[]): EventStats {
  const stats: EventStats = {
    total: events.length,
    recent_7_days: events.length,
    high: 0,
    critical: 0,
    by_severity: {
      informational: 0,
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    },
    by_category: {
      general: 0,
      digital: 0,
      network: 0,
      system: 0,
      communication: 0,
      financial: 0,
      location: 0,
      document: 0,
      other: 0,
    },
    top_tags: [],
  };

  const tags = new Map<string, number>();
  for (const event of events) {
    stats.by_severity[event.severity] = (stats.by_severity[event.severity] ?? 0) + 1;
    stats.by_category[event.category] = (stats.by_category[event.category] ?? 0) + 1;
    if (event.severity === "high") stats.high += 1;
    if (event.severity === "critical") stats.critical += 1;
    for (const tag of event.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  }

  stats.top_tags = [...tags.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 8)
    .map(([tag, count]) => ({ tag, count }));

  return stats;
}

function listResponse(events: EventRecord[], url: URL): EventListResponse {
  const investigationId = url.searchParams.get("investigation_id");
  const search = url.searchParams.get("search")?.toLowerCase() ?? "";
  const category = url.searchParams.get("category");
  const severity = url.searchParams.get("severity");
  const confidence = url.searchParams.get("confidence");
  const sourceType = url.searchParams.get("source_type");
  const tags = url.searchParams.getAll("tag");
  const occurredFrom = url.searchParams.get("occurred_from");
  const occurredTo = url.searchParams.get("occurred_to");
  const sort = url.searchParams.get("sort") ?? "occurred_at";
  const order = url.searchParams.get("order") ?? "desc";
  const page = Number(url.searchParams.get("page") ?? "1");
  const pageSize = Number(url.searchParams.get("page_size") ?? "20");

  let filtered = [...events];
  if (investigationId) {
    filtered = filtered.filter((event) => event.investigation_id === investigationId);
  }
  if (category) filtered = filtered.filter((event) => event.category === category);
  if (severity) filtered = filtered.filter((event) => event.severity === severity);
  if (confidence) filtered = filtered.filter((event) => event.confidence === confidence);
  if (sourceType) filtered = filtered.filter((event) => event.source_type === sourceType);
  if (tags.length > 0) {
    filtered = filtered.filter((event) => event.tags.some((tag) => tags.includes(tag)));
  }
  if (search) {
    filtered = filtered.filter(
      (event) =>
        event.title.toLowerCase().includes(search) ||
        event.description.toLowerCase().includes(search),
    );
  }
  if (occurredFrom) {
    filtered = filtered.filter((event) => event.occurred_at >= occurredFrom);
  }
  if (occurredTo) {
    filtered = filtered.filter((event) => event.occurred_at <= occurredTo);
  }

  filtered.sort((left, right) => {
    let result: number;
    if (sort === "severity") {
      result = SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity];
    } else if (sort === "created_at") {
      result = left.created_at.localeCompare(right.created_at);
    } else if (sort === "updated_at") {
      result = left.updated_at.localeCompare(right.updated_at);
    } else {
      result = left.occurred_at.localeCompare(right.occurred_at);
    }
    return order === "asc" ? result : -result;
  });

  const total = filtered.length;
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    page,
    page_size: pageSize,
    total,
    total_pages: total === 0 ? 0 : Math.ceil(total / pageSize),
  };
}

export interface EventBackend {
  investigations: Investigation[];
  events: EventRecord[];
  requests: { method: string; url: string; body?: unknown }[];
  fetchMock: ReturnType<typeof vi.fn>;
}

/** Install an in-memory investigations + events API on top of fetch. */
export function mockEventBackend(
  options: { investigations?: Investigation[]; events?: EventRecord[] } = {},
): EventBackend {
  const investigations = (options.investigations ?? []).map((item) => ({ ...item }));
  const events = (options.events ?? []).map((event) => ({
    ...event,
    investigation: { ...event.investigation },
    tags: [...event.tags],
    metadata: { ...event.metadata },
  }));
  const requests: { method: string; url: string; body?: unknown }[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string" ? input : input.toString(),
      "http://127.0.0.1:8756",
    );
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body
      ? (JSON.parse(String(init.body)) as Record<string, unknown>)
      : undefined;
    requests.push({ method, url: `${url.pathname}${url.search}`, body });

    if (url.pathname === "/api/timeline" && method === "GET") {
      const scoped = url.searchParams.get("investigation_id");
      if (scoped && !investigations.some((item) => item.id === scoped)) {
        return notFound("investigation", scoped);
      }
      const from = url.searchParams.get("occurred_from");
      const to = url.searchParams.get("occurred_to");
      const requested = url.searchParams.get("bucket") ?? "auto";
      const width: TimelineBucketWidth = requested === "auto" ? "day" : (requested as TimelineBucketWidth);
      const order = url.searchParams.get("order") === "desc" ? "desc" : "asc";
      const limit = Number(url.searchParams.get("limit") ?? "1000");

      const filtered = events
        .filter((event) => !scoped || event.investigation_id === scoped)
        .filter((event) => !from || event.occurred_at >= from)
        .filter((event) => !to || event.occurred_at <= to)
        .sort((left, right) => {
          const result =
            left.occurred_at.localeCompare(right.occurred_at) ||
            left.id.localeCompare(right.id);
          return order === "asc" ? result : -result;
        });

      const returned = filtered.slice(0, limit);
      const counts = new Map<string, number>();
      for (const event of filtered) {
        const key =
          width === "hour"
            ? `${event.occurred_at.slice(0, 13)}:00:00Z`
            : width === "month"
              ? event.occurred_at.slice(0, 7)
              : width === "week"
                ? event.occurred_at.slice(0, 10)
                : event.occurred_at.slice(0, 10);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }

      return json({
        events: returned,
        total: filtered.length,
        returned: returned.length,
        truncated: filtered.length > returned.length,
        range_start: filtered[0]?.occurred_at ?? null,
        range_end: filtered[filtered.length - 1]?.occurred_at ?? null,
        bucket: width,
        buckets: [...counts.entries()]
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, count]) => ({ key, count })),
        undated: 0,
      });
    }

    const eventStats = url.pathname === "/api/events/stats";
    if (eventStats && method === "GET") {
      const scoped = url.searchParams.get("investigation_id");
      const scopedEvents = scoped
        ? events.filter((event) => event.investigation_id === scoped)
        : events;
      return json(statsOfEvents(scopedEvents));
    }

    if (url.pathname === "/api/events" && method === "GET") {
      return json(listResponse(events, url));
    }

    const scopedCreate = url.pathname.match(
      /^\/api\/investigations\/([^/]+)\/events$/,
    );
    if (scopedCreate && method === "POST") {
      const investigationId = decodeURIComponent(scopedCreate[1]!);
      const investigation = investigations.find((item) => item.id === investigationId);
      if (!investigation) return notFound("investigation", investigationId);
      if (investigation.archived_at) {
        return json(
          {
            error: {
              code: "investigation_archived",
              message: "Archived investigations are read-only.",
              details: null,
              request_id: null,
            },
          },
          409,
        );
      }
      if (!body?.title || String(body.title).trim() === "") {
        return validationError("title", "String should have at least 1 character");
      }
      if (String(body.title).trim() === "Server rejects this") {
        return validationError("title", "The server rejected this title.");
      }

      const created = makeEventRecord(investigation, {
        title: String(body.title).trim(),
        description: String(body.description ?? ""),
        category: (body.category as EventCategory | undefined) ?? "general",
        event_type: String(body.event_type ?? "general"),
        occurred_at: String(body.occurred_at ?? new Date().toISOString()),
        severity: (body.severity as EventSeverity | undefined) ?? "informational",
        confidence: (body.confidence as EventConfidence | undefined) ?? "unverified",
        source_type: (body.source_type as EventSourceType | undefined) ?? "manual",
        source_name: String(body.source_name ?? ""),
        source_reference: String(body.source_reference ?? ""),
        location: String(body.location ?? ""),
        tags: (body.tags as string[] | undefined) ?? [],
        metadata: (body.metadata as Record<string, unknown> | undefined) ?? {},
      });
      events.unshift(created);
      return json(created, 201);
    }

    const detailMatch = url.pathname.match(/^\/api\/events\/([^/]+)$/);
    if (detailMatch) {
      const id = decodeURIComponent(detailMatch[1]!);
      const index = events.findIndex((event) => event.id === id);
      const event = index >= 0 ? events[index] : undefined;
      if (!event) return notFound("event", id);

      if (method === "GET") return json(event);

      if (method === "DELETE") {
        events.splice(index, 1);
        return new Response(null, { status: 204 });
      }

      if (method === "PATCH") {
        const parent = investigations.find(
          (item) => item.id === event.investigation_id,
        );
        if (parent?.archived_at) {
          return json(
            {
              error: {
                code: "investigation_archived",
                message: "Archived investigations are read-only.",
                details: null,
                request_id: null,
              },
            },
            409,
          );
        }
        const updated: EventRecord = {
          ...event,
          title: String(body?.title ?? event.title).trim(),
          description: String(body?.description ?? event.description),
          category: (body?.category as EventCategory | undefined) ?? event.category,
          event_type: String(body?.event_type ?? event.event_type),
          occurred_at: String(body?.occurred_at ?? event.occurred_at),
          severity: (body?.severity as EventSeverity | undefined) ?? event.severity,
          confidence:
            (body?.confidence as EventConfidence | undefined) ?? event.confidence,
          source_type:
            (body?.source_type as EventSourceType | undefined) ?? event.source_type,
          source_name: String(body?.source_name ?? event.source_name),
          source_reference: String(body?.source_reference ?? event.source_reference),
          location: String(body?.location ?? event.location),
          tags: (body?.tags as string[] | undefined) ?? event.tags,
          metadata:
            (body?.metadata as Record<string, unknown> | undefined) ?? event.metadata,
          updated_at: new Date().toISOString(),
        };
        events[index] = updated;
        return json(updated);
      }
    }

    const investigationDetail = url.pathname.match(/^\/api\/investigations\/([^/]+)$/);
    if (investigationDetail && method === "GET") {
      const id = decodeURIComponent(investigationDetail[1]!);
      const investigation = investigations.find((item) => item.id === id);
      if (!investigation) return notFound("investigation", id);
      return json(investigation);
    }

    if (url.pathname === "/api/investigations" && method === "GET") {
      const pageSize = Number(url.searchParams.get("page_size") ?? "20");
      return json({
        items: investigations.slice(0, pageSize),
        page: 1,
        page_size: pageSize,
        total: investigations.length,
        total_pages: investigations.length === 0 ? 0 : 1,
      });
    }

    if (url.pathname === "/api/investigations/stats" && method === "GET") {
      return json({
        total: investigations.filter((item) => !item.archived_at).length,
        archived: investigations.filter((item) => item.archived_at).length,
        open: 0,
        active: investigations.length,
        paused: 0,
        closed: 0,
      });
    }

    return json(
      {
        error: {
          code: "not_found",
          message: "Not found",
          details: null,
          request_id: null,
        },
      },
      404,
    );
  });

  vi.stubGlobal("fetch", fetchMock);

  return { investigations, events, requests, fetchMock };
}

export function emptyInvestigation(title = "Operation Nightfall", id = "case-0001"): Investigation {
  return {
    id,
    title,
    description: "Case scope.",
    status: "active",
    priority: "high",
    created_at: "2026-12-01T09:00:00+00:00",
    updated_at: "2026-12-04T09:00:00+00:00",
    archived_at: null,
  };
}
