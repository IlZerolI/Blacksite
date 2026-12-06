import { describe, expect, it, vi } from "vitest";

import { ApiError, getApiBaseUrl, request } from "./client";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("api client", () => {
  it("returns the parsed body for a successful response", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => json({ status: "ok" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await request<{ status: string }>("/api/health");

    expect(result).toEqual({ status: "ok" });
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe("GET");
    expect(init?.credentials).toBe("omit");
  });

  it("targets the configured loopback backend by default", () => {
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:8756");
  });

  it("normalises error envelopes into ApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(
          {
            error: {
              code: "not_found",
              message: "The requested resource was not found.",
              details: null,
              request_id: "req-1",
            },
          },
          404,
          { "X-Request-ID": "req-1" },
        ),
      ),
    );

    await expect(request("/api/missing")).rejects.toMatchObject({
      name: "ApiError",
      code: "not_found",
      status: 404,
      message: "The requested resource was not found.",
      requestId: "req-1",
    });
  });

  it("reports unreachable backends as network errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    const error = await request("/api/health").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("network_error");
    expect((error as ApiError).message).toContain("http://127.0.0.1:8756");
  });

  it("aborts slow requests with a timeout error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            });
          }),
      ),
    );

    const error = await request("/api/health", { timeoutMs: 20 }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("timeout");
  });
});
