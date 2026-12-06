import { Link } from "react-router-dom";
import { Activity, ArrowRight } from "lucide-react";

import { Alert } from "../../../components/ui/Alert";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Panel } from "../../../components/ui/Panel";
import { formatUtcTimestamp } from "../../../lib/format";
import { EventSeverityBadge } from "../../events/components/EventTable";
import { useEventList, useEventStats } from "../../events/hooks";

function CountCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-line bg-elevated/40 px-2.5 py-2">
      <p className="label-caps">{label}</p>
      <p className="mt-1 font-mono text-[16px] leading-none font-semibold tabular-nums text-ink">
        {value}
      </p>
    </div>
  );
}

export function EventsPanel() {
  const { stats, loading: statsLoading, error: statsError, reload: reloadStats } = useEventStats();
  const {
    data: list,
    loading: listLoading,
    error: listError,
    reload: reloadList,
  } = useEventList({ page_size: 5, sort: "occurred_at", order: "desc" });

  const error = statsError ?? listError;
  const loading = (statsLoading || listLoading) && !stats;
  const reload = () => {
    reloadStats();
    reloadList();
  };

  return (
    <Panel
      title="Events"
      hint={stats ? `${stats.total} recorded across the workspace` : "loading event data"}
      actions={
        <Link
          to="/events"
          className="inline-flex h-7 items-center gap-1.5 border border-edge bg-elevated px-2 text-2xs text-ink transition-colors hover:bg-[#171c22]"
        >
          Open explorer
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      }
      bodyClassName="p-3"
    >
      {error ? (
        <Alert
          tone="error"
          title="Event data unavailable"
          action={
            <Button size="sm" variant="secondary" onClick={reload}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      ) : loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading events">
          <div className="h-14 animate-pulse border border-line bg-elevated/30" />
          <div className="h-3 w-2/3 animate-pulse bg-elevated" />
          <div className="h-3 w-1/2 animate-pulse bg-elevated" />
        </div>
      ) : !stats || stats.total === 0 ? (
        <EmptyState
          icon={Activity}
          title="No events recorded"
          description="Events capture what happened in each investigation. Record the first event from an investigation workspace or from the Event Explorer; the counts here update from the local database."
          action={
            <Link
              to="/events"
              className="inline-flex h-7 items-center gap-1.5 border border-accent-dim bg-accent px-2 text-2xs font-medium text-white transition-colors hover:bg-accent-strong"
            >
              Record an event
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <CountCell label="Total" value={stats.total} />
            <CountCell label="Added 7 days" value={stats.recent_7_days} />
            <CountCell label="High" value={stats.high} />
            <CountCell label="Critical" value={stats.critical} />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="label-caps">Most recent events</p>
              <Badge tone="neutral">Latest 5</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead>
                  <tr className="border-b border-line">
                    <th className="label-caps px-2 py-1.5 font-semibold">Event</th>
                    <th className="label-caps hidden px-2 py-1.5 font-semibold sm:table-cell">
                      Investigation
                    </th>
                    <th className="label-caps px-2 py-1.5 font-semibold">Severity</th>
                    <th className="label-caps px-2 py-1.5 text-right font-semibold">Occurred</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {(list?.items ?? []).map((event) => (
                    <tr key={event.id} className="hover:bg-elevated/40">
                      <td className="max-w-[240px] px-2 py-1.5">
                        <Link
                          to={`/events/${event.id}`}
                          className="block truncate text-xs text-ink hover:text-accent-strong"
                          title={event.title}
                        >
                          {event.title}
                        </Link>
                      </td>
                      <td className="hidden max-w-[160px] px-2 py-1.5 sm:table-cell">
                        <Link
                          to={`/investigations/${event.investigation_id}`}
                          className="block truncate text-2xs text-muted hover:text-accent-strong"
                          title={event.investigation.title}
                        >
                          {event.investigation.title}
                        </Link>
                      </td>
                      <td className="px-2 py-1.5">
                        <EventSeverityBadge severity={event.severity} />
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-2xs whitespace-nowrap text-faint">
                        {formatUtcTimestamp(event.occurred_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
