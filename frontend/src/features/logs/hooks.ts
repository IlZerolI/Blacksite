import { useCallback, useEffect, useState } from "react";

import { ApiError } from "../../lib/api/client";
import {
  logsApi,
  type LogListParams,
  type LogListResponse,
  type LogRecord,
  type LogStats,
} from "../../lib/api/logs";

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

export function useLogList(params: LogListParams): AsyncState<LogListResponse> & {
  reload: () => void;
  refreshing: boolean;
} {
  const key = JSON.stringify(params);
  const [state, setState] = useState<AsyncState<LogListResponse>>({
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

    logsApi
      .list(JSON.parse(key) as LogListParams)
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

export function useLog(id: string | undefined): AsyncState<LogRecord> & {
  setData: (record: LogRecord) => void;
  reload: () => void;
  notFound: boolean;
} {
  const [state, setState] = useState<AsyncState<LogRecord>>({
    data: null,
    loading: true,
    error: null,
  });
  const [notFound, setNotFound] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!id) {
      setState({ data: null, loading: false, error: "No log record selected." });
      return;
    }

    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setNotFound(false);

    logsApi
      .get(id)
      .then((data) => {
        if (!active) return;
        setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.code === "aborted") return;
        setNotFound(error instanceof ApiError && error.status === 404);
        setState({ data: null, loading: false, error: toMessage(error) });
      });

    return () => {
      active = false;
    };
  }, [id, reloadToken]);

  const setData = useCallback((record: LogRecord) => {
    setState((previous) => ({ ...previous, data: record, error: null }));
  }, []);
  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { ...state, setData, reload, notFound };
}

export function useLogStats(investigationId?: string): {
  stats: LogStats | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [stats, setStats] = useState<LogStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);

    logsApi
      .stats(investigationId)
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
  }, [investigationId, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  return { stats, loading, error, reload };
}
