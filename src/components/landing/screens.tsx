"use client";

import { AnimatePresence, motion } from "motion/react";
import { BellRing, Check, Signal, Wifi } from "lucide-react";
import { Wordmark } from "@/components/brand/Logo";
import { CategoryMark } from "@/components/ui/bits";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";

/*
 * The GEDAMAK app as it appears inside the landing page phones. These are
 * illustrative screens (the landing labels them as a demonstration); they are
 * driven by props so a scroll position or the demo board can play them.
 */

export const DEMO_NUMBER = "A-042";

export function StatusBar({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`flex h-10 shrink-0 items-end justify-between px-6 pb-1 text-[0.6875rem] font-semibold ${dark ? "text-white" : "text-ink"}`} dir="ltr">
      <span className="tnum">09:41</span>
      <span className="flex items-center gap-1">
        <Signal className="size-3" aria-hidden="true" />
        <Wifi className="size-3" aria-hidden="true" />
        <span className="ms-0.5 inline-block h-2.5 w-5 rounded-[3px] ring-1 ring-current">
          <span className="m-[1.5px] block h-[calc(100%-3px)] w-3/4 rounded-[1.5px] bg-current" />
        </span>
      </span>
    </div>
  );
}

function AppBar({ title, dark = false }: { title: string; dark?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 pb-2 pt-1">
      <Wordmark tone={dark ? "dark" : "light"} height={9} />
      <span className={`truncate ps-3 text-[0.6875rem] font-semibold ${dark ? "text-white/65" : "text-muted"}`}>{title}</span>
    </div>
  );
}

