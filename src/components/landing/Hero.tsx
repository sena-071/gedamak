"use client";

import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { ArrowRight, Check, Pause, Play, SkipForward } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { WalletTicket } from "@/components/ticket/DigitalTicket";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Magnetic } from "@/components/ui/Magnetic";
import { RollingNumber } from "@/components/ui/RollingNumber";

/* ───────────── Illustrative queue engine (no backend data) ───────────── */

const MINE = 42;
const START = { next: 39, counters: [36, 38, 37], last: 1 };

function useDemoQueue(running: boolean) {
  const [s, setS] = useState(START);
  const [hold, setHold] = useState(0);

  const advance = useCallback(() => {
    setS((p) => {
      if (p.next > MINE) return START; // after the "your turn" moment, start again
      const k = (p.last + 1) % 3;
      const counters = p.counters.slice();
      counters[k] = p.next;
      return { next: p.next + 1, counters, last: k };
    });
  }, []);

  const turn = s.next > MINE;
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => {
      if (turn && hold < 1) setHold((h) => h + 1); // linger on "your turn"
      else {
        setHold(0);
        advance();
      }
    }, 2600);
    return () => clearTimeout(id);
  }, [running, s, turn, hold, advance]);

  return {
    counters: s.counters,
    calling: s.last,
    ahead: Math.max(0, MINE - s.next),
    turn,
    myCounter: turn ? s.last + 1 : null,
    step: () => {
      setHold(0);
      advance();
    },
  };
}

const pad = (n: number) => String(n).padStart(3, "0");

/* ───────────── Hero ───────────── */

