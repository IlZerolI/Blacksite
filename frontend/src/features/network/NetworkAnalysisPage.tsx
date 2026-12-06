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
import {
  networkApi,
  type NetworkListParams,
  type NetworkRecord,
} from "../../lib/api/network";
import { useNetworkList, useNetworkStats } from "./hooks";

const PAGE_SIZE = 50;

export function NetworkAnalysisPage() {
  const [params, setParams] = useState<NetworkListParams>({ page: 1, page_size: PAGE_SIZE });
  const [selected, setSelected] = useState<NetworkRecord | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [convertMessage, setConvertMessage] = useState<string | null>(null);

  const { data, loading, error, reload } = useNetworkList(params);
  const { stats } = useNetworkStats(params.dataset_id, params.investigation_id);

  const updateParam = (key: keyof NetworkListParams, value: unknown) => {
    setParams((previous) => ({ ...previous, [key]: value, page: key === "page" ? (value as number) : 1 }));
  };

  const handleImport = async (file: File, investigationId: string) => {
    setImportBusy(true);
    setImportError(null);
    setImportResult(null);
    try {
      const result = await networkApi.import(investigationId, file);
      setImportResult(
        `Imported ${result.packet_count} packets from ${result.filename} (link type ${result.link_type}).`,
      );
      updateParam("dataset_id", result.id);
      reload();
    } catch (caught) {
      setImportError(caught instanceof ApiError ? caught.message : "Import failed.");
    } finally {
      setImportBusy(false);
    }
  };

  const convert = async (record: NetworkRecord) => {
    setConvertMessage(null);
    try {
      await networkApi.convert(record.id);
      setConvertMessage("Converted to an investigation event.");
    } catch (caught) {
      setConvertMessage(caught instanceof ApiError ? caught.message : "Conversion failed.");
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Analysis / Network"
        title="Network Analysis"
        description="Passive analysis of authorised, previously captured network datasets."
        actions={
          <Button size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="size-3" aria-hidden="true" />
            Import capture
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
          <Field label="Investigation ID" htmlFor="investigation-id">
            <input
              id="investigation-id"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.investigation_id ?? ""}
              onChange={(event) => updateParam("investigation_id", event.target.value || undefined)}
            />
          </Field>
          <Field label="Dataset ID" htmlFor="dataset-id">
            <input
              id="dataset-id"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.dataset_id ?? ""}
              onChange={(event) => updateParam("dataset_id", event.target.value || undefined)}
            />
          </Field>
          <Field label="Protocol" htmlFor="protocol">
            <input
              id="protocol"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.protocol ?? ""}
              onChange={(event) => updateParam("protocol", event.target.value || undefined)}
            />
          </Field>
          <Field label="Source IP" htmlFor="src-ip">
            <input
              id="src-ip"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.src_ip ?? ""}
              onChange={(event) => updateParam("src_ip", event.target.value || undefined)}
            />
          </Field>
          <Field label="Destination IP" htmlFor="dst-ip">
            <input
              id="dst-ip"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.dst_ip ?? ""}
              onChange={(event) => updateParam("dst_ip", event.target.value || undefined)}
            />
          </Field>
          <Field label="Port" htmlFor="port">
            <input
              id="port"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.port ?? ""}
              onChange={(event) =>
                updateParam("port", event.target.value ? Number(event.target.value) : undefined)
              }
            />
          </Field>
          <Field label="Search" htmlFor="search">
            <input
              id="search"
              className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
              value={params.search ?? ""}
              onChange={(event) => updateParam("search", event.target.value)}
            />
          </Field>
        </div>
      </Panel>

      {stats && (
        <Panel title="Capture summary">
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <p className="label-caps">Packets</p>
              <p className="font-mono text-lg text-ink">{stats.total}</p>
            </div>
            <div>
              <p className="label-caps">Datasets</p>
              <p className="font-mono text-lg text-ink">{stats.datasets}</p>
            </div>
            <div>
              <p className="label-caps">Top protocol</p>
              <p className="font-mono text-lg text-ink">
                {Object.entries(stats.by_protocol).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—"}
              </p>
            </div>
            <div>
              <p className="label-caps">Top port</p>
              <p className="font-mono text-lg text-ink">{stats.top_ports[0]?.value ?? "—"}</p>
            </div>
          </div>
          <div className="mt-3 grid gap-4 md:grid-cols-3">
            <div>
              <p className="label-caps mb-1">Protocol distribution</p>
              <ul className="space-y-1">
                {Object.entries(stats.by_protocol).map(([proto, count]) => (
                  <li key={proto} className="flex items-center justify-between text-2xs">
                    <span className="text-muted">{proto}</span>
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
            <div>
              <p className="label-caps mb-1">Top ports</p>
              <ul className="space-y-1">
                {stats.top_ports.map((item) => (
                  <li key={item.value} className="flex items-center justify-between text-2xs">
                    <span className="text-muted">{item.value}</span>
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
            <Alert tone="error" title="Records could not be loaded" action={<Button size="sm" variant="secondary" onClick={reload}>Retry</Button>}>
              {error}
            </Alert>
          ) : !data || data.items.length === 0 ? (
            <EmptyState icon={Activity} title="No network records" description="Import a PCAP or PCAPNG capture to begin passive analysis." />
          ) : (
            <>
              <div className="overflow-auto">
                <table className="w-full text-left text-2xs">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="px-2 py-1.5 label-caps">Time</th>
                      <th className="px-2 py-1.5 label-caps">Protocol</th>
                      <th className="px-2 py-1.5 label-caps">Source</th>
                      <th className="px-2 py-1.5 label-caps">Destination</th>
                      <th className="px-2 py-1.5 label-caps">Info</th>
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
                        <td className="px-2 py-1.5 text-muted">{record.protocol}</td>
                        <td className="px-2 py-1.5 text-muted">
                          {record.src_ip}
                          {record.src_port ? `:${record.src_port}` : ""}
                        </td>
                        <td className="px-2 py-1.5 text-muted">
                          {record.dst_ip}
                          {record.dst_port ? `:${record.dst_port}` : ""}
                        </td>
                        <td className="max-w-[360px] truncate px-2 py-1.5 text-ink">{record.info}</td>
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
                <Badge tone="neutral">{selected.protocol}</Badge>
                {selected.dns_query && <Badge tone="info">DNS</Badge>}
                {selected.tls_sni && <Badge tone="ok">TLS</Badge>}
                {selected.http_method && <Badge tone="warn">HTTP</Badge>}
              </div>
              <div className="space-y-1 text-2xs">
                <p>
                  <span className="label-caps">Time: </span>
                  {selected.timestamp ? formatUtcTimestamp(selected.timestamp) : "No timestamp"}
                </p>
                <p>
                  <span className="label-caps">Source: </span>
                  {selected.src_ip}
                  {selected.src_port ? `:${selected.src_port}` : ""}
                </p>
                <p>
                  <span className="label-caps">Destination: </span>
                  {selected.dst_ip}
                  {selected.dst_port ? `:${selected.dst_port}` : ""}
                </p>
                <p>
                  <span className="label-caps">Length: </span>
                  {selected.length} bytes
                </p>
              </div>
              {selected.dns_query && (
                <div>
                  <p className="label-caps mb-1">DNS query</p>
                  <p className="text-xs text-muted">{selected.dns_query}</p>
                </div>
              )}
              {selected.http_host && (
                <div>
                  <p className="label-caps mb-1">HTTP</p>
                  <p className="text-xs text-muted">
                    {selected.http_method} {selected.http_host}
                    {selected.http_path}
                  </p>
                </div>
              )}
              {selected.tls_sni && (
                <div>
                  <p className="label-caps mb-1">TLS SNI</p>
                  <p className="text-xs text-muted">{selected.tls_sni}</p>
                </div>
              )}
              <div>
                <p className="label-caps mb-1">Info</p>
                <p className="whitespace-pre-wrap text-xs text-muted">{selected.info}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void convert(selected)}>
                Convert to event
              </Button>
            </div>
          ) : (
            <p className="text-xs text-faint">Select a record to inspect it.</p>
          )}
        </Panel>
      </div>

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-line bg-panel p-4 shadow-xl">
            <h2 className="text-sm font-semibold text-ink">Import capture</h2>
            <p className="mt-1 text-2xs text-muted">
              PCAP or PCAPNG files are parsed locally; payloads are not executed or
              transmitted.
            </p>
            <ImportForm
              busy={importBusy}
              onSubmit={handleImport}
              onClose={() => setImportOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function ImportForm({
  busy,
  onSubmit,
  onClose,
}: {
  busy: boolean;
  onSubmit: (file: File, investigationId: string) => void;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [investigationId, setInvestigationId] = useState("");

  return (
    <div className="mt-3 space-y-3">
      <Field label="Investigation ID" htmlFor="network-investigation-id">
        <input
          id="network-investigation-id"
          className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
          value={investigationId}
          onChange={(event) => setInvestigationId(event.target.value)}
        />
      </Field>
      <Field label="Capture file" htmlFor="network-file">
        <input
          id="network-file"
          type="file"
          className="block w-full text-2xs text-muted"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </Field>
      <div className="flex justify-end gap-2">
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
  );
}