/** Step 1: an institution and its services; `picked` highlights one with a tap. */
export function ScreenServices({ picked = 0, tap = false }: { picked?: number | null; tap?: boolean }) {
  const { d } = useI18n();
  const services = d.landing.sectors[0].s;
  const waits = [4, 1, 0];
  return (
    <div className="flex h-full flex-col bg-paper">
      <StatusBar />
      <AppBar title={d.landing.screens[0]} />
      <div className="space-y-2 px-3.5 pt-1">
        <div className="flex items-center gap-2.5 rounded-[14px] bg-surface p-3 ring-1 ring-line">
          <CategoryMark category="government" size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{d.landing.demoInstitution}</p>
            <p className="text-[0.6875rem] text-muted">{d.categories.government}</p>
          </div>
        </div>
        {services.map((s, i) => {
          const on = i === picked;
          return (
            <div key={s} className={`relative rounded-[14px] p-3 transition-colors duration-500 ${on ? "bg-navy text-white" : "bg-surface ring-1 ring-line"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{s}</span>
                <span className={`numeral rounded-md px-1.5 py-0.5 text-xs  ${on ? "bg-white/10 text-mint" : "bg-sand text-ink-2"}`}>
                  {String.fromCharCode(65 + i)}
                </span>
              </div>
              <p className={`mt-1 text-[0.6875rem] ${on ? "text-white/65" : "text-muted"}`}>{d.institution.waiting(waits[i])}</p>
              {on && (
                <span className="relative mt-2.5 flex h-8 items-center justify-center rounded-md bg-teal text-xs font-semibold text-night">
                  {d.institution.take}
                  {tap && (
                    <motion.span
                      className="absolute size-10 rounded-full border-2 border-white"
                      initial={{ scale: 0.3, opacity: 0.9 }}
                      animate={{ scale: 2.2, opacity: 0 }}
                      transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 0.5, ease: ease.out }}
                    />
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Step 2: the confirmation the moment a number is issued. */
export function ScreenIssued() {
  const { d } = useI18n();
  return (
    <div className="flex h-full flex-col bg-paper">
      <StatusBar />
      <AppBar title={d.landing.screens[1]} />
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-16 text-center">
        <motion.span
          className="grid size-16 place-items-center rounded-full bg-teal text-night"
          initial={{ scale: 0.4 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 20 }}
        >
          <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.2 }} />
          </svg>
        </motion.span>
        <p className="font-display mt-5 text-lg font-semibold">{d.landing.issuedNote(DEMO_NUMBER)}</p>
        <p className="mt-1 text-xs text-muted">
          {d.landing.demoInstitution} · {d.landing.demoService}
        </p>
      </div>
    </div>
  );
}

/** The compact pass shown inside the app. */
export function MiniTicket({ called = false, ahead = 3, number = DEMO_NUMBER }: { called?: boolean; ahead?: number; number?: string }) {
  const { d, num } = useI18n();
  return (
    <div
      className="on-dark overflow-hidden rounded-[18px] p-4 text-white shadow-float transition-[background] duration-700"
      style={{ background: called ? "linear-gradient(158deg, #00b8c4 0%, #0d7fb0 34%, #123d80 78%, #081c38 100%)" : "linear-gradient(158deg, #1b4f9e 0%, #123d80 34%, #081c38 78%, #061730 100%)" }}
    >
      <div className="flex items-center justify-between">
        <Wordmark tone="dark" height={8} />
        <span className="inline-flex items-center gap-1 text-[0.625rem] text-mint">
          <span className="size-1.5 rounded-full bg-mint" />
          {d.common.live}
        </span>
      </div>
      <p className="mt-3 text-[0.6875rem] text-white/60">{d.landing.demoService}</p>
      <div className="flex items-end justify-between">
        <RollingNumber value={number} className="numeral text-[2.4rem]  leading-none" />
        <AnimatePresence initial={false}>
          {!called && (
            <motion.div key="ahead" className="mb-0.5 text-end" exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
              <RollingNumber value={num(ahead)} className="numeral text-xl  text-mint" />
              <p className="text-[0.625rem] text-white/60">{d.ticket.ahead}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {called ? (
          <motion.div
            key="called"
            className="mt-3 rounded-[10px] bg-white p-2.5 text-night"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: ease.out }}
          >
            <p className="font-display text-sm font-semibold">{d.status.called}</p>
            <p className="text-[0.6875rem] text-ink-2">{d.landing.goTo(2)}</p>
          </motion.div>
        ) : (
          <motion.div key="rail" className="mt-3 grid grid-cols-4 gap-1" exit={{ opacity: 0 }}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-1 rounded-full ${i === 0 ? "bg-teal" : "bg-white/15"}`} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Step 3 and 4: following the queue, then being called. */
export function ScreenLive({ ahead = 3, called = false, current = "A-039" }: { ahead?: number; called?: boolean; current?: string }) {
  const { d } = useI18n();
  return (
    <div className={`flex h-full flex-col transition-colors duration-700 ${called ? "bg-mint-soft" : "bg-paper"}`}>
      <StatusBar />
      <AppBar title={d.landing.screens[called ? 2 : 1]} />
      <div className="px-3.5 pt-1">
        <MiniTicket called={called} ahead={ahead} />
        <div className="mt-3 flex items-center justify-between rounded-[12px] bg-surface px-3 py-2.5 text-xs ring-1 ring-line">
          <span className="text-muted">{d.ticket.current}</span>
          <RollingNumber value={called ? DEMO_NUMBER : current} className="numeral text-sm " />
        </div>
        <AnimatePresence>
          {(called || ahead <= 1) && (
            <motion.div
              className="mt-3 flex items-center gap-2 rounded-[12px] bg-teal/15 p-3 text-xs font-semibold text-teal-deep"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: ease.out }}
            >
              <BellRing className="size-4 shrink-0" aria-hidden="true" />
              {called ? d.notif.ticket_called(DEMO_NUMBER) : d.landing.nextUp}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** A small "done" glyph for floating chips. */
export function DoneDot() {
  return (
    <span className="grid size-6 place-items-center rounded-full bg-teal text-night">
      <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
    </span>
  );
}
