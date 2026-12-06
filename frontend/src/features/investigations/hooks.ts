import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiError } from "../../lib/api/client";
import {
  investigationsApi,
  type Investigation,
  type InvestigationListParams,
  type InvestigationListResponse,
  type InvestigationStats,
} from "../../lib/api/investigations";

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

export function useInvestigationList(params: InvestigationListParams): AsyncState<InvestigationListResponse> & {
  reload: () => void;
  refreshing: boolean;
} {
  const key = JSON.stringify(params);
  const requestKey = useMemo(() => key, [key]);

  const [state, setState] = useState<AsyncState<InvestigationListResponse>>({
    data: null,
    loading: true,
    error: null,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const hasLoaded = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    if (hasLoaded.current) setRefreshing(true);
    else setState((previous) => ({ ...previous, loading: true }));

    investigationsApi
      .list(JSON.parse(requestKey) as InvestigationListParams, { signal: controller.signal })
      .then((data) => {
        if (!active) return;
        hasLoaded.current = true;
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
  }, [requestKey, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { ...state, refreshing, reload };
}

export function useInvestigation(id: string | undefined): AsyncState<Investigation> & {
  setData: (investigation: Investigation) => void;
  reload: () => void;
  notFound: boolean;
} {
  const [state, setState] = useState<AsyncState<Investigation>>({
    data: null,
    loading: true,
    error: null,
  });
  const [notFound, setNotFound] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!id) {
      setState({ data: null, loading: false, error: "No investigation selected." });
      return;
    }

    const controller = new AbortController();
    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setNotFound(false);

    investigationsApi
      .get(id, { signal: controller.signal })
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
      controller.abort();
    };
  }, [id, reloadToken]);

  const setData = useCallback((investigation: Investigation) => {
    setState((previous) => ({ ...previous, data: investigation, error: null }));
  }, []);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { ...state, setData, reload, notFound };
}

export function useInvestigationOverview(): {
  stats: InvestigationStats | null;
  recent: Investigation[];
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [stats, setStats] = useState<InvestigationStats | null>(null);
  const [recent, setRecent] = useState<Investigation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    Promise.all([
      investigationsApi.stats({ signal: controller.signal }),
      investigationsApi.list(
        { page_size: 5, sort: "updated_at", order: "desc" },
        { signal: controller.signal },
      ),
    ])
      .then(([statsResult, listResult]) => {
        if (!active) return;
        setStats(statsResult);
        setRecent(listResult.items);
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
      controller.abort();
    };
  }, [reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { stats, recent, loading, error, reload };
}
