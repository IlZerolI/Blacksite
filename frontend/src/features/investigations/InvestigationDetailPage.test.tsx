import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { InvestigationDetailPage } from "./InvestigationDetailPage";
import { makeInvestigation, mockInvestigationBackend } from "../../test/investigationBackend";

function renderDetail(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/investigations/${id}`]}>
      <Routes>
        <Route path="/investigations" element={<div>Registry placeholder</div>} />
        <Route
          path="/investigations/:investigationId"
          element={<InvestigationDetailPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("investigation detail", () => {
  it("renders metadata for a stored investigation", async () => {
    const item = makeInvestigation({
      title: "Operation Nightfall",
      description: "Authentication failures across the file server.",
      status: "active",
      priority: "high",
    });
    mockInvestigationBackend({ items: [item] });

    renderDetail(item.id);

    expect(await screen.findByRole("heading", { name: "Operation Nightfall" })).toBeInTheDocument();
    expect(screen.getByText("Authentication failures across the file server.")).toBeInTheDocument();
    expect(screen.getByText("Case ID")).toBeInTheDocument();
    expect(screen.getByText(item.id)).toBeInTheDocument();
    expect(screen.getByText("Created")).toBeInTheDocument();
    expect(screen.getByText("Modified")).toBeInTheDocument();
  });

  it("edits an investigation and persists the change", async () => {
    const item = makeInvestigation({ title: "Operation Nightfall" });
    const backend = mockInvestigationBackend({ items: [item] });

    renderDetail(item.id);
    await screen.findByRole("heading", { name: "Operation Nightfall" });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));

    const titleInput = screen.getByLabelText(/Title/);
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Operation Daybreak");
    await userEvent.click(screen.getByRole("button", { name: /Save changes/ }));

    expect(
      await screen.findByRole("heading", { name: "Operation Daybreak" }),
    ).toBeInTheDocument();
    expect(backend.items[0]?.title).toBe("Operation Daybreak");
    expect(
      backend.requests.some((request) => request.method === "PATCH"),
    ).toBe(true);
  });

  it("archives with confirmation and blocks editing afterwards", async () => {
    const item = makeInvestigation({ title: "Operation Nightfall" });
    const backend = mockInvestigationBackend({ items: [item] });

    renderDetail(item.id);
    await screen.findByRole("heading", { name: "Operation Nightfall" });

    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(/become read-only/i);

    await userEvent.click(screen.getByRole("button", { name: "Archive case" }));

    expect(await screen.findByText("Investigation is archived")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
    expect(backend.items[0]?.archived_at).not.toBeNull();
  });

  it("deletes permanently after confirmation and returns to the registry", async () => {
    const item = makeInvestigation({ title: "Operation Nightfall" });
    const backend = mockInvestigationBackend({ items: [item] });

    renderDetail(item.id);
    await screen.findByRole("heading", { name: "Operation Nightfall" });

    await userEvent.click(screen.getByRole("button", { name: /Delete permanently/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(/cannot be undone/i);

    await userEvent.click(screen.getByRole("button", { name: "Delete investigation" }));

    expect(await screen.findByText("Registry placeholder")).toBeInTheDocument();
    await waitFor(() => expect(backend.items).toHaveLength(0));
  });

  it("reports a missing investigation", async () => {
    mockInvestigationBackend();

    renderDetail("does-not-exist");

    expect(await screen.findByText("Investigation not found")).toBeInTheDocument();
  });
});
