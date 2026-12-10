"use client";

import { useEffect, useRef } from "react";

/**
 * A field of points in real 3D (perspective-projected on a 2D canvas): they
 * drift slowly toward the viewer and the nearer ones shift more with the
 * pointer. Cheap by design: no WebGL context, DPR capped, fewer points on
 * phones, stops when off screen, hidden tab, paused, or reduced motion.
 */
export function Particles({ paused = false, className = "" }: { paused?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    pausedRef.current = paused;
    kick.current();
  }, [paused]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.matchMedia("(max-width: 767px)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const N = small ? 50 : 130;
    const pts = Array.from({ length: N }, () => ({ x: rnd(-1.4, 1.4), y: rnd(-1, 1), z: rnd(0.2, 1), s: rnd(0.6, 1.7), tw: rnd(0, 6.28) }));

    let w = 0;
    let h = 0;
    let dpr = 1;
    const size = () => {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const ro = new ResizeObserver(() => {
      size();
      if (!running) draw(performance.now());
    });
    ro.observe(canvas);

    let tx = 0;
    let ty = 0;
    let mx = 0;
    let my = 0;
    const onMove = (e: PointerEvent) => {
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
    };
    if (fine && !reduce) window.addEventListener("pointermove", onMove, { passive: true });

    function draw(t: number) {
      if (!ctx) return;
      mx += (tx - mx) * 0.05;
      my += (ty - my) * 0.05;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        if (running) {
          p.z -= 0.0007;
          if (p.z < 0.16) {
            p.z = 1;
            p.x = rnd(-1.4, 1.4);
            p.y = rnd(-1, 1);
          }
        }
        const f = 0.55 / p.z; // perspective
        const near = 1 - p.z;
        const sx = w / 2 + (p.x * f - mx * near * 0.5) * w * 0.5;
        const sy = h / 2 + (p.y * f - my * near * 0.5) * h * 0.5;
        if (sx < -10 || sx > w + 10 || sy < -10 || sy > h + 10) continue;
        const a = Math.min(0.75, near * 0.9) * (0.65 + 0.35 * Math.sin(t * 0.0012 + p.tw));
        ctx.fillStyle = `rgba(94, 227, 211, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.4, p.s * f * 0.9), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    let running = false;
    let visible = true;
    let raf = 0;
    const loop = (t: number) => {
      draw(t);
      if (running) raf = requestAnimationFrame(loop);
    };
    const update = () => {
      const should = visible && !pausedRef.current && !reduce && document.visibilityState === "visible";
      if (should && !running) {
        running = true;
        raf = requestAnimationFrame(loop);
      } else if (!should && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    };
    kick.current = update;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", update);
    draw(0);
    update();

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", update);
      kick.current = () => {};
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
