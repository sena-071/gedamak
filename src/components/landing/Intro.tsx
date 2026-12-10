"use client";

import { motion, useInView, useReducedMotion } from "motion/react";
import { Globe2, MonitorSmartphone, Pause, Play, ShieldCheck, SkipForward } from "lucide-react";
import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { pad, useDemoQueue } from "./demo";

const ICONS = [MonitorSmartphone, Globe2, ShieldCheck];

/**
 * The short product introduction between the two cinematic heroes: what
 * GEDAMAK is in one sentence, three facts, and the illustrative call board
 * playing a queue (labelled as a demonstration, with pause and step controls).
 */
export function Intro() {
  const { d } = useI18n();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, margin: "-15% 0px" });
  const live = useInView(ref, { margin: "0px" });
  const [paused, setPaused] = useState(false);
  const q = useDemoQueue(live && !paused && !reduce);
  const show = inView || reduce;

  return (
    <section ref={ref} id="discover" aria-labelledby="intro-title" className="relative isolate py-24 sm:py-32">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-px bg-[linear-gradient(90deg,transparent,rgb(0_223_219/0.35),transparent)]" />
      <div className="wrap grid gap-14 lg:grid-cols-12 lg:items-center lg:gap-10">
        <div className="lg:col-span-5">
          <motion.p
            className="label text-teal"
            initial={{ opacity: 0, y: 10 }}
            animate={show ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.6, ease: ease.out }}
          >
            {d.landing.introKicker}
          </motion.p>
          <h2 id="intro-title" className="mt-4 text-3xl">
            <span className="block overflow-hidden pb-[0.08em]">
              <motion.span
                className="block"
                initial={{ y: "105%" }}
                animate={show ? { y: "0%" } : undefined}
                transition={{ duration: 0.9, ease: ease.out, delay: 0.05 }}
              >
                {d.landing.introTitle}
              </motion.span>
            </span>
          </h2>
          <motion.p
            className="lead mt-5 max-w-[32rem]"
            initial={{ opacity: 0, y: 12 }}
            animate={show ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.8, ease: ease.out, delay: 0.15 }}
          >
            {d.landing.introLead}
          </motion.p>
          <ul className="mt-8 space-y-3">
            {d.landing.introFacts.map((f, i) => {
              const Icon = ICONS[i];
              return (
                <motion.li
                  key={f}
                  className="flex items-center gap-3 text-sm text-ink-2"
                  initial={{ opacity: 0, x: -10 }}
                  animate={show ? { opacity: 1, x: 0 } : undefined}
                  transition={{ duration: 0.6, ease: ease.out, delay: 0.25 + i * 0.08 }}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] text-teal glass">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {f}
                </motion.li>
              );
            })}
          </ul>
        </div>

        {/* Illustrative call board */}
        <motion.div
          className="rounded-[24px] p-4 glass sm:p-6 lg:col-span-7"
          initial={{ opacity: 0, y: 30 }}
          animate={show ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 1, ease: ease.out, delay: 0.2 }}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-ink">{d.landing.boardLabel}</span>
            <div className="flex items-center gap-1">
              <span className="label me-1 rounded-full bg-white/[0.05] px-2.5 py-1 ring-1 ring-inset ring-line">{d.landing.boardDemo}</span>
              <button
                type="button"
                onClick={q.step}
                className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink"
                aria-label={d.landing.advance}
                title={d.landing.advance}
              >
                <SkipForward className="flip-rtl size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink"
                aria-label={paused ? d.common.play : d.common.pause}
                aria-pressed={paused}
              >
                {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
              </button>
            </div>
          </div>
          <ul className="grid gap-2.5">
            {q.counters.map((n, i) => {
              const active = i === q.calling;
              const mine = q.turn && active;
              return (
                <li
                  key={i}
                  className={`led-field relative flex items-center justify-between gap-3 overflow-hidden rounded-[16px] bg-[#020a16] px-4 py-3.5 ring-1 ring-inset transition-[box-shadow] duration-500 sm:px-6 sm:py-4 ${
                    mine ? "shadow-[0_0_44px_-12px_rgb(0_223_219/0.9)] ring-teal" : active ? "ring-teal/45" : "ring-white/[0.06]"
                  }`}
                >
                  <span className={`text-sm ${active ? "text-ink" : "text-muted"}`}>
                    {d.landing.counter(i + 1)}
                    {active && <span className="ms-1.5 text-teal">· {d.landing.calling}</span>}
                  </span>
                  <RollingNumber
                    value={`A-${pad(n)}`}
                    className={`numeral text-[1.75rem] sm:text-[2.5rem] ${mine ? "text-ice" : active ? "text-teal" : "text-teal/45"}`}
                  />
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-[16px] bg-white/[0.03] px-4 py-3 ring-1 ring-inset ring-line sm:px-6">
            <span className="text-sm text-muted">{d.landing.yourNumber}</span>
            <span className="flex items-baseline gap-3">
              <span className="numeral text-xl text-ice">A-042</span>
              <span className="text-sm text-teal">{q.turn ? d.landing.yourTurn : `${q.ahead} ${d.landing.ahead}`}</span>
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
