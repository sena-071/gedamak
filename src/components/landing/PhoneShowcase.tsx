"use client";

import { motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowRight, Building2, Radio, Smartphone, Ticket } from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Particles } from "@/components/three/Particles";
import { GlassCube } from "@/components/three/GlassCube";
import { HeroScene } from "@/components/three/HeroScene";
import { ButtonLink } from "@/components/ui/Button";
import { ArtImage } from "./ArtImage";

const STEP_ICONS = [Building2, Ticket, Radio];

// Cubes around the phone when three.js is not running: [left %, top %, size, hue, depth layer]
const CUBES: [number, number, number, "teal" | "blue", 0 | 1 | 2][] = [
  [8, 22, 34, "blue", 1],
  [14, 64, 22, "teal", 0],
  [82, 14, 26, "teal", 1],
  [86, 56, 42, "blue", 2],
  [4, 44, 16, "teal", 2],
  [74, 78, 18, "blue", 0],
];

/**
 * "On your phone": the supplied phone render, in three.js on its own depth
 * (hero-scene.ts) from 640px up, so the phone stands off its background as the
 * camera follows the pointer, with glass cubes in real space that move out of
 * the cursor's way. On phones, without WebGL or with reduced motion, the render
 * floats in CSS perspective with cubes at three depths instead.
 */
