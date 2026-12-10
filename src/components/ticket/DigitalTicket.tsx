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
  /** The number arrives a beat after the pass (used when a ticket has just been issued). */
  reveal?: boolean;
  className?: string;
}

const STEPS = ["waiting", "called", "serving", "completed"] as const;

/** Seven visible states: the six ticket statuses, plus "approaching" when you are next. */
type Tone = TicketStatus | "approaching";

const PLATE: Record<Tone, string> = {
  waiting: "linear-gradient(158deg, #1b4f9e 0%, #123d80 34%, #081c38 78%, #061730 100%)",
  approaching: "linear-gradient(158deg, #2a7cf0 0%, #1756b8 32%, #0b2a5c 76%, #061730 100%)",
  called: "linear-gradient(158deg, #00b8c4 0%, #0d7fb0 34%, #123d80 78%, #081c38 100%)",
  serving: "linear-gradient(158deg, #0b8794 0%, #0b5878 34%, #0b2f5c 78%, #061730 100%)",
  completed: "linear-gradient(158deg, #223f6c 0%, #172f55 42%, #0c1d38 100%)",
  skipped: "linear-gradient(158deg, #4a3a3c 0%, #2c2b41 42%, #111a30 100%)",
  cancelled: "linear-gradient(158deg, #2a2f45 0%, #1a2035 45%, #0d1528 100%)",
};

const CHIP: Record<Tone, string> = {
  waiting: "bg-white/10 text-white/85 ring-white/15",
  approaching: "bg-electric/30 text-white ring-electric/60 shadow-[0_0_18px_-4px_rgb(22_139_255/0.9)]",
  called: "bg-white text-night ring-white",
  serving: "bg-teal/15 text-teal-deep ring-teal/45",
  completed: "bg-white/10 text-mint ring-mint/30",
  skipped: "bg-warning/15 text-warning ring-warning/35",
  cancelled: "bg-danger/15 text-danger ring-danger/35",
};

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
  reveal = false,
  className = "",
}: WalletTicketProps) {
  const { d, num } = useI18n();
  const reduce = useReducedMotion();
  const mx = useSpring(useMotionValue(50), { stiffness: 120, damping: 20 });
  const my = useSpring(useMotionValue(30), { stiffness: 120, damping: 20 });
  const glow = useMotionTemplate`radial-gradient(420px circle at ${mx}% ${my}%, rgb(94 227 211 / 0.16), transparent 55%)`;

  const called = status === "called";
  const terminal = status === "completed" || status === "cancelled" || status === "skipped";
  const tone: Tone = status === "waiting" && queueStatus === "open" && ahead != null && ahead <= 1 ? "approaching" : status;
  const active = !terminal;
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
        data-tone={tone}
        className="on-dark relative isolate overflow-hidden rounded-xl text-white shadow-float transition-[background] duration-700"
        style={{ background: PLATE[tone] }}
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
        {/* Holographic foil on live passes: it drifts across, like the security band of a wallet pass */}
        {active && <span aria-hidden="true" className="holo-foil pointer-events-none absolute inset-0" />}
        {tone === "skipped" && <span aria-hidden="true" className="absolute inset-y-0 start-0 w-1 bg-warning/70" />}
        {/* Fine guilloché lines, the security print of a real ticket */}
        <svg aria-hidden="true" className="pointer-events-none absolute -end-16 -top-16 size-64 opacity-[0.07]" viewBox="0 0 200 200">
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx="100" cy="100" r={20 + i * 10} fill="none" stroke="white" strokeWidth="0.8" />
          ))}
        </svg>

        <div className={`@container ${lg ? "px-6 pt-6 sm:px-7" : "px-5 pt-5"}`}>
          <div className="flex items-center justify-between gap-3">
            <Wordmark tone="dark" height={lg ? 15 : 13} />
            <div className="flex min-w-0 items-center gap-2">
              {live && active && <LiveIndicator state={live} tone="dark" />}
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={tone}
                  className={`truncate rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${CHIP[tone]}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.3, ease: ease.out }}
                >
                  {tone === "approaching" ? d.landing.nextUp : d.status[status]}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>
          <p className="mt-5 truncate text-sm text-white/65">
            {institution ? `${institution} · ` : ""}
            <span className="text-white/90">{service}</span>
          </p>

          <div className="mt-1 flex items-end justify-between gap-4">
            <motion.div
              className="min-w-0"
              initial={reveal && !reduce ? { opacity: 0, filter: "blur(12px)", y: 10 } : false}
              animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
              transition={{ duration: 0.7, ease: ease.out, delay: reveal ? 1.15 : 0 }}
            >
              <span className="sr-only">{d.ticket.number}</span>
              <RollingNumber
                value={number}
                className={`numeral block whitespace-nowrap leading-[1.05] transition-opacity duration-500 ${lg ? "text-[clamp(3rem,20cqw,6.5rem)]" : "text-[clamp(2.5rem,17cqw,3.5rem)]"} ${
                  status === "cancelled" ? "line-through decoration-danger/70 decoration-[3px] opacity-55" : status === "skipped" ? "opacity-70" : ""
                }`}
              />
            </motion.div>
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
                  <span className="relative inline-grid">
                    {tone === "approaching" && !reduce && (
                      <span aria-hidden="true" className="ring-pulse absolute -inset-2 rounded-full border border-mint/60" />
                    )}
                    <RollingNumber value={num(ahead)} className={`numeral text-mint ${lg ? "text-4xl" : "text-3xl"}`} />
                  </span>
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
              <p className={called ? "text-sm text-[#1f3557]" : "text-sm"}>{message}</p>
            </motion.div>
            )}
          </AnimatePresence>

          {/* Progress rail */}
          <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label={d.ticket.activity}>
            {STEPS.map((s, i) => {
              const done = stepIndex >= i;
              return (
                <li key={s} className="min-w-0">
                  <div className="relative h-1.5 overflow-hidden rounded-full bg-white/12">
                    {status === "serving" && i === 2 && <span aria-hidden="true" className="serving-sheen absolute inset-0 z-10" />}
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
