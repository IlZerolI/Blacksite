import { Link } from "react-router-dom";
import { ArrowRight, FolderKanban } from "lucide-react";

import { Alert } from "../../../components/ui/Alert";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Panel } from "../../../components/ui/Panel";
import { formatUtcTimestamp } from "../../../lib/format";
import { useInvestigationOverview } from "../../investigations/hooks";
import {
  InvestigationPriorityBadge,
  InvestigationStatusBadge,
} from "../../investigations/components/InvestigationTable";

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

export function InvestigationsPanel() {
  const { stats, recent, loading, error, reload } = useInvestigationOverview();

  return (
    <Panel
      title="Investigations"
      hint={stats ? `${stats.total} open in workspace` : "loading workspace"}
      actions={
        <Link
          to="/investigations"
          className="inline-flex h-7 items-center gap-1.5 border border-edge bg-elevated px-2 text-2xs text-ink transition-colors hover:bg-[#171c22]"
        >
          Open registry
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      }
      bodyClassName="p-3"
    >
      {error ? (
        <Alert
          tone="error"
          title="Investigation data unavailable"
          action={
            <Button size="sm" variant="secondary" onClick={reload}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      ) : loading && !stats ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading investigations">
          <div className="h-14 animate-pulse border border-line bg-elevated/30" />
          <div className="h-3 w-2/3 animate-pulse bg-elevated" />
          <div className="h-3 w-1/2 animate-pulse bg-elevated" />
        </div>
      ) : !stats || stats.total === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No investigations yet"
          description="This workspace has no open cases. Create the first investigation to start recording metadata; all counts on this page will update from the local database."
          action={
            <Link
              to="/investigations"
              className="inline-flex h-7 items-center gap-1.5 border border-accent-dim bg-accent px-2 text-2xs font-medium text-white transition-colors hover:bg-accent-strong"
            >
              Create investigation
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            <CountCell label="Total" value={stats.total} />
            <CountCell label="Open" value={stats.open} />
            <CountCell label="Active" value={stats.active} />
            <CountCell label="Paused" value={stats.paused} />
            <CountCell label="Closed" value={stats.closed} />
            <CountCell label="Archived" value={stats.archived} />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="label-caps">Recently modified</p>
              <Badge tone="neutral">Latest 5</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line">
                  <th className="label-caps px-2 py-1.5 font-semibold">Case</th>
                  <th className="label-caps px-2 py-1.5 font-semibold">Status</th>
                  <th className="label-caps hidden px-2 py-1.5 font-semibold sm:table-cell">
                    Priority
                  </th>
                  <th className="label-caps px-2 py-1.5 text-right font-semibold">Modified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {recent.map((investigation) => (
                  <tr key={investigation.id} className="hover:bg-elevated/40">
                    <td className="max-w-[260px] px-2 py-1.5">
                      <Link
                        to={`/investigations/${investigation.id}`}
                        className="truncate text-xs text-ink hover:text-accent-strong"
                      >
                        {investigation.title}
                      </Link>
                    </td>
                    <td className="px-2 py-1.5">
                      <InvestigationStatusBadge status={investigation.status} />
                    </td>
                    <td className="hidden px-2 py-1.5 sm:table-cell">
                      <InvestigationPriorityBadge priority={investigation.priority} />
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-2xs whitespace-nowrap text-faint">
                      {formatUtcTimestamp(investigation.updated_at)}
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
