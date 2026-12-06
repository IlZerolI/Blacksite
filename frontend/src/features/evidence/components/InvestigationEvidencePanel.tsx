import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Archive } from "lucide-react";

import { Alert } from "../../../components/ui/Alert";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Panel } from "../../../components/ui/Panel";
import type { Investigation } from "../../../lib/api/investigations";
import { formatBytes } from "../../../lib/format";
import { useEvidenceList, useEvidenceStats } from "../hooks";
import { EVIDENCE_TYPE_META, INTEGRITY_META } from "../meta";

export function InvestigationEvidencePanel({
  investigation,
}: {
  investigation: Investigation;
}) {
  const { stats, error: statsError, reload: reloadStats } = useEvidenceStats(
    investigation.id,
  );
  const listParams = useMemo(
    () => ({
      investigation_id: investigation.id,
      sort: "imported_at" as const,
      order: "desc" as const,
      page: 1,
      page_size: 4,
    }),
    [investigation.id],
  );
  const { data, loading, error, reload } = useEvidenceList(listParams);

  const integrityProblem =
    (stats?.by_integrity.modified ?? 0) + (stats?.by_integrity.missing ?? 0);

  return (
    <Panel
      title="Evidence"
      hint={
        stats
          ? `${stats.total} ${stats.total === 1 ? "file" : "files"} · ${formatBytes(
              stats.total_bytes,
            )}`
          : "registry"
      }
      actions={
        <Link
          to={`/evidence?investigation_id=${encodeURIComponent(investigation.id)}`}
          className="inline-flex h-7 items-center border border-edge bg-elevated px-2 text-2xs text-ink hover:bg-[#171c22]"
        >
          Open evidence registry
        </Link>
      }
    >
      {error || statsError ? (
        <Alert
          tone="error"
          title="Evidence could not be loaded"
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                reload();
                reloadStats();
              }}
            >
              Retry
            </Button>
          }
        >
          {error ?? statsError}
        </Alert>
      ) : loading && !data ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading case evidence">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-8 animate-pulse bg-elevated/60" />
          ))}
        </div>
      ) : !data || data.total === 0 ? (
        <EmptyState
          icon={Archive}
          title="No evidence registered"
          description="Import files through the evidence registry to document them with a SHA-256 hash, original filename and integrity status."
          action={
            <Link
              to={`/evidence?investigation_id=${encodeURIComponent(investigation.id)}`}
              className="border border-edge bg-elevated px-2 py-1 text-2xs text-ink hover:bg-[#171c22]"
            >
              Import evidence
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4 border-b border-line pb-2">
            <div>
              <p className="label-caps">Verified</p>
              <p className="font-mono text-sm text-ok">
                {stats?.by_integrity.verified ?? 0}
              </p>
            </div>
            <div>
              <p className="label-caps">Unverified</p>
              <p className="font-mono text-sm text-muted">
                {stats?.by_integrity.unverified ?? 0}
              </p>
            </div>
            <div>
              <p className="label-caps">Problems</p>
              <p className="font-mono text-sm text-danger">{integrityProblem}</p>
            </div>
            <div>
              <p className="label-caps">Last 7 days</p>
              <p className="font-mono text-sm text-muted">
                {stats?.recent_7_days ?? 0}
              </p>
            </div>
          </div>

          <ul className="divide-y divide-line/60">
            {data.items.map((record) => (
              <li key={record.id}>
                <Link
                  to={`/evidence/${record.id}`}
                  className="flex items-center gap-3 py-2 transition-colors hover:bg-elevated/40"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-ink">{record.title}</span>
                    <span className="mt-0.5 block truncate font-mono text-3xs text-faint">
                      {record.original_filename} · {formatBytes(record.file_size)}
                    </span>
                  </span>
                  <Badge tone={EVIDENCE_TYPE_META[record.evidence_type].tone}>
                    {EVIDENCE_TYPE_META[record.evidence_type].label}
                  </Badge>
                  <Badge tone={INTEGRITY_META[record.integrity_status].tone}>
                    {INTEGRITY_META[record.integrity_status].label}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
