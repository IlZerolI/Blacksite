import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Clock } from "lucide-react";

import { Alert } from "../../../components/ui/Alert";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Panel } from "../../../components/ui/Panel";
import type { Investigation } from "../../../lib/api/investigations";
import { SEVERITY_META } from "../../events/meta";
import { useTimeline } from "../hooks";
import { formatTimelineTimestamp } from "../model";

/** Compact chronological view of one case's events, embedded in its workspace. */
export function InvestigationTimelinePanel({
  investigation,
}: {
  investigation: Investigation;
}) {
  const params = useMemo(
    () => ({
      investigation_id: investigation.id,
      order: "desc" as const,
      limit: 6,
    }),
    [investigation.id],
  );
  const { data, loading, error, reload } = useTimeline(params);

  return (
    <Panel
      title="Timeline"
      hint={
        data
          ? `${data.total} ${data.total === 1 ? "event" : "events"} in this case`
          : "chronology"
      }
      actions={
        <Link
          to={`/timeline?investigation_id=${encodeURIComponent(investigation.id)}`}
          className="inline-flex h-7 items-center border border-edge bg-elevated px-2 text-2xs text-ink hover:bg-[#171c22]"
        >
          Open full timeline
        </Link>
      }
    >
      {error ? (
        <Alert
          tone="error"
          title="Timeline could not be loaded"
          action={
            <Button size="sm" variant="secondary" onClick={reload}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      ) : loading && !data ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading case timeline">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-8 animate-pulse bg-elevated/60" />
          ))}
        </div>
      ) : !data || data.events.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No events on the timeline yet"
          description="Events recorded in this case appear here in chronological order. Timeline reconstruction is read-only: edit the underlying event to correct its time."
        />
      ) : (
        <ol className="divide-y divide-line/60">
          {data.events.map((event) => {
            const meta = SEVERITY_META[event.severity];
            return (
              <li key={event.id}>
                <Link
                  to={`/events/${event.id}`}
                  className="flex items-start gap-3 py-2 transition-colors hover:bg-elevated/40"
                >
                  <span className="w-[110px] shrink-0 font-mono text-3xs text-faint">
                    {formatTimelineTimestamp(event.occurred_at, "utc")}
                    <span className="ml-1 text-faint/70">UTC</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-ink">{event.title}</span>
                    <span className="mt-0.5 block truncate text-3xs text-faint">
                      {event.event_type}
                    </span>
                  </span>
                  <Badge tone={meta.tone}>{meta.short}</Badge>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
