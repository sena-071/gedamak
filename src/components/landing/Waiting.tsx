"use client";

import Image from "next/image";
import { motion, useInView, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { ListOrdered, MapPin, Ticket, Timer } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { WaitingHandle, WaitingLabels } from "@/components/three/waiting-scene";
import { sceneBox, type Box } from "@/components/three/waiting-box";

/*
 * "Waiting belongs to the past": the section after the introduction, told in
 * three acts on one pinned stage. A muted waiting room (people queueing at a
 * counter whose board does not move, paper tickets in the air, a clock running
 * fast) dissolves; its tickets become light and stream into a phone; the phone
 * shows the ticket counting down while people wait at a café, at home, in a
 * park. The scene is three.js (waiting-scene.ts) and fits itself into the slot
 * the layout leaves for it, so the copy can sit on either side or below.
 *
 * With reduced motion, or without WebGL, the same three acts are laid out as
 * an editorial sequence of stills rendered from the scene.
 */

const ACTS = [0, 0.34, 0.62];
const actAt = (p: number) => (p >= ACTS[2] ? 2 : p >= ACTS[1] ? 1 : 0);
/** Where each act sits on the track, for the rail's buttons. */
const ACT_AT = [0.1, 0.5, 0.86];
const ICONS = [Ticket, ListOrdered, Timer, MapPin];
/** Stills rendered from the scene itself; the last one carries the phone's words, so there is one per language. */
const stillsFor = (lang: string) => ["/images/waiting/act-1.webp", "/images/waiting/act-2.webp", `/images/waiting/act-3-${lang}.webp`];

export function Waiting() {
  const { d, dir, lang } = useI18n();
  const stills = stillsFor(lang);
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const handle = useRef<WaitingHandle | null>(null);
  const progress = useRef(0);
  const enter = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const [gl, setGl] = useState<"idle" | "ok" | "none">("idle");
  const [still, setStill] = useState(false);
  const [act, setAct] = useState(0);

  const { scrollYProgress } = useScroll({
    target: track,
    offset: ["start start", "end end"],
  });
  const { scrollYProgress: entry } = useScroll({
    target: track,
    offset: ["start end", "start start"],
  });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    progress.current = v;
    const a = actAt(v);
    setAct((prev) => (prev === a ? prev : a));
  });
  useMotionValueEvent(entry, "change", (v) => (enter.current = v));

  // The light: grey daylight in the room, then sapphire and turquoise
  const grade = useTransform(scrollYProgress, [0.34, 0.6], [0, 1]);
  const mutedOpacity = useTransform([entry, grade], ([e, g]: number[]) => Math.min(1, e * 1.4) * (1 - g));
  const sweepScale = useTransform(scrollYProgress, [0.38, 0.62], [0.15, 1.25]);
  const sweepOpacity = useTransform(scrollYProgress, [0.38, 0.48, 0.66], [0, 1, 0.45]);
  const titleColor = useTransform(scrollYProgress, [0.32, 0.6], ["#aeb8c5", "#f1f7ff"]);
  const railFill = useTransform(scrollYProgress, [0, 0.97], [0, 1]);
  const demo = useTransform(scrollYProgress, [0.62, 0.7], [0, 1]);

  const head = useRef<HTMLDivElement>(null);
  const headIn = useInView(head, { once: true, margin: "-10% 0px" });

  const labels = useMemo<WaitingLabels>(
    () => ({
      wordmark: d.brand.name,
      title: d.landing.ticket3d.title,
      demo: d.landing.boardDemo,
      position: d.landing.ticket3d.position,
      eta: d.landing.ticket3d.eta,
      live: d.landing.ticket3d.live,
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

  // The still version for reduced motion; three.js only when the stage is near.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el || still) return;
    let cancelled = false;
    const io = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting || handle.current || !canvas.current) return;
        io.disconnect();
        try {
          const { createWaiting } = await import("@/components/three/waiting-scene");
          if (cancelled || !canvas.current) return;
          const h = createWaiting({
            canvas: canvas.current,
            getProgress: () => progress.current,
            getEnter: () => enter.current,
            getPointer: () => pointer.current,
            getSlot: () => slot.current?.getBoundingClientRect() ?? null,
            onLost: () => setGl("none"),
            labels: live.current.labels,
            rtl: live.current.rtl,
          });
          if (!h) {
            setGl("none");
            return;
          }
          handle.current = h;
          setGl("ok");
        } catch {
          if (!cancelled) setGl("none");
        }
      },
      { rootMargin: "150% 0px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      handle.current?.dispose();
      handle.current = null;
    };
  }, [still]);

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top: top + (el.offsetHeight - window.innerHeight) * ACT_AT[i],
      behavior: "smooth",
    });
  };

  const acts = d.landing.waitActs;
  const words = d.landing.waitTitle.split(" ");
  const showStill = still || gl === "none";

  return (
    <section
      id="waiting"
      aria-labelledby={showStill ? "wait-title-still" : "wait-title"}
      className="relative isolate [--gx:50%] [--gy:40%] lg:[--gx:66%] lg:[--gy:50%] lg:rtl:[--gx:34%]"
    >
      {/* ── The pinned story ── */}
      <div ref={track} className={showStill ? "hidden" : "relative h-[400vh] lg:h-[420vh] motion-reduce:hidden"}>
        <div
          className="sticky top-0 h-svh overflow-hidden bg-night"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            pointer.current = {
              x: (e.clientX - r.left) / r.width - 0.5,
              y: (e.clientY - r.top) / r.height - 0.5,
            };
          }}
          onPointerLeave={() => (pointer.current = { x: 0, y: 0 })}
        >
          {/* Grounds: the brand's night underneath, the grey room over it, a light that opens as the room goes */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(55%_60%_at_var(--gx)_var(--gy),rgb(18_61_128/0.5),transparent_72%),radial-gradient(34%_36%_at_var(--gx)_calc(var(--gy)+12%),rgb(0_223_219/0.11),transparent_70%),linear-gradient(180deg,#041020,#061730_62%,#081c38)]"
          />
          <motion.div
            aria-hidden="true"
            style={{ opacity: mutedOpacity }}
            className="absolute inset-0 bg-[radial-gradient(70%_68%_at_var(--gx)_var(--gy),#29313c_0%,#171d25_46%,#0b1017_100%)]"
          />
          <motion.div
            aria-hidden="true"
            style={{ scale: sweepScale, opacity: sweepOpacity }}
            className="absolute start-[var(--gx)] top-[var(--gy)] size-[130vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(22_139_255/0.3),rgb(0_223_219/0.07)_55%,transparent)] rtl:translate-x-1/2"
          />
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[16vh] bg-gradient-to-b from-night to-transparent" />

          {/* Until the scene draws, its first act as a still */}
          <div aria-hidden="true" className={`absolute inset-0 transition-opacity duration-1000 ${gl === "ok" ? "opacity-0" : "opacity-100"}`}>
            <SlotStill slot={slot} src={stills[0]} rtl={dir === "rtl"} />
          </div>
          <canvas ref={canvas} aria-hidden="true" className={`absolute inset-0 h-full w-full transition-opacity duration-1000 ${gl === "ok" ? "opacity-100" : "opacity-0"}`} />

          <div className="wrap relative flex h-full flex-col pb-5 pt-[4.75rem] lg:grid lg:grid-cols-12 lg:gap-8 lg:pb-10 lg:pt-28">
            {/* Copy */}
            <div className="contents lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
              <div ref={head} className="order-1">
                <motion.h2
                  id="wait-title"
                  style={{ color: titleColor }}
                  className="max-w-[15ch] text-[clamp(1.75rem,1.2rem+2.4vw,3.5rem)] leading-[1.04] tracking-[-0.04em] rtl:leading-[1.35] rtl:tracking-normal"
                >
                  {words.map((w, i) => (
                    <Fragment key={i}>
                      <span className="inline-block overflow-hidden pb-[0.1em] align-bottom">
                        <span
                          className="inline-block transition-[transform,opacity] duration-[900ms] ease-[var(--ease-out)]"
                          style={{
                            transform: headIn ? "translateY(0)" : "translateY(105%)",
                            opacity: headIn ? 1 : 0,
                            transitionDelay: `${120 + i * 70}ms`,
                          }}
                        >
                          {w}
                        </span>
                      </span>
                      {i < words.length - 1 && " "}
                    </Fragment>
                  ))}
                </motion.h2>
                <p
                  className="mt-3 max-w-[34rem] text-[0.95rem] leading-relaxed text-ink-2 transition-[opacity,transform] delay-500 duration-700 ease-[var(--ease-out)] lg:mt-5 lg:text-lg [@media(max-height:720px)]:max-lg:hidden"
                  style={{
                    opacity: headIn ? 1 : 0,
                    transform: headIn ? "none" : "translateY(10px)",
                  }}
                >
                  {d.landing.waitLead}
                </p>
              </div>

              <div className="order-3 grid lg:my-8">
                {acts.map((a, i) => {
                  const state = i === act ? 0 : i < act ? -1 : 1;
                  return (
                    <div key={a.k} className={`col-start-1 row-start-1 ${state === 0 ? "" : "pointer-events-none"}`} aria-current={state === 0 ? "step" : undefined}>
                      <Mask state={state}>
                        <p className="flex items-center gap-2.5 text-sm text-muted">
                          <span className="numeral text-teal">0{i + 1}</span>
                          <span aria-hidden="true" className="h-px w-6 bg-line-strong" />
                          {a.k}
                        </p>
                      </Mask>
                      <h3 className="mt-2 max-w-[24ch] text-xl text-ink lg:mt-3 lg:text-2xl" style={{ fontWeight: "var(--font-weight-semibold)" }}>
                        <Mask state={state} delay={70}>
                          {a.t}
                        </Mask>
                      </h3>
                      {a.d && (
                        <Mask state={state} delay={140}>
                          <p className="mt-2 max-w-[44ch] text-sm leading-relaxed text-muted lg:mt-3 lg:text-base">{a.d}</p>
                        </Mask>
                      )}
                      {i === 2 && (
                        <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2.5 lg:mt-6 lg:gap-y-5">
                          {d.landing.waitFeatures.map((f, n) => {
                            const Icon = ICONS[n];
                            return (
                              <li key={f.t}>
                                <Mask state={state} delay={140 + n * 70}>
                                  <span className="flex items-start gap-2.5 lg:gap-3">
                                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-teal/10 text-teal ring-1 ring-teal/25 lg:size-8">
                                      <Icon className="size-3.5 lg:size-4" aria-hidden="true" />
                                    </span>
                                    <span className="min-w-0">
                                      <span
                                        className="block text-sm text-ink"
                                        style={{
                                          fontWeight: "var(--font-weight-semibold)",
                                        }}
                                      >
                                        {f.t}
                                      </span>
                                      <span className="mt-0.5 hidden text-sm leading-snug text-muted lg:block">{f.d}</span>
                                    </span>
                                  </span>
                                </Mask>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* The three acts, as a rail you can also use to jump */}
              <nav aria-label={d.landing.waitRail} className="order-4 mt-4 lg:mt-0">
                <ol className="grid grid-cols-3 gap-2">
                  {acts.map((a, i) => (
                    <li key={a.k}>
                      <button
                        type="button"
                        onClick={() => go(i)}
                        aria-current={i === act ? "step" : undefined}
                        className={`group flex min-h-11 w-full flex-col justify-end gap-2 rounded-sm text-start text-xs transition-colors duration-300 ${i === act ? "text-ink" : "text-muted hover:text-ink-2"}`}
                      >
                        <span className="truncate">{a.k}</span>
                        <span aria-hidden="true" className="relative block h-0.5 overflow-hidden rounded-full bg-line-strong">
                          <RailFill fill={railFill} i={i} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
            </div>

            {/* The slot the scene fills */}
            <div ref={slot} aria-hidden="true" className="relative order-2 my-3 min-h-0 flex-1 lg:col-span-7 lg:my-0 lg:mb-4">
              <motion.p
                style={{ opacity: demo }}
                className="absolute bottom-0 end-0 inline-flex items-center gap-2 rounded-full py-1.5 pe-3.5 ps-2.5 text-xs text-muted glass lg:bottom-2"
              >
                <span className="size-1.5 rounded-full bg-teal shadow-[0_0_10px_rgb(0_223_219/0.9)]" />
                {d.landing.boardDemo}
              </motion.p>
            </div>
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[10vh] bg-gradient-to-t from-surface/70 to-transparent" />
        </div>
      </div>

      {/* ── Still version ── */}
      <div
        className={
          showStill ? "bg-[linear-gradient(180deg,#041020,#081c38)] py-24 sm:py-32" : "hidden bg-[linear-gradient(180deg,#041020,#081c38)] py-24 motion-reduce:block sm:py-32"
        }
      >
        <div className="wrap">
          <h2 id="wait-title-still" className="max-w-[15ch] text-4xl rtl:leading-[1.35]">
            {d.landing.waitTitle}
          </h2>
          <p className="lead mt-5 max-w-[34rem]">{d.landing.waitLead}</p>
          <ol className="mt-16 space-y-20 sm:mt-20 sm:space-y-24">
            {acts.map((a, i) => (
              <li key={a.k} className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
                <div className={`relative lg:col-span-7 ${i === 1 ? "lg:order-2" : ""}`}>
                  <div
                    aria-hidden="true"
                    className={`absolute inset-[6%] -z-10 rounded-full blur-3xl ${i === 0 ? "bg-[#2a323d]/80" : "bg-[radial-gradient(closest-side,rgb(22_139_255/0.35),rgb(0_223_219/0.1),transparent)]"}`}
                  />
                  <Image src={stills[i]} alt={d.landing.waitArt[i]} width={1170} height={1098} sizes="(min-width: 1024px) 56vw, 100vw" className="h-auto w-full" />
                </div>
                <div className="lg:col-span-5">
                  <p className="flex items-center gap-2.5 text-sm text-muted">
                    <span className="numeral text-teal">0{i + 1}</span>
                    <span aria-hidden="true" className="h-px w-6 bg-line-strong" />
                    {a.k}
                  </p>
                  <h3 className="mt-3 max-w-[24ch] text-2xl">{a.t}</h3>
                  {a.d && <p className="mt-3 max-w-[44ch] text-muted">{a.d}</p>}
                  {i === 2 && (
                    <ul className="mt-6 grid gap-5 sm:grid-cols-2">
                      {d.landing.waitFeatures.map((f, n) => {
                        const Icon = ICONS[n];
                        return (
                          <li key={f.t} className="flex items-start gap-3">
                            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-teal/10 text-teal ring-1 ring-teal/25">
                              <Icon className="size-4" aria-hidden="true" />
                            </span>
                            <span>
                              <span className="block text-sm font-semibold text-ink">{f.t}</span>
                              <span className="mt-0.5 block text-sm leading-snug text-muted">{f.d}</span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {i === 2 && (
                    <p className="mt-6 inline-flex items-center gap-2 rounded-full py-1.5 pe-3.5 ps-2.5 text-xs text-muted glass">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-teal" />
                      {d.landing.boardDemo}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/** A line of copy that slides in from under a mask when its act comes, and out above it when the act goes. */
function Mask({ state, delay = 0, children }: { state: -1 | 0 | 1; delay?: number; children: ReactNode }) {
  return (
    <span className="-mb-[0.14em] block overflow-hidden pb-[0.14em]">
      <span
        className="block transition-[transform,opacity] duration-[800ms] ease-[var(--ease-out)]"
        style={{
          transform: state === 0 ? "translateY(0)" : `translateY(${state < 0 ? -105 : 105}%)`,
          opacity: state === 0 ? 1 : 0,
          transitionDelay: state === 0 ? `${delay}ms` : "0ms",
          transitionDuration: state === 0 ? undefined : "450ms",
        }}
      >
        {children}
      </span>
    </span>
  );
}

function RailFill({ fill, i }: { fill: MotionValue<number>; i: number }) {
  const x = useTransform(fill, [ACTS[i], i < 2 ? ACTS[i + 1] : 1], [0, 1]);
  return <motion.span className="absolute inset-0 origin-left rounded-full bg-teal rtl:origin-right" style={{ scaleX: x }} />;
}

/** The first act's still, placed where the scene will draw, until three.js is ready. */
function SlotStill({ slot, src, rtl }: { slot: RefObject<HTMLDivElement | null>; src: string; rtl: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<Box | null>(null);
  useEffect(() => {
    const el = slot.current;
    const own = box.current;
    if (!el || !own) return;
    const sync = () => setRect(sceneBox(el.getBoundingClientRect(), own.getBoundingClientRect(), rtl));
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    ro.observe(own);
    return () => ro.disconnect();
  }, [slot, rtl]);
  return (
    <div ref={box} className="absolute inset-0">
      {rect && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="absolute object-contain" style={rect} />
      )}
    </div>
  );
}
