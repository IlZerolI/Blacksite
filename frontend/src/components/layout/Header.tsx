import { useLocation } from "react-router-dom";

import { useUtcClock } from "../../hooks/useUtcClock";
import { formatClock, formatUtcDate } from "../../lib/format";
import { findNavigationByPath } from "../../lib/navigation";
import { APP_VERSION } from "../../lib/version";
import { ConnectionStatus } from "./ConnectionStatus";

export function Header() {
  const location = useLocation();
  const now = useUtcClock();
  const current = findNavigationByPath(location.pathname);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-line bg-panel/70 px-4">
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="label-caps">Workspace</span>
        <span className="text-faint/60" aria-hidden="true">
          /
        </span>
        <span className="truncate font-medium text-ink">
          {current?.label ?? "Unknown section"}
        </span>
        {current && (
          <span className="ml-1 hidden shrink-0 border border-line px-1.5 py-[1px] font-mono text-3xs tracking-[0.08em] text-faint sm:inline">
            {current.phase === null ? "PLANNED" : `PHASE ${current.phase}`}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div
          className="hidden items-baseline gap-2 md:flex"
          title="Coordinated Universal Time"
        >
          <span className="font-mono text-2xs text-muted">{formatUtcDate(now)}</span>
          <span className="font-mono text-[13px] tabular-nums text-ink">
            {formatClock(now)}
          </span>
          <span className="font-mono text-3xs text-faint">UTC</span>
        </div>
        <span className="hidden border border-line px-1.5 py-[1px] font-mono text-3xs text-faint lg:inline">
          LOCAL · v{APP_VERSION}
        </span>
        <ConnectionStatus />
      </div>
    </header>
  );
}