export function Hero() {
  const { d } = useI18n();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const q = useDemoQueue(!paused && !reduce);

  // The light behind the ticket drifts toward a fine pointer.
  const lx = useSpring(useMotionValue(72), { stiffness: 40, damping: 20 });
  const ly = useSpring(useMotionValue(38), { stiffness: 40, damping: 20 });
  const light = useMotionTemplate`radial-gradient(48rem circle at ${lx}% ${ly}%, rgb(14 185 169 / 0.22), transparent 60%)`;

  const words = d.landing.heroTitle.split(" ");

  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="on-dark relative isolate flex flex-col overflow-hidden bg-night text-white lg:min-h-[calc(100svh-4rem-var(--banner,0px))]"
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        lx.set(55 + ((e.clientX - r.left) / r.width) * 30);
        ly.set(20 + ((e.clientY - r.top) / r.height) * 40);
      }}
    >
      <div aria-hidden="true" className="dot-field absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent_92%)]" />
      <motion.div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: light }} />
      {/* The clock arc of the logo, drawn once on load */}
      <svg aria-hidden="true" viewBox="0 0 400 400" className="pointer-events-none absolute -end-40 -top-28 -z-10 size-[44rem] max-lg:-end-72 max-lg:top-40">
        <motion.circle
          cx="200"
          cy="200"
          r="170"
          fill="none"
          stroke="rgb(94 227 211 / 0.12)"
          strokeWidth="26"
          strokeLinecap="round"
          transform="rotate(-90 200 200)"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 0.72 }}
          transition={{ duration: 2.2, ease: ease.out, delay: 0.3 }}
        />
      </svg>

      <div className="wrap grid flex-1 gap-12 pb-10 pt-12 sm:pt-16 lg:grid-cols-12 lg:items-center lg:gap-8 lg:py-10">
        <div className="lg:col-span-7">
          <motion.p
            className="inline-flex items-center gap-2.5 text-sm font-medium text-mint"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: ease.out }}
          >
            <span className="size-2 rounded-full bg-mint animate-pulse-dot" aria-hidden="true" />
            {d.landing.heroKicker}
          </motion.p>

          <h1 id="hero-title" className="mt-6 max-w-[14ch] text-4xl text-white">
            <span className="sr-only">{d.landing.heroTitle}</span>
            {words.map((w, i) => (
              <span key={`${w}-${i}`} className="inline-block overflow-hidden pb-[0.1em] align-bottom" aria-hidden="true">
                <motion.span
                  className="inline-block"
                  initial={{ y: "110%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 0.9, ease: ease.out, delay: 0.12 + i * 0.055 }}
                >
                  {w}
                  {i < words.length - 1 ? " " : ""}
                </motion.span>
              </span>
            ))}
          </h1>

          <motion.p
            className="mt-6 max-w-[34rem] text-lg text-white/70 sm:text-xl"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.55, ease: ease.out }}
          >
            {d.landing.heroLead}
          </motion.p>

          <motion.div
            className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.68, ease: ease.out }}
          >
            <Magnetic className="max-sm:w-full">
              <ButtonLink
                href={user ? "/app" : "/register"}
                variant="glow"
                size="lg"
                className="w-full sm:w-auto"
                trailing={<ArrowRight className="size-[18px]" aria-hidden="true" />}
              >
                {d.landing.ctaTicket}
              </ButtonLink>
            </Magnetic>
            <a href="#how" className={buttonClass("glass", "lg")}>
              {d.landing.ctaHow}
            </a>
          </motion.div>

          <motion.p
            className="mt-7 inline-flex items-center gap-2 text-sm text-white/65"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.85 }}
          >
            <span className="grid size-5 place-items-center rounded-full bg-teal/20 text-mint">
              <Check className="size-3" strokeWidth={3} aria-hidden="true" />
            </span>
            {d.landing.heroFact}
          </motion.p>
        </div>

        {/* The floating ticket — an illustrative pass driven by the demo board below */}
        <motion.div
          className="lg:col-span-5"
          initial={{ opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 1.1, delay: 0.25, ease: ease.out }}
        >
          <motion.div
            className="mx-auto w-full max-w-[25rem] lg:me-0"
            animate={paused || reduce ? { y: 0 } : { y: [0, -10, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          >
            <WalletTicket
              number={`A-${pad(MINE)}`}
              institution={d.landing.demoInstitution}
              service={d.landing.demoService}
              status={q.turn ? "called" : "waiting"}
              ahead={q.ahead}
              eta={q.ahead * 3}
              current={`A-${pad(q.counters[q.calling])}`}
              issuedAt="09:41"
              live="live"
              turnLine={q.myCounter ? d.landing.goTo(q.myCounter) : undefined}
              ground="var(--color-night)"
            />
          </motion.div>
        </motion.div>
      </div>

      {/* Call board */}
      <motion.div
        className="wrap pb-10"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.9, ease: ease.out }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3 text-xs text-white/60">
          <span className="font-semibold">{d.landing.boardLabel}</span>
          <div className="flex items-center gap-1">
            <span className="me-1 rounded-full bg-white/[0.06] px-2.5 py-1 ring-1 ring-inset ring-white/10">{d.landing.boardDemo}</span>
            <button
              type="button"
              onClick={q.step}
              className="grid size-11 place-items-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              aria-label={d.landing.advance}
              title={d.landing.advance}
            >
              <SkipForward className="flip-rtl size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="grid size-11 place-items-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              aria-label={paused ? d.common.play : d.common.pause}
              aria-pressed={paused}
            >
              {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
        <ul className="grid grid-cols-3 gap-2 sm:gap-3">
          {q.counters.map((n, i) => {
            const active = i === q.calling;
            const mine = q.turn && active;
            return (
              <li
                key={i}
                className={`led-field relative flex flex-col justify-between gap-1.5 overflow-hidden rounded-lg bg-[#06111d] px-3 py-3 ring-1 ring-inset transition-[box-shadow] duration-500 sm:flex-row sm:items-center sm:px-5 sm:py-3.5 ${
                  mine ? "shadow-[0_0_40px_-12px_rgb(14_185_169/0.9)] ring-teal" : active ? "ring-teal/45" : "ring-white/[0.07]"
                }`}
              >
                <span className={`text-xs sm:text-sm ${active ? "text-white" : "text-white/55"}`}>
                  {d.landing.counter(i + 1)}
                  {active && <span className="ms-1.5 text-mint max-sm:hidden">· {d.landing.calling}</span>}
                </span>
                <RollingNumber
                  value={`A-${pad(n)}`}
                  className={`numeral text-xl font-semibold sm:text-[2.125rem] ${mine ? "text-white" : active ? "text-mint" : "text-mint/50"}`}
                />
              </li>
            );
          })}
        </ul>
      </motion.div>
    </section>
  );
}
