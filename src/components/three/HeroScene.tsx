"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { HeroSceneHandle } from "./hero-scene";

/** Margin of the canvas past the image, as a fraction of its size (matches the insets below). */
const MARGIN = { x: 0.1, y: 0.12 };

/**
 * Mounts the three.js hero over the page's own <img> of the render. three.js
 * loads only on screens 640px and wider with motion allowed; the image stays
 * as it is until the scene has drawn its first frame, and comes back if WebGL
 * is missing or its context is lost.
 */
export function HeroScene({
  image,
  depthSrc,
  pointer,
  getScroll,
  rtl,
  onReady,
}: {
  image: RefObject<HTMLImageElement | null>;
  depthSrc: string;
  pointer: RefObject<{ x: number; y: number; active: boolean }>;
  getScroll: () => number;
  rtl: boolean;
  onReady: (ok: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ getScroll, onReady, rtl });
  useEffect(() => {
    live.current = { getScroll, onReady, rtl };
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(min-width: 640px)").matches) return;
    let handle: HeroSceneHandle | null = null;
    let cancelled = false;

    const loaded = (img: HTMLImageElement) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        if (img.complete && img.naturalWidth) resolve(img);
        else {
          img.addEventListener("load", () => resolve(img), { once: true });
          img.addEventListener("error", reject, { once: true });
        }
      });

    (async () => {
      const img = image.current;
      if (!img) return;
      const depth = new Image();
      depth.decoding = "async";
      depth.src = depthSrc;
      const [mod] = await Promise.all([import("./hero-scene"), loaded(img), loaded(depth)]);
      if (cancelled) return;
      handle = mod.createHeroScene({
        canvas,
        image: img,
        depth,
        margin: MARGIN,
        getPointer: () => pointer.current ?? { x: 0, y: 0, active: false },
        getScroll: () => live.current.getScroll(),
        getRtl: () => live.current.rtl,
        onLost: () => live.current.onReady(false),
      });
      live.current.onReady(!!handle);
    })().catch(() => live.current.onReady(false));

    return () => {
      cancelled = true;
      handle?.dispose();
      live.current.onReady(false);
    };
  }, [image, depthSrc, pointer]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-x-[10%] -inset-y-[12%] hidden h-[124%] w-[120%] sm:block"
    />
  );
}
