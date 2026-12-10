"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Banknote, Building2, GraduationCap, Headset, HeartPulse, Landmark, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { ApiError, ChannelState, InstitutionCategory, QueueStatus, TicketStatus } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Button } from "./Button";

const statusTone: Record<TicketStatus, { pill: string; dot: string }> = {
  waiting: { pill: "bg-mint-soft text-navy", dot: "bg-teal-ink" },
  called: { pill: "bg-teal text-night", dot: "bg-night" },
  serving: { pill: "bg-navy text-white", dot: "bg-mint" },
  completed: { pill: "bg-sand text-ink-2", dot: "bg-muted" },
  skipped: { pill: "bg-warning-soft text-warning", dot: "bg-warning" },
  cancelled: { pill: "bg-danger-soft text-danger", dot: "bg-danger" },
};

/** Status pill; the label cross-fades when the status changes. */
export function StatusBadge({ status, staff = false, className = "" }: { status: TicketStatus; staff?: boolean; className?: string }) {
  const { d } = useI18n();
  const tone = statusTone[status];
  return (
    <motion.span
      layout
      className={`inline-flex h-7 items-center gap-1.5 overflow-hidden rounded-full px-2.5 text-xs font-semibold transition-colors duration-300 ${tone.pill} ${className}`}
    >
      <span className={`size-1.5 shrink-0 rounded-full ${tone.dot} ${status === "called" ? "animate-pulse" : ""}`} />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={status}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -8, opacity: 0 }}
          transition={{ duration: 0.24, ease: ease.out }}
        >
          {(staff ? d.statusStaff : d.status)[status]}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

export function QueueStatusPill({ status, tone = "light" }: { status: QueueStatus; tone?: "light" | "dark" }) {
  const { d } = useI18n();
  const dot = status === "open" ? "bg-teal" : status === "paused" ? "bg-[#e0a23a]" : "bg-danger";
  const text = tone === "dark" ? "text-white/75" : "text-ink-2";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${text}`}>
      <span className={`size-1.5 rounded-full ${dot}`} />
      {d.queueStatus[status]}
    </span>
  );
}

export function LiveIndicator({ state, tone = "light" }: { state: ChannelState; tone?: "light" | "dark" }) {
  const { d } = useI18n();
  const label = state === "live" ? d.common.live : state === "connecting" ? d.common.connecting : d.common.offline;
  const dot = state === "live" ? "bg-mint animate-pulse-dot" : state === "connecting" ? "bg-[#e0a23a]" : "bg-danger";
  return (
    <span
      className={`inline-flex items-center gap-2 text-xs font-semibold ${tone === "dark" ? "text-white/75" : "text-muted"}`}
      role="status"
      aria-live="polite"
    >
      <span className={`size-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

export function Skeleton({ className = "", dark = false }: { className?: string; dark?: boolean }) {
  return <div className={`rounded-lg ${dark ? "skeleton-dark" : "skeleton"} ${className}`} aria-hidden="true" />;
}

export function ErrorNote({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const { d } = useI18n();
  return (
    <motion.div
      initial={{ opacity: 0, x: 0 }}
      animate={{ opacity: 1, x: [0, -5, 5, -3, 3, 0] }}
      transition={{ duration: 0.42, ease: ease.out }}
      className="flex flex-wrap items-center gap-3 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger"
      role="alert"
    >
      <AlertCircle className="size-[18px] shrink-0" aria-hidden="true" />
      <span className="flex-1 font-semibold">{d.errors[error.kind]}</span>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {d.common.retry}
        </Button>
      )}
    </motion.div>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-line-strong bg-surface/50 px-6 py-12 text-center">
      <div className="mb-4 grid size-12 place-items-center rounded-full bg-sand text-navy">{icon}</div>
      <p className="max-w-sm font-semibold text-ink-2">{title}</p>
      {children && <div className="mt-5 text-sm text-muted">{children}</div>}
    </div>
  );
}

export const categoryIcon: Record<InstitutionCategory, LucideIcon> = {
  government: Landmark,
  healthcare: HeartPulse,
  banking: Banknote,
  education: GraduationCap,
  customer_service: Headset,
  other: Building2,
};

/** A category mark: the icon on a navy tile with the category's ticket-style letter. */
export function CategoryMark({ category, size = "md" }: { category: InstitutionCategory; size?: "sm" | "md" }) {
  const Icon = categoryIcon[category];
  const box = size === "sm" ? "size-10 rounded-md" : "size-12 rounded-[14px]";
  return (
    <span className={`grid shrink-0 place-items-center bg-navy text-mint ${box}`} aria-hidden="true">
      <Icon className={size === "sm" ? "size-[18px]" : "size-5"} strokeWidth={1.8} />
    </span>
  );
}
