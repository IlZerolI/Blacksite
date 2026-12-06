import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-2 border border-dashed border-line px-4 py-6",
        className,
      )}
    >
      <Icon className="size-4 text-faint" aria-hidden="true" />
      <p className="text-[13px] font-medium text-ink">{title}</p>
      <p className="max-w-2xl text-xs leading-relaxed text-muted">{description}</p>
      {action}
    </div>
  );
}
