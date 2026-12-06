import { Link } from "react-router-dom";

import { Badge } from "../../../components/ui/Badge";
import { formatUtcTimestamp } from "../../../lib/format";
import type { EventCategory, EventConfidence, EventRecord, EventSeverity } from "../../../lib/api/events";
import { CATEGORY_META, CONFIDENCE_META, SEVERITY_META, SOURCE_META } from "../meta";

export function EventCategoryBadge({ category }: { category: EventCategory }) {
  const meta = CATEGORY_META[category];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function EventSeverityBadge({ severity }: { severity: EventSeverity }) {
  const meta = SEVERITY_META[severity];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function EventConfidenceBadge({ confidence }: { confidence: EventConfidence }) {
  const meta = CONFIDENCE_META[confidence];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

function SourceCell({ event }: { event: EventRecord }) {
  const label = event.source_name || SOURCE_META[event.source_type].label;
  return (
    <div className="min-w-0">
      <p className="truncate text-2xs text-muted" title={event.source_reference || label}>
        {label}
      </p>
      <p className="mt-0.5 truncate font-mono text-3xs text-faint">
        {SOURCE_META[event.source_type].label}
      </p>
    </div>
  );
}

function TagsCell({ tags }: { tags: string[] }) {
  if (tags.length === 0) return <span className="text-3xs text-faint">—</span>;
  const visible = tags.slice(0, 2);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((tag) => (
        <span
          key={tag}
          className="border border-line bg-inset px-1 py-[1px] font-mono text-3xs text-muted"
        >
          {tag}
        </span>
      ))}
      {tags.length > visible.length && (
        <span className="font-mono text-3xs text-faint">+{tags.length - visible.length}</span>
      )}
    </div>
  );
}

export function EventTable({ items }: { items: EventRecord[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] text-left">
        <thead>
          <tr className="border-b border-line">
            <th className="label-caps px-3 py-2 font-semibold">Event</th>
            <th className="label-caps px-3 py-2 font-semibold">Investigation</th>
            <th className="label-caps hidden px-3 py-2 font-semibold md:table-cell">Category</th>
            <th className="label-caps px-3 py-2 font-semibold">Severity</th>
            <th className="label-caps hidden px-3 py-2 font-semibold lg:table-cell">Confidence</th>
            <th className="label-caps px-3 py-2 font-semibold">Occurred</th>
            <th className="label-caps hidden px-3 py-2 font-semibold xl:table-cell">Source</th>
            <th className="label-caps hidden px-3 py-2 font-semibold xl:table-cell">Tags</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {items.map((event) => (
            <tr key={event.id} className="group hover:bg-elevated/40">
              <td className="max-w-[340px] px-3 py-2">
                <Link
                  to={`/events/${event.id}`}
                  className="block truncate text-[13px] font-medium text-ink group-hover:text-accent-strong focus-visible:text-accent-strong"
                  title={event.title}
                >
                  {event.title}
                </Link>
                <p className="mt-0.5 truncate text-2xs text-faint">
                  {event.event_type}
                  {event.location ? ` · ${event.location}` : ""}
                </p>
              </td>
              <td className="max-w-[200px] px-3 py-2">
                <Link
                  to={`/investigations/${event.investigation_id}`}
                  className="block truncate text-2xs text-muted hover:text-accent-strong"
                  title={event.investigation.title}
                >
                  {event.investigation.title}
                </Link>
              </td>
              <td className="hidden px-3 py-2 md:table-cell">
                <EventCategoryBadge category={event.category} />
              </td>
              <td className="px-3 py-2">
                <EventSeverityBadge severity={event.severity} />
              </td>
              <td className="hidden px-3 py-2 lg:table-cell">
                <EventConfidenceBadge confidence={event.confidence} />
              </td>
              <td className="px-3 py-2 font-mono text-2xs whitespace-nowrap text-muted">
                {formatUtcTimestamp(event.occurred_at)}
              </td>
              <td className="hidden max-w-[160px] px-3 py-2 xl:table-cell">
                <SourceCell event={event} />
              </td>
              <td className="hidden max-w-[180px] px-3 py-2 xl:table-cell">
                <TagsCell tags={event.tags} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EventTableSkeleton() {
  return (
    <div className="space-y-2 p-3" aria-busy="true" aria-label="Loading events">
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <div className="h-3 w-1/3 animate-pulse bg-elevated" />
          <div className="h-3 w-24 animate-pulse bg-elevated" />
          <div className="h-3 w-16 animate-pulse bg-elevated" />
          <div className="ml-auto h-3 w-28 animate-pulse bg-elevated" />
        </div>
      ))}
    </div>
  );
}
