import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Archive, Plus, RefreshCw, Search, SlidersHorizontal } from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { inputClassName, selectClassName } from "../../components/ui/Field";
import type {
  EvidenceRecord,
  EvidenceType,
  IntegrityStatus,
} from "../../lib/api/evidence";
import { formatBytes, formatUtcTimestamp } from "../../lib/format";
import { useInvestigationOptions } from "../events/hooks";
import { ImportEvidenceDialog } from "./components/ImportEvidenceDialog";
import { useEvidenceList, useEvidenceStats } from "./hooks";
import {
  EVIDENCE_TYPE_META,
  EVIDENCE_TYPE_ORDER,
  INTEGRITY_META,
  INTEGRITY_ORDER,
  PAGE_SIZE,
} from "./meta";

export function EvidenceTable({ items }: { items: EvidenceRecord[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] text-left">
        <thead>
          <tr className="border-b border-line">
            <th className="label-caps px-3 py-2 font-semibold">Evidence</th>
            <th className="label-caps px-3 py-2 font-semibold">Investigation</th>
            <th className="label-caps hidden px-3 py-2 font-semibold md:table-cell">Type</th>
            <th className="label-caps px-3 py-2 font-semibold">Size</th>
            <th className="label-caps px-3 py-2 font-semibold">Integrity</th>
            <th className="label-caps hidden px-3 py-2 font-semibold lg:table-cell">Imported</th>
            <th className="label-caps hidden px-3 py-2 font-semibold xl:table-cell">Tags</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {items.map((record) => (
            <tr key={record.id} className="group hover:bg-elevated/40">
              <td className="max-w-[340px] px-3 py-2">
                <Link
                  to={`/evidence/${record.id}`}
                  className="block truncate text-[13px] font-medium text-ink group-hover:text-accent-strong"
                  title={record.title}
                >
                  {record.title}
                </Link>
                <p className="mt-0.5 truncate font-mono text-3xs text-faint" title={record.original_filename}>
                  {record.original_filename} · {record.detected_type}
                </p>
              </td>
              <td className="max-w-[200px] px-3 py-2">
                <Link
                  to={`/investigations/${record.investigation_id}`}
                  className="block truncate text-2xs text-muted hover:text-accent-strong"
                  title={record.investigation.title}
                >
                  {record.investigation.title}
                </Link>
              </td>
              <td className="hidden px-3 py-2 md:table-cell">
                <Badge tone={EVIDENCE_TYPE_META[record.evidence_type].tone}>
                  {EVIDENCE_TYPE_META[record.evidence_type].label}
                </Badge>
              </td>
              <td className="px-3 py-2 font-mono text-2xs whitespace-nowrap text-muted">
                {formatBytes(record.file_size)}
              </td>
              <td className="px-3 py-2">
                <Badge tone={INTEGRITY_META[record.integrity_status].tone}>
                  {INTEGRITY_META[record.integrity_status].label}
                </Badge>
              </td>
              <td className="hidden px-3 py-2 font-mono text-2xs whitespace-nowrap text-muted lg:table-cell">
                {formatUtcTimestamp(record.imported_at)}
              </td>
              <td className="hidden max-w-[180px] px-3 py-2 xl:table-cell">
                {record.tags.length === 0 ? (
                  <span className="text-3xs text-faint">—</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-1">
                    {record.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="border border-line bg-inset px-1 py-[1px] font-mono text-3xs text-muted"
                      >
                        {tag}
                      </span>
                    ))}
                    {record.tags.length > 2 && (
                      <span className="font-mono text-3xs text-faint">
                        +{record.tags.length - 2}
                      </span>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EvidencePage() {
  const [searchParams] = useSearchParams();
  const [investigationId, setInvestigationId] = useState(
    searchParams.get("investigation_id") ?? "",
  );
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [evidenceType, setEvidenceType] = useState<EvidenceType | "">("");
  const [integrity, setIntegrity] = useState<IntegrityStatus | "">("");
  const [tagInput, setTagInput] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState<EvidenceRecord | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTagFilter(tagInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [tagInput]);

  const tags = useMemo(
    () => tagFilter.split(",").map((tag) => tag.trim()).filter(Boolean),
    [tagFilter],
  );

  const params = useMemo(
    () => ({
      investigation_id: investigationId || undefined,
      search,
      evidence_type: evidenceType,
      integrity,
      tags,
      sort: "imported_at" as const,
      order: "desc" as const,
      page,
      page_size: PAGE_SIZE,
    }),
    [investigationId, search, evidenceType, integrity, tags, page],
  );

  const { data, loading, error, reload, refreshing } = useEvidenceList(params);
  const { stats, reload: reloadStats } = useEvidenceStats(investigationId || undefined);
  const { options: investigations, loading: investigationsLoading, error: investigationsError } =
    useInvestigationOptions();

  const hasFilters = Boolean(search || investigationId || evidenceType || integrity || tagFilter);
  const total = data?.total ?? 0;
  const totalPages = data?.total_pages ?? 0;

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setInvestigationId("");
    setEvidenceType("");
    setIntegrity("");
    setTagInput("");
    setTagFilter("");
    setPage(1);
  };

  const handleImported = (record: EvidenceRecord) => {
    setNotice(record);
    setPage(1);
    reload();
    reloadStats();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Analysis"
        title="Evidence"
        description="Register, inspect and reverify investigation materials. Files are hashed at import, stored under generated names and never executed; previews are limited to plain text and images."
        actions={
          <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            Import evidence
          </Button>
        }
      />

      {notice && (
        <Alert
          tone="info"
          title="Evidence imported"
          action={
            <>
              <Link
                to={`/evidence/${notice.id}`}
                className="inline-flex h-7 items-center gap-1.5 border border-edge bg-elevated px-2 text-2xs text-ink transition-colors hover:bg-[#171c22]"
              >
                Open evidence
              </Link>
              <Button size="sm" variant="ghost" onClick={() => setNotice(null)}>
                Dismiss
              </Button>
            </>
          }
        >
          <span className="text-ink">{notice.title}</span> was stored in{" "}
          {notice.investigation.title} ({formatBytes(notice.file_size)}).
        </Alert>
      )}

      <div className="border border-line bg-panel">
        <div className="flex flex-wrap items-end gap-2 border-b border-line px-3 py-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <label htmlFor="evidence-search" className="sr-only">
              Search evidence
            </label>
            <input
              id="evidence-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search title, filename, source or hash…"
              className={`${inputClassName} pl-7`}
            />
          </div>

          <div className="flex min-w-[180px] flex-col gap-1">
            <label htmlFor="evidence-investigation" className="label-caps">
              Investigation
            </label>
            <select
              id="evidence-investigation"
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

          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              reload();
              reloadStats();
            }}
            disabled={refreshing}
            aria-label="Reload evidence"
            title="Reload"
          >
            {refreshing ? <Spinner /> : <RefreshCw className="size-3" />}
          </Button>
        </div>

        <div className="grid gap-2 border-b border-line px-3 py-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="evidence-type" className="label-caps">
              Type
            </label>
            <select
              id="evidence-type"
              value={evidenceType}
              onChange={(event) => {
                setEvidenceType(event.target.value as EvidenceType | "");
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="">All types</option>
              {EVIDENCE_TYPE_ORDER.map((value) => (
                <option key={value} value={value}>
                  {EVIDENCE_TYPE_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="evidence-integrity" className="label-caps">
              Integrity
            </label>
            <select
              id="evidence-integrity"
              value={integrity}
              onChange={(event) => {
                setIntegrity(event.target.value as IntegrityStatus | "");
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="">All integrity states</option>
              {INTEGRITY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {INTEGRITY_META[value].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="evidence-tag" className="label-caps">
              Tag
            </label>
            <input
              id="evidence-tag"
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

        <div className="grid gap-2 border-b border-line px-3 py-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-0.5">
            <span className="label-caps">Registered</span>
            <span className="font-mono text-sm text-ink">{stats?.total ?? "—"}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="label-caps">Stored volume</span>
            <span className="font-mono text-sm text-ink">
              {stats ? formatBytes(stats.total_bytes) : "—"}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="label-caps">Hash verified</span>
            <span className="font-mono text-sm text-ok">
              {stats?.by_integrity.verified ?? 0}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="label-caps">Modified / missing</span>
            <span className="font-mono text-sm text-danger">
              {(stats?.by_integrity.modified ?? 0) + (stats?.by_integrity.missing ?? 0)}
            </span>
          </div>
        </div>

        <Panel
          title="Evidence registry"
          hint={
            data
              ? `${total} ${total === 1 ? "record" : "records"}${hasFilters ? " matching filters" : ""}`
              : "loading registry"
          }
          bodyClassName="p-0"
        >
          {error ? (
            <div className="p-3">
              <Alert
                tone="error"
                title="Evidence could not be loaded"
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
            <div className="space-y-2 p-3" aria-busy="true" aria-label="Loading evidence">
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="h-10 animate-pulse bg-elevated/60" />
              ))}
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="p-3">
              {hasFilters ? (
                <EmptyState
                  icon={Search}
                  title="No evidence matches these filters"
                  description="Adjust the search, investigation, type, integrity state or tags. Clearing the filters returns to every registered record."
                  action={
                    <Button size="sm" variant="secondary" onClick={resetFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={Archive}
                  title="No evidence registered"
                  description="Import a file to document it as evidence. BLACKSITE calculates a SHA-256 hash, stores the bytes under a generated name and keeps the original filename as metadata."
                  action={
                    <Button size="sm" variant="primary" onClick={() => setDialogOpen(true)}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      Import evidence
                    </Button>
                  }
                />
              )}
            </div>
          ) : (
            <EvidenceTable items={data.items} />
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

      <ImportEvidenceDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onImported={handleImported}
        investigations={investigations}
        investigationsLoading={investigationsLoading}
        investigationsError={investigationsError}
      />
    </div>
  );
}
