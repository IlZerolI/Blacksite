import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
  counter?: string;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
  counter,
}: FieldProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="label-caps">
          {label}
          {required && <span className="ml-1 text-accent">*</span>}
        </label>
        {counter && <span className="font-mono text-3xs text-faint">{counter}</span>}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-2xs text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="text-2xs text-faint">{hint}</p>
      )}
    </div>
  );
}

export const inputClassName =
  "h-8 w-full border border-line bg-inset px-2 text-xs text-ink placeholder:text-faint/60 transition-colors focus:border-accent-dim focus:outline-none disabled:cursor-not-allowed disabled:text-faint";

export const textareaClassName =
  "w-full resize-y border border-line bg-inset px-2 py-1.5 text-xs leading-relaxed text-ink placeholder:text-faint/60 transition-colors focus:border-accent-dim focus:outline-none";

export const selectClassName =
  "h-8 w-full appearance-none border border-line bg-inset px-2 pr-6 text-xs text-ink transition-colors focus:border-accent-dim focus:outline-none";

export function fieldErrorClass(hasError: boolean): string {
  return hasError ? "border-danger/60" : "";
}
