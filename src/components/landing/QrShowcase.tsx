"use client";

import { motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowRight, ListChecks, ScanLine, Ticket } from "lucide-react";
import { useRef } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Particles } from "@/components/three/Particles";
import { GlassCube } from "@/components/three/GlassCube";
import { ButtonLink } from "@/components/ui/Button";
import { ArtImage } from "./ArtImage";

const STEP_ICONS = [ScanLine, ListChecks, Ticket];

// Cubes around the glass plate: [left %, top %, size, hue, depth layer]
const CUBES: [number, number, number, "teal" | "blue", 0 | 1 | 2][] = [
  [8, 22, 34, "blue", 1],
  [14, 64, 22, "teal", 0],
  [82, 14, 26, "teal", 1],
  [86, 56, 42, "blue", 2],
  [4, 44, 16, "teal", 2],
  [74, 78, 18, "blue", 0],
];

/**
 * The second cinematic hero. The supplied QR render floats in perspective,
 * turning slowly as the section scrolls past and leaning toward the pointer;
 * a scan beam sweeps its code, light runs across the glass, the pedestal
 * pulses and glass cubes drift around it at three depths. The code in the
 * render is decorative and is described as such to assistive technology.
 */
export function QrShowcase() {
  const { d, dir } = useI18n();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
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
      id="scan"
      aria-labelledby="scan-title"
      className="relative isolate overflow-hidden py-24 sm:py-32 lg:min-h-[100svh] lg:py-20"
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width - 0.5);
        py.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        px.set(0);
        py.set(0);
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
            <motion.div className="relative [transform-style:preserve-3d]" style={reduce ? undefined : { rotateX, rotateY, y: sY }}>
              <div className="art-float [animation-duration:9s]">
                <div className="relative">
                  <div className="art-mask">
                    <ArtImage name="gedamak-hero-qr" alt={d.landing.qrArt} sizes="(min-width: 1024px) 58vw, 100vw" className="h-auto w-full" />
                  </div>
                  {/* light running across the glass */}
                  <div aria-hidden="true" className="pointer-events-none absolute left-[23%] top-[4%] h-[78%] w-[56%] overflow-hidden rounded-[9%]">
                    <span className="beam-sweep absolute inset-y-0 w-[30%] bg-[linear-gradient(90deg,transparent,rgb(241_247_255/0.16),transparent)]" />
                  </div>
                  {/* the scan beam over the code */}
                  <div aria-hidden="true" className="pointer-events-none absolute left-[31%] top-[21%] h-[56%] w-[43%] -rotate-[1.5deg] overflow-hidden">
                    <span className="scan-beam absolute inset-x-0 h-[3px] rounded-full bg-[linear-gradient(90deg,transparent,#00dfdb_25%,#ecffff_50%,#00dfdb_75%,transparent)] shadow-[0_0_22px_6px_rgb(0_223_219/0.5)] [animation-duration:2.8s]">
                      <span className="absolute inset-x-0 bottom-full h-16 bg-[linear-gradient(to_top,rgb(0_223_219/0.22),transparent)]" />
                    </span>
                  </div>
                  <span aria-hidden="true" className="ring-pulse pointer-events-none absolute left-[13%] top-[80%] h-[10%] w-[74%] rounded-[50%] border border-teal/60" />
                  <span aria-hidden="true" className="ring-pulse pointer-events-none absolute left-[13%] top-[80%] h-[10%] w-[74%] rounded-[50%] border border-electric/50 [animation-delay:-1.8s]" />
                </div>
              </div>

              {/* glass cubes at three depths */}
              {layers.map((l, depth) => (
                <motion.div key={depth} aria-hidden="true" className="pointer-events-none absolute inset-0" style={reduce ? undefined : { x: l.x, y: l.y, z: depth * 60 }}>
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
            <ScanLine className="size-4 text-teal" aria-hidden="true" />
            {d.landing.qrKicker}
          </motion.p>
          <h2 id="scan-title" className="mt-6 text-4xl">
            {d.landing.qrLines.map((l, i) => (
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
            {d.landing.qrLead}
          </motion.p>
          <ol className="mt-8 space-y-2.5">
            {d.landing.qrSteps.map((s, i) => {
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
