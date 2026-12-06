import { useState } from "react";
import { GitBranch, Play } from "lucide-react";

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
import { correlationApi, type CorrelationCluster } from "../../lib/api/correlation";

export function CorrelationPage() {
  const [investigationId, setInvestigationId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof correlationApi.run>> | null>(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await correlationApi.run(investigationId.trim() || undefined);
      setResult(data);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Correlation failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Analysis / Correlation"
        title="Correlation Engine"
        description="Explainable links between events, logs, network observations and evidence."
        actions={
          <Button size="sm" onClick={() => void run()} disabled={loading}>
            {loading ? <Spinner /> : <Play className="size-3" aria-hidden="true" />}
            Run correlation
          </Button>
        }
      />

      <Panel title="Scope">
        <Field label="Investigation ID" htmlFor="correlation-investigation">
          <input
            id="correlation-investigation"
            className="h-7 w-full border border-edge bg-inset px-2 text-2xs text-ink"
            value={investigationId}
            onChange={(event) => setInvestigationId(event.target.value)}
            placeholder="leave blank for all investigations"
          />
        </Field>
      </Panel>

      {error && (
        <Alert tone="error" title="Correlation failed">
          {error}
        </Alert>
      )}

      {result && (
        <Alert tone="info" title="Correlation complete">
          {result.total_nodes} records analysed, {result.total_links} links and{" "}
          {result.clusters.length} clusters found.
        </Alert>
      )}

      {!result ? (
        <EmptyState
          icon={GitBranch}
          title="No correlation run yet"
          description="Run correlation to discover explainable relationships between records."
        />
      ) : result.clusters.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No correlated clusters"
          description="No multi-record relationships were found for the selected scope."
        />
      ) : (
        <div className="space-y-3">
          {result.clusters.map((cluster) => (
            <ClusterCard key={cluster.id} cluster={cluster} />
          ))}
        </div>
      )}
    </div>
  );
}

function ClusterCard({ cluster }: { cluster: CorrelationCluster }) {
  return (
    <Panel title={cluster.summary}>
      <div className="mb-2 flex flex-wrap gap-1">
        {cluster.nodes.map((node) => (
          <Badge key={`${node.kind}-${node.id}`} tone="neutral">
            {node.kind}: {node.label}
          </Badge>
        ))}
      </div>
      <ul className="space-y-1">
        {cluster.links.map((link, index) => (
          <li key={index} className="text-2xs text-muted">
            <span className="font-mono text-ink">
              {link.source_kind}:{link.source_id.slice(0, 8)}
            </span>{" "}
            ↔{" "}
            <span className="font-mono text-ink">
              {link.target_kind}:{link.target_id.slice(0, 8)}
            </span>{" "}
            — {link.reason}{" "}
            <span className="text-faint">(score {link.score.toFixed(2)})</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 space-y-1 border-t border-line pt-2 text-2xs text-faint">
        {cluster.nodes.map((node) => (
          <div key={`${node.kind}-${node.id}`}>
            {node.kind} {node.id.slice(0, 8)}{" "}
            {node.occurred_at ? formatUtcTimestamp(node.occurred_at) : ""}
          </div>
        ))}
      </div>
    </Panel>
  );
}
