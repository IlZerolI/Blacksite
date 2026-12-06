import { useCallback, useEffect, useState } from "react";

import { ApiError } from "../../lib/api/client";
import {
  eventsApi,
  type EventListParams,
  type EventListResponse,
  type EventRecord,
  type EventStats,
} from "../../lib/api/events";
import {
  investigationsApi,
  type Investigation,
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

export function useEventList(params: EventListParams): AsyncState<EventListResponse> & {
  reload: () => void;
  refreshing: boolean;
} {
  const key = JSON.stringify(params);

  const [state, setState] = useState<AsyncState<EventListResponse>>({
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

    eventsApi
      .list(JSON.parse(key) as EventListParams, { signal: controller.signal })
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

export function useEvent(id: string | undefined): AsyncState<EventRecord> & {
  setData: (event: EventRecord) => void;
  reload: () => void;
  notFound: boolean;
} {
  const [state, setState] = useState<AsyncState<EventRecord>>({
    data: null,
    loading: true,
    error: null,
  });
  const [notFound, setNotFound] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!id) {
      setState({ data: null, loading: false, error: "No event selected." });
      return;
    }

    const controller = new AbortController();
    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setNotFound(false);

    eventsApi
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

  const setData = useCallback((event: EventRecord) => {
    setState((previous) => ({ ...previous, data: event, error: null }));
  }, []);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { ...state, setData, reload, notFound };
}

export function useEventStats(investigationId?: string): {
  stats: EventStats | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [stats, setStats] = useState<EventStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    eventsApi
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

export interface InvestigationOption {
  id: string;
  title: string;
}

export function useInvestigationOptions(): {
  options: InvestigationOption[];
  loading: boolean;
  error: string | null;
} {
  const [options, setOptions] = useState<InvestigationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    investigationsApi
      .list(
        { page_size: 100, sort: "title", order: "asc" },
        { signal: controller.signal },
      )
      .then((data) => {
        if (!active) return;
        setOptions(
          data.items.map((investigation: Investigation) => ({
            id: investigation.id,
            title: investigation.title,
          })),
        );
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
  }, []);

  return { options, loading, error };
}

export function useInvestigationEventOverview(investigationId: string | undefined): {
  stats: EventStats | null;
  recent: EventRecord[];
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [stats, setStats] = useState<EventStats | null>(null);
  const [recent, setRecent] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!investigationId) return;

    const controller = new AbortController();
    let active = true;
    setLoading(true);

    Promise.all([
      eventsApi.stats(investigationId, { signal: controller.signal }),
      eventsApi.list(
        {
          investigation_id: investigationId,
          page_size: 5,
          sort: "occurred_at",
          order: "desc",
        },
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
  }, [investigationId, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { stats, recent, loading, error, reload };
}
