import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary:
    "border-accent-dim bg-accent text-white hover:bg-accent-strong disabled:bg-accent/40 disabled:text-white/70",
  secondary:
    "border-edge bg-elevated text-ink hover:border-edge hover:bg-[#171c22] disabled:text-faint",
  ghost:
    "border-transparent bg-transparent text-muted hover:bg-elevated hover:text-ink disabled:text-faint",
};

const SIZES: Record<Size, string> = {
  sm: "h-7 px-2 text-2xs",
  md: "h-8 px-3 text-xs",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({
  children,
  className,
  variant = "secondary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 border font-medium tracking-[0.02em] transition-colors duration-150 disabled:cursor-not-allowed",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
