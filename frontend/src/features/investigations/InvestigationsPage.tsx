import { useEffect, useMemo, useState } from "react";
import { FolderKanban, Plus, RefreshCw, Search, SlidersHorizontal } from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import type {
  Investigation,
  InvestigationPriority,
  InvestigationStatus,
} from "../../lib/api/investigations";
import { inputClassName, selectClassName } from "../../components/ui/Field";
import { CreateInvestigationDialog } from "./components/CreateInvestigationDialog";
import {
  InvestigationTable,
  InvestigationTableSkeleton,
} from "./components/InvestigationTable";
import { useInvestigationList } from "./hooks";
import {
  PAGE_SIZE,
  PRIORITY_META,
  PRIORITY_ORDER,
  SORT_OPTIONS,
  STATUS_META,
  STATUS_ORDER,
  resolveSort,
  type SortKey,
} from "./meta";

export function InvestigationsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InvestigationStatus | "">("");
  const [priority, setPriority] = useState<InvestigationPriority | "">("");
  const [sortKey, setSortKey] = useState<SortKey>("updated_desc");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = useMemo(() => {
    const { sort, order } = resolveSort(sortKey);
    return {
      search,
      status,
      priority,
      include_archived: includeArchived,
      sort,
      order,
      page,
      page_size: PAGE_SIZE,
    };
  }, [search, status, priority, includeArchived, sortKey, page]);

  const { data, loading, error, reload, refreshing } = useInvestigationList(params);

  const hasFilters = Boolean(search || status || priority || includeArchived);
  const total = data?.total ?? 0;
  const totalPages = data?.total_pages ?? 0;

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setPriority("");
    setIncludeArchived(false);
    setPage(1);
  };

  const handleCreated = (_investigation: Investigation) => {
    setPage(1);
    reload();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Workspace"
        title="Investigations"
        description="Register and maintain case workspaces. Archived cases stay in the workspace and can be reopened at any time."
        actions={
          <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            New investigation
          </Button>
        }
      />

      <div className="border border-line bg-panel">
        <div className="flex flex-wrap items-end gap-2 border-b border-line px-3 py-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <label htmlFor="investigation-search" className="sr-only">
              Search investigations
            </label>
            <input
              id="investigation-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search title and description…"
              className={`${inputClassName} pl-7`}
            />
          </div>

          <div className="flex min-w-[140px] flex-col gap-1">
            <label htmlFor="investigation-status" className="label-caps">
              Status
            </label>
            <select
              id="investigation-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as InvestigationStatus | "");
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="">All statuses</option>
              {STATUS_ORDER.map((value) => (
                <option key={value} value={value}>
                  {STATUS_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex min-w-[140px] flex-col gap-1">
            <label htmlFor="investigation-priority" className="label-caps">
              Priority
            </label>
            <select
              id="investigation-priority"
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value as InvestigationPriority | "");
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="">All priorities</option>
              {PRIORITY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex min-w-[150px] flex-col gap-1">
            <label htmlFor="investigation-sort" className="label-caps">
              Sort
            </label>
            <select
              id="investigation-sort"
              value={sortKey}
              onChange={(event) => {
                setSortKey(event.target.value as SortKey);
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

          <label className="flex h-8 cursor-pointer items-center gap-1.5 border border-line bg-inset px-2 text-2xs text-muted select-none">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(event) => {
                setIncludeArchived(event.target.checked);
                setPage(1);
              }}
              className="size-3 accent-[var(--color-accent)]"
            />
            Archived
          </label>

          <Button
            size="sm"
            variant="secondary"
            onClick={reload}
            disabled={refreshing}
            aria-label="Reload investigations"
            title="Reload"
          >
            {refreshing ? <Spinner /> : <RefreshCw className="size-3" />}
          </Button>
        </div>

        <Panel
          title="Registry"
          hint={
            data
              ? `${total} ${total === 1 ? "investigation" : "investigations"}${hasFilters ? " matching filters" : ""}`
              : "loading registry"
          }
          actions={
            hasFilters ? (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <SlidersHorizontal className="size-3" aria-hidden="true" />
                Clear filters
              </Button>
            ) : null
          }
          bodyClassName="p-0"
        >
          {error ? (
            <div className="p-3">
              <Alert
                tone="error"
                title="Investigations could not be loaded"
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
            <InvestigationTableSkeleton />
          ) : !data || data.items.length === 0 ? (
            <div className="p-3">
              {hasFilters ? (
                <EmptyState
                  icon={Search}
                  title="No investigations match these filters"
                  description="Adjust the search term, status or priority filter. Archived cases are only listed when the archived filter is enabled."
                  action={
                    <Button size="sm" variant="secondary" onClick={resetFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={FolderKanban}
                  title="No investigations yet"
                  description="Create the first case workspace to start recording investigation metadata. Everything is stored locally in the BLACKSITE SQLite database."
                  action={
                    <Button size="sm" variant="primary" onClick={() => setDialogOpen(true)}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      New investigation
                    </Button>
                  }
                />
              )}
            </div>
          ) : (
            <InvestigationTable items={data.items} />
          )}
        </Panel>

        <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
          <span className="font-mono text-2xs text-faint">
            {total === 0
              ? "No records"
              : `Showing ${(data?.page ?? 1) * PAGE_SIZE - PAGE_SIZE + 1}–${Math.min((data?.page ?? 1) * PAGE_SIZE, total)} of ${total}`}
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

      <CreateInvestigationDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={handleCreated}
      />
    </div>
  );
}
