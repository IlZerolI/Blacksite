import { useCallback, useEffect, useState } from "react";

import { ApiError } from "../../lib/api/client";
import {
  networkApi,
  type NetworkListParams,
  type NetworkListResponse,
  type NetworkStats,
} from "../../lib/api/network";

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

function toMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Unexpected failure.";
}

export function useNetworkList(params: NetworkListParams): AsyncState<NetworkListResponse> & {
  reload: () => void;
  refreshing: boolean;
} {
  const key = JSON.stringify(params);
  const [state, setState] = useState<AsyncState<NetworkListResponse>>({
    data: null,
    loading: true,
    error: null,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setRefreshing(true);

    networkApi
      .list(JSON.parse(key) as NetworkListParams)
      .then((data) => {
        if (!active) return;
        setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.code === "aborted") return;
        setState({ data: null, loading: false, error: toMessage(error) });
      })
      .finally(() => {
        if (active) setRefreshing(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [key, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  return { ...state, refreshing, reload };
}

export function useNetworkStats(datasetId?: string, investigationId?: string): {
  stats: NetworkStats | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);

    networkApi
      .stats(datasetId, investigationId)
      .then((data) => {
        if (!active) return;
        setStats(data);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.code === "aborted") return;
        setError(toMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [datasetId, investigationId, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  return { stats, loading, error, reload };
}
