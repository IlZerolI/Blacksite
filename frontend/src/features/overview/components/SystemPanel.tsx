import { backendOrigin } from "../../../providers/BackendStatusProvider";
import type { SystemInfoResponse } from "../../../lib/api/types";
import { formatPath } from "../../../lib/format";
import { Badge } from "../../../components/ui/Badge";
import { Panel } from "../../../components/ui/Panel";
import { DetailRows, type DetailRow } from "../../../components/ui/DetailRows";

export function SystemPanel({ system }: { system: SystemInfoResponse | null }) {
  const rows: DetailRow[] = system
    ? [
        { label: "Application", value: `${system.name} ${system.version}` },
        { label: "API version", value: system.api_version, mono: true },
        { label: "Environment", value: system.environment, mono: true },
        { label: "Python", value: system.runtime.python_version, mono: true },
        { label: "Platform", value: system.runtime.platform, mono: true },
        { label: "Backend host mode", value: system.runtime.desktop_shell, mono: true },
        {
          label: "Data directory",
          value: formatPath(system.configuration.data_dir, 40),
          mono: true,
          title: system.configuration.data_dir,
        },
        {
          label: "Backend endpoint",
          value: `${system.configuration.host}:${system.configuration.port}`,
          mono: true,
        },
        { label: "API base URL", value: backendOrigin(), mono: true },
        { label: "Log level", value: system.configuration.log_level, mono: true },
      ]
    : [];

  return (
    <Panel
      title="System information"
      actions={<Badge tone="neutral">Runtime</Badge>}
      bodyClassName="px-3 py-2"
    >
      {system ? (
        <DetailRows rows={rows} />
      ) : (
        <p className="py-4 text-center text-2xs text-faint">
          Runtime information unavailable.
        </p>
      )}
    </Panel>
  );
}
