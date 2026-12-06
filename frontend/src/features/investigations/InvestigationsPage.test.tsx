import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { InvestigationsPage } from "./InvestigationsPage";
import { makeInvestigation, mockInvestigationBackend } from "../../test/investigationBackend";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/investigations"]}>
      <Routes>
        <Route path="/investigations" element={<InvestigationsPage />} />
        <Route path="/investigations/:investigationId" element={<div>Case detail</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("investigations registry", () => {
  it("renders records returned by the API", async () => {
    mockInvestigationBackend({
      items: [
        makeInvestigation({
          title: "Operation Nightfall",
          description: "Authentication failures on the file server.",
          status: "active",
          priority: "high",
        }),
        makeInvestigation({ title: "Border device audit", status: "paused", priority: "low" }),
      ],
    });

    renderPage();

    expect(await screen.findByText("Operation Nightfall")).toBeInTheDocument();
    expect(screen.getByText("Border device audit")).toBeInTheDocument();
    expect(screen.getByText("2 investigations")).toBeInTheDocument();
    expect(screen.getByText("1 / 1")).toBeInTheDocument();
  });

  it("shows an honest empty state when the registry has no cases", async () => {
    mockInvestigationBackend();

    renderPage();

    expect(await screen.findByText("No investigations yet")).toBeInTheDocument();
    expect(screen.getByText("No records")).toBeInTheDocument();
  });

  it("filters by status and explains an empty result", async () => {
    const backend = mockInvestigationBackend({
      items: [makeInvestigation({ title: "Operation Nightfall", status: "active" })],
    });

    renderPage();
    await screen.findByText("Operation Nightfall");

    await userEvent.selectOptions(screen.getByLabelText("Status"), "closed");

    expect(await screen.findByText("No investigations match these filters")).toBeInTheDocument();
    await waitFor(() => {
      expect(backend.requests.some((request) => request.url.includes("status=closed"))).toBe(true);
    });
  });

  it("searches with a debounced request", async () => {
    const backend = mockInvestigationBackend({
      items: [makeInvestigation({ title: "Operation Nightfall" })],
    });

    renderPage();
    await screen.findByText("Operation Nightfall");

    await userEvent.type(screen.getByLabelText("Search investigations"), "night");

    await waitFor(
      () => {
        expect(
          backend.requests.some((request) => request.url.includes("search=night")),
        ).toBe(true);
      },
      { timeout: 2000 },
    );
  });

  it("creates an investigation through the dialog", async () => {
    const backend = mockInvestigationBackend();
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "New investigation" }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /Create investigation/ }));
    expect(await within(dialog).findByText("A title is required.")).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Title/), "Operation Daybreak");
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /Description/ }),
      "Credential dumping review.",
    );
    await userEvent.selectOptions(within(dialog).getByLabelText(/Priority/), "critical");
    await userEvent.click(within(dialog).getByRole("button", { name: /Create investigation/ }));

    expect(await screen.findByText("Operation Daybreak")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(backend.items).toHaveLength(1);
    expect(backend.items[0]?.priority).toBe("critical");
  });

  it("surfaces backend validation errors inside the dialog", async () => {
    mockInvestigationBackend();
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "New investigation" }));
    const dialog = await screen.findByRole("dialog");

    await userEvent.type(within(dialog).getByLabelText(/Title/), "Duplicate case");
    await userEvent.click(within(dialog).getByRole("button", { name: /Create investigation/ }));

    expect(
      await within(dialog).findByText("An investigation with this title already exists."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("reports a failed load and retries", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(
      await screen.findByText("Investigations could not be loaded"),
    ).toBeInTheDocument();

    const callsBefore = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });
});
