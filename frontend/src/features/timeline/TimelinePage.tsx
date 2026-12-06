import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  ZoomIn,
} from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { DetailRows, type DetailRow } from "../../components/ui/DetailRows";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { inputClassName, selectClassName } from "../../components/ui/Field";
import { dateBoundaryIso } from "../../lib/datetime";
import { formatUtcTimestamp } from "../../lib/format";
import type { EventCategory, EventConfidence, EventSeverity, EventSourceType } from "../../lib/api/events";
import type { TimelineBucketWidth } from "../../lib/api/timeline";
import { useInvestigationOptions } from "../events/hooks";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  CONFIDENCE_META,
  CONFIDENCE_ORDER,
  SEVERITY_META,
  SEVERITY_ORDER,
  SOURCE_META,
  SOURCE_ORDER,
} from "../events/meta";
import { useTimeline } from "./hooks";
import {
  bucketLabel,
  bucketRange,
  condenseBuckets,
  formatRangeLabel,
  formatTimelineTimestamp,
  groupTimelineEvents,
  maxBucketCount,
  presetWindow,
  type PresentationZone,
  type TimelineGranularity,
  type TimelineGroup,
  type TimelinePreset,
} from "./model";

const RENDER_STEP = 80;

const PRESETS: { id: TimelinePreset; label: string }[] = [
  { id: "24h", label: "24 hours" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "custom", label: "Custom range" },
  { id: "all", label: "All events" },
];

const GRANULARITIES: { id: TimelineGranularity; label: string }[] = [
  { id: "auto", label: "Automatic" },
  { id: "hour", label: "Hourly" },
  { id: "day", label: "Daily" },
  { id: "week", label: "Weekly" },
  { id: "month", label: "Monthly" },
];

const SEVERITY_ACCENT: Record<EventSeverity, string> = {
  informational: "border-l-edge",
  low: "border-l-info",
  medium: "border-l-warn",
  high: "border-l-danger",
  critical: "border-l-accent",
};

