import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ApiError, getApiBaseUrl } from "../lib/api/client";
import { systemApi } from "../lib/api/endpoints";
import type {
  DatabaseHealthResponse,
  HealthResponse,
  SystemInfoResponse,
} from "../lib/api/types";

export type ConnectionState = "connecting" | "online" | "degraded" | "offline";

export interface BackendStatus {
  state: ConnectionState;
  health: HealthResponse | null;
  database: DatabaseHealthResponse | null;
  system: SystemInfoResponse | null;
  error: string | null;
  latencyMs: number | null;
  lastCheckedAt: Date | null;
  refreshing: boolean;
  refresh: () => Promise<void>;
}

const POLL_INTERVAL_MS = 15_000;

const BackendStatusContext = createContext<BackendStatus | null>(null);

interface ProviderProps {
  children: ReactNode;
  pollIntervalMs?: number;
}

export function BackendStatusProvider({
  children,
  pollIntervalMs = POLL_INTERVAL_MS,
}: ProviderProps) {
  const [state, setState] = useState<ConnectionState>("connecting");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [database, setDatabase] = useState<DatabaseHealthResponse | null>(null);
  const [system, setSystem] = useState<SystemInfoResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const activeRequest = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    const requestId = (requestSequence.current += 1);
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;

    setRefreshing(true);
    const startedAt = performance.now();

    try {
      const [healthResult, databaseResult, systemResult] = await Promise.all([
        systemApi.health({ signal: controller.signal }),
        systemApi.databaseHealth({ signal: controller.signal }),
        systemApi.systemInfo({ signal: controller.signal }),
      ]);

      if (requestId !== requestSequence.current) return;

      setHealth(healthResult);
      setDatabase(databaseResult);
      setSystem(systemResult);
      setLatencyMs(performance.now() - startedAt);
      setLastCheckedAt(new Date());

      if (databaseResult.database.connected) {
        setState("online");
        setError(null);
      } else {
        setState("degraded");
        setError(databaseResult.database.error ?? "Database connection unavailable.");
      }
    } catch (caught) {
      if (requestId !== requestSequence.current) return;
      if (caught instanceof ApiError && caught.code === "aborted") return;

      setState("offline");
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Unexpected failure while contacting the backend.",
      );
      setLatencyMs(null);
      setLastCheckedAt(new Date());
    } finally {
      if (requestId === requestSequence.current && mounted.current) {
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, pollIntervalMs);
    const onFocus = () => void refresh();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      mounted.current = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      activeRequest.current?.abort();
    };
  }, [refresh, pollIntervalMs]);

  const value = useMemo<BackendStatus>(
    () => ({
      state,
      health,
      database,
      system,
      error,
      latencyMs,
      lastCheckedAt,
      refreshing,
      refresh,
    }),
    [state, health, database, system, error, latencyMs, lastCheckedAt, refreshing, refresh],
  );

  return (
    <BackendStatusContext.Provider value={value}>{children}</BackendStatusContext.Provider>
  );
}

export function useBackendStatus(): BackendStatus {
  const context = useContext(BackendStatusContext);
  if (!context) {
    throw new Error("useBackendStatus must be used inside a BackendStatusProvider");
  }
  return context;
}

export function backendOrigin(): string {
  return getApiBaseUrl();
}
