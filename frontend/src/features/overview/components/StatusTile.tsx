import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../../lib/cn";
import { StatusDot, type StatusTone } from "../../../components/ui/StatusDot";

interface StatusTileProps {
  label: string;
  icon: LucideIcon;
  value: string;
  detail: ReactNode;
  tone: StatusTone;
  pulse?: boolean;
}

export function StatusTile({
  label,
  icon: Icon,
  value,
  detail,
  tone,
  pulse = false,
}: StatusTileProps) {
  return (
    <div className="border border-line bg-panel px-3 py-2.5">
      <div className="flex items-center justify-between">
        <span className="label-caps">{label}</span>
        <Icon className="size-3.5 text-faint" aria-hidden="true" />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <StatusDot tone={tone} pulse={pulse} />
        <span
          className={cn(
            "font-mono text-[15px] leading-none font-semibold tracking-[0.08em]",
            tone === "ok" && "text-ok",
            tone === "warn" && "text-warn",
            tone === "danger" && "text-danger",
            tone === "info" && "text-info",
            tone === "idle" && "text-muted",
          )}
        >
          {value}
        </span>
      </div>
      <div className="mt-2 font-mono text-2xs leading-relaxed text-faint">{detail}</div>
    </div>
  );
}
