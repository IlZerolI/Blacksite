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

  it("links implemented modules and disables the rest", async () => {
    renderApp();
    await screen.findByRole("heading", { name: "Overview" });

    expect(screen.getByRole("link", { name: /Overview/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Investigations/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Event Explorer/ })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Timeline/ })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Evidence/ })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Log Analysis/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Network Analysis/ })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Correlation Engine/ })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Reports/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Settings/ })).toBeInTheDocument();

    const fileAnalysis = screen.getByTitle(/File metadata and artefact inspection/);
    expect(fileAnalysis).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("link", { name: /File Analysis/ })).toBeNull();
  });

  it("shows the live backend connection indicator", async () => {
    renderApp();

    const indicator = await screen.findByTestId("connection-status");
    await waitFor(() => expect(within(indicator).getByText("CONNECTED")).toBeInTheDocument());
  });
});
