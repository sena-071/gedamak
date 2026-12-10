"use client";

import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Spinner } from "./Spinner";

/**
 * One button family. Light grounds: primary (teal-ink), secondary, ghost, danger.
 * Midnight grounds: glow (logo teal with midnight text) and glass.
 * Hover steps up 1px, press sinks and scales; focus uses the global ring.
 */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "glow" | "glass" | "dark";
type Size = "sm" | "md" | "lg";

const base =
  "group/btn relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold " +
  "transition-[background-color,color,box-shadow,transform,opacity] duration-200 ease-[var(--ease-out)] " +
  "hover:-translate-y-px active:translate-y-0 active:scale-[0.97] " +
  "disabled:pointer-events-none disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary:
    "bg-teal-ink text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(10_26_43/0.2),0_8px_20px_-10px_rgb(10_130_118/0.7)] hover:bg-teal-deep",
  secondary:
    "bg-surface text-ink ring-1 ring-inset ring-line-strong shadow-[0_1px_2px_rgb(10_26_43/0.06)] hover:ring-ink/30",
  ghost: "text-ink-2 hover:bg-sand hover:text-ink",
  danger: "bg-surface text-danger ring-1 ring-inset ring-danger/30 hover:bg-danger-soft",
  glow:
    "bg-teal text-night shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_10px_30px_-10px_rgb(14_185_169/0.8)] hover:bg-mint",
  glass: "bg-white/[0.06] text-white ring-1 ring-inset ring-white/15 hover:bg-white/[0.11]",
  dark: "bg-night text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] hover:bg-navy",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-13 px-6 text-base rounded-[14px]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  /** Icon after the label; nudges toward the reading direction on hover. */
  trailing?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = "primary", size = "md", loading, icon, trailing, className = "", children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {trailing && !loading && <Trail>{trailing}</Trail>}
    </button>
  );
});

function Trail({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex transition-transform duration-300 ease-[var(--ease-out)] group-hover/btn:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/btn:-translate-x-0.5">
      {children}
    </span>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className = "",
  icon,
  trailing,
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {icon}
      {children}
      {trailing && <Trail>{trailing}</Trail>}
    </Link>
  );
}
