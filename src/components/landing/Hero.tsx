"use client";

import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { Particles } from "@/components/three/Particles";
import { TicketScene } from "@/components/three/TicketScene";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Magnetic } from "@/components/ui/Magnetic";
import { ArtImage } from "./ArtImage";

/*
 * The cinematic hero. Its subject is the GEDAMAK glass ticket: the supplied
 * artwork paints first, then a modelled three.js ticket takes its place,
 * assembles itself and runs an illustrative queue (labelled as a demonstration
 * on the ticket), turning toward the pointer. Without WebGL or with reduced
 * motion the artwork stays, leaning toward the pointer in CSS.
 * Entrances are CSS keyframes, so the text and the image paint before hydration.
 */
export function Hero() {
  const { d, dir } = useI18n();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const pointer = useRef({ x: 0, y: 0, active: false });
  // true once the three.js ticket has drawn: it takes over from the artwork and its tilt
  const [gl, setGl] = useState(false);
  const side = dir === "rtl" ? -1 : 1;

  // Pointer, -0.5..0.5, smoothed
  const pxRaw = useMotionValue(0);
  const pyRaw = useMotionValue(0);
  const px = useSpring(pxRaw, { stiffness: 50, damping: 16 });
  const py = useSpring(pyRaw, { stiffness: 50, damping: 16 });

  // Scroll: the device recedes and turns away as the hero leaves
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const sScale = useTransform(scrollYProgress, [0, 1], [1, 0.84]);
  const sY = useTransform(scrollYProgress, [0, 1], [0, 140]);
  const sFade = useTransform(scrollYProgress, [0.5, 1], [1, 0.15]);

  const rotateY = useTransform(() => px.get() * 12 + scrollYProgress.get() * -10 * side);
  const rotateX = useTransform(() => -py.get() * 9 + scrollYProgress.get() * 12);

  // A light in the page itself follows the cursor
  const lx = useTransform(px, (v) => `${(v + 0.5) * 100}%`);
  const ly = useTransform(py, (v) => `${(v + 0.5) * 100}%`);
  const cursorLight = useMotionTemplate`radial-gradient(38rem 30rem at ${lx} ${ly}, rgb(22 139 255 / 0.16), transparent 70%)`;

  // The light behind the ticket moves against the pointer
  const backX = useTransform(px, (v) => v * -26);
  const backY = useTransform(py, (v) => v * -18);

  const lines = d.landing.heroLines;

  return (
    <section
      ref={ref}
      id="hero"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden lg:min-h-[calc(100svh-4rem-var(--banner,0px))]"
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        pxRaw.set((e.clientX - r.left) / r.width - 0.5);
        pyRaw.set((e.clientY - r.top) / r.height - 0.5);
        // the render's own parallax works in the image's frame
        const a = img.current?.getBoundingClientRect();
        if (a && a.width) {
          pointer.current = {
            x: Math.max(-0.75, Math.min(0.75, (e.clientX - a.left) / a.width - 0.5)),
            y: Math.max(-0.75, Math.min(0.75, (e.clientY - a.top) / a.height - 0.5)),
            active: true,
          };
        }
      }}
      onPointerLeave={() => {
        pxRaw.set(0);
        pyRaw.set(0);
        pointer.current = { x: 0, y: 0, active: false };
      }}
    >
      {/* Atmosphere: the render's own light, continued into the page */}
      <div aria-hidden="true" className="absolute inset-0 -z-20 bg-[radial-gradient(60rem_42rem_at_72%_48%,#03183a_0%,#041430_45%,transparent_75%)] rtl:bg-[radial-gradient(60rem_42rem_at_28%_48%,#03183a_0%,#041430_45%,transparent_75%)]" />
      {!reduce && <motion.div aria-hidden="true" className="absolute inset-0 -z-10 max-lg:hidden" style={{ background: cursorLight }} />}
      <Particles paused={!!reduce} className="-z-10 opacity-70" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-b from-transparent to-night" />

      <div className="wrap relative grid gap-y-8 pb-14 pt-10 sm:pt-14 lg:min-h-[inherit] lg:grid-cols-12 lg:content-center lg:py-16">
        {/* Kicker and headline */}
        <div className="lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:self-end">
          <p className="hero-in inline-flex items-center gap-2.5 rounded-full py-1.5 pe-3.5 ps-2.5 text-sm text-muted glass" style={{ ["--i" as string]: 0 }}>
            <span className="size-2 rounded-full bg-teal animate-pulse-dot" aria-hidden="true" />
            {d.landing.heroKicker}
          </p>
          <h1 id="hero-title" className="mt-6 text-4xl">
            {lines.map((l, i) => (
              <span key={l} className="block overflow-hidden pb-[0.08em]">
                <span className="line-in text-lit block" style={{ ["--i" as string]: i }}>
                  {l}
                </span>
              </span>
            ))}
          </h1>
        </div>

        {/* The ticket: about 60% of the composition on large screens, bleeding to the page edge */}
        <div className="relative -mx-[clamp(1.125rem,4vw,2.5rem)] lg:absolute lg:inset-y-0 lg:end-[calc((100%-100vw)/2)] lg:start-[38%] lg:mx-0 lg:flex lg:items-center">
          <motion.div className="relative w-full [perspective:1600px]" style={reduce ? undefined : { scale: sScale, y: sY, opacity: sFade }}>
            {/* light behind the ticket, against the pointer */}
            <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0" style={reduce ? undefined : { x: backX, y: backY }}>
              <div className="glow-breathe absolute left-[28%] top-[14%] size-[46%] rounded-full bg-electric/30 blur-[90px]" />
              <div className="glow-breathe absolute right-[10%] top-[30%] size-[32%] rounded-full bg-teal/20 blur-[90px] [animation-delay:-3s]" />
            </motion.div>

            <motion.div className="relative [transform-style:preserve-3d]" style={reduce || gl ? undefined : { rotateX, rotateY }}>
              <div className="art-float">
                <div className="art-in relative aspect-[4/3]">
                  <div className={`art-mask absolute inset-0 transition-opacity duration-700 ${gl ? "opacity-0" : ""}`}>
                    <ArtImage
                      name="gedamak-hero-ticket"
                      alt={d.landing.heroArt}
                      sizes="(min-width: 1024px) 62vw, 100vw"
                      priority
                      imgRef={img}
                      className="block h-full w-full object-cover"
                    />
                  </div>
                  {/* the same ticket, modelled in three.js */}
                  <TicketScene pointer={pointer} getScroll={() => scrollYProgress.get()} onReady={setGl} />
                  {/* the artwork's pedestal answers with a slow pulse, while the artwork is what shows */}
                  {!gl && <span aria-hidden="true" className="ring-pulse pointer-events-none absolute left-[14%] top-[83%] h-[8%] w-[72%] rounded-[50%] border border-teal/50 mix-blend-screen" />}
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* Lead and actions */}
        <div className="lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:self-start">
          <p className="hero-in lead max-w-[31rem]" style={{ ["--i" as string]: 3 }}>
            {d.landing.heroLead2}
          </p>
          <div className="hero-in mt-8 flex flex-col gap-3 sm:flex-row sm:items-center" style={{ ["--i" as string]: 4 }}>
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
            <a href="#discover" className={buttonClass("glass", "lg")}>
              {d.landing.ctaDiscover}
            </a>
          </div>
          <p className="hero-in mt-7 inline-flex items-center gap-2 text-sm text-muted" style={{ ["--i" as string]: 5 }}>
            <span className="grid size-5 place-items-center rounded-full bg-teal/15 text-teal">
              <Check className="size-3" strokeWidth={3} aria-hidden="true" />
            </span>
            {d.landing.heroFact}
          </p>
        </div>
      </div>
    </section>
  );
}