export function PhoneShowcase() {
  const { d, dir } = useI18n();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const pointer = useRef({ x: 0, y: 0, active: false });
  // true once the three.js scene has drawn: it takes over the render, the cubes and the tilt
  const [gl, setGl] = useState(false);
  const inView = useInView(ref, { once: true, margin: "-20% 0px" });
  const show = inView || reduce;
  const side = dir === "rtl" ? -1 : 1;

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const sRotY = useTransform(scrollYProgress, [0, 1], [16 * side, -8 * side]);
  const sRotX = useTransform(scrollYProgress, [0, 1], [10, -6]);
  const sY = useTransform(scrollYProgress, [0, 1], [60, -60]);

  const px = useSpring(useMotionValue(0), { stiffness: 50, damping: 16 });
  const py = useSpring(useMotionValue(0), { stiffness: 50, damping: 16 });
  const rotateY = useTransform(() => sRotY.get() + px.get() * 10);
  const rotateX = useTransform(() => sRotX.get() - py.get() * 8);
  const l0x = useTransform(px, (v) => v * 14);
  const l0y = useTransform(py, (v) => v * 10);
  const l1x = useTransform(px, (v) => v * 32);
  const l1y = useTransform(py, (v) => v * 24);
  const l2x = useTransform(px, (v) => v * 56);
  const l2y = useTransform(py, (v) => v * 42);
  const layers = [
    { x: l0x, y: l0y },
    { x: l1x, y: l1y },
    { x: l2x, y: l2y },
  ];

  return (
    <section
      ref={ref}
      id="phone"
      aria-labelledby="phone-title"
      className="relative isolate overflow-hidden py-24 sm:py-32 lg:min-h-[100svh] lg:py-20"
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width - 0.5);
        py.set((e.clientY - r.top) / r.height - 0.5);
        // the scene's parallax works in the render's own frame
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
        px.set(0);
        py.set(0);
        pointer.current = { x: 0, y: 0, active: false };
      }}
    >
      <div aria-hidden="true" className="absolute inset-0 -z-20 bg-[radial-gradient(56rem_40rem_at_30%_50%,rgb(0_223_219/0.13),transparent_65%),radial-gradient(50rem_36rem_at_70%_40%,rgb(22_139_255/0.14),transparent_70%)] rtl:bg-[radial-gradient(56rem_40rem_at_70%_50%,rgb(0_223_219/0.13),transparent_65%),radial-gradient(50rem_36rem_at_30%_40%,rgb(22_139_255/0.14),transparent_70%)]" />
      <Particles paused={!!reduce || !show} className="-z-10 opacity-80" />

      <div className="wrap grid items-center gap-12 lg:min-h-[calc(100svh-10rem)] lg:grid-cols-12 lg:gap-8">
        {/* The plate */}
        <div className="relative -mx-[clamp(1.125rem,4vw,2.5rem)] lg:col-span-7 lg:mx-0 lg:-ms-[6%]">
          <motion.div
            className="relative [perspective:1500px]"
            initial={{ opacity: 0, scale: 0.9, y: 60 }}
            animate={show ? { opacity: 1, scale: 1, y: 0 } : undefined}
            transition={{ duration: 1.4, ease: ease.out }}
          >
            <motion.div className="relative [transform-style:preserve-3d]" style={reduce ? undefined : gl ? { y: sY } : { rotateX, rotateY, y: sY }}>
              <div className="art-float [animation-duration:9s]">
                <div className="relative">
                  <div className={`art-mask transition-opacity duration-700 ${gl ? "sm:opacity-0" : ""}`}>
                    <ArtImage name="gedamak-hero-phone" alt={d.landing.phoneArt} sizes="(min-width: 1024px) 58vw, 100vw" imgRef={img} className="h-auto w-full" />
                  </div>
                  {/* the same render in three.js, on its depth, with glass cubes in real space (640px and up) */}
                  {/* "rtl" mirrors the scene's cubes: here they go to the side away from the text */}
                  <HeroScene image={img} depthSrc="/images/gedamak-hero-phone-depth.png" pointer={pointer} getScroll={() => (scrollYProgress.get() - 0.5) * 0.9} rtl={dir !== "rtl"} onReady={setGl} />
                  {!gl && (
                    <>
                      <span aria-hidden="true" className="ring-pulse pointer-events-none absolute left-[6%] top-[82%] h-[9%] w-[88%] rounded-[50%] border border-teal/50" />
                      <span aria-hidden="true" className="ring-pulse pointer-events-none absolute left-[6%] top-[82%] h-[9%] w-[88%] rounded-[50%] border border-electric/40 [animation-delay:-1.8s]" />
                    </>
                  )}
                </div>
              </div>

              {/* glass cubes at three depths */}
              {layers.map((l, depth) => (
                <motion.div key={depth} aria-hidden="true" className={`pointer-events-none absolute inset-0 ${gl ? "hidden" : ""}`} style={reduce ? undefined : { x: l.x, y: l.y, z: depth * 60 }}>
                  {CUBES.filter((c) => c[4] === depth).map(([left, top, size, hue], i) => (
                    <GlassCube
                      key={i}
                      size={size}
                      hue={hue}
                      spin={10 + size / 3}
                      delay={i * 2 + depth}
                      className={`cube-drift absolute ${size < 20 ? "max-sm:hidden" : ""}`}
                      style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${-(i + depth) * 1.3}s` }}
                    />
                  ))}
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        </div>

        {/* The words */}
        <div className="lg:col-span-5">
          <motion.p
            className="inline-flex items-center gap-2 rounded-full py-1.5 pe-3.5 ps-2.5 text-sm text-muted glass"
            initial={{ opacity: 0, y: 10 }}
            animate={show ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.6, ease: ease.out }}
          >
            <Smartphone className="size-4 text-teal" aria-hidden="true" />
            {d.landing.phoneKicker}
          </motion.p>
          <h2 id="phone-title" className="mt-6 text-4xl">
            {d.landing.phoneLines.map((l, i) => (
              <span key={l} className="block overflow-hidden pb-[0.08em]">
                <motion.span
                  className="text-lit block"
                  initial={{ y: "105%" }}
                  animate={show ? { y: "0%" } : undefined}
                  transition={{ duration: 0.95, ease: ease.out, delay: 0.1 + i * 0.12 }}
                >
                  {l}
                </motion.span>
              </span>
            ))}
          </h2>
          <motion.p
            className="lead mt-6 max-w-[30rem]"
            initial={{ opacity: 0, y: 12 }}
            animate={show ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.8, ease: ease.out, delay: 0.45 }}
          >
            {d.landing.phoneLead}
          </motion.p>
          <ol className="mt-8 space-y-2.5">
            {d.landing.phoneSteps.map((s, i) => {
              const Icon = STEP_ICONS[i];
              return (
                <motion.li
                  key={s}
                  className="flex items-center gap-3.5 rounded-[16px] px-4 py-3 glass"
                  initial={{ opacity: 0, y: 14 }}
                  animate={show ? { opacity: 1, y: 0 } : undefined}
                  transition={{ duration: 0.7, ease: ease.out, delay: 0.55 + i * 0.1 }}
                >
                  <span className="figure grid size-8 shrink-0 place-items-center rounded-full bg-teal/15 text-sm text-teal">{i + 1}</span>
                  <span className="flex-1 text-sm text-ink">{s}</span>
                  <Icon className="size-4 text-muted" aria-hidden="true" />
                </motion.li>
              );
            })}
          </ol>
          <motion.div
            className="mt-8"
            initial={{ opacity: 0, y: 12 }}
            animate={show ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.7, ease: ease.out, delay: 0.85 }}
          >
            <ButtonLink href={user ? "/app" : "/register"} size="lg" trailing={<ArrowRight className="size-[18px]" aria-hidden="true" />}>
              {d.landing.ctaTicket}
            </ButtonLink>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
