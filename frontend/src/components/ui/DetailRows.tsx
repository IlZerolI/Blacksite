import type { ReactNode } from "react";

export interface DetailRow {
  label: string;
  value: ReactNode;
  mono?: boolean;
  title?: string;
}

export function DetailRows({ rows }: { rows: DetailRow[] }) {
  return (
    <dl className="divide-y divide-line/70">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-baseline justify-between gap-4 py-1.5 first:pt-0 last:pb-0"
        >
          <dt className="shrink-0 text-2xs tracking-[0.02em] text-faint">{row.label}</dt>
          <dd
            className={
              row.mono
                ? "min-w-0 truncate text-right font-mono text-2xs text-muted"
                : "min-w-0 truncate text-right text-2xs text-ink"
            }
            title={row.title}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
