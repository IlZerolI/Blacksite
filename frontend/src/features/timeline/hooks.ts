import { useCallback, useEffect, useState } from "react";

import { ApiError } from "../../lib/api/client";
import {
  timelineApi,
  type TimelineParams,
  type TimelineResponse,
} from "../../lib/api/timeline";

function toMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Unexpected failure.";
}

export function useTimeline(params: TimelineParams): {
  data: TimelineResponse | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  reload: () => void;
} {
  const key = JSON.stringify(params);
  const [data, setData] = useState<TimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setRefreshing(true);

    timelineApi
      .get(JSON.parse(key) as TimelineParams, { signal: controller.signal })
      .then((response) => {
        if (!active) return;
        setData(response);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.code === "aborted") return;
        setData(null);
        setError(toMessage(caught));
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [key, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { data, loading, refreshing, error, reload };
}
