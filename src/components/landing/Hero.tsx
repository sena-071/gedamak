"use client";

import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { Particles } from "@/components/three/Particles";
import { GlassCube } from "@/components/three/GlassCube";
import { HeroScene } from "@/components/three/HeroScene";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Magnetic } from "@/components/ui/Magnetic";
import { ArtImage } from "./ArtImage";

/*
 * The cinematic hero. The supplied phone render is the subject; around it sit
 * separate layers that move on their own: breathing light behind and over the
 * device, a scan beam registered on the QR in the render, a pulsing pedestal,
 * glass cubes in front at three depths, and a particle field. The device leans
 * toward the pointer, floats, and recedes as the page scrolls on.
 * Entrances are CSS keyframes, so the text and the image paint before hydration.
 */
export function Hero() {
  const { d, dir } = useI18n();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const pointer = useRef({ x: 0, y: 0, active: false });
  // true once the three.js scene has drawn: it takes over the render, the cubes and the tilt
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

  // Layers move by depth: light behind moves against the pointer, cubes in front with it
  const backX = useTransform(px, (v) => v * -26);
  const backY = useTransform(py, (v) => v * -18);
  const nearX = useTransform(px, (v) => v * 34);
  const nearY = useTransform(py, (v) => v * 24);
  const nearestX = useTransform(px, (v) => v * 60);
  const nearestY = useTransform(py, (v) => v * 42);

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
      <div aria-hidden="true" className="absolute inset-0 -z-20 bg-[radial-gradient(60rem_42rem_at_72%_48%,#0a2a5c_0%,#061730_45%,transparent_75%)] rtl:bg-[radial-gradient(60rem_42rem_at_28%_48%,#0a2a5c_0%,#061730_45%,transparent_75%)]" />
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

        {/* The device: about 60% of the composition on large screens, bleeding to the page edge */}
        <div className="relative -mx-[clamp(1.125rem,4vw,2.5rem)] lg:absolute lg:inset-y-0 lg:end-[calc((100%-100vw)/2)] lg:start-[38%] lg:mx-0 lg:flex lg:items-center">
          <motion.div className="relative w-full [perspective:1600px]" style={reduce ? undefined : { scale: sScale, y: sY, opacity: sFade }}>
            {/* light behind the device, against the pointer */}
            <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0" style={reduce ? undefined : { x: backX, y: backY }}>
              <div className="glow-breathe absolute left-[30%] top-[18%] size-[46%] rounded-full bg-electric/30 blur-[90px]" />
              <div className="glow-breathe absolute right-[8%] top-[10%] size-[34%] rounded-full bg-teal/20 blur-[90px] [animation-delay:-3s]" />
            </motion.div>

            <motion.div className="relative [transform-style:preserve-3d]" style={reduce || gl ? undefined : { rotateX, rotateY }}>
              <div className="art-float">
                <div className="art-in relative aspect-square overflow-hidden sm:aspect-[1448/1086] sm:overflow-visible">
                  <div className={`art-mask absolute inset-0 transition-opacity duration-700 sm:relative sm:inset-auto ${gl ? "sm:opacity-0" : ""}`}>
                    <ArtImage
                      name="gedamak-hero-phone"
                      alt={d.landing.heroArt}
                      sizes="(min-width: 1024px) 62vw, 100vw"
                      priority
                      imgRef={img}
                      className="block h-full w-full object-cover object-[46%_50%] sm:h-auto"
                    />
                  </div>
                  {/* the same render in three.js, on its depth, with glass cubes in real space (640px and up) */}
                  <HeroScene image={img} depthSrc="/images/gedamak-hero-phone-depth.png" pointer={pointer} getScroll={() => scrollYProgress.get()} rtl={dir === "rtl"} onReady={setGl} />
                  {/* light over the device, screen-blended so it reads as glow on the glass */}
                  <div aria-hidden="true" className="glow-breathe pointer-events-none absolute left-[30%] top-[22%] h-[48%] w-[38%] sm:hidden rounded-full bg-[radial-gradient(closest-side,rgb(22_139_255/0.35),transparent)] mix-blend-screen [animation-delay:-1.5s]" />
                  {/* scan beam, registered on the QR in the render */}
                  <div aria-hidden="true" className="pointer-events-none absolute left-[34%] top-[30%] h-[28%] w-[35%] -rotate-[4deg] overflow-hidden mix-blend-screen sm:hidden">
                    <span className="scan-beam absolute inset-x-0 h-[3px] rounded-full bg-[linear-gradient(90deg,transparent,#00dfdb_30%,#e8ffff_50%,#00dfdb_70%,transparent)] shadow-[0_0_18px_4px_rgb(0_223_219/0.55)]" />
                  </div>
                  {/* the pedestal answers with a slow pulse */}
                  <span aria-hidden="true" className="ring-pulse pointer-events-none absolute left-[2%] top-[83%] h-[9%] w-full sm:hidden rounded-[50%] border border-teal/50 mix-blend-screen" />
                </div>
              </div>

              {/* glass cubes in front of the render, each at its own depth */}
              <motion.div aria-hidden="true" className={`pointer-events-none absolute inset-0 max-sm:hidden ${gl ? "hidden" : ""}`} style={reduce ? undefined : { x: nearX, y: nearY }}>
                <GlassCube size={30} hue="blue" spin={16} delay={2} className="cube-drift absolute right-[9%] top-[60%]" />
                <GlassCube size={18} hue="teal" spin={11} delay={5} className="cube-drift absolute right-[19%] top-[8%] [animation-delay:-2s]" />
              </motion.div>
              <motion.div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${gl ? "sm:hidden" : ""}`} style={reduce ? undefined : { x: nearestX, y: nearestY }}>
                <GlassCube size={46} hue="teal" spin={18} className="cube-drift absolute right-[4%] top-[30%] [animation-delay:-4s]" />
                <GlassCube size={22} hue="blue" spin={13} delay={7} className="cube-drift absolute left-[16%] top-[68%] max-sm:hidden [animation-delay:-1s]" />
              </motion.div>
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
