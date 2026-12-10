"use client";

import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { ArrowRight, BellRing, Check, Clock3, EyeOff, Ticket as TicketIcon, Users } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Wordmark } from "@/components/brand/Logo";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { CategoryMark } from "@/components/ui/bits";
import { RollingNumber } from "@/components/ui/RollingNumber";

function Head({ id, title, lead, tone = "light", className = "" }: { id?: string; title: string; lead?: string; tone?: "light" | "dark"; className?: string }) {
  return (
    <div className={`max-w-2xl ${className}`}>
      <h2 id={id} className={`text-3xl ${tone === "dark" ? "text-white" : "text-ink"}`}>{title}</h2>
      {lead && <p className={`mt-4 text-lg ${tone === "dark" ? "text-white/65" : "text-muted"}`}>{lead}</p>}
    </div>
  );
}

/* ───────────────────────── Problem ───────────────────────── */

export function Problem() {
  const { d } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-20% 0px" });
  const reduce = useReducedMotion();
  const icons = [EyeOff, Users, TicketIcon];
  // A waiting room: 6 rows of 10 seats. Most fill as the morning goes on.
  const seats = Array.from({ length: 60 }, (_, i) => i);
  const empty = new Set([7, 18, 29, 44, 51, 58, 59]);

  return (
    <section className="py-24 sm:py-32" aria-labelledby="problem-title">
      <div className="wrap grid items-center gap-14 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <h2 id="problem-title" className="max-w-[18ch] text-3xl">
            {d.landing.problemTitle}
          </h2>
          <p className="mt-5 max-w-xl text-lg text-muted">{d.landing.problemLead}</p>
          <ul className="mt-10 divide-y divide-line border-y border-line">
            {d.landing.problemPoints.map((p, i) => {
              const Icon = icons[i];
              return (
                <li key={p.t} className="flex gap-4 py-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-sand text-ink">
                    <Icon className="size-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold">{p.t}</p>
                    <p className="mt-0.5 text-muted">{p.d}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div ref={ref} className="lg:col-span-6" aria-hidden="true">
          <div className="relative overflow-hidden rounded-xl bg-surface p-6 shadow-card ring-1 ring-line sm:p-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AnalogClock run={inView && !reduce} />
                <div>
                  <p className="font-display text-lg font-semibold">{d.landing.before}</p>
                  <p className="tnum text-sm text-muted">07:30 → 10:52</p>
                </div>
              </div>
              <span className="numeral rounded-md bg-sand px-3 py-2 text-2xl  text-ink-2">N° 087</span>
            </div>
            <div className="mt-8 grid grid-cols-10 gap-1.5 sm:gap-2">
              {seats.map((i) => (
                <motion.span
                  key={i}
                  className={`aspect-square rounded-[5px] ${empty.has(i) ? "bg-sand" : "bg-navy"}`}
                  initial={{ opacity: 0.12, scale: 0.6 }}
                  animate={inView || reduce ? { opacity: empty.has(i) ? 1 : 0.85 - (i % 10) * 0.035, scale: 1 } : undefined}
                  transition={{ duration: 0.4, ease: ease.out, delay: 0.2 + ((i * 37) % 60) * 0.018 }}
                />
              ))}
            </div>
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-sand">
              <motion.div
                className="hatch h-full rounded-full bg-sand"
                initial={{ width: "6%" }}
                animate={inView || reduce ? { width: "100%" } : undefined}
                transition={{ duration: 2.4, ease: ease.inOut, delay: 0.3 }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function AnalogClock({ run }: { run: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className="size-12 text-ink" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="3" />
      {[0, 90, 180, 270].map((a) => (
        <line key={a} x1="24" y1="6" x2="24" y2="9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" transform={`rotate(${a} 24 24)`} />
      ))}
      <motion.line
        x1="24" y1="24" x2="24" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
        style={{ originX: "24px", originY: "24px" }}
        initial={{ rotate: 45 }}
        animate={run ? { rotate: 45 + 360 * 3 + 95 } : undefined}
        transition={{ duration: 2.6, ease: ease.inOut, delay: 0.3 }}
      />
      <motion.line
        x1="24" y1="24" x2="24" y2="16" stroke="var(--color-teal-ink)" strokeWidth="3" strokeLinecap="round"
        style={{ originX: "24px", originY: "24px" }}
        initial={{ rotate: 225 }}
        animate={run ? { rotate: 225 + 100 } : undefined}
        transition={{ duration: 2.6, ease: ease.inOut, delay: 0.3 }}
      />
      <circle cx="24" cy="24" r="2.5" fill="currentColor" />
    </svg>
  );
}

/* ───────────────────────── Transformation ───────────────────────── */

function Track({ dark, items, sum, minutes, total, inView, label }: { dark?: boolean; items: { h: string; t: string }[]; sum: string; minutes: number; total: number; inView: boolean; label: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={`flex flex-col rounded-xl p-6 sm:p-8 ${dark ? "on-dark bg-navy text-white" : "bg-paper ring-1 ring-line"}`}>
      <p className={`text-sm font-semibold ${dark ? "text-mint" : "text-muted"}`}>{label}</p>
      <ol className="relative mt-7 flex-1 space-y-5">
        <span aria-hidden="true" className={`absolute inset-y-1 start-[3.15rem] w-px ${dark ? "bg-white/15" : "bg-line-strong"}`} />
        {items.map((it, i) => (
          <motion.li
            key={it.h}
            className="relative grid grid-cols-[2.6rem_1fr] items-baseline gap-5"
            initial={{ opacity: 0, y: 8 }}
            animate={inView || reduce ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.5, ease: ease.out, delay: 0.15 + i * 0.12 + (dark ? 0.2 : 0) }}
          >
            <span className={`tnum text-sm ${dark ? "text-white/60" : "text-muted"}`}>{it.h}</span>
            <span className="relative">
              <span
                aria-hidden="true"
                className={`absolute -start-[1.6rem] top-[0.45em] size-2.5 rounded-full ring-4 ${
                  dark ? (i === items.length - 1 ? "bg-teal ring-navy" : "bg-white/50 ring-navy") : "bg-line-strong ring-paper"
                }`}
              />
              {it.t}
            </span>
          </motion.li>
        ))}
      </ol>
      <div className={`mt-8 border-t pt-5 ${dark ? "border-white/12" : "border-line"}`}>
        <p className="font-display text-2xl font-semibold">{sum}</p>
        <div className={`mt-4 h-3 overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-sand"}`} aria-hidden="true">
          <motion.div
            className={`h-full rounded-full ${dark ? "bg-teal" : "hatch bg-sand"}`}
            initial={{ width: "0%" }}
            animate={inView || reduce ? { width: `${(minutes / total) * 100}%` } : undefined}
            transition={{ duration: 1.4, ease: ease.out, delay: 0.6 }}
          />
        </div>
      </div>
    </div>
  );
}

export function Transform() {
  const { d } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-25% 0px" });
  // Scenario minutes on site: 07:30→10:52 versus 10:40→10:52.
  const onSite = { before: 202, after: 12 };

  return (
    <section className="border-y border-line bg-surface py-24 sm:py-32" aria-labelledby="transform-title">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="transform-title" className="max-w-[20ch] text-3xl">
            {d.landing.transformTitle}
          </h2>
          <span className="rounded-full bg-sand px-3 py-1.5 text-xs font-semibold text-ink-2">{d.landing.transformNote}</span>
        </div>
        <div ref={ref} className="mt-12 grid gap-4 md:grid-cols-2">
          <Track items={d.landing.beforeTimeline} sum={d.landing.beforeSum} minutes={onSite.before} total={onSite.before} inView={inView} label={d.landing.before} />
          <Track dark items={d.landing.afterTimeline} sum={d.landing.afterSum} minutes={onSite.after} total={onSite.before} inView={inView} label={d.landing.after} />
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Phone + mini screens ───────────────────────── */

function Phone({ children, title, className = "" }: { children: ReactNode; title?: string; className?: string }) {
  return (
    <div className={`relative mx-auto w-full max-w-[19rem] rounded-[2.4rem] bg-night p-2.5 shadow-float ring-1 ring-white/10 ${className}`}>
      <div className="relative flex aspect-[9/18.5] flex-col overflow-hidden rounded-[1.9rem] bg-paper">
        <div className="flex h-9 shrink-0 items-center justify-center" aria-hidden="true">
          <span className="h-1.5 w-16 rounded-full bg-night/85" />
        </div>
        {title && (
          <div className="flex items-center justify-between px-4 pb-2">
            <Wordmark height={11} />
            <span className="truncate ps-3 text-[0.6875rem] font-semibold text-muted">{title}</span>
          </div>
        )}
        <div className="relative flex-1 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

function ScreenChoose() {
  const { d } = useI18n();
  const services = d.landing.sectors[0].s;
  const waits = [4, 1, 0];
  return (
    <div className="space-y-2 px-3.5 pt-2">
      <div className="flex items-center gap-2.5 rounded-[14px] bg-surface p-3 ring-1 ring-line">
        <CategoryMark category="government" size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{d.landing.demoInstitution}</p>
          <p className="text-[0.6875rem] text-muted">{d.categories.government}</p>
        </div>
      </div>
      {services.map((s, i) => (
        <motion.div
          key={s}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: ease.out, delay: 0.1 + i * 0.07 }}
          className={`rounded-[14px] p-3 ${i === 0 ? "bg-navy text-white" : "bg-surface ring-1 ring-line"}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{s}</span>
            <span className={`numeral rounded-md px-1.5 py-0.5 text-xs  ${i === 0 ? "bg-white/10 text-mint" : "bg-sand text-ink-2"}`}>
              {String.fromCharCode(65 + i)}
            </span>
          </div>
          <p className={`mt-1 text-[0.6875rem] ${i === 0 ? "text-white/65" : "text-muted"}`}>{d.institution.waiting(waits[i])}</p>
          {i === 0 && (
            <span className="mt-2.5 flex h-8 items-center justify-center rounded-md bg-teal text-xs font-semibold text-night">
              {d.institution.take}
            </span>
          )}
        </motion.div>
      ))}
    </div>
  );
}

function MiniTicket({ called = false, ahead = 3 }: { called?: boolean; ahead?: number }) {
  const { d } = useI18n();
  return (
    <div
      className={`on-dark overflow-hidden rounded-[18px] p-4 text-white shadow-float transition-[background] duration-500`}
      style={{ background: called ? "linear-gradient(158deg, #00b8c4 0%, #0d7fb0 34%, #123d80 78%, #081c38 100%)" : "linear-gradient(158deg, #1b4f9e 0%, #123d80 34%, #081c38 78%, #061730 100%)" }}
    >
      <div className="flex items-center justify-between">
        <Wordmark tone="dark" height={10} />
        <span className="inline-flex items-center gap-1 text-[0.625rem] text-mint">
          <span className="size-1.5 rounded-full bg-mint" />
          {d.common.live}
        </span>
      </div>
      <p className="mt-3 text-[0.6875rem] text-white/60">{d.landing.demoService}</p>
      <div className="flex items-end justify-between">
        <RollingNumber value="A-042" className="numeral text-[2.6rem] " />
        {!called && (
          <div className="mb-1 text-end">
            <RollingNumber value={String(ahead)} className="numeral text-xl  text-mint" />
            <p className="text-[0.625rem] text-white/60">{d.ticket.ahead}</p>
          </div>
        )}
      </div>
      {called ? (
        <div className="mt-3 rounded-[10px] bg-white p-2.5 text-night">
          <p className="font-display text-sm font-semibold">{d.status.called}</p>
          <p className="text-[0.6875rem] text-ink-2">{d.landing.goTo(2)}</p>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-4 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-1 rounded-full ${i === 0 ? "bg-teal" : "bg-white/15"}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function ScreenTicket() {
  return (
    <div className="px-3.5 pt-3">
      {/* The dispenser slot the ticket prints out of */}
      <div className="relative z-10 h-3 rounded-full bg-night/90 shadow-[inset_0_2px_4px_rgb(0_0_0/0.5)]" aria-hidden="true" />
      <div className="-mt-1.5 overflow-hidden px-1.5 pb-6">
        <motion.div
          initial={{ y: "-105%" }}
          animate={{ y: "0%" }}
          transition={{ duration: 1.2, ease: ease.out, delay: 0.15 }}
        >
          <MiniTicket />
        </motion.div>
      </div>
    </div>
  );
}

function ScreenFollow({ called = false }: { called?: boolean }) {
  const { d } = useI18n();
  const [ahead, setAhead] = useState(3);
  return (
    <div className="flex h-full flex-col px-3.5 pt-3">
      <MiniTicket called={called} ahead={ahead} />
      {!called && (
        <button
          type="button"
          onClick={() => setAhead((a) => (a <= 0 ? 3 : a - 1))}
          className="mt-3 h-9 rounded-md bg-surface text-xs font-semibold text-ink ring-1 ring-line transition-colors hover:bg-sand"
        >
          {d.landing.advance}
        </button>
      )}
      {called && (
        <motion.div
          className="mt-4 flex items-center gap-2 rounded-[12px] bg-teal/12 p-3 text-xs font-semibold text-teal-deep"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3, ease: ease.out }}
        >
          <BellRing className="size-4 shrink-0" aria-hidden="true" />
          {d.notif.ticket_called("A-042")}
        </motion.div>
      )}
    </div>
  );
}

/* ───────────────────────── How it works (interactive) ───────────────────────── */

/** The tabbed three steps. Inside the scroll story it is the light version (phones, reduced motion, no WebGL). */
export function Steps({ embedded = false }: { embedded?: boolean }) {
  const { d, dir } = useI18n();
  const [i, setI] = useState(0);
  const [from, setFrom] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const go = (n: number) => {
    setFrom(i);
    setI(n);
  };
  const onKey = (e: KeyboardEvent) => {
    const fwd = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    let n = i;
    if (e.key === fwd || e.key === "ArrowDown") n = (i + 1) % 3;
    else if (e.key === back || e.key === "ArrowUp") n = (i + 2) % 3;
    else return;
    e.preventDefault();
    go(n);
    tabs.current[n]?.focus();
  };
  const sign = (i > from ? 1 : -1) * (dir === "rtl" ? -1 : 1);
  const screens = [<ScreenChoose key="c" />, <ScreenTicket key="t" />, <ScreenFollow key="f" />];
  const Wrap = embedded ? "div" : "section";
  const wrapProps = embedded
    ? { className: "py-24 sm:py-32" }
    : { id: "how", className: "scroll-mt-20 py-24 sm:py-32", "aria-labelledby": "how-title" };

  return (
    <Wrap {...wrapProps}>
      <div className="wrap grid items-center gap-14 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <Head id={embedded ? "how-title-alt" : "how-title"} title={d.landing.stepsTitle} />
          <div role="tablist" aria-label={d.landing.stepsTitle} aria-orientation="vertical" className="mt-10 space-y-2" onKeyDown={onKey}>
            {d.landing.steps.map((s, n) => {
              const on = n === i;
              return (
                <button
                  key={s.t}
                  ref={(el) => {
                    tabs.current[n] = el;
                  }}
                  role="tab"
                  id={`step-tab-${n}`}
                  aria-selected={on}
                  aria-controls="step-panel"
                  tabIndex={on ? 0 : -1}
                  onClick={() => go(n)}
                  className={`relative block w-full rounded-lg px-5 py-4 text-start transition-colors duration-300 ${on ? "" : "hover:bg-sand/70"}`}
                >
                  {on && (
                    <motion.span
                      layoutId="step-bg"
                      className="absolute inset-0 rounded-lg bg-surface shadow-card ring-1 ring-line"
                      transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    />
                  )}
                  <span className="relative flex items-start gap-4">
                    <span
                      className={`numeral grid size-9 shrink-0 place-items-center rounded-full text-base  transition-colors duration-300 ${
                        on ? "bg-navy text-mint" : "bg-sand text-muted"
                      }`}
                    >
                      {n + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={`block font-display text-lg font-semibold ${on ? "text-ink" : "text-ink-2"}`}>{s.t}</span>
                      <AnimatePresence initial={false}>
                        {on && (
                          <motion.span
                            className="block overflow-hidden text-muted"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.32, ease: ease.out }}
                          >
                            <span className="block pt-1">{s.d}</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="relative rounded-xl bg-night px-6 py-10 sm:py-12">
            <div aria-hidden="true" className="dot-field absolute inset-0 rounded-xl" />
            <div id="step-panel" role="tabpanel" aria-labelledby={`step-tab-${i}`} className="relative">
              <Phone title={d.landing.screens[i]}>
                <AnimatePresence mode="popLayout" initial={false} custom={sign}>
                  <motion.div
                    key={i}
                    className="absolute inset-0"
                    custom={sign}
                    variants={{
                      enter: (s: number) => ({ x: `${s * 30}%`, opacity: 0 }),
                      center: { x: "0%", opacity: 1 },
                      exit: (s: number) => ({ x: `${s * -30}%`, opacity: 0 }),
                    }}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.45, ease: ease.out }}
                  >
                    {screens[i]}
                  </motion.div>
                </AnimatePresence>
              </Phone>
            </div>
          </div>
        </div>
      </div>
    </Wrap>
  );
}

/* ───────────────────────── Institution categories ───────────────────────── */

export function Sectors() {
  const { d } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  return (
    <section id="sectors" className="scroll-mt-20 border-t border-line bg-surface py-24 sm:py-32" aria-labelledby="sectors-title">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="sectors-title" className="max-w-[16ch] text-3xl">
            {d.landing.sectorsTitle}
          </h2>
          <p className="max-w-sm text-muted">{d.landing.sectorsLead}</p>
        </div>
        <ul className="mt-12 border-t border-line" onMouseLeave={() => setHover(null)}>
          {d.landing.sectors.map((s, i) => (
            <li key={s.k} className="relative border-b border-line" onMouseEnter={() => setHover(i)}>
              {hover === i && (
                <motion.span
                  layoutId="sector-hl"
                  aria-hidden="true"
                  className="absolute inset-0 -z-0 rounded-lg bg-navy"
                  transition={{ type: "spring", stiffness: 380, damping: 36 }}
                />
              )}
              <div
                className={`relative grid items-center gap-4 px-4 py-6 transition-colors duration-300 sm:px-6 md:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1.4fr)] md:gap-8 ${
                  hover === i ? "on-dark text-white" : ""
                }`}
              >
                <div className="flex items-center gap-4">
                  <CategoryMark category={s.k} />
                  <span className="md:hidden font-display text-2xl font-semibold">{s.t}</span>
                </div>
                <div className="max-md:hidden">
                  <p className="font-display text-2xl font-semibold">{s.t}</p>
                  <p className={`mt-1 text-sm ${hover === i ? "text-white/65" : "text-muted"}`}>{s.d}</p>
                </div>
                <p className={`text-sm md:hidden ${hover === i ? "text-white/65" : "text-muted"}`}>{s.d}</p>
                <ul className="flex flex-wrap gap-2 md:justify-end">
                  {s.s.map((x, n) => (
                    <li
                      key={x}
                      className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm transition-colors duration-300 ${
                        hover === i ? "bg-white/10 text-white" : "bg-paper text-ink-2 ring-1 ring-inset ring-line"
                      }`}
                    >
                      <span className={`numeral text-xs  ${hover === i ? "text-mint" : "text-teal-ink"}`}>
                        {String.fromCharCode(65 + n)}
                      </span>
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────────────────── Product showcase ───────────────────────── */

export function Showcase() {
  const { d } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-15% 0px" });
  const reduce = useReducedMotion();
  const screens = [<ScreenChoose key="a" />, <ScreenFollow key="b" />, <ScreenFollow key="c" called />];
  return (
    <section id="showcase" className="on-dark relative isolate scroll-mt-20 overflow-hidden bg-night py-24 text-white sm:py-32" aria-labelledby="showcase-title">
      <div aria-hidden="true" className="dot-field absolute inset-0 -z-10" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[radial-gradient(60%_60%_at_50%_100%,rgb(14_185_169/0.2),transparent)]" />
      <div className="wrap">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="showcase-title" className="text-3xl text-white">
            {d.landing.showcaseTitle}
          </h2>
          <p className="mt-4 text-lg text-white/65">{d.landing.showcaseLead}</p>
        </div>
        <div ref={ref} className="no-scrollbar -mx-5 mt-16 flex snap-x snap-mandatory gap-6 overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:grid-cols-3 md:items-end md:overflow-visible md:px-0">
          {screens.map((s, i) => (
            <motion.div
              key={i}
              className={`w-[16.5rem] shrink-0 snap-center md:w-auto ${i === 1 ? "md:-translate-y-10" : ""}`}
              initial={{ opacity: 0, y: 60 }}
              animate={inView || reduce ? { opacity: 1, y: 0 } : undefined}
              transition={{ duration: 0.9, ease: ease.out, delay: i * 0.12 }}
            >
              <Phone title={d.landing.screens[i]}>{s}</Phone>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Benefits ───────────────────────── */

function Item({ t, desc }: { t: string; desc: string }) {
  return (
    <li className="flex gap-4 py-4">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-mint-soft text-teal-deep">
        <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
      </span>
      <div>
        <p className="font-semibold">{t}</p>
        <p className="text-muted">{desc}</p>
      </div>
    </li>
  );
}

export function Benefits() {
  const { d } = useI18n();
  const [queue, setQueue] = useState({ current: 43, waiting: [44, 45, 46] });
  const callNext = () =>
    setQueue((q) =>
      q.waiting.length === 0
        ? { current: 43, waiting: [44, 45, 46] }
        : { current: q.waiting[0], waiting: [...q.waiting.slice(1), q.waiting[q.waiting.length - 1] + 1].slice(0, 3) },
    );
  const pad = (n: number) => `A-${String(n).padStart(3, "0")}`;


  return (
    <section id="benefits" className="scroll-mt-20 py-24 sm:py-32" aria-labelledby="benefits-title">
      <div className="wrap">
        <h2 id="benefits-title" className="max-w-[18ch] text-3xl">
          {d.landing.benefitsTitle}
        </h2>
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl bg-surface p-6 ring-1 ring-line sm:p-8">
            <p className="flex items-center gap-2 font-display text-xl font-semibold">
              <Clock3 className="size-5 text-teal-ink" aria-hidden="true" />
              {d.landing.citizens}
            </p>
            <ul className="mt-4 divide-y divide-line">
              {d.landing.citizenItems.map((x) => (
                <Item key={x.t} t={x.t} desc={x.d} />
              ))}
            </ul>
          </div>
          <div className="grid gap-4 rounded-xl bg-surface p-6 ring-1 ring-line sm:p-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <div>
              <p className="flex items-center gap-2 font-display text-xl font-semibold">
                <Users className="size-5 text-teal-ink" aria-hidden="true" />
                {d.landing.institutions}
              </p>
              <ul className="mt-4 divide-y divide-line">
                {d.landing.institutionItems.map((x) => (
                  <Item key={x.t} t={x.t} desc={x.d} />
                ))}
              </ul>
            </div>
            {/* A working miniature of the counter console */}
            <div className="on-dark self-start rounded-lg bg-night p-4 text-white">
              <div className="flex items-center justify-between text-xs text-white/60">
                <span>{d.operator.current}</span>
                <span className="rounded-full bg-white/10 px-2 py-0.5">{d.landing.boardDemo}</span>
              </div>
              <RollingNumber value={pad(queue.current)} className="numeral mt-2 text-5xl " />
              <button type="button" onClick={callNext} className={buttonClass("glow", "md", "mt-4 w-full")}>
                <BellRing className="size-4" aria-hidden="true" />
                {d.landing.consoleNext}
              </button>
              <ul className="mt-4 space-y-1.5">
                <AnimatePresence initial={false} mode="popLayout">
                  {queue.waiting.map((n, i) => (
                    <motion.li
                      key={n}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ duration: 0.3, ease: ease.out }}
                      className="flex items-center justify-between rounded-md bg-white/[0.05] px-3 py-2 text-sm"
                    >
                      <span className="numeral ">{pad(n)}</span>
                      <span className="tnum text-xs text-white/55">{d.common.minutes(4 + i * 6)}</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Closing ───────────────────────── */

export function Closing() {
  const { d, dir, lang } = useI18n();
  const { user } = useAuth();
  // The signature line is always the other script: Arabic under a Latin heading, French under an Arabic one.
  const sig = lang === "ar" ? { lang: "fr", dir: "ltr" as const, text: "Votre temps compte. Une nouvelle façon d’attendre." } : { lang: "ar", dir: "rtl" as const, text: "وقتك يستحق الأفضل." };
  return (
    <section className="on-dark relative isolate overflow-hidden bg-night text-white" aria-labelledby="close-title">
      <div aria-hidden="true" className="dot-field absolute inset-0 -z-10" />
      <span
        aria-hidden="true"
        className="numeral pointer-events-none absolute -bottom-[0.18em] -end-[0.04em] -z-10 text-[clamp(12rem,34vw,30rem)]  text-white/[0.035]"
        dir="ltr"
      >
        042
      </span>
      <div className="wrap py-24 sm:py-32">
        <h2 id="close-title" className="text-3xl text-white">
          {d.brand.slogan}
        </h2>
        <p lang={sig.lang} dir={sig.dir} style={{ textAlign: dir === "rtl" ? "right" : "left" }} className="mt-3 text-2xl text-mint">
          {sig.text}
        </p>
        <div className="mt-14 flex flex-col gap-6 border-t border-white/12 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-xl font-semibold">{d.landing.closeTitle}</p>
            <p className="mt-1 text-white/65">{d.landing.closeLead}</p>
          </div>
          <ButtonLink
            href={user ? "/app" : "/register"}
            variant="glow"
            size="lg"
            trailing={<ArrowRight className="size-[18px]" aria-hidden="true" />}
          >
            {d.landing.ctaTicket}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
