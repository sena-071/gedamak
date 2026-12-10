"use client";

import { useEffect, useRef, type RefObject } from "react";

/*
 * Depth-mapped parallax for a supplied render, in raw WebGL (one quad, two
 * textures, no library). Each pixel shifts by its depth as the pointer moves,
 * so the phone separates from its own background; the same pass adds a glass
 * reflection and a rim light that follow the pointer, a pool of light on the
 * background under the cursor, an energy wave from the pedestal and a scan line
 * registered on the on-screen QR. The colour texture is the <img> the page
 * already loaded (no second download). If WebGL is missing, the canvas never
 * appears and the still image stays. Runs only while visible.
 */

const VERT = `
attribute vec2 p;
varying vec2 vUv;
void main() {
  vUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
uniform sampler2D uImg;
uniform sampler2D uDepth;
uniform vec2 uMouse;   // smoothed pointer, -1..1
uniform vec2 uPoint;   // pointer in uv space
uniform float uTime;
uniform vec2 uTexel;
uniform float uFocus;
varying vec2 vUv;

void main() {
  vec2 shift = uMouse * vec2(0.020, 0.015);
  float d = texture2D(uDepth, vUv).r;
  vec2 uv = vUv + shift * (d - uFocus);
  d = texture2D(uDepth, uv).r;
  uv = clamp(vUv + shift * (d - uFocus), 0.001, 0.999);
  vec3 col = texture2D(uImg, uv).rgb;

  // Surface slope from the depth map: edges, and which way they face.
  float dx = texture2D(uDepth, uv + vec2(uTexel.x * 2.5, 0.0)).r - texture2D(uDepth, uv - vec2(uTexel.x * 2.5, 0.0)).r;
  float dy = texture2D(uDepth, uv + vec2(0.0, uTexel.y * 2.5)).r - texture2D(uDepth, uv - vec2(0.0, uTexel.y * 2.5)).r;
  vec2 g = vec2(dx, dy);
  float edge = clamp(length(g) * 7.0, 0.0, 1.0);
  vec2 L = vec2(uMouse.x, uMouse.y) + vec2(0.0001, 0.0001);
  float facing = clamp(dot(-normalize(g + 0.00001), normalize(L)), 0.0, 1.0);
  float nearMask = smoothstep(0.5, 0.72, d);
  float lightAmt = clamp(length(uMouse) * 1.6, 0.25, 1.0);
  vec3 rim = vec3(0.0, 0.87, 0.86) * edge * facing * nearMask * 0.75 * lightAmt;

  // Glass reflection: a soft band that slides with the pointer, on the near surfaces only.
  float band = (vUv.x * 0.92 + vUv.y * 0.42) - (0.62 + uMouse.x * 0.28 + uMouse.y * 0.12);
  float spec = exp(-band * band * 70.0) * smoothstep(0.66, 0.82, d) * 0.2;

  // A pool of electric light on the background under the cursor.
  vec2 pd = (vUv - uPoint) * vec2(1.333, 1.0);
  float pool = exp(-dot(pd, pd) * 7.0) * (1.0 - smoothstep(0.3, 0.6, d)) * 0.22;

  // Energy wave from the pedestal.
  vec2 pc = (vUv - vec2(0.5, 0.905)) * vec2(1.0, 6.2);
  float r = length(pc);
  float w = fract(uTime * 0.16);
  float ring = exp(-pow((r - w * 0.62) * 26.0, 2.0)) * (1.0 - w) * 0.42 * (1.0 - smoothstep(0.52, 0.66, d)) * step(0.6, vUv.y);

  // Scan line over the QR on the phone's screen.
  float qr = smoothstep(0.845, 0.86, d);
  float ys = 0.325 + 0.255 * (0.5 - 0.5 * cos(uTime * 1.25));
  float line = exp(-pow((vUv.y - ys - (vUv.x - 0.5) * 0.03) * 230.0, 2.0)) * qr;
  float wash = smoothstep(0.0, 0.06, ys - vUv.y) * (1.0 - smoothstep(0.06, 0.1, ys - vUv.y)) * qr * 0.0;

  col += rim + spec * vec3(0.86, 0.95, 1.0) + pool * vec3(0.09, 0.55, 1.0) + ring * vec3(0.0, 0.87, 0.86) + (line * 0.55 + wash) * vec3(0.6, 1.0, 1.0);
  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}`;