export function TimelinePage() {
  const [searchParams] = useSearchParams();
  const [investigationId, setInvestigationId] = useState(
    searchParams.get("investigation_id") ?? "",
  );
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [category, setCategory] = useState<EventCategory | "">("");
  const [severity, setSeverity] = useState<EventSeverity | "">("");
  const [confidence, setConfidence] = useState<EventConfidence | "">("");
  const [sourceType, setSourceType] = useState<EventSourceType | "">("");
  const [preset, setPreset] = useState<TimelinePreset>("7d");
  const [shift, setShift] = useState(0);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [zoom, setZoom] = useState<{ from: string; to: string } | null>(null);
  const [granularity, setGranularity] = useState<TimelineGranularity>("auto");
  const [zone, setZone] = useState<PresentationZone>("utc");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(RENDER_STEP);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setVisibleCount(RENDER_STEP);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTagFilter(tagInput.trim());
      setVisibleCount(RENDER_STEP);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [tagInput]);

  const range = useMemo(() => {
    if (zoom) return zoom;
    if (preset === "custom") {
      return {
        from: dateBoundaryIso(dateFrom, "start"),
        to: dateBoundaryIso(dateTo, "end"),
      };
    }
    if (preset === "all") return { from: null, to: null };
    const window = presetWindow(preset, shift);
    return { from: window.from, to: window.to };
  }, [zoom, preset, dateFrom, dateTo, shift]);

  const tags = useMemo(
    () =>
      tagFilter
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    [tagFilter],
  );

  const params = useMemo(
    () => ({
      investigation_id: investigationId || undefined,
      search,
      category,
      severity,
      confidence,
      source_type: sourceType,
      tags,
      occurred_from: range.from ?? undefined,
      occurred_to: range.to ?? undefined,
      order,
      bucket: granularity,
      limit: 1000,
    }),
    [
      investigationId,
      search,
      category,
      severity,
      confidence,
      sourceType,
      tags,
      range.from,
      range.to,
      order,
      granularity,
    ],
  );

  const { data, loading, refreshing, error, reload } = useTimeline(params);
  const { options: investigations } = useInvestigationOptions();

  const events = useMemo(() => data?.events ?? [], [data]);
  const groups = useMemo(() => groupTimelineEvents(events, zone, order), [events, zone, order]);
  const chartBuckets = useMemo(
    () => condenseBuckets(data?.buckets ?? [], 72),
    [data],
  );
  const peak = maxBucketCount(chartBuckets);

  const limitedGroups = useMemo(() => {
    let budget = visibleCount;
    const result: TimelineGroup[] = [];
    for (const group of groups) {
      if (budget <= 0) break;
      const slice = group.events.slice(0, budget);
      budget -= slice.length;
      result.push({ ...group, events: slice });
    }
    return result;
  }, [groups, visibleCount]);

  const selected = events.find((event) => event.id === selectedId) ?? null;
  const hasFilters = Boolean(
    investigationId ||
      search ||
      category ||
      severity ||
      confidence ||
      sourceType ||
      tagFilter ||
      (preset === "custom" && (dateFrom || dateTo)) ||
      zoom,
  );

  const resetFilters = () => {
    setInvestigationId("");
    setSearchInput("");
    setSearch("");
    setTagInput("");
    setTagFilter("");
    setCategory("");
    setSeverity("");
    setConfidence("");
    setSourceType("");
    setPreset("7d");
    setShift(0);
    setDateFrom("");
    setDateTo("");
    setZoom(null);
    setSelectedId(null);
    setVisibleCount(RENDER_STEP);
  };

  const choosePreset = (next: TimelinePreset) => {
    setPreset(next);
    setShift(0);
    setZoom(null);
    setSelectedId(null);
    setVisibleCount(RENDER_STEP);
  };

  const zoomToBucket = (key: string, width: TimelineBucketWidth) => {
    const next = bucketRange(key, width);
    if (!next) return;
    setZoom(next);
    setSelectedId(null);
    setVisibleCount(RENDER_STEP);
  };

  const shiftRange = (direction: -1 | 1) => {
    if (!range.from || !range.to) return;
    const from = new Date(range.from).getTime();
    const to = new Date(range.to).getTime();
    const span = Math.max(1, to - from);
    setZoom({
      from: new Date(from + direction * span).toISOString(),
      to: new Date(to + direction * span).toISOString(),
    });
    setSelectedId(null);
  };

  const widenRange = () => {
    if (!range.from || !range.to) return;
    const from = new Date(range.from).getTime();
    const to = new Date(range.to).getTime();
    const span = Math.max(1, to - from);
    setZoom({
      from: new Date(from - span / 2).toISOString(),
      to: new Date(to + span / 2).toISOString(),
    });
  };

  const details: DetailRow[] = selected
    ? [
        { label: "Event ID", value: selected.id, mono: true, title: selected.id },
        {
          label: "Investigation",
          value: (
            <Link
              to={`/investigations/${selected.investigation_id}`}
              className="hover:text-accent-strong"
            >
              {selected.investigation.title}
            </Link>
          ),
        },
        {
          label: "Occurred",
          value: `${formatTimelineTimestamp(selected.occurred_at, zone)} ${zone.toUpperCase()}`,
          mono: true,
        },
        { label: "Category", value: CATEGORY_META[selected.category].label },
        { label: "Severity", value: SEVERITY_META[selected.severity].label },
        { label: "Confidence", value: CONFIDENCE_META[selected.confidence].label },
        {
          label: "Source",
          value: selected.source_name || SOURCE_META[selected.source_type].label,
        },
        { label: "Location", value: selected.location || "—" },
        {
          label: "Tags",
          value: selected.tags.length > 0 ? selected.tags.join(", ") : "—",
        },
      ]
    : [];

  const totalLabel = data
    ? `${data.total} ${data.total === 1 ? "event" : "events"}`
    : "loading timeline";

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Workspace"
        title="Timeline"
        description="Reconstruct what happened in chronological order. The timeline is a projection over recorded events: narrow the range, zoom into a dense period, and open any marker for its full record."
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setZone((current) => (current === "utc" ? "local" : "utc"))}
              title="Switch the presentation timezone"
            >
              <Clock className="size-3" aria-hidden="true" />
              {zone === "utc" ? "UTC" : "Local time"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setOrder((current) => (current === "asc" ? "desc" : "asc"))}
              title="Toggle chronological direction"
            >
              {order === "asc" ? "Oldest first" : "Newest first"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={reload}
              disabled={refreshing}
              aria-label="Reload timeline"
            >
              {refreshing ? <Spinner /> : <RefreshCw className="size-3" />}
            </Button>
          </div>
        }
      />

      <div className="border border-line bg-panel">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
          <span className="label-caps mr-1">Range</span>
          {PRESETS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={preset === option.id && !zoom}
              onClick={() => choosePreset(option.id)}
              className={`border px-2 py-1 text-2xs transition-colors ${
                preset === option.id && !zoom
                  ? "border-accent-dim bg-accent/15 text-accent-strong"
                  : "border-line bg-inset text-muted hover:border-edge hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          ))}

          {preset !== "all" && preset !== "custom" && (
            <div className="ml-2 flex items-center gap-1">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShift((current) => current + 1)}
                aria-label="Older window"
              >
                <ChevronLeft className="size-3" />
                Older
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShift((current) => Math.max(0, current - 1))}
                disabled={shift === 0}
                aria-label="Newer window"
              >
                Newer
                <ChevronRight className="size-3" />
              </Button>
              <span className="font-mono text-3xs text-faint">
                {shift === 0 ? "latest window" : `${shift} window${shift === 1 ? "" : "s"} back`}
              </span>
            </div>
          )}

          {zoom && (
            <div className="ml-2 flex items-center gap-1">
              <Button size="sm" variant="secondary" onClick={() => shiftRange(-1)}>
                <ChevronLeft className="size-3" />
                Earlier
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftRange(1)}>
                Later
                <ChevronRight className="size-3" />
              </Button>
              <Button size="sm" variant="secondary" onClick={widenRange}>
                <ZoomIn className="size-3 rotate-180" />
                Widen
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setZoom(null)}>
                Clear zoom
              </Button>
            </div>
          )}
        </div>

        {preset === "custom" && (
          <div className="flex flex-wrap items-end gap-2 border-b border-line px-3 py-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="timeline-from" className="label-caps">
                From
              </label>
              <input
                id="timeline-from"
                type="date"
                value={dateFrom}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  setZoom(null);
                }}
                className={inputClassName}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="timeline-to" className="label-caps">
                To
              </label>
              <input
                id="timeline-to"
                type="date"
                value={dateTo}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  setZoom(null);
                }}
                className={inputClassName}
              />
            </div>
          </div>
        )}

        <div className="grid gap-2 border-b border-line px-3 py-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative flex flex-col gap-1 sm:col-span-2">
            <label htmlFor="timeline-search" className="label-caps">
              Search
            </label>
            <Search
              className="pointer-events-none absolute top-[26px] left-2 size-3.5 text-faint"
              aria-hidden="true"
            />
            <input
              id="timeline-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search event titles and descriptions…"
              className={`${inputClassName} pl-7`}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="timeline-investigation" className="label-caps">
              Investigation
            </label>
            <select
              id="timeline-investigation"
              value={investigationId}
              onChange={(event) => {
                setInvestigationId(event.target.value);
                setSelectedId(null);
                setVisibleCount(RENDER_STEP);
              }}
              className={selectClassName}
            >
              <option value="">All investigations</option>
              {investigations.map((investigation) => (
                <option key={investigation.id} value={investigation.id}>
                  {investigation.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="timeline-bucket" className="label-caps">
              Density
            </label>
            <select
              id="timeline-bucket"
              value={granularity}
              onChange={(event) => setGranularity(event.target.value as TimelineGranularity)}
              className={selectClassName}
            >
              {GRANULARITIES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="timeline-category" className="label-caps">
              Category
            </label>
            <select
              id="timeline-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as EventCategory | "")}
              className={selectClassName}
            >
              <option value="">All categories</option>
              {CATEGORY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {CATEGORY_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="timeline-severity" className="label-caps">
              Severity
            </label>
            <select
              id="timeline-severity"
              value={severity}
              onChange={(event) => setSeverity(event.target.value as EventSeverity | "")}
              className={selectClassName}
            >
              <option value="">All severities</option>
              {SEVERITY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {SEVERITY_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="timeline-confidence" className="label-caps">
              Confidence
            </label>
            <select
              id="timeline-confidence"
              value={confidence}
              onChange={(event) =>
                setConfidence(event.target.value as EventConfidence | "")
              }
              className={selectClassName}
            >
              <option value="">All confidence</option>
              {CONFIDENCE_ORDER.map((value) => (
                <option key={value} value={value}>
                  {CONFIDENCE_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="timeline-source" className="label-caps">
              Source
            </label>
            <select
              id="timeline-source"
              value={sourceType}
              onChange={(event) => setSourceType(event.target.value as EventSourceType | "")}
              className={selectClassName}
            >
              <option value="">All sources</option>
              {SOURCE_ORDER.map((value) => (
                <option key={value} value={value}>
                  {SOURCE_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="timeline-tag" className="label-caps">
              Tag
            </label>
            <input
              id="timeline-tag"
              type="text"
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              placeholder="tag or tag1, tag2"
              className={inputClassName}
            />
          </div>

          <div className="flex items-end">
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={resetFilters}
              disabled={!hasFilters}
            >
              <SlidersHorizontal className="size-3" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </div>

        <div className="border-b border-line px-3 py-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-mono text-2xs text-muted">
              {formatRangeLabel(range.from, range.to, zone)}
            </span>
            <span className="font-mono text-3xs text-faint">
              {data ? `${totalLabel} · ${data.bucket} density` : "loading"}
            </span>
          </div>

          {chartBuckets.length > 0 && peak > 0 && (
            <div
              className="mt-2 flex h-20 items-end gap-[2px]"
              role="group"
              aria-label="Event density over time"
            >
              {chartBuckets.map((bucket) => (
                <button
                  key={bucket.key}
                  type="button"
                  onClick={() => zoomToBucket(bucket.key, data?.bucket ?? "day")}
                  title={`${bucketLabel(bucket.key, data?.bucket ?? "day")} — ${bucket.count} ${
                    bucket.count === 1 ? "event" : "events"
                  } (click to zoom)`}
                  aria-label={`${bucketLabel(bucket.key, data?.bucket ?? "day")}: ${bucket.count} events`}
                  className="group min-w-[2px] flex-1 self-stretch bg-elevated/40 hover:bg-accent/10"
                >
                  <span
                    className="block w-full bg-accent-dim transition-colors group-hover:bg-accent"
                    style={{
                      height: `${Math.max(3, (bucket.count / peak) * 100)}%`,
                      marginTop: `${100 - Math.max(3, (bucket.count / peak) * 100)}%`,
                    }}
                  />
                </button>
              ))}
            </div>
          )}

          {chartBuckets.length === 0 && data && (
            <p className="mt-2 flex items-center gap-1.5 text-2xs text-faint">
              <CalendarRange className="size-3" aria-hidden="true" />
              No events fall inside this range.
            </p>
          )}
        </div>

        {data?.truncated && (
          <div className="border-b border-line px-3 py-2">
            <Alert tone="warning" title="Timeline is truncated">
              {data.total} events match this range but only {data.returned} are loaded.
              Narrow the range for a complete view.
            </Alert>
          </div>
        )}

        <div className="grid gap-0 xl:grid-cols-[1.7fr_1fr]">
          <div className="min-w-0 border-b border-line xl:border-r xl:border-b-0">
            <Panel
              title="Chronology"
              hint={data ? `${groups.length} ${groups.length === 1 ? "day" : "days"}` : "loading"}
              bodyClassName="p-0"
            >
              {error ? (
                <div className="p-3">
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
                </div>
              ) : loading && !data ? (
                <div className="space-y-2 p-3" aria-busy="true" aria-label="Loading timeline">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div key={row} className="h-10 animate-pulse bg-elevated/60" />
                  ))}
                </div>
              ) : groups.length === 0 ? (
                <div className="p-3">
                  <EmptyState
                    icon={Clock}
                    title={hasFilters ? "No events in this range" : "No events recorded"}
                    description={
                      hasFilters
                        ? "Adjust the range, filters or search. Clearing returns to the last seven days across the workspace."
                        : "Events become timeline entries as soon as they are recorded in an investigation."
                    }
                    action={
                      hasFilters ? (
                        <Button size="sm" variant="secondary" onClick={resetFilters}>
                          Clear filters
                        </Button>
                      ) : (
                        <Link
                          to="/events"
                          className="border border-edge bg-elevated px-2 py-1 text-2xs text-ink hover:bg-[#171c22]"
                        >
                          Open Event Explorer
                        </Link>
                      )
                    }
                  />
                </div>
              ) : (
                <ol className="divide-y divide-line/70">
                  {limitedGroups.map((group) => (
                    <li key={group.key}>
                      <div className="sticky top-0 z-[1] flex items-center justify-between gap-2 border-b border-line bg-panel/95 px-3 py-1.5 backdrop-blur">
                        <span className="text-2xs font-semibold tracking-[0.06em] text-ink uppercase">
                          {group.label}
                        </span>
                        <span className="font-mono text-3xs text-faint">
                          {group.events.length}
                          {group.events.length <
                          (groups.find((entry) => entry.key === group.key)?.events.length ?? 0)
                            ? ` of ${
                                groups.find((entry) => entry.key === group.key)?.events.length
                              }`
                            : ""}{" "}
                          {group.events.length === 1 ? "event" : "events"}
                        </span>
                      </div>
                      <ul className="divide-y divide-line/40">
                        {group.events.map((event) => {
                          const active = event.id === selectedId;
                          return (
                            <li key={event.id}>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedId((current) =>
                                    current === event.id ? null : event.id,
                                  )
                                }
                                aria-pressed={active}
                                className={`flex w-full items-start gap-3 border-l-2 px-3 py-2 text-left transition-colors ${
                                  SEVERITY_ACCENT[event.severity]
                                } ${active ? "bg-accent/10" : "hover:bg-elevated/40"}`}
                              >
                                <span className="w-[86px] shrink-0 pt-[1px] font-mono text-2xs text-faint">
                                  {formatTimelineTimestamp(event.occurred_at, zone).slice(11)}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-xs font-medium text-ink">
                                    {event.title}
                                  </span>
                                  <span className="mt-0.5 block truncate text-3xs text-faint">
                                    {event.investigation.title} · {event.event_type}
                                    {event.location ? ` · ${event.location}` : ""}
                                  </span>
                                </span>
                                <span className="flex shrink-0 flex-col items-end gap-1">
                                  <Badge tone={SEVERITY_META[event.severity].tone}>
                                    {SEVERITY_META[event.severity].short}
                                  </Badge>
                                  <span className="font-mono text-3xs text-faint">
                                    {CATEGORY_META[event.category].label}
                                  </span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ))}
                </ol>
              )}

              {events.length > visibleCount && (
                <div className="border-t border-line px-3 py-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setVisibleCount((count) => count + RENDER_STEP)}
                  >
                    Show more events ({events.length - visibleCount} not yet rendered)
                  </Button>
                </div>
              )}
            </Panel>
          </div>

          <div className="min-w-0 p-3">
            {selected ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="label-caps mb-1">Selected event</p>
                    <h2 className="text-[15px] leading-snug font-semibold text-ink">
                      {selected.title}
                    </h2>
                  </div>
                  <Badge tone={SEVERITY_META[selected.severity].tone}>
                    {SEVERITY_META[selected.severity].label}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1">
                  <Badge tone={CATEGORY_META[selected.category].tone}>
                    {CATEGORY_META[selected.category].label}
                  </Badge>
                  <Badge tone={CONFIDENCE_META[selected.confidence].tone}>
                    {CONFIDENCE_META[selected.confidence].label}
                  </Badge>
                  {selected.tags.slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      className="border border-line bg-inset px-1.5 py-[1px] font-mono text-3xs text-muted"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {selected.description && (
                  <p className="max-h-40 overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap text-muted">
                    {selected.description}
                  </p>
                )}

                <Panel title="Record detail" bodyClassName="px-3 py-2">
                  <DetailRows rows={details} />
                </Panel>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/events/${selected.id}`}
                    className="inline-flex h-7 items-center border border-accent-dim bg-accent px-2 text-2xs font-medium text-white hover:bg-accent-strong"
                  >
                    Open event detail
                  </Link>
                  <Link
                    to={`/investigations/${selected.investigation_id}`}
                    className="inline-flex h-7 items-center border border-edge bg-elevated px-2 text-2xs text-ink hover:bg-[#171c22]"
                  >
                    Open investigation
                  </Link>
                </div>

                <p className="font-mono text-3xs leading-relaxed text-faint">
                  Recorded {formatUtcTimestamp(selected.created_at)} · updated{" "}
                  {formatUtcTimestamp(selected.updated_at)}
                </p>
              </div>
            ) : (
              <div className="space-y-2 border border-dashed border-line px-3 py-6">
                <p className="label-caps">Inspect</p>
                <p className="text-xs leading-relaxed text-muted">
                  Select any marker in the chronology to inspect its record here without
                  leaving the timeline. Opening the event detail shows its full provenance.
                </p>
                <p className="font-mono text-3xs text-faint">
                  Times shown in {zone === "utc" ? "UTC" : "your local timezone"}.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
