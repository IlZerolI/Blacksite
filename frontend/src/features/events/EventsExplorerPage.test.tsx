import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { EventsExplorerPage } from "./EventsExplorerPage";
import {
  emptyInvestigation,
  makeEventRecord,
  mockEventBackend,
} from "../../test/eventBackend";

function renderExplorer(initialEntry = "/events") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/events" element={<EventsExplorerPage />} />
        <Route path="/events/:eventId" element={<div>Event detail placeholder</div>} />
        <Route path="/investigations/:investigationId" element={<div>Case placeholder</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("event explorer", () => {
  it("renders events with their investigation, classification and source", async () => {
    const investigation = emptyInvestigation();
    mockEventBackend({
      investigations: [investigation],
      events: [
        makeEventRecord(investigation, {
          title: "VPN login from unknown host",
          category: "network",
          severity: "critical",
          confidence: "confirmed",
          source_type: "imported",
          source_name: "Triage export",
          tags: ["perimeter", "vpn"],
        }),
      ],
    });

    renderExplorer();

    expect(await screen.findByText("VPN login from unknown host")).toBeInTheDocument();
    expect(screen.getByText("1 event")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: investigation.title })).toBeInTheDocument();
    expect(screen.getAllByText("Network").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Critical").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Confirmed").length).toBeGreaterThan(0);
    expect(screen.getByText("Triage export")).toBeInTheDocument();
    expect(screen.getAllByText("perimeter").length).toBeGreaterThan(0);
  });

  it("shows an honest empty state when nothing is recorded", async () => {
    mockEventBackend({ investigations: [emptyInvestigation()] });

    renderExplorer();

    expect(await screen.findByText("No events recorded")).toBeInTheDocument();
    expect(screen.getByText("No records")).toBeInTheDocument();
  });

  it("applies a quick severity filter and explains an empty result", async () => {
    const investigation = emptyInvestigation();
    const backend = mockEventBackend({
      investigations: [investigation],
      events: [makeEventRecord(investigation, { title: "Low signal", severity: "low" })],
    });

    renderExplorer();
    await screen.findByText("Low signal");

    await userEvent.click(screen.getByRole("button", { name: /^High/ }));

    expect(await screen.findByText("No events match these filters")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        backend.requests.some((request) => request.url.includes("severity=high")),
      ).toBe(true);
    });
  });

  it("pre-filters by investigation from the workspace link", async () => {
    const first = emptyInvestigation("Operation Nightfall", "case-0001");
    const second = emptyInvestigation("Border audit", "case-0002");
    const backend = mockEventBackend({
      investigations: [first, second],
      events: [
        makeEventRecord(first, { title: "Nightfall event" }),
        makeEventRecord(second, { title: "Border event" }),
      ],
    });

    renderExplorer("/events?investigation_id=case-0001");

    expect(await screen.findByText("Nightfall event")).toBeInTheDocument();
    expect(screen.queryByText("Border event")).toBeNull();
    expect(screen.getByLabelText("Investigation")).toHaveValue("case-0001");
    expect(
      backend.requests.some((request) => request.url.includes("investigation_id=case-0001")),
    ).toBe(true);
  });

  it("records an event through the dialog", async () => {
    const investigation = emptyInvestigation();
    const backend = mockEventBackend({ investigations: [investigation] });

    renderExplorer();
    await screen.findByText("No events recorded");

    await userEvent.click(screen.getAllByRole("button", { name: "Record event" })[0]!);
    const dialog = await screen.findByRole("dialog");

    await userEvent.click(within(dialog).getByRole("button", { name: /Record event/ }));
    expect(await within(dialog).findByText("A title is required.")).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Title/), "Suspicious PowerShell");
    await userEvent.selectOptions(within(dialog).getByLabelText(/Investigation/), investigation.id);
    await userEvent.selectOptions(within(dialog).getByLabelText(/Severity/), "high");
    await userEvent.selectOptions(within(dialog).getByLabelText(/Confidence/), "medium");
    await userEvent.type(within(dialog).getByLabelText(/^Tags/), "endpoint, PowerShell");
    await userEvent.click(within(dialog).getByRole("button", { name: /Record event/ }));

    expect(await screen.findByText("Event recorded")).toBeInTheDocument();
    expect((await screen.findAllByText("Suspicious PowerShell")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("dialog")).toBeNull();

    expect(backend.events).toHaveLength(1);
    expect(backend.events[0]?.investigation_id).toBe(investigation.id);
    expect(backend.events[0]?.severity).toBe("high");
    expect(backend.events[0]?.tags).toEqual(["endpoint", "powershell"]);
  });

  it("keeps the dialog open and shows server field errors", async () => {
    const investigation = emptyInvestigation();
    mockEventBackend({ investigations: [investigation] });

    renderExplorer();
    await userEvent.click((await screen.findAllByRole("button", { name: "Record event" }))[0]!);
    const dialog = await screen.findByRole("dialog");

    await userEvent.type(within(dialog).getByLabelText(/Title/), "Server rejects this");
    await userEvent.selectOptions(within(dialog).getByLabelText(/Investigation/), investigation.id);
    await userEvent.click(within(dialog).getByRole("button", { name: /Record event/ }));

    expect(await within(dialog).findByText("The server rejected this title.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("reports a failed load and retries", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);

    renderExplorer();

    expect(await screen.findByText("Events could not be loaded")).toBeInTheDocument();
    const callsBefore = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });

  it("paginates through a large result set", async () => {
    const investigation = emptyInvestigation();
    const events = Array.from({ length: 30 }, (_, index) =>
      makeEventRecord(investigation, { title: `Bulk event ${index}` }),
    );
    const backend = mockEventBackend({ investigations: [investigation], events });

    renderExplorer();
    await screen.findByText("Bulk event 29");

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(backend.requests.some((request) => request.url.includes("page=2"))).toBe(true);
    });
    expect(await screen.findByText("Bulk event 0")).toBeInTheDocument();
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
  });
});
