import {
  Database,
  FolderKanban,
  HardDrive,
  RefreshCw,
  Server,
} from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { formatDuration, formatLatency, formatUtcTimestamp } from "../../lib/format";
import { shellLabel } from "../../lib/runtime";
import { backendOrigin, useBackendStatus } from "../../providers/BackendStatusProvider";
import { DatabasePanel } from "./components/DatabasePanel";
import { ModuleReadinessPanel } from "./components/ModuleReadinessPanel";
import { StatusTile } from "./components/StatusTile";
import { SystemPanel } from "./components/SystemPanel";

export function OverviewPage() {
  const {
    state,
    health,
    database,
    system,
    error,
    latencyMs,
    lastCheckedAt,
    refreshing,
    refresh,
  } = useBackendStatus();

  const db = database?.database ?? null;
  const dbConnected = db?.connected ?? false;

  const apiTone = state === "online" ? "ok" : state === "connecting" ? "info" : "danger";
  const apiValue = health
    ? "ONLINE"
    : state === "offline"
      ? "OFFLINE"
      : "LINKING";

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Workspace"
        title="Overview"
        description="Operational status of the local investigation workstation: backend link, SQLite persistence and module readiness."
        actions={
          <>
            <span className="hidden font-mono text-3xs text-faint sm:inline">
              CHECKED {formatUtcTimestamp(lastCheckedAt?.toISOString() ?? null)}
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void refresh()}
              disabled={refreshing}
              aria-label="Refresh status"
            >
              {refreshing ? <Spinner /> : <RefreshCw className="size-3" />}
              Refresh
            </Button>
          </>
        }
      />

      {state === "offline" && (
        <Alert
          tone="error"
          title="Backend link unavailable"
          action={
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              Retry
            </Button>
          }
        >
          {error ?? "No response from the local backend."} Start it with{" "}
          <span className="font-mono text-ink">npm run dev:backend</span> and confirm the API
          is bound to <span className="font-mono text-ink">{backendOrigin()}</span>.
        </Alert>
      )}

      {state === "degraded" && (
        <Alert tone="warning" title="Database unavailable">
          {error ?? "SQLite reported a failure."} Investigative operations are disabled until
          persistence is restored.
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatusTile
          label="Backend API"
          icon={Server}
          value={apiValue}
          tone={apiTone}
          pulse={state === "connecting"}
          detail={
            health
              ? `v${health.version} · ${health.environment} · up ${formatDuration(health.uptime_seconds)}`
              : `target ${backendOrigin()}`
          }
        />
        <StatusTile
          label="Persistence"
          icon={Database}
          value={dbConnected ? "SQLITE OK" : db ? "FAILED" : "UNKNOWN"}
          tone={dbConnected ? "ok" : db ? "danger" : "idle"}
          detail={
            db
              ? `schema ${db.schema_version ?? "—"} · ${db.tables.length} tables · ${formatLatency(latencyMs ?? db.latency_ms)}`
              : "database diagnostics pending"
          }
        />
        <StatusTile
          label="Shell"
          icon={HardDrive}
          value={shellLabel().toUpperCase()}
          tone="info"
          detail={
            system
              ? `${system.runtime.platform} · host ${system.configuration.host}`
              : "runtime information pending"
          }
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SystemPanel system={system} />
        <DatabasePanel database={db} />
      </div>

      <ModuleReadinessPanel />

      <Panel
        title="Investigations"
        actions={<Badge tone="neutral">Phase 2</Badge>}
      >
        <EmptyState
          icon={FolderKanban}
          title="No investigations in this workspace"
          description="This workspace currently stores only schema metadata. Case creation, priority tracking, archiving and search are introduced in Phase 2, so no placeholder case data is displayed here."
          action={
            <Button size="sm" variant="primary" disabled title="Available in Phase 2">
              New investigation · Phase 2
            </Button>
          }
        />
      </Panel>

      <p className="pb-2 font-mono text-3xs leading-relaxed text-faint/70">
        All figures above are read live from the local backend ({backendOrigin()}). BLACKSITE
        does not transmit workspace data over the network.
      </p>
    </div>
  );
}
