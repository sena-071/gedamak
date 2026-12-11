"use client";

import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { StoryHandle, StoryLabels } from "@/components/three/story-scene";
import { Steps } from "./Sections";

/*
 * "How it works" as the page's signature scroll sequence (desktop, motion
 * allowed, WebGL available): a pinned stage where a phone releases glass
 * cubes that converge into a modelled glass ticket, whose number resolves,
 * whose position counts down, and whose turn comes. The captions beside it are the real content and
 * stay readable as a list. Everywhere else the tabbed three steps stand in.
 * The whole sequence is labelled as an illustrative demonstration.
 */

const STOPS = [0, 0.3, 0.58, 0.84];
const stepAt = (p: number) => (p >= STOPS[3] ? 3 : p >= STOPS[2] ? 2 : p >= STOPS[1] ? 1 : 0);

export function Story() {
  const { d, dir } = useI18n();
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<StoryHandle | null>(null);
  const progress = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const [step, setStep] = useState(0);
  const [gl, setGl] = useState<"idle" | "ok" | "none">("idle");

  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    progress.current = v;
    const s = stepAt(v);
    setStep((prev) => (prev === s ? prev : s));
  });
  const rail = useTransform(scrollYProgress, [0, 0.95], [0, 1]);
  const stageOut = useTransform(scrollYProgress, [0.95, 1], [1, 0.35]);
  const hint = useTransform(scrollYProgress, [0, 0.05], [1, 0]);

  const labels = useMemo<StoryLabels>(
    () => ({
      wordmark: d.brand.name,
      institution: d.landing.demoInstitution,
      service: d.landing.demoService,
      waiting: d.institution.waiting(4),
      cta: d.landing.ctaTicket,
      demo: d.landing.boardDemo,
      title: d.landing.ticket3d.title,
      position: d.landing.ticket3d.position,
      eta: d.landing.ticket3d.eta,
      live: d.landing.ticket3d.live,
      stepWaiting: d.landing.ticket3d.waiting,
      stepSoon: d.landing.ticket3d.soon,
      stepTurn: d.landing.ticket3d.turn,
      ordinal: d.landing.ticket3d.ordinal,
      minutes: d.landing.ticket3d.minutes,
    }),
    [d],
  );
  const live = useRef({ labels, rtl: dir === "rtl" });
  useEffect(() => {
    live.current = { labels, rtl: dir === "rtl" };
    handle.current?.setLabels(labels, dir === "rtl");
  }, [labels, dir]);

  // three.js loads only when the story is about to be seen, on a large screen, with motion allowed.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const wide = window.matchMedia("(min-width: 1024px)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cancelled = false;
    const io = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting || handle.current || !wide.matches || still.matches || !canvas.current) return;
        io.disconnect();
        const { createStory } = await import("@/components/three/story-scene");
        if (cancelled || !canvas.current) return;
        const h = createStory({
          canvas: canvas.current,
          getProgress: () => progress.current,
          getPointer: () => pointer.current,
          labels: live.current.labels,
          rtl: live.current.rtl,
        });
        if (!h) {
          setGl("none");
          return;
        }
        handle.current = h;
        setGl("ok");
      },
      { rootMargin: "120% 0px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  const items = [...d.landing.steps, d.landing.stepTurn];

  return (
    <section id="how" className="relative scroll-mt-20" aria-labelledby={gl === "none" ? "how-title-alt" : "how-title"}>
      {/* The pinned story */}
      <div ref={track} className={gl === "none" ? "hidden" : "relative hidden h-[460vh] lg:block motion-reduce:!hidden"}>
        <div
          className="sticky top-0 h-svh overflow-hidden"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            pointer.current = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
          }}
          onPointerLeave={() => (pointer.current = { x: 0, y: 0 })}
        >
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_42rem_at_70%_50%,rgb(22_139_255/0.12),transparent_70%),radial-gradient(40rem_30rem_at_62%_62%,rgb(0_223_219/0.1),transparent_70%)] rtl:bg-[radial-gradient(60rem_42rem_at_30%_50%,rgb(22_139_255/0.12),transparent_70%),radial-gradient(40rem_30rem_at_38%_62%,rgb(0_223_219/0.1),transparent_70%)]" />
          <motion.canvas
            ref={canvas}
            aria-hidden="true"
            style={{ opacity: stageOut }}
            className={`absolute inset-y-0 end-0 h-full w-[64%] transition-[filter] duration-700 ${gl === "ok" ? "" : "invisible"}`}
          />

          <div className="wrap relative grid h-full grid-cols-12 items-center">
            <div className="col-span-5 xl:col-span-4">
              <p className="inline-flex items-center gap-2 rounded-full py-1.5 pe-3.5 ps-2.5 text-sm text-muted glass">
                <span className="size-1.5 rounded-full bg-teal shadow-[0_0_10px_rgb(0_223_219/0.9)]" aria-hidden="true" />
                {d.landing.boardDemo}
              </p>
              <h2 id="how-title" className="mt-6 text-3xl">
                {d.landing.stepsTitle}
              </h2>

              <div className="relative mt-10">
                <span aria-hidden="true" className="absolute inset-y-2 start-[17px] w-px bg-line" />
                <motion.span aria-hidden="true" className="absolute start-[17px] top-2 h-[calc(100%-1rem)] w-px origin-top bg-teal shadow-[0_0_8px_rgb(0_223_219/0.8)]" style={{ scaleY: rail }} />
                <ol className="space-y-1">
                  {items.map((s, n) => {
                    const on = n === step;
                    const done = n < step;
                    return (
                      <li key={s.t} className="relative flex gap-5 py-3" aria-current={on ? "step" : undefined}>
                        <span
                          className={`numeral relative grid size-[35px] shrink-0 place-items-center rounded-full text-sm ring-1 transition-[background-color,color,box-shadow] duration-500 ${
                            on ? "bg-teal text-night ring-teal shadow-[0_0_22px_-2px_rgb(0_223_219/0.8)]" : done ? "bg-surface text-teal ring-teal/50" : "bg-night text-muted ring-line"
                          }`}
                        >
                          {n + 1}
                        </span>
                        <span className="min-w-0 pt-1">
                          <span className={`block text-lg transition-colors duration-500 ${on ? "text-ink" : "text-muted"}`} style={{ fontWeight: "var(--font-weight-semibold)" }}>
                            {s.t}
                          </span>
                          <span
                            className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[var(--ease-out)] ${on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                          >
                            <span className="overflow-hidden">
                              <span className="block max-w-[42ch] pt-1.5 leading-relaxed text-muted">{s.d}</span>
                            </span>
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <motion.p style={{ opacity: hint }} className="mt-10 flex items-center gap-3 text-sm text-muted" aria-hidden="true">
                <span className="relative h-9 w-[22px] rounded-full ring-1 ring-line-strong">
                  <span className="absolute start-1/2 top-2 h-2 w-0.5 -translate-x-1/2 rounded-full bg-ink motion-safe:animate-[scroll-cue_1.8s_var(--ease-in-out)_infinite] rtl:translate-x-1/2" />
                </span>
                {d.landing.storyHint}
              </motion.p>
            </div>
          </div>
        </div>
      </div>

      {/* Light version */}
      <div className={gl === "none" ? "" : "lg:hidden motion-reduce:!block"}>
        <Steps embedded />
      </div>
    </section>
  );
}
