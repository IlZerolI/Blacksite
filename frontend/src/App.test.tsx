import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import { AppBody } from "./App";
import { mockBackendFetch } from "./test/mockBackend";

function renderApp() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AppBody />
    </MemoryRouter>,
  );
}

describe("application shell", () => {
  beforeEach(() => {
    mockBackendFetch();
  });

  it("renders the brand, header and overview section", async () => {
    renderApp();

    expect(screen.getByText("BLACKSITE")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
  });

  it("marks unimplemented modules as disabled instead of linking them", async () => {
    renderApp();
    await screen.findByRole("heading", { name: "Overview" });

    expect(screen.getByRole("link", { name: /Overview/ })).toBeInTheDocument();

    const investigations = screen.getByTitle(/Create, archive and search investigation records/);
    expect(investigations).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("link", { name: /Investigations/ })).toBeNull();
  });

  it("shows the live backend connection indicator", async () => {
    renderApp();

    const indicator = await screen.findByTestId("connection-status");
    await waitFor(() => expect(within(indicator).getByText("CONNECTED")).toBeInTheDocument());
  });
});
