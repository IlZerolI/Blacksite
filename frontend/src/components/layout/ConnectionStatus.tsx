import { formatLatency, formatUtcTimestamp } from "../../lib/format";
import { backendOrigin, useBackendStatus, type ConnectionState } from "../../providers/BackendStatusProvider";
import { cn } from "../../lib/cn";
import { StatusDot, type StatusTone } from "../ui/StatusDot";

const PRESENTATION: Record<
  ConnectionState,
  { label: string; tone: StatusTone; text: string }
> = {
  connecting: { label: "LINKING", tone: "info", text: "text-info" },
  online: { label: "CONNECTED", tone: "ok", text: "text-ok" },
  degraded: { label: "DEGRADED", tone: "warn", text: "text-warn" },
  offline: { label: "OFFLINE", tone: "danger", text: "text-danger" },
};

export function ConnectionStatus() {
  const { state, latencyMs, lastCheckedAt } = useBackendStatus();
  const presentation = PRESENTATION[state];

  const tooltip = [
    `Backend: ${backendOrigin()}`,
    `Last check: ${formatUtcTimestamp(lastCheckedAt?.toISOString() ?? null)}`,
  ].join("\n");

  return (
    <div
      className="flex items-center gap-2 border border-line bg-elevated px-2 py-1"
      title={tooltip}
      data-testid="connection-status"
    >
      <StatusDot tone={presentation.tone} pulse={state === "connecting"} />
      <span
        className={cn(
          "font-mono text-3xs font-semibold tracking-[0.12em]",
          presentation.text,
        )}
      >
        {presentation.label}
      </span>
      {state === "online" && latencyMs !== null && (
        <span className="font-mono text-3xs text-faint">{formatLatency(latencyMs)}</span>
      )}
      {state === "offline" && (
        <span className="font-mono text-3xs text-danger/70">API</span>
      )}
    </div>
  );
}
