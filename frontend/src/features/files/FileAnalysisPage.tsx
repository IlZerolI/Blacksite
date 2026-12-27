import { useMemo, useState } from "react";
import { FileSearch } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";

interface FileAnalysis {
  id: string;
  file: File;
  sha256: string | null;
  preview: string | null;
  error: string | null;
}

async function sha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileAnalysisPage() {
  const [analyses, setAnalyses] = useState<FileAnalysis[]>([]);
  const [loading, setLoading] = useState(false);

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setLoading(true);
    const next: FileAnalysis[] = [];
    for (const file of files) {
      const analysis: FileAnalysis = {
        id: `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}`,
        file,
        sha256: null,
        preview: null,
        error: null,
      };
      try {
        analysis.sha256 = await sha256(file);
        const isText =
          file.type.startsWith("text/") ||
          file.type === "application/json" ||
          /\.(txt|log|csv|json|jsonl|md|xml|ya?ml)$/i.test(file.name);
        if (isText) {
          const text = await file.text();
          analysis.preview = text.slice(0, 2000);
        }
      } catch (error) {
        analysis.error = error instanceof Error ? error.message : "Unable to analyse file.";
      }
      next.push(analysis);
    }
    setAnalyses((current) => [...next, ...current]);
    setLoading(false);
  };

  const clear = () => setAnalyses([]);

  const totals = useMemo(() => analyses.reduce((sum, item) => sum + item.file.size, 0), [analyses]);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Analysis / Files"
        title="File Analysis"
        description="Inspect file metadata, integrity hashes and content previews."
        actions={
          <div className="flex gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-edge bg-elevated px-2 py-1 text-2xs text-ink hover:bg-line">
              <FileSearch className="size-3" aria-hidden="true" />
              Choose files
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  void handleFiles(files);
                }}
              />
            </label>
            <Button size="sm" variant="secondary" onClick={clear} disabled={analyses.length === 0}>
              Clear
            </Button>
          </div>
        }
      />

      {loading && (
        <div className="flex items-center gap-2 text-2xs text-muted">
          <Spinner />
          Analysing files...
        </div>
      )}

      {analyses.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No files selected"
          description="Choose one or more files to inspect metadata and hashes."
        />
      ) : (
        <>
          <Panel title="Summary" hint={`${analyses.length} files, ${formatBytes(totals)}`}>
            <p className="text-2xs text-muted">Files are analysed locally in the browser.</p>
          </Panel>
          {analyses.map((analysis) => (
            <Panel key={analysis.id} title={analysis.file.name}>
              <dl className="space-y-1 text-2xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-faint">Size</dt>
                  <dd className="font-mono text-ink">{formatBytes(analysis.file.size)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-faint">Type</dt>
                  <dd className="font-mono text-ink">{analysis.file.type || "unknown"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-faint">Last modified</dt>
                  <dd className="font-mono text-ink">{new Date(analysis.file.lastModified).toISOString()}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-faint">SHA-256</dt>
                  <dd className="break-all font-mono text-ink">{analysis.sha256 ?? "unavailable"}</dd>
                </div>
              </dl>
              {analysis.preview && (
                <pre className="mt-2 max-h-40 overflow-auto border border-line bg-void/50 p-2 font-mono text-2xs text-muted">
                  {analysis.preview}
                </pre>
              )}
              {analysis.error && <p className="mt-2 text-2xs text-danger">{analysis.error}</p>}
            </Panel>
          ))}
        </>
      )}
    </div>
  );
}
