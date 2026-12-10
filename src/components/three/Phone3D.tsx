"use client";

import { motion, type MotionValue } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { LogoMark } from "@/components/brand/Logo";

/**
 * A smartphone built in CSS 3D: glass front, back panel and a rounded rim made
 * of stacked slices, so it keeps its thickness from any angle. The screen is
 * real HTML (crisp text, both scripts, readable by assistive tech when wanted).
 * Must sit inside an element with `perspective` and `transform-style: preserve-3d`.
 * Never put opacity, filter or overflow on its ancestors inside the 3D rig:
 * those flatten the scene.
 */
export function Phone3D({
  width = 260,
  height = 540,
  depth = 12,
  slices = 7,
  glare,
  children,
  className = "",
  style,
}: {
  width?: number;
  height?: number;
  depth?: number;
  /** Rim slices; fewer on phones. */
  slices?: number;
  /** Moving glass reflection (a CSS background). */
  glare?: MotionValue<string>;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const r = Math.round(width * 0.155);
  const bezel = Math.max(7, Math.round(width * 0.034));
  const half = depth / 2;
  return (
    <div className={`relative [transform-style:preserve-3d] ${className}`} style={{ width, height, ...style }} aria-hidden="true">
      {/* back panel */}
      <div
        className="absolute inset-0 grid place-items-center [backface-visibility:hidden]"
        style={{
          borderRadius: r,
          transform: `translateZ(${-half}px) rotateY(180deg)`,
          background: "linear-gradient(155deg, #23466b 0%, #122c47 45%, #0a1a2b 100%)",
        }}
      >
        <div className="absolute start-5 top-5 grid size-20 grid-cols-2 gap-2 rounded-[22px] bg-night/70 p-3 ring-1 ring-white/10">
          {[0, 1, 2].map((i) => (
            <span key={i} className="rounded-full bg-[#050c14] ring-2 ring-white/10" />
          ))}
        </div>
        <LogoMark size={Math.round(width * 0.26)} tone="dark" />
      </div>

      {/* rim: stacked slices, lit toward the front */}
      {Array.from({ length: slices }, (_, i) => {
        const t = (i + 0.5) / slices;
        const z = -half + depth * t;
        const light = Math.round(30 + 34 * Math.sin(Math.PI * t)); // brighter mid-rim
        return (
          <div
            key={i}
            className="absolute inset-0"
            style={{ borderRadius: r, transform: `translateZ(${z}px)`, background: `hsl(210 38% ${light}%)` }}
          />
        );
      })}

      {/* side keys */}
      <span className="absolute -end-[3px] top-[22%] h-14 w-[4px] rounded-full bg-[#4c6e93]" style={{ transform: "translateZ(0)" }} />
      <span className="absolute -start-[3px] top-[18%] h-8 w-[4px] rounded-full bg-[#4c6e93]" style={{ transform: "translateZ(0)" }} />
      <span className="absolute -start-[3px] top-[28%] h-12 w-[4px] rounded-full bg-[#4c6e93]" style={{ transform: "translateZ(0)" }} />

      {/* glass front */}
      <div
        className="absolute inset-0 bg-[#05101b] shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.09)]"
        style={{ borderRadius: r, transform: `translateZ(${half}px)`, padding: bezel }}
      >
        <div className="relative h-full w-full overflow-hidden bg-paper text-ink" style={{ borderRadius: r - bezel + 2 }}>
          {children}
          {/* the island */}
          <span className="absolute start-1/2 top-2.5 h-[22px] w-[30%] -translate-x-1/2 rounded-full bg-[#05101b] rtl:translate-x-1/2" />
          {glare && <motion.div className="pointer-events-none absolute inset-0" style={{ background: glare }} />}
        </div>
      </div>
    </div>
  );
}
