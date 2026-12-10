"use client";

import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Spinner } from "./Spinner";

/**
 * One button family on the cinematic ground: primary (lit turquoise), secondary,
 * ghost, danger, glow (primary with more light, for heroes), glass and dark.
 * Hover steps up 1px, press sinks and scales; focus uses the global ring.
 */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "glow" | "glass" | "dark";
type Size = "sm" | "md" | "lg";

const base =
  "group/btn relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold tracking-[calc(-0.008em*var(--track))] " +
  "transition-[background-color,color,box-shadow,transform,opacity,filter] duration-200 ease-[var(--ease-out)] " +
  "hover:-translate-y-px active:translate-y-0 active:scale-[0.97] " +
  "disabled:pointer-events-none disabled:opacity-50";

const variants: Record<Variant, string> = {
  // Lit turquoise, shading toward electric blue, like the light in the renders.
  primary:
    "bg-[linear-gradient(115deg,#00dfdb_0%,#2fd0f0_55%,#4fb4ff_100%)] text-night shadow-[inset_0_1px_0_rgb(255_255_255/0.45),inset_0_-1px_0_rgb(4_16_32/0.18),0_10px_28px_-12px_rgb(0_223_219/0.75)] hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.5),inset_0_-1px_0_rgb(4_16_32/0.18),0_14px_36px_-12px_rgb(0_223_219/0.9),0_0_0_4px_rgb(0_223_219/0.12)] hover:brightness-[1.06]",
  secondary:
    "bg-white/[0.04] text-ink ring-1 ring-inset ring-line-strong shadow-[inset_0_1px_0_rgb(241_247_255/0.06)] hover:bg-white/[0.08] hover:ring-ink/30",
  ghost: "text-ink-2 hover:bg-white/[0.06] hover:text-ink",
  danger: "bg-danger-soft/60 text-danger ring-1 ring-inset ring-danger/30 hover:bg-danger-soft",
  glow:
    "bg-[linear-gradient(115deg,#00dfdb_0%,#2fd0f0_55%,#4fb4ff_100%)] text-night shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_0_0_1px_rgb(0_223_219/0.4),0_12px_40px_-10px_rgb(0_223_219/0.85),0_6px_30px_-10px_rgb(22_139_255/0.6)] hover:brightness-[1.06]",
  glass: "bg-white/[0.05] text-ink ring-1 ring-inset ring-white/15 backdrop-blur-md shadow-[inset_0_1px_0_rgb(241_247_255/0.08)] hover:bg-white/[0.1] hover:ring-white/25",
  dark: "bg-navy text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] hover:bg-navy-2",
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
  transitionTypes,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
  /** View transition types for this navigation (see RouteTransition). */
  transitionTypes?: string[];
}) {
  return (
    <Link href={href} transitionTypes={transitionTypes} className={buttonClass(variant, size, className)}>
      {icon}
      {children}
      {trailing && <Trail>{trailing}</Trail>}
    </Link>
  );
}
