"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { TicketSceneHandle } from "./ticket-scene";

/** Margin of the canvas past its frame, as a fraction of the frame's size (matches the insets below). */
const MARGIN = { x: 0.1, y: 0.12 };

/**
 * Mounts the hero's three.js ticket over its frame. three.js loads only with
 * motion allowed; the supplied artwork stays in place until the scene has
 * drawn (at rest the two are the same picture), and comes back if WebGL is
 * missing or its context is lost.
 */
export function TicketScene({
  pointer,
  getScroll,
  onReady,
}: {
  pointer: RefObject<{ x: number; y: number; active: boolean }>;
  getScroll: () => number;
  onReady: (ok: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ getScroll, onReady });
  useEffect(() => {
    live.current = { getScroll, onReady };
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let handle: TicketSceneHandle | null = null;
    let cancelled = false;
    (async () => {
      const mod = await import("./ticket-scene");
      if (cancelled) return;
      const h = await mod.createTicketScene({
        canvas,
        margin: MARGIN,
        getPointer: () => pointer.current ?? { x: 0, y: 0, active: false },
        getScroll: () => live.current.getScroll(),
        onLost: () => live.current.onReady(false),
      });
      if (cancelled) {
        h?.dispose();
        return;
      }
      handle = h;
      live.current.onReady(!!h);
    })().catch(() => live.current.onReady(false));

    return () => {
      cancelled = true;
      handle?.dispose();
      live.current.onReady(false);
    };
  }, [pointer]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute -inset-x-[10%] -inset-y-[12%] h-[124%] w-[120%]" />;
}
