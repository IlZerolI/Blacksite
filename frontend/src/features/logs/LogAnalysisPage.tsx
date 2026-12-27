import { useState } from "react";
import { Activity, Upload } from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Field } from "../../components/ui/Field";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { ApiError } from "../../lib/api/client";
import { formatUtcTimestamp } from "../../lib/format";
import { logsApi, type LogListParams, type LogRecord, type LogSeverity } from "../../lib/api/logs";
import { useLogList, useLogStats } from "./hooks";

const PAGE_SIZE = 25;

const SEVERITY_TONE: Record<LogSeverity, "neutral" | "info" | "ok" | "warn" | "danger"> = {
  trace: "neutral",
  debug: "neutral",
  info: "info",
  notice: "info",
  warning: "warn",
  error: "danger",
  critical: "danger",
  alert: "danger",
  emergency: "danger",
  unknown: "neutral",
};

export function LogAnalysisPage() {
  const [params, setParams] = useState<LogListParams>({ page: 1, page_size: PAGE_SIZE, sort: "timestamp", order: "desc" });
  const [selected, setSelected] = useState<LogRecord | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [convertBusy, setConvertBusy] = useState(false);
  const [convertMessage, setConvertMessage] = useState<string | null>(null);

  const { data, loading, error, reload } = useLogList(params);
  const { stats } = useLogStats(params.investigation_id);

  const updateParam = (key: keyof LogListParams, value: unknown) => {
    setParams((previous) => ({ ...previous, [key]: value, page: key === "page" ? (value as number) : 1 }));
  };

  const handleImport = async (file: File, investigationId: string) => {
    setImportBusy(true);
    setImportError(null);
    setImportResult(null);
    try {
      const result = await logsApi.import(investigationId, file);
      setImportResult(
        `Imported ${result.imported_records} of ${result.total_records} records from ${result.filename} (${result.detected_format}).`,
      );
      reload();
    } catch (caught) {
      setImportError(caught instanceof ApiError ? caught.message : "Import failed.");
    } finally {
      setImportBusy(false);
    }
  };

  const convert = async (record: LogRecord) => {
    setConvertBusy(true);
    setConvertMessage(null);
    try {
      await logsApi.convert(record.id, {
        title: record.message.slice(0, 200) || `Log record ${record.id.slice(0, 8)}`,
      });
      setConvertMessage("Converted to an investigation event.");
    } catch (caught) {
      setConvertMessage(caught instanceof ApiError ? caught.message : "Conversion failed.");
    } finally {
      setConvertBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Analysis / Logs"
        title="Log Analysis"
        description="Import, normalise and examine structured or unstructured log records."
        actions={
          <Button size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="size-3" aria-hidden="true" />
            Import log
          </Button>
        }
      />

      {importResult && (
        <Alert tone="info" title="Import complete">
          {importResult}
        </Alert>
      )}
      {importError && (
        <Alert tone="error" title="Import failed">
          {importError}
        </Alert>
      )}
      {convertMessage && (
        <Alert tone="info" title="Event conversion">
          {convertMessage}
        </Alert>
      )}

      <Panel title="Filters">
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Investigation ID" htmlFor="log-investigation">
            <input
              id="log-investigation"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.investigation_id ?? ""}
              onChange={(event) => updateParam("investigation_id", event.target.value || undefined)}
              placeholder="case id"
            />
          </Field>
          <Field label="Search" htmlFor="log-search">
            <input
              id="log-search"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.search ?? ""}
              onChange={(event) => updateParam("search", event.target.value)}
              placeholder="message or host"
            />
          </Field>
          <Field label="Severity" htmlFor="log-severity">
            <select
              id="log-severity"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.severity ?? ""}
              onChange={(event) => updateParam("severity", event.target.value)}
            >
              <option value="">All</option>
              {Object.keys(SEVERITY_TONE).map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Source" htmlFor="log-source">
            <input
              id="log-source"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.source ?? ""}
              onChange={(event) => updateParam("source", event.target.value)}
            />
          </Field>
          <Field label="Host" htmlFor="log-host">
            <input
              id="log-host"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.host ?? ""}
              onChange={(event) => updateParam("host", event.target.value)}
            />
          </Field>
          <Field label="Application" htmlFor="log-application">
            <input
              id="log-application"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.application ?? ""}
              onChange={(event) => updateParam("application", event.target.value)}
            />
          </Field>
          <Field label="Category" htmlFor="log-category">
            <input
              id="log-category"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.category ?? ""}
              onChange={(event) => updateParam("category", event.target.value)}
            />
          </Field>
          <Field label="Order" htmlFor="log-order">
            <select
              id="log-order"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.order ?? "desc"}
              onChange={(event) => updateParam("order", event.target.value)}
            >
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </select>
          </Field>
        </div>
      </Panel>

      {stats && (
        <Panel title="Analysis summary">
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <p className="label-caps">Records</p>
              <p className="font-mono text-lg text-ink">{stats.total}</p>
            </div>
            <div>
              <p className="label-caps">Imports</p>
              <p className="font-mono text-lg text-ink">{stats.imports}</p>
            </div>
            <div>
              <p className="label-caps">Failed records</p>
              <p className="font-mono text-lg text-danger">{stats.parse_warnings}</p>
            </div>
            <div>
              <p className="label-caps">Top severity</p>
              <p className="font-mono text-lg text-ink">
                {Object.entries(stats.by_severity).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—"}
              </p>
            </div>
          </div>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <p className="label-caps mb-1">Severity distribution</p>
              <ul className="space-y-1">
                {Object.entries(stats.by_severity).map(([sev, count]) => (
                  <li key={sev} className="flex items-center justify-between text-2xs">
                    <span className="text-muted">{sev}</span>
                    <span className="font-mono text-ink">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="label-caps mb-1">Top sources</p>
              <ul className="space-y-1">
                {stats.top_sources.map((item) => (
                  <li key={item.value} className="flex items-center justify-between text-2xs">
                    <span className="truncate text-muted">{item.value}</span>
                    <span className="font-mono text-ink">{item.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Records" hint={data ? `${data.total} total` : "loading"}>
          {loading && !data ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="h-8 animate-pulse bg-elevated/60" />
              ))}
            </div>
          ) : error ? (
            <Alert tone="error" title="Logs could not be loaded" action={<Button size="sm" variant="secondary" onClick={reload}>Retry</Button>}>
              {error}
            </Alert>
          ) : !data || data.items.length === 0 ? (
            <EmptyState icon={Activity} title="No log records" description="Import a log file to begin analysis." />
          ) : (
            <>
              <div className="overflow-auto">
                <table className="w-full text-left text-2xs">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="px-2 py-1.5 label-caps">Time</th>
                      <th className="px-2 py-1.5 label-caps">Severity</th>
                      <th className="px-2 py-1.5 label-caps">Source</th>
                      <th className="px-2 py-1.5 label-caps">Host</th>
                      <th className="px-2 py-1.5 label-caps">Message</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {data.items.map((record) => (
                      <tr
                        key={record.id}
                        className={`cursor-pointer hover:bg-elevated/40 ${selected?.id === record.id ? "bg-elevated/60" : ""}`}
                        onClick={() => setSelected(record)}
                      >
                        <td className="px-2 py-1.5 font-mono text-faint">
                          {record.timestamp ? formatUtcTimestamp(record.timestamp) : "—"}
                        </td>
                        <td className="px-2 py-1.5">
                          <Badge tone={SEVERITY_TONE[record.severity]}>{record.severity}</Badge>
                        </td>
                        <td className="px-2 py-1.5 text-muted">{record.source || "—"}</td>
                        <td className="px-2 py-1.5 text-muted">{record.host || "—"}</td>
                        <td className="max-w-[420px] truncate px-2 py-1.5 text-ink">{record.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
                <span className="text-2xs text-faint">
                  Page {data.page} of {data.total_pages || 1}
                </span>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={data.page <= 1}
                    onClick={() => updateParam("page", data.page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={data.page >= (data.total_pages || 1)}
                    onClick={() => updateParam("page", data.page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </Panel>

        <Panel title="Record detail">
          {selected ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge tone={SEVERITY_TONE[selected.severity]}>{selected.severity}</Badge>
                <Badge tone="neutral">{selected.category}</Badge>
                {selected.converted_event_id && <Badge tone="ok">Converted</Badge>}
              </div>
              <div className="space-y-1 text-2xs">
                <p>
                  <span className="label-caps">Time: </span>
                  {selected.timestamp ? formatUtcTimestamp(selected.timestamp) : "No timestamp"}
                </p>
                <p>
                  <span className="label-caps">Source: </span>
                  {selected.source || "—"}
                </p>
                <p>
                  <span className="label-caps">Host: </span>
                  {selected.host || "—"}
                </p>
                <p>
                  <span className="label-caps">Application: </span>
                  {selected.application || "—"}
                </p>
              </div>
              <div>
                <p className="label-caps mb-1">Message</p>
                <p className="whitespace-pre-wrap text-xs text-muted">{selected.message}</p>
              </div>
              <div>
                <p className="label-caps mb-1">Raw record</p>
                <pre className="max-h-48 overflow-auto border border-line bg-void/50 p-2 font-mono text-2xs text-muted">
                  {selected.original_record}
                </pre>
              </div>
              {Object.keys(selected.parsed_fields).length > 0 && (
                <div>
                  <p className="label-caps mb-1">Parsed fields</p>
                  <pre className="max-h-48 overflow-auto border border-line bg-void/50 p-2 font-mono text-2xs text-muted">
                    {JSON.stringify(selected.parsed_fields, null, 2)}
                  </pre>
                </div>
              )}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void convert(selected)}
                  disabled={convertBusy || Boolean(selected.converted_event_id)}
                >
                  {convertBusy ? <Spinner /> : null}
                  Convert to event
                </Button>
              </div>
              <p className="text-3xs text-faint">
                Conversion creates a reviewed investigation event and records the
                log record as its source.
              </p>
            </div>
          ) : (
            <p className="text-xs text-faint">Select a record to inspect it.</p>
          )}
        </Panel>
      </div>

      {importOpen && (
        <ImportLogDialog
          busy={importBusy}
          onClose={() => setImportOpen(false)}
          onSubmit={handleImport}
        />
      )}
    </div>
  );
}

function ImportLogDialog({
  busy,
  onClose,
  onSubmit,
}: {
  busy: boolean;
  onClose: () => void;
  onSubmit: (file: File, investigationId: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [investigationId, setInvestigationId] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md border border-line bg-panel p-4 shadow-xl">
        <h2 className="text-sm font-semibold text-ink">Import log file</h2>
        <p className="mt-1 text-2xs text-muted">
          Files are parsed locally; contents are never executed.
        </p>
        <div className="mt-3 space-y-3">
          <Field label="Investigation ID" htmlFor="log-import-investigation">
            <input
              id="log-import-investigation"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={investigationId}
              onChange={(event) => setInvestigationId(event.target.value)}
              placeholder="case id"
            />
          </Field>
          <Field label="Log file" htmlFor="log-import-file">
            <input
              id="log-import-file"
              type="file"
              className="block w-full text-2xs text-muted"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() => file && onSubmit(file, investigationId)}
            disabled={busy || !file || !investigationId.trim()}
          >
            {busy ? <Spinner /> : <Upload className="size-3" aria-hidden="true" />}
            Import
          </Button>
        </div>
      </div>
    </div>
  );
}
