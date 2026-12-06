import { useState } from "react";

import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Settings2 } from "lucide-react";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { ApiError, request } from "../../lib/api/client";
import { APP_PHASE } from "../../lib/version";

interface SystemInfo {
  name?: string;
  version?: string;
  api_version?: string;
  environment?: string;
  database?: { schema_version?: string; location?: string };
}

export function SettingsPage() {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await request<SystemInfo>("/api/system/info");
      setInfo(data);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to load settings.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="System / Settings"
        title="Settings"
        description="Workspace configuration, backups and versioning."
        actions={
          <Button size="sm" onClick={() => void load()} disabled={loading}>
            {loading ? <Spinner /> : null}
            Refresh
          </Button>
        }
      />

      {error && (
        <Alert tone="error" title="Settings could not be loaded">
          {error}
        </Alert>
      )}

      {info ? (
        <Panel title="Workspace">
          <dl className="space-y-2 text-2xs">
            <div className="flex justify-between gap-4">
              <dt className="text-faint">Application</dt>
              <dd className="font-mono text-ink">{info.name ?? "BLACKSITE"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-faint">Version</dt>
              <dd className="font-mono text-ink">{info.version ?? "unknown"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-faint">API version</dt>
              <dd className="font-mono text-ink">{info.api_version ?? "unknown"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-faint">Milestone</dt>
              <dd className="font-mono text-ink">{APP_PHASE}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-faint">Environment</dt>
              <dd className="font-mono text-ink">{info.environment ?? "unknown"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-faint">Database location</dt>
              <dd className="font-mono text-ink">{info.database?.location ?? "unknown"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-faint">Schema version</dt>
              <dd className="font-mono text-ink">{info.database?.schema_version ?? "unknown"}</dd>
            </div>
          </dl>
        </Panel>
      ) : (
        <EmptyState icon={Settings2} title="No settings loaded" description="Refresh to inspect the workspace configuration." />
      )}
    </div>
  );
}
