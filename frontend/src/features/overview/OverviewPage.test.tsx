import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { AppBody } from "../../App";
import {
  EMPTY_EVENT_LIST,
  EMPTY_LIST,
  SAMPLE_INVESTIGATION,
  mockBackendFetch,
} from "../../test/mockBackend";
import type { EventRecord } from "../../lib/api/events";

function renderOverview() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AppBody />
    </MemoryRouter>,
  );
}

describe("overview page", () => {
  it("renders database and runtime facts from the backend", async () => {
    mockBackendFetch();
    renderOverview();

    expect(await screen.findByText("0004")).toBeInTheDocument();
    expect(
      screen.getByText(
        "app_metadata, evidence, evidence_tags, event_tags, events, investigations, schema_migrations",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("3.13.14")).toBeInTheDocument();
    expect(screen.getByText("SQLITE OK")).toBeInTheDocument();
    expect(screen.getByText("10 of 11 modules implemented")).toBeInTheDocument();
  });

  it("shows real investigation counts and recent cases", async () => {
    mockBackendFetch({
      investigationStats: {
        total: 4,
        archived: 1,
        open: 1,
        active: 2,
        paused: 1,
        closed: 0,
      },
      investigationList: {
        ...EMPTY_LIST,
        items: [SAMPLE_INVESTIGATION],
        total: 1,
        total_pages: 1,
      },
    });

    renderOverview();

    expect(await screen.findByText("4 open in workspace")).toBeInTheDocument();
    expect(screen.getByText("Recently modified")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: SAMPLE_INVESTIGATION.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open registry/ })).toBeInTheDocument();
  });

  it("shows real event statistics and recent events", async () => {
    const event: EventRecord = {
      id: "event-0001",
      investigation_id: SAMPLE_INVESTIGATION.id,
      investigation: { id: SAMPLE_INVESTIGATION.id, title: SAMPLE_INVESTIGATION.title },
      title: "VPN login from unknown host",
      description: "Successful authentication from an unrecognised address.",
      category: "network",
      event_type: "authentication",
      occurred_at: "2026-12-04T21:15:00+00:00",
      severity: "critical",
      confidence: "high",
      source_type: "imported",
      source_name: "Firewall export",
      source_reference: "fw-2026-12-04.csv#row=42",
      location: "Border firewall",
      tags: ["perimeter"],
      metadata: {},
      created_at: "2026-12-04T21:20:00+00:00",
      updated_at: "2026-12-04T21:20:00+00:00",
    };

    mockBackendFetch({
      eventStats: {
        total: 2,
        recent_7_days: 1,
        high: 1,
        critical: 1,
        by_severity: { high: 1, critical: 1 },
        by_category: { network: 1, digital: 1 },
        top_tags: [{ tag: "perimeter", count: 1 }],
      },
      eventList: {
        ...EMPTY_EVENT_LIST,
        items: [event],
        total: 2,
        total_pages: 1,
      },
    });

    renderOverview();

    expect(await screen.findByText("2 recorded across the workspace")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "VPN login from unknown host" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open explorer/ })).toBeInTheDocument();
  });

  it("reports a degraded database without claiming the workspace is healthy", async () => {
    mockBackendFetch({
      database: {
        connected: false,
        schema_version: null,
        tables: [],
        size_bytes: 0,
        error: "OperationalError: unable to open database file",
      },
    });
    renderOverview();

    const indicator = await screen.findByTestId("connection-status");
    await waitFor(() => expect(within(indicator).getByText("DEGRADED")).toBeInTheDocument());
    expect(screen.getAllByRole("status").some((node) => /OperationalError/.test(node.textContent ?? ""))).toBe(true);
    expect(screen.getByText("FAILED")).toBeInTheDocument();
  });

  it("surfaces an unreachable backend and allows a retry", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    renderOverview();

    const indicator = await screen.findByTestId("connection-status");
    await waitFor(() => expect(within(indicator).getByText("OFFLINE")).toBeInTheDocument());
    expect(
      screen.getAllByRole("alert").some((node) =>
        /Cannot reach the BLACKSITE backend/.test(node.textContent ?? ""),
      ),
    ).toBe(true);

    const callsBeforeRetry = fetchMock.mock.calls.length;
    await userEvent.click(screen.getAllByRole("button", { name: "Retry" })[0]!);

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBeforeRetry);
    });
  });

  it("shows an honest empty investigation state with real counts", async () => {
    mockBackendFetch();
    renderOverview();

    expect(await screen.findByText("No investigations yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create investigation/ })).toBeInTheDocument();
  });
});
