import { AlertTriangle, CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

type AlertTone = "error" | "warning" | "info";

const PRESENTATION: Record<
  AlertTone,
  { icon: typeof Info; classes: string; iconClasses: string; title: string }
> = {
  error: {
    icon: CircleAlert,
    classes: "border-danger/40 bg-danger/[0.07]",
    iconClasses: "text-danger",
    title: "text-danger",
  },
  warning: {
    icon: AlertTriangle,
    classes: "border-warn/40 bg-warn/[0.06]",
    iconClasses: "text-warn",
    title: "text-warn",
  },
  info: {
    icon: Info,
    classes: "border-info/40 bg-info/[0.06]",
    iconClasses: "text-info",
    title: "text-info",
  },
};

interface AlertProps {
  tone: AlertTone;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

export function Alert({ tone, title, children, action }: AlertProps) {
  const presentation = PRESENTATION[tone];
  const Icon = presentation.icon;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-3 border px-3 py-2.5", presentation.classes)}
    >
      <Icon className={cn("mt-[1px] size-4 shrink-0", presentation.iconClasses)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className={cn("text-xs font-semibold", presentation.title)}>{title}</p>
        <div className="mt-0.5 text-xs leading-relaxed text-muted">{children}</div>
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
