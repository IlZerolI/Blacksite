import { Link } from "react-router-dom";

import { Badge } from "../../../components/ui/Badge";
import { formatUtcTimestamp } from "../../../lib/format";
import type { Investigation } from "../../../lib/api/investigations";
import { PRIORITY_META, STATUS_META } from "../meta";

export function InvestigationStatusBadge({ status }: { status: Investigation["status"] }) {
  const meta = STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function InvestigationPriorityBadge({
  priority,
}: {
  priority: Investigation["priority"];
}) {
  const meta = PRIORITY_META[priority];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function InvestigationTable({ items }: { items: Investigation[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left">
        <thead>
          <tr className="border-b border-line">
            <th className="label-caps px-3 py-2 font-semibold">Case</th>
            <th className="label-caps px-3 py-2 font-semibold">Status</th>
            <th className="label-caps px-3 py-2 font-semibold">Priority</th>
            <th className="label-caps hidden px-3 py-2 font-semibold lg:table-cell">Created</th>
            <th className="label-caps px-3 py-2 font-semibold">Updated</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {items.map((investigation) => (
            <tr key={investigation.id} className="group hover:bg-elevated/40">
              <td className="max-w-[380px] px-3 py-2">
                <div className="flex items-center gap-2">
                  <Link
                    to={`/investigations/${investigation.id}`}
                    className="truncate text-[13px] font-medium text-ink group-hover:text-accent-strong focus-visible:text-accent-strong"
                  >
                    {investigation.title}
                  </Link>
                  {investigation.archived_at && <Badge tone="neutral">Archived</Badge>}
                </div>
                <p className="mt-0.5 truncate text-2xs text-faint">
                  {investigation.description || "No description recorded."}
                </p>
              </td>
              <td className="px-3 py-2">
                <InvestigationStatusBadge status={investigation.status} />
              </td>
              <td className="px-3 py-2">
                <InvestigationPriorityBadge priority={investigation.priority} />
              </td>
              <td className="hidden px-3 py-2 font-mono text-2xs whitespace-nowrap text-faint lg:table-cell">
                {formatUtcTimestamp(investigation.created_at)}
              </td>
              <td className="px-3 py-2 font-mono text-2xs whitespace-nowrap text-muted">
                {formatUtcTimestamp(investigation.updated_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function InvestigationTableSkeleton() {
  return (
    <div className="space-y-2 p-3" aria-busy="true" aria-label="Loading investigations">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <div className="h-3 w-1/2 animate-pulse bg-elevated" />
          <div className="h-3 w-16 animate-pulse bg-elevated" />
          <div className="h-3 w-16 animate-pulse bg-elevated" />
          <div className="ml-auto h-3 w-32 animate-pulse bg-elevated" />
        </div>
      ))}
    </div>
  );
}