export function DepthArt({
  image,
  depthSrc,
  pointer,
  className = "",
}: {
  /** The already loaded <img> of the render. */
  image: RefObject<HTMLImageElement | null>;
  depthSrc: string;
  /** Pointer in -0.5..0.5 (x, y), written by the parent; null when away. */
  pointer: RefObject<{ x: number; y: number; active: boolean }>;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(min-width: 640px)").matches) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "high-performance" });
    if (!gl || gl.isContextLost()) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s;
      if (process.env.NODE_ENV !== "production") console.warn("DepthArt shader:", gl.getShaderInfoLog(s));
      return null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (process.env.NODE_ENV !== "production") console.warn("DepthArt link:", gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uMouse = u("uMouse"), uPoint = u("uPoint"), uTime = u("uTime"), uTexel = u("uTexel"), uFocus = u("uFocus");
    gl.uniform1i(u("uImg"), 0);
    gl.uniform1i(u("uDepth"), 1);
    gl.uniform1f(uFocus, 0.42);

    const textures: WebGLTexture[] = [];
    const texture = (unit: number, src: TexImageSource) => {
      const t = gl.createTexture()!;
      textures.push(t);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      return t;
    };

    let disposed = false;
    let ready = 0;
    let raf = 0;
    let running = false;
    let visible = true;
    const t0 = performance.now();
    const m = { x: 0, y: 0, px: 0.5, py: 0.5 };

    const size = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      const p = pointer.current;
      // With no pointer, the light drifts on its own so the scene keeps breathing.
      const idleX = Math.sin(t * 0.35) * 0.35;
      const idleY = Math.cos(t * 0.27) * 0.22;
      const tx = p?.active ? p.x * 2 : idleX;
      const ty = p?.active ? p.y * 2 : idleY;
      m.x += (tx - m.x) * 0.06;
      m.y += (ty - m.y) * 0.06;
      m.px += ((p?.active ? p.x + 0.5 : 0.5 + idleX * 0.4) - m.px) * 0.08;
      m.py += ((p?.active ? p.y + 0.5 : 0.45 + idleY * 0.4) - m.py) * 0.08;
      size();
      gl.uniform2f(uMouse, m.x, m.y);
      gl.uniform2f(uPoint, m.px, m.py);
      gl.uniform1f(uTime, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (running) raf = requestAnimationFrame(frame);
    };

    const update = () => {
      const should = ready === 2 && visible && document.visibilityState === "visible" && !disposed;
      if (should && !running) {
        running = true;
        raf = requestAnimationFrame(frame);
      } else if (!should && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    };

    const onReady = () => {
      ready += 1;
      if (ready === 2) {
        canvas.style.opacity = "1";
        update();
      }
    };

    // depth
    const depth = new Image();
    depth.decoding = "async";
    depth.onload = () => {
      if (disposed) return;
      texture(1, depth);
      gl.uniform2f(uTexel, 1 / depth.naturalWidth, 1 / depth.naturalHeight);
      onReady();
    };
    depth.src = depthSrc;

    // colour: the page's own image
    const img = image.current;
    const takeImage = () => {
      if (disposed || !img) return;
      texture(0, img);
      onReady();
    };
    if (img?.complete && img.naturalWidth) takeImage();
    else img?.addEventListener("load", takeImage, { once: true });

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", update);

    return () => {
      disposed = true;
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      img?.removeEventListener("load", takeImage);
      // Free what this run created; never force-lose the context, which a remount would get back dead.
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [image, depthSrc, pointer]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700 ${className}`}
    />
  );
}
