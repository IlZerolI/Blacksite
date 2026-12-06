import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { AppBody } from "../../App";
import { mockBackendFetch } from "../../test/mockBackend";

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

    expect(await screen.findByText("0001")).toBeInTheDocument();
    expect(screen.getByText("app_metadata")).toBeInTheDocument();
    expect(screen.getByText("3.13.14")).toBeInTheDocument();
    expect(screen.getByText("SQLITE OK")).toBeInTheDocument();
    expect(screen.getByText("1 of 11 modules implemented")).toBeInTheDocument();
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
    expect(screen.getByRole("status")).toHaveTextContent(/OperationalError/);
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
    expect(screen.getByRole("alert")).toHaveTextContent(/Cannot reach the BLACKSITE backend/);

    const callsBeforeRetry = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBeforeRetry);
    });
  });

  it("does not fabricate investigation data in an empty workspace", async () => {
    mockBackendFetch();
    renderOverview();

    expect(
      await screen.findByText("No investigations in this workspace"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /New investigation/ })).toBeDisabled();
  });
});
