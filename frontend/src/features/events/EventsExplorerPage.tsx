import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Activity, Plus, RefreshCw, Search, SlidersHorizontal } from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { inputClassName, selectClassName } from "../../components/ui/Field";
import { dateBoundaryIso } from "../../lib/datetime";
import type {
  EventCategory,
  EventConfidence,
  EventRecord,
  EventSeverity,
  EventSourceType,
} from "../../lib/api/events";
import { formatUtcTimestamp } from "../../lib/format";
import { CreateEventDialog } from "./components/CreateEventDialog";
import { EventTable, EventTableSkeleton } from "./components/EventTable";
import { useEventList, useEventStats, useInvestigationOptions } from "./hooks";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  CONFIDENCE_META,
  CONFIDENCE_ORDER,
  PAGE_SIZE,
  SEVERITY_META,
  SEVERITY_ORDER,
  SORT_OPTIONS,
  SOURCE_META,
  SOURCE_ORDER,
  resolveSort,
  type EventSortKey,
} from "./meta";

export function EventsExplorerPage() {
  const [searchParams] = useSearchParams();
  const initialInvestigation = searchParams.get("investigation_id") ?? "";

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const searchMounted = useRef(false);
  const tagMounted = useRef(false);
  const [investigationId, setInvestigationId] = useState(initialInvestigation);
  const [category, setCategory] = useState<EventCategory | "">("");
  const [severity, setSeverity] = useState<EventSeverity | "">("");
  const [confidence, setConfidence] = useState<EventConfidence | "">("");
  const [sourceType, setSourceType] = useState<EventSourceType | "">("");
  const [tagInput, setTagInput] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortKey, setSortKey] = useState<EventSortKey>("occurred_desc");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState<EventRecord | null>(null);

  useEffect(() => {
    if (!searchMounted.current) {
      searchMounted.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!tagMounted.current) {
      tagMounted.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      setTagFilter(tagInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [tagInput]);

  const tags = useMemo(
    () =>
      tagFilter
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    [tagFilter],
  );

  const params = useMemo(() => {
    const { sort, order } = resolveSort(sortKey);
    return {
      search,
      investigation_id: investigationId || undefined,
      category,
      severity,
      confidence,
      source_type: sourceType,
      tags,
      occurred_from: dateBoundaryIso(fromDate, "start") ?? undefined,
      occurred_to: dateBoundaryIso(toDate, "end") ?? undefined,
      sort,
      order,
      page,
      page_size: PAGE_SIZE,
    };
  }, [
    search,
    investigationId,
    category,
    severity,
    confidence,
    sourceType,
    tags,
    fromDate,
    toDate,
    sortKey,
    page,
  ]);

  const { data, loading, error, reload, refreshing } = useEventList(params);
  const {
    stats,
    reload: reloadStats,
  } = useEventStats();
  const { options: investigations, loading: investigationsLoading, error: investigationsError } =
    useInvestigationOptions();

  const hasFilters = Boolean(
    search ||
      investigationId ||
      category ||
      severity ||
      confidence ||
      sourceType ||
      tagFilter ||
      fromDate ||
      toDate,
  );
  const total = data?.total ?? 0;
  const totalPages = data?.total_pages ?? 0;
  const filtersActive = hasFilters;

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setInvestigationId("");
    setCategory("");
    setSeverity("");
    setConfidence("");
    setSourceType("");
    setTagInput("");
    setTagFilter("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const handleCreated = (event: EventRecord) => {
    setNotice(event);
    setPage(1);
    reload();
    reloadStats();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Workspace"
        title="Event Explorer"
        description="Examine every recorded occurrence across the workspace. Filter by case, category, severity, confidence, source or time, then open an event for its full provenance."
        actions={
          <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            Record event
          </Button>
        }
      />

      {notice && (
        <Alert
          tone="info"
          title="Event recorded"
          action={
            <>
              <Link
                to={`/events/${notice.id}`}
                className="inline-flex h-7 items-center gap-1.5 border border-edge bg-elevated px-2 text-2xs text-ink transition-colors hover:bg-[#171c22]"
              >
                Open event
              </Link>
              <Button size="sm" variant="ghost" onClick={() => setNotice(null)}>
                Dismiss
              </Button>
            </>
          }
        >
          <span className="text-ink">{notice.title}</span> was saved to{" "}
          {notice.investigation.title} at {formatUtcTimestamp(notice.occurred_at)}.
        </Alert>
      )}

      <div className="border border-line bg-panel">
        <div className="flex flex-wrap items-end gap-2 border-b border-line px-3 py-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <label htmlFor="event-search" className="sr-only">
              Search events
            </label>
            <input
              id="event-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search title and description…"
              className={`${inputClassName} pl-7`}
            />
          </div>

          <div className="flex min-w-[180px] flex-col gap-1">
            <label htmlFor="event-investigation" className="label-caps">
              Investigation
            </label>
            <select
              id="event-investigation"
              value={investigationId}
              onChange={(event) => {
                setInvestigationId(event.target.value);
                setPage(1);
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

          <div className="flex min-w-[170px] flex-col gap-1">
            <label htmlFor="event-sort" className="label-caps">
              Sort
            </label>
            <select
              id="event-sort"
              value={sortKey}
              onChange={(event) => {
                setSortKey(event.target.value as EventSortKey);
                setPage(1);
              }}
              className={selectClassName}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              reload();
              reloadStats();
            }}
            disabled={refreshing}
            aria-label="Reload events"
            title="Reload"
          >
            {refreshing ? <Spinner /> : <RefreshCw className="size-3" />}
          </Button>
        </div>

        <div className="grid gap-2 border-b border-line px-3 py-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="flex flex-col gap-1">
            <label htmlFor="event-category" className="label-caps">
              Category
            </label>
            <select
              id="event-category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as EventCategory | "");
                setPage(1);
              }}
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
            <label htmlFor="event-confidence" className="label-caps">
              Confidence
            </label>
            <select
              id="event-confidence"
              value={confidence}
              onChange={(event) => {
                setConfidence(event.target.value as EventConfidence | "");
                setPage(1);
              }}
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
            <label htmlFor="event-source" className="label-caps">
              Source
            </label>
            <select
              id="event-source"
              value={sourceType}
              onChange={(event) => {
                setSourceType(event.target.value as EventSourceType | "");
                setPage(1);
              }}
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
            <label htmlFor="event-tag" className="label-caps">
              Tag
            </label>
            <input
              id="event-tag"
              type="text"
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              placeholder="tag or tag1, tag2"
              className={inputClassName}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="event-from" className="label-caps">
              From
            </label>
            <input
              id="event-from"
              type="date"
              value={fromDate}
              onChange={(event) => {
                setFromDate(event.target.value);
                setPage(1);
              }}
              className={inputClassName}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="event-to" className="label-caps">
              To
            </label>
            <input
              id="event-to"
              type="date"
              value={toDate}
              onChange={(event) => {
                setToDate(event.target.value);
                setPage(1);
              }}
              className={inputClassName}
            />
          </div>

          <div className="flex items-end">
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={resetFilters}
              disabled={!filtersActive}
            >
              <SlidersHorizontal className="size-3" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
          <span className="label-caps">Severity</span>
          {SEVERITY_ORDER.map((value) => {
            const active = severity === value;
            const count = stats?.by_severity[value] ?? 0;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSeverity(active ? "" : value);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 border px-1.5 py-1 text-2xs transition-colors ${
                  active
                    ? "border-accent-dim bg-accent/15 text-accent-strong"
                    : "border-line bg-inset text-muted hover:border-edge hover:text-ink"
                }`}
              >
                {SEVERITY_META[value].label}
                <span className="font-mono text-3xs text-faint">{count}</span>
              </button>
            );
          })}

          {stats && stats.top_tags.length > 0 && (
            <>
              <span className="label-caps ml-2">Top tags</span>
              {stats.top_tags.map((entry) => {
                const active = tags.includes(entry.tag);
                return (
                  <button
                    key={entry.tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setTagInput(active ? "" : entry.tag);
                      setTagFilter(active ? "" : entry.tag);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-1 border px-1.5 py-1 font-mono text-3xs transition-colors ${
                      active
                        ? "border-accent-dim bg-accent/15 text-accent-strong"
                        : "border-line bg-inset text-muted hover:border-edge hover:text-ink"
                    }`}
                  >
                    {entry.tag}
                    <span className="text-faint">{entry.count}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <Panel
          title="Event registry"
          hint={
            data
              ? `${total} ${total === 1 ? "event" : "events"}${filtersActive ? " matching filters" : ""}`
              : "loading registry"
          }
          bodyClassName="p-0"
        >
          {error ? (
            <div className="p-3">
              <Alert
                tone="error"
                title="Events could not be loaded"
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
            <EventTableSkeleton />
          ) : !data || data.items.length === 0 ? (
            <div className="p-3">
              {filtersActive ? (
                <EmptyState
                  icon={Search}
                  title="No events match these filters"
                  description="Adjust the search, tag, date range or classification filters. Clearing the filters returns to every event in the workspace."
                  action={
                    <Button size="sm" variant="secondary" onClick={resetFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={Activity}
                  title="No events recorded"
                  description="Events document what happened in an investigation. Record the first event manually, or open an investigation workspace to add one there."
                  action={
                    <Button size="sm" variant="primary" onClick={() => setDialogOpen(true)}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      Record event
                    </Button>
                  }
                />
              )}
            </div>
          ) : (
            <EventTable items={data.items} />
          )}
        </Panel>

        <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
          <span className="font-mono text-2xs text-faint">
            {total === 0
              ? "No records"
              : `Showing ${(data?.page ?? 1) * PAGE_SIZE - PAGE_SIZE + 1}–${Math.min(
                  (data?.page ?? 1) * PAGE_SIZE,
                  total,
                )} of ${total}`}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
            >
              Previous
            </Button>
            <span className="font-mono text-2xs text-muted">
              {totalPages === 0 ? "0 / 0" : `${data?.page ?? 1} / ${totalPages}`}
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPage((current) => current + 1)}
              disabled={totalPages === 0 || page >= totalPages || loading}
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      <CreateEventDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={handleCreated}
        investigations={investigations}
        investigationsLoading={investigationsLoading}
        investigationsError={investigationsError}
      />
    </div>
  );
}
