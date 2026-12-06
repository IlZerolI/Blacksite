import type { DatabaseInfo } from "../../../lib/api/types";
import { formatBytes, formatLatency, formatPath } from "../../../lib/format";
import { Badge } from "../../../components/ui/Badge";
import { Panel } from "../../../components/ui/Panel";
import { DetailRows, type DetailRow } from "../../../components/ui/DetailRows";

export function DatabasePanel({ database }: { database: DatabaseInfo | null }) {
  const rows: DetailRow[] = database
    ? [
        {
          label: "State",
          value: database.connected ? "CONNECTED" : "UNAVAILABLE",
        },
        { label: "Engine", value: database.engine, mono: true },
        { label: "Schema", value: database.schema_version ?? "not initialised", mono: true },
        { label: "Tables", value: database.tables.join(", ") || "none", mono: true },
        { label: "File size", value: formatBytes(database.size_bytes), mono: true },
        { label: "Query latency", value: formatLatency(database.latency_ms), mono: true },
        {
          label: "Location",
          value: formatPath(database.location.replace(/\\/g, "/"), 44),
          mono: true,
          title: database.location,
        },
      ]
    : [];

  return (
    <Panel
      title="Database"
      actions={
        <Badge tone={database?.connected ? "ok" : database ? "danger" : "neutral"}>
          {database?.connected ? "SQLite · active" : database ? "Offline" : "Unknown"}
        </Badge>
      }
      bodyClassName="px-3 py-2"
    >
      {database ? (
        <DetailRows rows={rows} />
      ) : (
        <p className="py-4 text-center text-2xs text-faint">
          Database diagnostics unavailable until the backend responds.
        </p>
      )}
    </Panel>
  );
}
