"use client";

import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import type { ReactNode } from "react";

/**
 * Pointer-driven perspective for a single object (a ticket, a card): it leans
 * toward the pointer a few degrees and a soft light follows. Mouse only; rests
 * flat for touch and reduced motion.
 */
export function Tilt3D({
  children,
  max = 5,
  glare = true,
  className = "",
  radius = "1.75rem",
}: {
  children: ReactNode;
  max?: number;
  glare?: boolean;
  className?: string;
  radius?: string;
}) {
  const reduce = useReducedMotion();
  const rx = useSpring(useMotionValue(0), { stiffness: 220, damping: 22 });
  const ry = useSpring(useMotionValue(0), { stiffness: 220, damping: 22 });
  const gx = useMotionValue(50);
  const gy = useMotionValue(0);
  const ga = useSpring(useMotionValue(0), { stiffness: 200, damping: 30 });
  const light = useMotionTemplate`radial-gradient(28rem circle at ${gx}% ${gy}%, rgb(255 255 255 / ${ga}), transparent 55%)`;

  return (
    <motion.div
      className={`relative ${className}`}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1000 }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        ry.set((px - 0.5) * 2 * max);
        rx.set(-(py - 0.5) * 2 * max);
        gx.set(px * 100);
        gy.set(py * 100);
        ga.set(0.14);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
        ga.set(0);
      }}
    >
      {children}
      {glare && <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10" style={{ background: light, borderRadius: radius }} />}
    </motion.div>
  );
}
