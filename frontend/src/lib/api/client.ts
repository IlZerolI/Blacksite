/** HTTP access to the local BLACKSITE backend. */

export const DEFAULT_API_BASE_URL = "http://127.0.0.1:8756";
const DEFAULT_TIMEOUT_MS = 8000;

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;
  readonly requestId: string | null;

  constructor(
    message: string,
    options: {
      code?: string;
      status?: number;
      details?: unknown;
      requestId?: string | null;
    } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.code = options.code ?? "unknown_error";
    this.status = options.status ?? 0;
    this.details = options.details ?? null;
    this.requestId = options.requestId ?? null;
  }
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, "");
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

interface ErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
    request_id?: string | null;
  };
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: string }).name === "AbortError"
  );
}

async function parseJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Perform a request against the backend and return its parsed body. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const base = getApiBaseUrl();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const controller = new AbortController();
  let timedOut = false;

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined && options.formData === undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
      body:
        options.formData !== undefined
          ? options.formData
          : options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
    });

    const payload = await parseJson(response);

    if (!response.ok) {
      const envelope = (payload ?? {}) as ErrorEnvelope;
      throw new ApiError(
        envelope.error?.message ?? `Request failed with status ${response.status}.`,
        {
          code: envelope.error?.code ?? `http_${response.status}`,
          status: response.status,
          details: envelope.error?.details ?? null,
          requestId:
            envelope.error?.request_id ?? response.headers.get("X-Request-ID") ?? null,
        },
      );
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    if (timedOut) {
      throw new ApiError("The backend did not respond in time.", {
        code: "timeout",
        status: 0,
      });
    }

    if (options.signal?.aborted) {
      throw new ApiError("Request cancelled.", { code: "aborted" });
    }

    if (isAbortError(error)) {
      throw new ApiError("Request cancelled.", { code: "aborted" });
    }

    throw new ApiError(`Cannot reach the BLACKSITE backend at ${base}.`, {
      code: "network_error",
      details: error instanceof Error ? error.message : String(error),
    });
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", onExternalAbort);
  }
}
