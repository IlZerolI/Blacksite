import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
      <div className="min-w-0">
        <p className="label-caps mb-1">{eyebrow}</p>
        <h1 className="text-[19px] leading-tight font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h1>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
