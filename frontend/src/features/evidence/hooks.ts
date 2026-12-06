import { useCallback, useEffect, useState } from "react";

import { ApiError } from "../../lib/api/client";
import {
  evidenceApi,
  type EvidenceListParams,
  type EvidenceListResponse,
  type EvidenceRecord,
  type EvidenceStats,
} from "../../lib/api/evidence";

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

export function useEvidenceList(params: EvidenceListParams): AsyncState<EvidenceListResponse> & {
  reload: () => void;
  refreshing: boolean;
} {
  const key = JSON.stringify(params);
  const [state, setState] = useState<AsyncState<EvidenceListResponse>>({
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

    evidenceApi
      .list(JSON.parse(key) as EvidenceListParams, { signal: controller.signal })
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

export function useEvidence(id: string | undefined): AsyncState<EvidenceRecord> & {
  setData: (record: EvidenceRecord) => void;
  reload: () => void;
  notFound: boolean;
} {
  const [state, setState] = useState<AsyncState<EvidenceRecord>>({
    data: null,
    loading: true,
    error: null,
  });
  const [notFound, setNotFound] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!id) {
      setState({ data: null, loading: false, error: "No evidence selected." });
      return;
    }

    const controller = new AbortController();
    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setNotFound(false);

    evidenceApi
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

  const setData = useCallback((record: EvidenceRecord) => {
    setState((previous) => ({ ...previous, data: record, error: null }));
  }, []);
  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { ...state, setData, reload, notFound };
}

export function useEvidenceStats(investigationId?: string): {
  stats: EvidenceStats | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [stats, setStats] = useState<EvidenceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    evidenceApi
      .stats(investigationId, { signal: controller.signal })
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
      controller.abort();
    };
  }, [investigationId, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  return { stats, loading, error, reload };
}
