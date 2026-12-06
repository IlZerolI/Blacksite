import { vi } from "vitest";

import type {
  Investigation,
  InvestigationListResponse,
  InvestigationPriority,
  InvestigationStatus,
  InvestigationStats,
} from "../lib/api/investigations";

let sequence = 0;

export function makeInvestigation(overrides: Partial<Investigation> = {}): Investigation {
  sequence += 1;
  const stamp = new Date(Date.UTC(2026, 11, 1, 9, 0, sequence)).toISOString();
  return {
    id: `case-${String(sequence).padStart(4, "0")}`,
    title: `Case ${sequence}`,
    description: "Synthetic case used by the test suite.",
    status: "open",
    priority: "medium",
    created_at: stamp,
    updated_at: stamp,
    archived_at: null,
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

function notFound(id: string): Response {
  return json(
    {
      error: {
        code: "investigation_not_found",
        message: `Investigation '${id}' was not found.`,
        details: null,
        request_id: null,
      },
    },
    404,
  );
}

export function statsOf(items: Investigation[]): InvestigationStats {
  const stats: InvestigationStats = {
    total: 0,
    archived: 0,
    open: 0,
    active: 0,
    paused: 0,
    closed: 0,
  };

  for (const item of items) {
    if (item.archived_at) {
      stats.archived += 1;
      continue;
    }
    stats.total += 1;
    stats[item.status] += 1;
  }

  return stats;
}

function listResponse(items: Investigation[], url: URL): InvestigationListResponse {
  const includeArchived = url.searchParams.get("include_archived") === "true";
  const status = url.searchParams.get("status") as InvestigationStatus | null;
  const priority = url.searchParams.get("priority") as InvestigationPriority | null;
  const search = url.searchParams.get("search")?.toLowerCase() ?? "";
  const page = Number(url.searchParams.get("page") ?? "1");
  const pageSize = Number(url.searchParams.get("page_size") ?? "20");
  const sort = url.searchParams.get("sort") ?? "updated_at";
  const order = url.searchParams.get("order") ?? "desc";

  let filtered = items.filter((item) => includeArchived || item.archived_at === null);
  if (status) filtered = filtered.filter((item) => item.status === status);
  if (priority) filtered = filtered.filter((item) => item.priority === priority);
  if (search) {
    filtered = filtered.filter(
      (item) =>
        item.title.toLowerCase().includes(search) ||
        item.description.toLowerCase().includes(search),
    );
  }

  const rank: Record<InvestigationPriority, number> = {
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };

  filtered = [...filtered].sort((left, right) => {
    let result = 0;
    if (sort === "priority") result = rank[left.priority] - rank[right.priority];
    else if (sort === "title") result = left.title.localeCompare(right.title);
    else if (sort === "created_at") {
      result = left.created_at.localeCompare(right.created_at);
    } else {
      result = left.updated_at.localeCompare(right.updated_at);
    }
    return order === "asc" ? result : -result;
  });

  const total = filtered.length;
  const start = (page - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);

  return {
    items: pageItems,
    page,
    page_size: pageSize,
    total,
    total_pages: total === 0 ? 0 : Math.ceil(total / pageSize),
  };
}

export interface InvestigationBackend {
  items: Investigation[];
  requests: { method: string; url: string; body?: unknown }[];
  fetchMock: ReturnType<typeof vi.fn>;
}

/** Install an in-memory investigations API on top of the global fetch. */
export function mockInvestigationBackend(
  options: { items?: Investigation[] } = {},
): InvestigationBackend {
  const items: Investigation[] = (options.items ?? []).map((item) => ({ ...item }));
  const requests: { method: string; url: string; body?: unknown }[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string" ? input : input.toString(),
      "http://127.0.0.1:8756",
    );
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    requests.push({ method, url: `${url.pathname}${url.search}`, body });

    if (url.pathname === "/api/investigations/stats") {
      return json(statsOf(items));
    }

    // Detail pages embed the events and timeline panels; answer their empty queries.
    if (url.pathname === "/api/timeline") {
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
    }

    if (url.pathname === "/api/events/stats") {
      return json({
        total: 0,
        recent_7_days: 0,
        high: 0,
        critical: 0,
        by_severity: {},
        by_category: {},
        top_tags: [],
      });
    }

    if (url.pathname === "/api/events") {
      return json({ items: [], page: 1, page_size: 5, total: 0, total_pages: 0 });
    }

    if (url.pathname === "/api/evidence/stats") {
      return json({
        total: 0,
        total_bytes: 0,
        recent_7_days: 0,
        duplicates: 0,
        by_type: {},
        by_integrity: {},
        top_tags: [],
      });
    }

    if (url.pathname === "/api/evidence") {
      return json({ items: [], page: 1, page_size: 20, total: 0, total_pages: 0 });
    }

    if (url.pathname === "/api/logs/stats") {
      return json({
        total: 0,
        by_severity: {},
        top_sources: [],
        top_hosts: [],
        top_messages: [],
        volume: [],
        parse_warnings: 0,
        imports: 0,
      });
    }

    if (url.pathname === "/api/logs") {
      return json({ items: [], page: 1, page_size: 25, total: 0, total_pages: 0 });
    }

    if (url.pathname === "/api/network/stats") {
      return json({
        total: 0,
        by_protocol: {},
        top_sources: [],
        top_destinations: [],
        top_ports: [],
        volume: [],
        datasets: 0,
      });
    }

    if (url.pathname === "/api/network/datasets") {
      return json([]);
    }

    if (url.pathname === "/api/network") {
      return json({ items: [], page: 1, page_size: 50, total: 0, total_pages: 0 });
    }

    if (url.pathname === "/api/correlation") {
      return json({ investigation_id: null, clusters: [], links: [], total_nodes: 0, total_links: 0 });
    }

    if (url.pathname === "/api/reports") {
      return json({ title: "Report", investigation_id: null, markdown: "# Report", counts: {} });
    }

    if (url.pathname === "/api/investigations" && method === "GET") {
      return json(listResponse(items, url));
    }

    if (url.pathname === "/api/investigations" && method === "POST") {
      const title = String(body?.title ?? "").trim();
      if (!title) return validationError("title", "String should have at least 1 character");
      if (title.toLowerCase() === "duplicate case") {
        return validationError("title", "An investigation with this title already exists.");
      }
      const created = makeInvestigation({
        title,
        description: String(body?.description ?? ""),
        status: (body?.status as InvestigationStatus | undefined) ?? "open",
        priority: (body?.priority as InvestigationPriority | undefined) ?? "medium",
      });
      items.unshift(created);
      return json(created, 201);
    }

    const archiveMatch = url.pathname.match(
      /^\/api\/investigations\/([^/]+)\/(archive|restore)$/,
    );
    if (archiveMatch && method === "POST") {
      const id = decodeURIComponent(archiveMatch[1]!);
      const action = archiveMatch[2];
      const item = items.find((candidate) => candidate.id === id);
      if (!item) return notFound(id);
      item.archived_at = action === "archive" ? new Date().toISOString() : null;
      return json(item);
    }

    const detailMatch = url.pathname.match(/^\/api\/investigations\/([^/]+)$/);
    if (detailMatch) {
      const id = decodeURIComponent(detailMatch[1]!);
      const index = items.findIndex((candidate) => candidate.id === id);
      const item = index >= 0 ? items[index] : undefined;

      if (!item) return notFound(id);

      if (method === "GET") return json(item);

      if (method === "DELETE") {
        items.splice(index, 1);
        return new Response(null, { status: 204 });
      }

      if (method === "PATCH") {
        if (item.archived_at) {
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
        const nextStatus = body?.status as InvestigationStatus | undefined;
        if (nextStatus && item.status === "closed" && nextStatus !== "closed" && nextStatus !== "open") {
          return json(
            {
              error: {
                code: "invalid_status_transition",
                message: `Cannot move an investigation from 'closed' to '${nextStatus}'.`,
                details: { from: "closed", to: nextStatus, allowed: ["closed", "open"] },
                request_id: null,
              },
            },
            409,
          );
        }
        Object.assign(item, {
          title: (body?.title as string | undefined) ?? item.title,
          description: (body?.description as string | undefined) ?? item.description,
          status: nextStatus ?? item.status,
          priority: (body?.priority as InvestigationPriority | undefined) ?? item.priority,
          updated_at: new Date().toISOString(),
        });
        return json(item);
      }
    }

    return json(
      { error: { code: "not_found", message: "Not found", details: null, request_id: null } },
      404,
    );
  });

  vi.stubGlobal("fetch", fetchMock);

  return { items, requests, fetchMock };
}
