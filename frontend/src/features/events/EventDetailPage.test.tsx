import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { EventDetailPage } from "./EventDetailPage";
import {
  emptyInvestigation,
  makeEventRecord,
  mockEventBackend,
} from "../../test/eventBackend";

function renderDetail(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/events/${id}`]}>
      <Routes>
        <Route path="/events" element={<div>Explorer placeholder</div>} />
        <Route path="/events/:eventId" element={<EventDetailPage />} />
        <Route path="/investigations/:investigationId" element={<div>Case placeholder</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("event detail", () => {
  it("renders full record metadata, source and structured metadata", async () => {
    const investigation = emptyInvestigation();
    const event = makeEventRecord(investigation, {
      title: "Credential dump staged",
      description: "Archive created containing exported credentials.",
      category: "digital",
      event_type: "File Created",
      severity: "high",
      confidence: "confirmed",
      source_type: "imported",
      source_name: "Autopsy export",
      source_reference: "export/2026-12-04/triage.csv#row=18",
      location: "WS-042",
      tags: ["credentials", "staged"],
      metadata: { tool: "triage", rows: 12 },
    });
    mockEventBackend({ investigations: [investigation], events: [event] });

    renderDetail(event.id);

    expect(
      await screen.findByRole("heading", { name: "Credential dump staged" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Archive created containing exported credentials."),
    ).toBeInTheDocument();
    expect(screen.getByText("File Created")).toBeInTheDocument();
    expect(screen.getByText("Autopsy export")).toBeInTheDocument();
    expect(screen.getByText("export/2026-12-04/triage.csv#row=18")).toBeInTheDocument();
    expect(screen.getByText("WS-042")).toBeInTheDocument();
    expect(screen.getByText("credentials")).toBeInTheDocument();
    expect(screen.getByText(/Show metadata/)).toBeInTheDocument();
    expect(screen.getByText(/\"tool\": \"triage\"/)).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: investigation.title }).length,
    ).toBeGreaterThan(0);
  });

  it("edits an event, preserves creation time and updates the record", async () => {
    const investigation = emptyInvestigation();
    const event = makeEventRecord(investigation, {
      title: "Original title",
      severity: "low",
      tags: ["alpha"],
    });
    const backend = mockEventBackend({ investigations: [investigation], events: [event] });

    renderDetail(event.id);
    await screen.findByRole("heading", { name: "Original title" });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const titleInput = screen.getByLabelText(/Title/);
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Revised title");
    await userEvent.selectOptions(screen.getByLabelText(/Severity/), "critical");
    await userEvent.click(screen.getByRole("button", { name: /Save changes/ }));

    expect(
      await screen.findByRole("heading", { name: "Revised title" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Changes saved")).toBeInTheDocument();

    const stored = backend.events[0]!;
    expect(stored.title).toBe("Revised title");
    expect(stored.severity).toBe("critical");
    expect(stored.created_at).toBe(event.created_at);
    expect(stored.investigation_id).toBe(investigation.id);
    expect(backend.requests.some((request) => request.method === "PATCH")).toBe(true);
  });

  it("deletes after confirmation and returns to the explorer", async () => {
    const investigation = emptyInvestigation();
    const event = makeEventRecord(investigation, { title: "Stale indicator" });
    const backend = mockEventBackend({ investigations: [investigation], events: [event] });

    renderDetail(event.id);
    await screen.findByRole("heading", { name: "Stale indicator" });

    await userEvent.click(screen.getByRole("button", { name: /Delete permanently/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(/cannot be undone/i);

    await userEvent.click(screen.getByRole("button", { name: "Delete event" }));

    expect(await screen.findByText("Explorer placeholder")).toBeInTheDocument();
    await waitFor(() => expect(backend.events).toHaveLength(0));
  });

  it("reports a missing event without inventing data", async () => {
    mockEventBackend({ investigations: [emptyInvestigation()] });

    renderDetail("missing-event");

    expect(await screen.findByText("Event not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to explorer" })).toBeInTheDocument();
  });
});
