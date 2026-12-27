import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

interface PanelProps {
  title?: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function Panel({
  title,
  hint,
  actions,
  children,
  className,
  bodyClassName,
}: PanelProps) {
  return (
    <section
      className={cn("min-w-0 border border-line bg-panel", className)}
      aria-label={title}
    >
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
          <div className="flex min-w-0 items-baseline gap-2">
            <h2 className="text-[12px] font-semibold tracking-[0.08em] text-ink uppercase">
              {title}
            </h2>
            {hint && (
              <span className="truncate text-2xs text-faint" title={hint}>
                {hint}
              </span>
            )}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("p-3", bodyClassName)}>{children}</div>
    </section>
  );
}
