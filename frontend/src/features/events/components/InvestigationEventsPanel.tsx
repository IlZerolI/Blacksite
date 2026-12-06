import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Plus } from "lucide-react";

import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Panel } from "../../../components/ui/Panel";
import type { Investigation } from "../../../lib/api/investigations";
import type { EventRecord } from "../../../lib/api/events";
import { formatUtcTimestamp } from "../../../lib/format";
import { CreateEventDialog } from "./CreateEventDialog";
import { EventSeverityBadge } from "./EventTable";
import { useInvestigationEventOverview } from "../hooks";
import { CATEGORY_META, CATEGORY_ORDER, PAGE_SIZE } from "../meta";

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

export function InvestigationEventsPanel({ investigation }: { investigation: Investigation }) {
  const { stats, recent, loading, error, reload } = useInvestigationEventOverview(
    investigation.id,
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState<EventRecord | null>(null);

  const archived = investigation.archived_at !== null;
  const elevated = (stats?.high ?? 0) + (stats?.critical ?? 0);
  const categoriesUsed = stats
    ? CATEGORY_ORDER.filter((category) => (stats.by_category[category] ?? 0) > 0)
    : [];

  const handleCreated = (event: EventRecord) => {
    setNotice(event);
    reload();
  };

  return (
    <Panel
      title="Events"
      hint={stats ? `${stats.total} recorded in this case` : "loading event data"}
      actions={
        <>
          <Link
            to={`/events?investigation_id=${encodeURIComponent(investigation.id)}`}
            className="inline-flex h-7 items-center gap-1.5 border border-edge bg-elevated px-2 text-2xs text-ink transition-colors hover:bg-[#171c22]"
          >
            Explore all
            <ArrowRight className="size-3" aria-hidden="true" />
          </Link>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setDialogOpen(true)}
            disabled={archived}
            title={archived ? "Restore the investigation before recording events" : undefined}
          >
            <Plus className="size-3" aria-hidden="true" />
            Record event
          </Button>
        </>
      }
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
      ) : loading && !stats ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading investigation events">
          <div className="h-14 animate-pulse border border-line bg-elevated/30" />
          <div className="h-3 w-2/3 animate-pulse bg-elevated" />
          <div className="h-3 w-1/2 animate-pulse bg-elevated" />
        </div>
      ) : !stats || stats.total === 0 ? (
        <EmptyState
          icon={Activity}
          title="No events recorded in this case"
          description={
            archived
              ? "This archived investigation has no events. Restore the case to record occurrences."
              : "Record what was observed — authentication events, file activity, communications — with severity and confidence so the case can be reconstructed later."
          }
          action={
            !archived && (
              <Button size="sm" variant="primary" onClick={() => setDialogOpen(true)}>
                <Plus className="size-3.5" aria-hidden="true" />
                Record first event
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          {archived && (
            <p className="border border-warn/30 bg-warn/[0.06] px-2 py-1.5 text-2xs text-warn">
              Archived case · event records are read-only until the investigation is restored.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <CountCell label="Total" value={stats.total} />
            <CountCell label="High + critical" value={elevated} />
            <CountCell label="Added 7 days" value={stats.recent_7_days} />
            <CountCell label="Categories" value={categoriesUsed.length} />
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <div>
              <p className="label-caps mb-1.5">Category distribution</p>
              <div className="space-y-1">
                {categoriesUsed.map((category) => {
                  const count = stats.by_category[category] ?? 0;
                  const share = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div
                      key={category}
                      className="grid grid-cols-[96px_1fr_32px] items-center gap-2"
                    >
                      <span className="truncate text-2xs text-muted">
                        {CATEGORY_META[category].label}
                      </span>
                      <span className="relative h-1.5 bg-inset" aria-hidden="true">
                        <span
                          className="absolute inset-y-0 left-0 bg-accent/60"
                          style={{ width: `${Math.max(share, 4)}%` }}
                        />
                      </span>
                      <span className="text-right font-mono text-2xs text-faint">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="label-caps mb-1.5">Severity distribution</p>
              <div className="flex flex-wrap gap-1">
                {(["informational", "low", "medium", "high", "critical"] as const).map(
                  (severity) => (
                    <span
                      key={severity}
                      className="inline-flex items-center gap-1.5 border border-line bg-inset px-1.5 py-1"
                    >
                      <EventSeverityBadge severity={severity} />
                      <span className="font-mono text-2xs text-faint">
                        {stats.by_severity[severity] ?? 0}
                      </span>
                    </span>
                  ),
                )}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="label-caps">Most recent events</p>
              <span className="font-mono text-3xs text-faint">Latest {PAGE_SIZE > 5 ? 5 : PAGE_SIZE}</span>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line">
                  <th className="label-caps px-2 py-1.5 font-semibold">Event</th>
                  <th className="label-caps px-2 py-1.5 font-semibold">Severity</th>
                  <th className="label-caps px-2 py-1.5 text-right font-semibold">Occurred</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {recent.map((event) => (
                  <tr key={event.id} className="hover:bg-elevated/40">
                    <td className="max-w-[280px] px-2 py-1.5">
                      <Link
                        to={`/events/${event.id}`}
                        className="block truncate text-xs text-ink hover:text-accent-strong"
                        title={event.title}
                      >
                        {event.title}
                      </Link>
                      <p className="truncate text-3xs text-faint">{event.event_type}</p>
                    </td>
                    <td className="px-2 py-1.5">
                      <EventSeverityBadge severity={event.severity} />
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-2xs whitespace-nowrap text-muted">
                      {formatUtcTimestamp(event.occurred_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-3">
          <Alert
            tone="info"
            title="Event recorded"
            action={
              <Link
                to={`/events/${notice.id}`}
                className="inline-flex h-7 items-center gap-1.5 border border-edge bg-elevated px-2 text-2xs text-ink transition-colors hover:bg-[#171c22]"
              >
                Open event
              </Link>
            }
          >
            <span className="text-ink">{notice.title}</span> was added to this investigation.
          </Alert>
        </div>
      )}

      <CreateEventDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={handleCreated}
        investigations={[{ id: investigation.id, title: investigation.title }]}
        fixedInvestigation={{ id: investigation.id, title: investigation.title }}
      />
    </Panel>
  );
}
