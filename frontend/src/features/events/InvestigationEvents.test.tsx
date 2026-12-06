import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { InvestigationDetailPage } from "../investigations/InvestigationDetailPage";
import {
  emptyInvestigation,
  makeEventRecord,
  mockEventBackend,
} from "../../test/eventBackend";

function renderCase(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/investigations/${id}`]}>
      <Routes>
        <Route path="/investigations" element={<div>Registry placeholder</div>} />
        <Route
          path="/investigations/:investigationId"
          element={<InvestigationDetailPage />}
        />
        <Route path="/events/:eventId" element={<div>Event detail placeholder</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("investigation workspace events", () => {
  it("shows real counts, recent events and links into the explorer", async () => {
    const investigation = emptyInvestigation();
    const backend = mockEventBackend({
      investigations: [investigation],
      events: [
        makeEventRecord(investigation, {
          title: "Perimeter login",
          severity: "critical",
        }),
        makeEventRecord(investigation, {
          title: "File copied",
          severity: "high",
          category: "digital",
        }),
      ],
    });

    renderCase(investigation.id);

    expect(
      await screen.findByRole("heading", { name: investigation.title }),
    ).toBeInTheDocument();
    const panel = await screen.findByRole("region", { name: "Events" });
    expect(
      await within(panel).findByText("2 recorded in this case"),
    ).toBeInTheDocument();
    expect(within(panel).getByText("Perimeter login")).toBeInTheDocument();
    expect(within(panel).getByText("File copied")).toBeInTheDocument();
    expect(
      within(panel).getByRole("link", { name: /Explore all/ }),
    ).toHaveAttribute("href", `/events?investigation_id=${investigation.id}`);

    expect(
      backend.requests.some((request) =>
        request.url.includes(`investigation_id=${investigation.id}`),
      ),
    ).toBe(true);
  });

  it("records an event already bound to the case", async () => {
    const investigation = emptyInvestigation();
    const backend = mockEventBackend({ investigations: [investigation] });

    renderCase(investigation.id);
    const panel = await screen.findByRole("region", { name: "Events" });
    expect(await within(panel).findByText("No events recorded in this case")).toBeInTheDocument();

    await userEvent.click(within(panel).getByRole("button", { name: /Record first event/ }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByLabelText("Investigation")).toBeNull();
    expect(within(dialog).getByText("LOCKED")).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Title/), "Off-hours login");
    await userEvent.click(within(dialog).getByRole("button", { name: /Record event/ }));

    expect(await screen.findByText("Event recorded")).toBeInTheDocument();
    await waitFor(() => expect(backend.events).toHaveLength(1));
    expect(backend.events[0]?.investigation_id).toBe(investigation.id);
    expect(backend.events[0]?.title).toBe("Off-hours login");

    const updatedPanel = screen.getByRole("region", { name: "Events" });
    await waitFor(() =>
      expect(within(updatedPanel).getByText("1 recorded in this case")).toBeInTheDocument(),
    );
  });
});
