import { useState } from "react";
import { Download, FileText } from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Field } from "../../components/ui/Field";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { ApiError } from "../../lib/api/client";
import { reportsApi, type ReportResponse } from "../../lib/api/reports";

export function ReportsPage() {
  const [investigationId, setInvestigationId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ReportResponse | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await reportsApi.generate(investigationId.trim() || undefined);
      setReport(data);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Report generation failed.");
    } finally {
      setLoading(false);
    }
  };

  const download = () => {
    if (!report) return;
    const blob = new Blob([report.markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${report.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Output / Reports"
        title="Reports"
        description="Generate investigation reports from stored data."
        actions={
          <Button size="sm" onClick={() => void generate()} disabled={loading}>
            {loading ? <Spinner /> : <FileText className="size-3" aria-hidden="true" />}
            Generate
          </Button>
        }
      />

      <Panel title="Scope">
        <Field label="Investigation ID" htmlFor="report-investigation">
          <input
            id="report-investigation"
            className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
            value={investigationId}
            onChange={(event) => setInvestigationId(event.target.value)}
            placeholder="leave blank for workspace report"
          />
        </Field>
      </Panel>

      {error && (
        <Alert tone="error" title="Report generation failed">
          {error}
        </Alert>
      )}

      {report ? (
        <Panel title={report.title} hint={Object.entries(report.counts).map(([k, v]) => `${k}: ${v}`).join(", ")}>
          <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap border border-line bg-void/50 p-3 font-mono text-2xs text-muted">
            {report.markdown}
          </pre>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="secondary" onClick={download}>
              <Download className="size-3" aria-hidden="true" />
              Download Markdown
            </Button>
          </div>
        </Panel>
      ) : (
        <EmptyState icon={FileText} title="No report generated" description="Generate a report to review aggregated investigation data." />
      )}
    </div>
  );
}
