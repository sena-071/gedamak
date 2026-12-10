"use client";

import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { BellRing, Check } from "lucide-react";
import type { ReactNode } from "react";
import type { ChannelState, QueueStatus, TicketStatus } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Wordmark } from "@/components/brand/Logo";
import { LiveIndicator } from "@/components/ui/bits";
import { RollingNumber } from "@/components/ui/RollingNumber";

export interface WalletTicketProps {
  number: string;
  service: string;
  institution?: string;
  status: TicketStatus;
  ahead?: number | null;
  eta?: number | null;
  current?: string | null;
  issuedAt?: string;
  live?: ChannelState;
  queueStatus?: QueueStatus;
  /** Text for the "your turn" banner (the demo names a counter). */
  turnLine?: string;
  size?: "lg" | "md";
  /** Colour behind the card, used to cut the perforation notches. */
  ground?: string;
  footer?: ReactNode;
  /** Drops the status message (for small stages such as the landing scene). */
  compact?: boolean;
  className?: string;
}

const STEPS = ["waiting", "called", "serving", "completed"] as const;

/**
 * The GEDAMAK ticket: a wallet pass in midnight navy with a printed stub.
 * A soft light follows a fine pointer across its surface; it never tilts.
 */
export function WalletTicket({
  number,
  service,
  institution,
  status,
  ahead,
  eta,
  current,
  issuedAt,
  live,
  queueStatus = "open",
  turnLine,
  size = "lg",
  ground = "var(--color-paper)",
  footer,
  compact = false,
  className = "",
}: WalletTicketProps) {
  const { d, num } = useI18n();
  const reduce = useReducedMotion();
  const mx = useSpring(useMotionValue(50), { stiffness: 120, damping: 20 });
  const my = useSpring(useMotionValue(30), { stiffness: 120, damping: 20 });
  const glow = useMotionTemplate`radial-gradient(420px circle at ${mx}% ${my}%, rgb(94 227 211 / 0.16), transparent 55%)`;

  const called = status === "called";
  const terminal = status === "completed" || status === "cancelled" || status === "skipped";
  const stepIndex = status === "skipped" || status === "cancelled" ? -1 : STEPS.indexOf(status as (typeof STEPS)[number]);
  const lg = size === "lg";

  const message =
    status === "waiting"
      ? queueStatus === "paused"
        ? d.ticket.pausedText
        : queueStatus === "closed"
          ? d.ticket.closedText
          : ahead === 0
            ? d.ticket.nextText
            : d.ticket.waitingText
      : status === "called"
        ? (turnLine ?? d.ticket.calledText)
        : status === "serving"
          ? d.ticket.servingText
          : status === "completed"
            ? d.ticket.completedText
            : status === "skipped"
              ? d.ticket.skippedText
              : d.ticket.cancelledText;

  return (
    <div className={`relative ${className}`}>
      {/* Layered plate behind the pass */}
      <div
        aria-hidden="true"
        className="absolute inset-x-5 -bottom-3 top-6 rounded-xl bg-navy-2/60 blur-[0.5px]"
        style={{ transform: "rotate(-2.2deg)" }}
      />
      <motion.article
        className={`on-dark relative isolate overflow-hidden rounded-xl text-white shadow-float transition-[background] duration-700 ${
          terminal ? "grayscale-[0.35]" : ""
        }`}
        style={{
          background: called
            ? "linear-gradient(158deg, #00b8c4 0%, #0d7fb0 34%, #123d80 78%, #081c38 100%)"
            : "linear-gradient(158deg, #1b4f9e 0%, #123d80 34%, #081c38 78%, #061730 100%)",
        }}
        onPointerMove={(e) => {
          if (reduce || e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          mx.set(((e.clientX - r.left) / r.width) * 100);
          my.set(((e.clientY - r.top) / r.height) * 100);
        }}
        animate={called && !reduce ? { boxShadow: ["0 0 0 0 rgb(14 185 169 / 0.55)", "0 0 0 18px rgb(14 185 169 / 0)"] } : undefined}
        transition={called ? { duration: 1.6, repeat: 2, ease: "easeOut" } : undefined}
        aria-label={`${d.ticket.number} ${number} — ${d.status[status]}`}
      >
        <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: glow }} />
        {/* Fine guilloché lines, the security print of a real ticket */}
        <svg aria-hidden="true" className="pointer-events-none absolute -end-16 -top-16 size-64 opacity-[0.07]" viewBox="0 0 200 200">
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx="100" cy="100" r={20 + i * 10} fill="none" stroke="white" strokeWidth="0.8" />
          ))}
        </svg>

        <div className={`@container ${lg ? "px-6 pt-6 sm:px-7" : "px-5 pt-5"}`}>
          <div className="flex items-center justify-between gap-3">
            <Wordmark tone="dark" height={lg ? 15 : 13} />
            {live && <LiveIndicator state={live} tone="dark" />}
          </div>
          <p className="mt-5 truncate text-sm text-white/65">
            {institution ? `${institution} · ` : ""}
            <span className="text-white/90">{service}</span>
          </p>

          <div className="mt-1 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <span className="sr-only">{d.ticket.number}</span>
              <RollingNumber value={number} className={`numeral block whitespace-nowrap  leading-[1.05] ${lg ? "text-[clamp(3rem,20cqw,6.5rem)]" : "text-[clamp(2.5rem,17cqw,3.5rem)]"}`} />
            </div>
            <AnimatePresence mode="popLayout" initial={false}>
              {status === "waiting" && ahead != null && (
                <motion.div
                  key="ahead"
                  className="mb-2 shrink-0 text-end"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.3, ease: ease.out }}
                >
                  <RollingNumber value={num(ahead)} className={`numeral  text-mint ${lg ? "text-4xl" : "text-3xl"}`} />
                  <div className="mt-1 text-xs text-white/60">{d.ticket.ahead}</div>
                </motion.div>
              )}
              {called && (
                <motion.span
                  key="bell"
                  className="mb-3 grid size-12 shrink-0 place-items-center rounded-full bg-white text-teal-ink"
                  initial={{ scale: 0.4, opacity: 0, rotate: -30 }}
                  animate={{ scale: 1, opacity: 1, rotate: [0, -14, 12, -8, 0] }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.7, ease: ease.out }}
                >
                  <BellRing className="size-5" aria-hidden="true" />
                </motion.span>
              )}
              {status === "completed" && (
                <motion.span
                  key="done"
                  className="mb-3 grid size-12 shrink-0 place-items-center rounded-full bg-white/10 text-mint"
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 400, damping: 22 }}
                >
                  <Check className="size-5" aria-hidden="true" />
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* Status line */}
          <AnimatePresence mode="wait" initial={false}>
            {!compact && (
            <motion.div
              key={`${status}-${queueStatus}-${ahead === 0}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: ease.out }}
              className={`mt-5 rounded-[14px] px-4 py-3 ${
                called ? "bg-white text-night" : "bg-white/[0.06] text-white/85 ring-1 ring-inset ring-white/10"
              }`}
            >
              {called && <p className="font-display text-lg font-semibold">{d.status.called}</p>}
              <p className={called ? "text-sm text-ink-2" : "text-sm"}>{message}</p>
            </motion.div>
            )}
          </AnimatePresence>

          {/* Progress rail */}
          <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label={d.ticket.activity}>
            {STEPS.map((s, i) => {
              const done = stepIndex >= i;
              return (
                <li key={s} className="min-w-0">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/12">
                    <motion.div
                      className={`h-full origin-[var(--o)] rounded-full ${called && i === 1 ? "bg-white" : "bg-teal"} [--o:left] rtl:[--o:right]`}
                      initial={false}
                      animate={{ scaleX: done ? 1 : 0 }}
                      transition={{ duration: 0.7, ease: ease.out, delay: done ? i * 0.08 : 0 }}
                    />
                  </div>
                  <span className={`mt-1.5 block truncate text-[0.6875rem] ${done ? "text-white/85" : "text-white/40"}`}>
                    {d.ticket.steps[s]}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Perforation */}
        <div className="relative mt-5" aria-hidden="true">
          <span className="absolute -start-3 top-1/2 size-6 -translate-y-1/2 rounded-full" style={{ background: ground }} />
          <span className="absolute -end-3 top-1/2 size-6 -translate-y-1/2 rounded-full" style={{ background: ground }} />
          <div className="mx-5 border-t-[1.5px] border-dashed border-white/20" />
        </div>

        {/* Stub */}
        <dl className={`grid grid-cols-3 gap-3 ${lg ? "px-6 pb-6 pt-4 sm:px-7" : "px-5 pb-5 pt-4"} text-[0.6875rem] text-white/55`}>
          <div className="min-w-0">
            <dt>{d.ticket.issued}</dt>
            <dd className="tnum mt-0.5 truncate text-sm font-medium text-white">{issuedAt ?? "—"}</dd>
          </div>
          <div className="min-w-0">
            <dt>{d.ticket.current}</dt>
            <dd className="tnum mt-0.5 truncate text-sm font-medium text-white" dir="ltr">
              {current ? <RollingNumber value={current} /> : "—"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt>{d.landing.eta}</dt>
            <dd className="tnum mt-0.5 truncate text-sm font-medium text-white">
              {status === "waiting" && eta != null ? d.common.approx(eta) : "—"}
            </dd>
          </div>
        </dl>
        {footer}
      </motion.article>
    </div>
  );
}
