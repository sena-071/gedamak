import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/*
 * The GEDAMAK glass ticket, modelled after the supplied ticket artwork, shared
 * by the hero and the "how it works" story. An extruded, notched glass slab
 * carries a raised inner panel and a number plate at their own depths, with
 * neon edges that can draw themselves on; printed layers hold the official
 * mark, the number, position, estimated time, a live chip and a three-stop
 * progress track. Around it stand a glass ribbon in orbit, a calendar tile,
 * a clock whose hands run as the wait passes, and a lit pedestal.
 *
 * The caller places `ticket` and `stage` and drives everything through
 * update(state) once a frame. Every figure on it is illustrative; the pages
 * label it as a demonstration, and real numbers only come from the backend.
 */

export interface TicketLabels {
  wordmark: string;
  demo: string;
  title: string;
  position: string;
  eta: string;
  live: string;
  stepWaiting: string;
  stepSoon: string;
  stepTurn: string;
  ordinal: (n: number) => string;
  minutes: (n: number) => string;
}

export interface TicketState {
  /** Seconds since the scene started. */
  t: number;
  /** Neon edges drawn on, 0..1. */
  draw: number;
  /** Glass formed, 0..1. */
  solid: number;
  /** Printed layers shown, 0..1. */
  ink: number;
  /** Ring, tiles and pedestal arrived, 0..1. */
  env: number;
  /** Characters of the number revealed. */
  chars: number;
  /** People ahead, 1..5. */
  ahead: number;
  /** Progress track filled, 0..1. */
  fill: number;
  soon: boolean;
  /** "Your turn", 0..1. */
  turn: number;
  /** How far the wait has run, for the clock hands. */
  wait: number;
  /** Smoothed pointer, about -0.5..0.5, for the tiles. */
  pt: { x: number; y: number };
}

export interface GlassTicket {
  ticket: THREE.Group;
  stage: THREE.Group;
  setLabels(labels: TicketLabels, rtl: boolean): void;
  update(s: TicketState): void;
  dispose(): void;
}

export const NUMBER = "A-042";
export const TW = 4.6;
export const TH = 4.1;
const NY = 0.3; // notch centre height
const FRONT = 0.13; // front face of the slab
const PANEL = { w: 3.8, h: 2.92, y: -0.42, r: 0.3 };
const PLATE = { w: 3.3, h: 0.98, y: 0.12, r: 0.22 };
const MINUTES = [2, 5, 7, 10, 12]; // by people ahead, 1..5
const SEGS = 520;

/** The ticket outline: rounded corners and a semicircular notch in each side. */
export function ticketShape() {
  const r = 0.42;
  const nr = 0.3;
  const x0 = -TW / 2;
  const x1 = TW / 2;
  const y0 = -TH / 2;
  const y1 = TH / 2;
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, NY - nr);
  s.absarc(x1, NY, nr, -Math.PI / 2, (-3 * Math.PI) / 2, true);
  s.lineTo(x1, y1 - r);
  s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1);
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, NY + nr);
  s.absarc(x0, NY, nr, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(x0, y0 + r);
  s.absarc(x0 + r, y0 + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}

function roundedRectShape(w: number, h: number, r: number) {
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = -h / 2;
  const y1 = h / 2;
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r);
  s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1);
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r);
  s.absarc(x0 + r, y0 + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}

/** A closed curve following a shape's outline, pushed outward by `off`, at depth z. */
function outline(shape: THREE.Shape, n: number, off: number, z: number) {
  const pts = shape.getSpacedPoints(n);
  const m = pts.length - 1;
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < m; i++) {
    const a = pts[(i - 1 + m) % m];
    const b = pts[(i + 1) % m];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    out.push(new THREE.Vector3(pts[i].x + (ty / l) * off, pts[i].y - (tx / l) * off, z));
  }
  return new THREE.CatmullRomCurve3(out, true);
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function canvasTexture(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { c, g: c.getContext("2d")!, tex };
}

function radialTexture(inner: string, outer: string) {
  const { c, g, tex } = canvasTexture(256, 256);
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  tex.needsUpdate = true;
  return tex;
}

const RING_VERT = /* glsl */ `
varying vec2 vUv;
varying float vFront;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vFront = wp.z - c.z;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const RING_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uRadius;
uniform float uHot;
varying vec2 vUv;
varying float vFront;
void main() {
  // a glass ribbon: bright lip on one edge, softer body, a sheen running round it, dimmer behind
  float body = smoothstep(0.0, 0.3, vUv.y) * (0.35 + 0.65 * smoothstep(0.55, 1.0, vUv.y));
  float lip = exp(-pow((vUv.y - 0.93) * 14.0, 2.0));
  float front = 0.2 + 0.8 * smoothstep(-uRadius, uRadius * 0.6, vFront);
  float sheen = pow(0.5 + 0.5 * cos((vUv.x - uTime * 0.045) * 6.2831853), 10.0);
  vec3 cold = mix(vec3(0.07, 0.36, 1.0), vec3(0.0, 0.85, 0.9), vUv.y);
  vec3 col = mix(cold, vec3(0.2, 1.0, 0.95), uHot * 0.6) * (0.55 + 1.4 * sheen) + lip * vec3(0.6, 0.95, 1.0);
  float a = clamp((body * 0.85 + lip * 1.1) * front * (0.6 + 0.4 * sheen) * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}`;

export function createGlassTicket(opts: { labels: TicketLabels; rtl: boolean; sans: string }): GlassTicket {
  let labels = opts.labels;
  let rtl = opts.rtl;
  const { sans } = opts;
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const keep = <G extends THREE.BufferGeometry>(g: G) => (geos.push(g), g);
  const keepM = <M extends THREE.Material>(m: M) => (mats.push(m), m);

  /* ── The ticket ── */
  const ticket = new THREE.Group();
  const shape = ticketShape();
  const slabGeo = keep(new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 5, curveSegments: 28 }));
  slabGeo.translate(0, 0, -0.07);
  const glassMat = keepM(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a56c8,
      metalness: 0,
      roughness: 0.1,
      transparent: true,
      opacity: 0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.65,
      emissive: 0x0a2f78,
      emissiveIntensity: 0.7,
      iridescence: 0.2,
      iridescenceIOR: 1.3,
    }),
  );
  const slab = new THREE.Mesh(slabGeo, glassMat);
  slab.renderOrder = 2;
  ticket.add(slab);

  const panelMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x3c86f0, roughness: 0.12, transparent: true, opacity: 0, depthWrite: false, clearcoat: 0.6, envMapIntensity: 0.5, emissive: 0x0e4fa6, emissiveIntensity: 0.35 }));
  const panel = new THREE.Mesh(
    keep(new THREE.ExtrudeGeometry(roundedRectShape(PANEL.w, PANEL.h, PANEL.r), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 16 })),
    panelMat,
  );
  panel.position.set(0, PANEL.y, FRONT + 0.02);
  panel.renderOrder = 3;
  ticket.add(panel);

  const plateMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x061a44, roughness: 0.14, transparent: true, opacity: 0, depthWrite: false, clearcoat: 0.6, envMapIntensity: 0.45, emissive: 0x05173d, emissiveIntensity: 0.5 }));
  const plate = new THREE.Mesh(
    keep(new THREE.ExtrudeGeometry(roundedRectShape(PLATE.w, PLATE.h, PLATE.r), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 16 })),
    plateMat,
  );
  plate.position.set(0, PLATE.y, FRONT + 0.06 + 0.015);
  plate.renderOrder = 4;
  ticket.add(plate);

  // Neon edges, drawn on as the ticket forms
  const additive = (color: number) =>
    keepM(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const rimMat = additive(0x45f2ff);
  const glowMat = additive(0x1aa8ff);
  const innerRimMat = additive(0x7fd9ff);
  const rims: THREE.Mesh[] = [];
  const addRim = (curve: THREE.Curve<THREE.Vector3>, radius: number, mat: THREE.Material, y = 0, z = 0) => {
    const m = new THREE.Mesh(keep(new THREE.TubeGeometry(curve, SEGS, radius, 6, true)), mat);
    m.position.set(0, y, z);
    m.renderOrder = 7;
    ticket.add(m);
    rims.push(m);
  };
  addRim(outline(shape, 400, 0.05, 0.1), 0.017, rimMat);
  addRim(outline(shape, 400, 0.05, -0.1), 0.012, rimMat);
  addRim(outline(shape, 400, 0.06, 0), 0.075, glowMat);
  addRim(outline(roundedRectShape(PANEL.w, PANEL.h, PANEL.r), 260, 0.02, 0), 0.009, innerRimMat, PANEL.y, FRONT + 0.06);
  addRim(outline(roundedRectShape(PLATE.w, PLATE.h, PLATE.r), 220, 0.015, 0), 0.008, innerRimMat, PLATE.y, FRONT + 0.11);

  // Printed layers: the panel's text, and the number on its plate
  const SC = 250;
  const face = canvasTexture(Math.round(TW * SC), Math.round(TH * SC));
  texs.push(face.tex);
  const faceMat = keepM(new THREE.MeshBasicMaterial({ map: face.tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const facePlane = new THREE.Mesh(keep(new THREE.PlaneGeometry(TW, TH)), faceMat);
  facePlane.position.z = FRONT + 0.065;
  facePlane.renderOrder = 5;
  ticket.add(facePlane);
  const num = canvasTexture(1024, Math.round((1024 * PLATE.h) / PLATE.w));
  texs.push(num.tex);
  const numMat = keepM(new THREE.MeshBasicMaterial({ map: num.tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const numPlane = new THREE.Mesh(keep(new THREE.PlaneGeometry(PLATE.w, PLATE.h)), numMat);
  numPlane.position.set(0, PLATE.y, FRONT + 0.12);
  numPlane.renderOrder = 6;
  ticket.add(numPlane);
  const backLight = new THREE.PointLight(0x2b8fff, 0, 9, 1.6);
  backLight.position.set(0, 0.4, -1.6);
  ticket.add(backLight);

  /* ── The stage: ring, tiles, pedestal ── */
  const stage = new THREE.Group();
  const ringUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uRadius: { value: 3.45 }, uHot: { value: 0 } };
  const ringMat = keepM(new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: ringUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const ringTilt = new THREE.Group();
  ringTilt.rotation.set(Math.PI / 2 - 0.42, 0, 0.2);
  ringTilt.position.set(0, -0.35, 0);
  stage.add(ringTilt);
  const ring = new THREE.Mesh(keep(new THREE.CylinderGeometry(3.45, 3.45, 0.6, 180, 1, true)), ringMat);
  ring.renderOrder = 10;
  ringTilt.add(ring);

  const tileMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x1d5ccc, roughness: 0.1, transparent: true, opacity: 0.7, clearcoat: 0.7, envMapIntensity: 0.7, emissive: 0x0a2f78, emissiveIntensity: 0.7, iridescence: 0.2 }));
  const iconMat = (tex: THREE.Texture) => keepM(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));

  const calendar = new THREE.Group();
  stage.add(calendar);
  const calBody = new THREE.Mesh(keep(new RoundedBoxGeometry(1.05, 1.15, 0.18, 4, 0.16)), tileMat);
  calBody.renderOrder = 1;
  calendar.add(calBody);
  const cal = canvasTexture(256, 280);
  texs.push(cal.tex);
  {
    const g = cal.g;
    g.strokeStyle = "#62ecff";
    g.fillStyle = "#62ecff";
    g.lineWidth = 12;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.shadowColor = "rgba(0,223,219,0.9)";
    g.shadowBlur = 18;
    roundRect(g, 50, 70, 156, 164, 26);
    g.stroke();
    g.fillRect(50, 70, 156, 40);
    roundRect(g, 84, 38, 16, 52, 8);
    g.fill();
    roundRect(g, 156, 38, 16, 52, 8);
    g.fill();
    for (let i = 0; i < 3; i++) {
      roundRect(g, 78, 136 + i * 30, i === 2 ? 60 : 100, 12, 6);
      g.fill();
    }
    cal.tex.needsUpdate = true;
  }
  const calFace = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.8, 0.875)), iconMat(cal.tex));
  calFace.position.z = 0.1;
  calFace.renderOrder = 1;
  calendar.add(calFace);

  const clock = new THREE.Group();
  stage.add(clock);
  const clockBody = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.64, 0.64, 0.16, 72)), tileMat);
  clockBody.rotation.x = Math.PI / 2;
  clockBody.renderOrder = 1;
  clock.add(clockBody);
  const clockRimMat = additive(0x45f2ff);
  const clockRim = new THREE.Mesh(keep(new THREE.TorusGeometry(0.64, 0.028, 10, 96)), clockRimMat);
  clockRim.position.z = 0.08;
  clock.add(clockRim);
  const dial = canvasTexture(256, 256);
  texs.push(dial.tex);
  {
    const g = dial.g;
    g.strokeStyle = "rgba(98,236,255,0.65)";
    g.lineCap = "round";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const inner = i % 3 === 0 ? 72 : 80;
      g.lineWidth = i % 3 === 0 ? 8 : 4;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
      g.lineTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
      g.stroke();
    }
    dial.tex.needsUpdate = true;
  }
  const dialFace = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.15, 1.15)), iconMat(dial.tex));
  dialFace.position.z = 0.085;
  dialFace.renderOrder = 1;
  clock.add(dialFace);
  const handMat = keepM(new THREE.MeshBasicMaterial({ color: 0x8ff8ff, toneMapped: false }));
  const hand = (len: number, w: number) => {
    const g = keep(new THREE.BoxGeometry(w, len, 0.02));
    g.translate(0, len / 2 - w / 2, 0);
    const m = new THREE.Mesh(g, handMat);
    m.position.z = 0.1;
    clock.add(m);
    return m;
  };
  const hourHand = hand(0.27, 0.05);
  const minuteHand = hand(0.4, 0.04);

  const pedestal = new THREE.Group();
  stage.add(pedestal);
  const pedMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x06173a, metalness: 0.4, roughness: 0.3, clearcoat: 0.6, envMapIntensity: 0.35, transparent: true, opacity: 0 }));
  pedestal.add(new THREE.Mesh(keep(new THREE.CylinderGeometry(2.5, 2.62, 0.16, 120)), pedMat));
  const pedRimMat = additive(0x3ef3ff);
  const pedRim = new THREE.Mesh(keep(new THREE.TorusGeometry(2.5, 0.024, 8, 200)), pedRimMat);
  pedRim.rotation.x = Math.PI / 2;
  pedRim.position.y = 0.08;
  pedestal.add(pedRim);
  const pedInner = new THREE.Mesh(keep(new THREE.TorusGeometry(1.92, 0.014, 8, 180)), pedRimMat);
  pedInner.rotation.x = Math.PI / 2;
  pedInner.position.y = 0.085;
  pedestal.add(pedInner);
  const glowTex = radialTexture("rgba(0,223,219,0.75)", "rgba(0,223,219,0)");
  const floorTex = radialTexture("rgba(22,139,255,0.55)", "rgba(22,139,255,0)");
  texs.push(glowTex, floorTex);
  const padGlowMat = keepM(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const padGlow = new THREE.Mesh(keep(new THREE.PlaneGeometry(5.6, 5.6)), padGlowMat);
  padGlow.rotation.x = -Math.PI / 2;
  padGlow.position.y = 0.1;
  pedestal.add(padGlow);
  const floorMat = keepM(new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(12, 7)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.25;
  pedestal.add(floor);
  const beamT = canvasTexture(8, 256);
  texs.push(beamT.tex);
  {
    const grad = beamT.g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "rgba(0,223,219,0)");
    grad.addColorStop(1, "rgba(0,223,219,0.45)");
    beamT.g.fillStyle = grad;
    beamT.g.fillRect(0, 0, 8, 256);
    beamT.tex.needsUpdate = true;
  }
  const beamMat = keepM(new THREE.MeshBasicMaterial({ map: beamT.tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(2.3, 2.45, 1.5, 96, 1, true)), beamMat);
  beam.position.y = 0.83;
  pedestal.add(beam);

  /* ── 2D drawing ── */
  const logo = new Image();
  let logoReady = false;
  logo.decoding = "async";
  logo.onload = () => {
    logoReady = true;
  };
  logo.src = "/brand/nawbet-mark.png";

  const X = (x: number) => (rtl ? TW / 2 - x : x + TW / 2) * SC;
  const Y = (y: number) => (TH / 2 - y) * SC;
  /** Sets the largest font up to `size` at which `text` fits `max` px. */
  const fit = (g: CanvasRenderingContext2D, text: string, weight: number, size: number, max: number) => {
    let s = size;
    g.font = `${weight} ${s}px ${sans}`;
    while (s > 18 && g.measureText(text).width > max) {
      s -= 2;
      g.font = `${weight} ${s}px ${sans}`;
    }
  };
  const icon = (g: CanvasRenderingContext2D, kind: "ticket" | "people" | "clock" | "live", cx: number, cy: number, s: number, color: string) => {
    g.save();
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = s * 0.11;
    g.lineCap = "round";
    g.lineJoin = "round";
    if (kind === "ticket") {
      roundRect(g, cx - s * 0.6, cy - s * 0.36, s * 1.2, s * 0.72, s * 0.14);
      g.stroke();
      g.setLineDash([s * 0.1, s * 0.12]);
      g.beginPath();
      g.moveTo(cx + s * 0.18, cy - s * 0.28);
      g.lineTo(cx + s * 0.18, cy + s * 0.28);
      g.stroke();
    } else if (kind === "people") {
      g.beginPath();
      g.arc(cx - s * 0.18, cy - s * 0.2, s * 0.17, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(cx + s * 0.24, cy - s * 0.24, s * 0.14, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(cx - s * 0.18, cy + s * 0.3, s * 0.32, s * 0.2, 0, Math.PI, 0);
      g.fill();
      g.beginPath();
      g.ellipse(cx + s * 0.26, cy + s * 0.24, s * 0.24, s * 0.16, 0, Math.PI, 0);
      g.fill();
    } else if (kind === "clock") {
      g.beginPath();
      g.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(cx, cy - s * 0.24);
      g.lineTo(cx, cy);
      g.lineTo(cx + s * 0.17, cy + s * 0.1);
      g.stroke();
    } else {
      g.beginPath();
      g.arc(cx, cy, s * 0.1, 0, Math.PI * 2);
      g.fill();
      for (const r of [0.26, 0.42])
        for (const side of [0, Math.PI]) {
          g.beginPath();
          g.arc(cx, cy, s * r, side - 0.7, side + 0.7);
          g.stroke();
        }
    }
    g.restore();
  };

  const drawFace = (ahead: number, fill: number, soon: boolean, turn: boolean) => {
    const g = face.g;
    g.clearRect(0, 0, face.c.width, face.c.height);
    g.textBaseline = "middle";

    // brand lockup: the official mark on its light tile, then the name
    g.direction = "ltr";
    g.font = `700 88px ${sans}`;
    const wm = labels.wordmark;
    const half = g.measureText(wm.slice(0, 4)).width;
    const full = g.measureText(wm).width;
    const tile = 108;
    const lx = face.c.width / 2 - (tile + 28 + full) / 2;
    const ly = Y(1.56);
    g.fillStyle = "rgba(241,247,255,0.94)";
    roundRect(g, lx, ly - tile / 2, tile, tile, 24);
    g.fill();
    if (logoReady) {
      const lw = tile - 26;
      const lh = (lw * logo.naturalHeight) / (logo.naturalWidth || 1);
      g.drawImage(logo, lx + 13, ly - lh / 2, lw, lh);
    }
    g.save();
    g.shadowColor = "rgba(0,223,219,0.45)";
    g.shadowBlur = 18;
    g.textAlign = "left";
    g.fillStyle = "#f1f7ff";
    g.fillText(wm.slice(0, 4), lx + tile + 28, ly + 4);
    g.fillStyle = "#3ff0ec";
    g.fillText(wm.slice(4), lx + tile + 28 + half, ly + 4);
    g.restore();

    g.direction = rtl ? "rtl" : "ltr";
    const start = rtl ? "right" : "left";
    const end = rtl ? "left" : "right";
    icon(g, "ticket", X(-1.56), Y(0.8), 50, "#62ecff");
    g.textAlign = start;
    g.fillStyle = "#d6ebff";
    fit(g, labels.title, 500, 48, 1.75 * SC);
    g.fillText(labels.title, X(-1.3), Y(0.8));
    g.textAlign = end;
    g.fillStyle = "rgba(169,196,222,0.8)";
    fit(g, labels.demo, 500, 30, 1.1 * SC);
    g.fillText(labels.demo, X(1.66), Y(0.8));

    const bx0 = Math.min(X(-1.66), X(0.72));
    const bx1 = Math.max(X(-1.66), X(0.72));
    g.fillStyle = "rgba(4,16,32,0.38)";
    roundRect(g, bx0, Y(-0.42), bx1 - bx0, Y(-1.04) - Y(-0.42), 28);
    g.fill();
    g.strokeStyle = "rgba(120,200,255,0.28)";
    g.lineWidth = 3;
    g.stroke();
    g.strokeStyle = "rgba(120,200,255,0.22)";
    g.beginPath();
    g.moveTo(X(-0.55), Y(-0.52));
    g.lineTo(X(-0.55), Y(-0.94));
    g.stroke();
    const cell = (ix: number, kind: "people" | "clock", label: string, value: string, room: number) => {
      icon(g, kind, X(ix), Y(-0.73), 56, "#62ecff");
      g.textAlign = start;
      g.fillStyle = "#b9d3ea";
      fit(g, label, 500, 34, room * SC);
      g.fillText(label, X(ix + 0.24), Y(-0.6));
      g.fillStyle = "#f1f7ff";
      fit(g, value, 650, 58, room * SC);
      g.fillText(value, X(ix + 0.24), Y(-0.87));
    };
    cell(-1.47, "people", labels.position, labels.ordinal(ahead), 0.62);
    cell(-0.38, "clock", labels.eta, labels.minutes(MINUTES[ahead - 1] ?? 2), 0.78);
    const px0 = Math.min(X(0.84), X(1.66));
    const px1 = Math.max(X(0.84), X(1.66));
    g.fillStyle = "rgba(0,200,150,0.12)";
    roundRect(g, px0, Y(-0.56), px1 - px0, Y(-0.9) - Y(-0.56), 44);
    g.fill();
    g.strokeStyle = "rgba(46,230,170,0.75)";
    g.lineWidth = 3;
    g.stroke();
    icon(g, "live", X(1.0), Y(-0.73), 44, "#5ff0c4");
    g.textAlign = start;
    g.fillStyle = "#5ff0c4";
    fit(g, labels.live, 600, 34, 0.46 * SC);
    g.fillText(labels.live, X(1.16), Y(-0.73));

    const nodes = [-1.4, 0, 1.4];
    const ty = Y(-1.3);
    g.lineCap = "round";
    g.strokeStyle = "rgba(169,196,222,0.25)";
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(X(nodes[0]), ty);
    g.lineTo(X(nodes[2]), ty);
    g.stroke();
    g.save();
    g.shadowColor = "rgba(0,223,219,0.9)";
    g.shadowBlur = 16;
    g.strokeStyle = turn ? "#8ff8ff" : "#2ee6e2";
    g.beginPath();
    g.moveTo(X(nodes[0]), ty);
    g.lineTo(X(nodes[0] + (nodes[2] - nodes[0]) * fill), ty);
    g.stroke();
    g.restore();
    for (const mid of [-0.7, 0.7]) {
      g.fillStyle = (mid < 0 ? fill >= 0.25 : fill >= 0.75) ? "#2ee6e2" : "rgba(169,196,222,0.35)";
      g.beginPath();
      g.arc(X(mid), ty, 7, 0, Math.PI * 2);
      g.fill();
    }
    const lit = [true, soon || turn, turn];
    const names = [labels.stepWaiting, labels.stepSoon, labels.stepTurn];
    nodes.forEach((nx, i) => {
      const x = X(nx);
      g.save();
      if (lit[i]) {
        g.shadowColor = "rgba(0,223,219,0.95)";
        g.shadowBlur = 22;
        g.fillStyle = "#041b33";
        g.beginPath();
        g.arc(x, ty, 26, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#5ff6f2";
        g.lineWidth = 7;
        g.stroke();
        g.fillStyle = "#8ff8ff";
        g.beginPath();
        g.arc(x, ty, 11, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = "rgba(4,16,32,0.7)";
        g.beginPath();
        g.arc(x, ty, 20, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(169,196,222,0.4)";
        g.lineWidth = 5;
        g.stroke();
      }
      g.restore();
      g.textAlign = "center";
      g.fillStyle = lit[i] ? (i === 2 ? "#5ff6f2" : "#e8f6ff") : "rgba(169,196,222,0.55)";
      fit(g, names[i], lit[i] ? 600 : 500, 38, 1.2 * SC);
      g.fillText(names[i], x, Y(-1.6));
    });
    face.tex.needsUpdate = true;
  };

  const drawNumber = (chars: number, turn: boolean) => {
    const g = num.g;
    const W = num.c.width;
    const H = num.c.height;
    g.clearRect(0, 0, W, H);
    g.direction = "ltr";
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.font = `700 210px ${sans}`;
    const shown = NUMBER.slice(0, chars);
    const hidden = "•".repeat(Math.max(0, NUMBER.length - chars));
    const sw = g.measureText(shown).width;
    const hw = g.measureText(hidden).width;
    const x = W / 2 - (sw + hw) / 2;
    const y = H / 2 + 10;
    g.save();
    g.shadowColor = turn ? "rgba(95,246,242,1)" : "rgba(0,223,219,0.85)";
    g.shadowBlur = turn ? 52 : 34;
    const grad = g.createLinearGradient(0, y - 90, 0, y + 90);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(1, turn ? "#b8fffc" : "#9ff2ff");
    g.fillStyle = grad;
    g.fillText(shown, x, y);
    g.restore();
    g.fillStyle = "rgba(169,196,222,0.3)";
    g.fillText(hidden, x + sw, y);
    num.tex.needsUpdate = true;
  };

  let faceKey = "";
  let numKey = "";
  document.fonts?.ready
    .then(() => {
      faceKey = numKey = "";
    })
    .catch(() => {});

  /* ── Per frame ── */
  const rimCold = new THREE.Color(0x45f2ff);
  const rimHot = new THREE.Color(0xb6fffd);
  const glassCold = new THREE.Color(0x0b3a8c);
  const glassHot = new THREE.Color(0x0aa6ae);
  const plateCold = new THREE.Color(0x05173d);

  const update = (s: TicketState) => {
    const { t, draw, solid, ink, env, turn, pt } = s;
    ticket.visible = draw > 0.001;
    glassMat.opacity = 0.62 * solid;
    panelMat.opacity = 0.2 * solid;
    plateMat.opacity = 0.8 * solid;
    faceMat.opacity = ink;
    numMat.opacity = ink;
    glassMat.emissive.copy(glassCold).lerp(glassHot, turn);
    glassMat.emissiveIntensity = 0.7 + 0.55 * turn;
    plateMat.emissive.copy(plateCold).lerp(glassHot, turn * 0.5);
    panelMat.emissiveIntensity = 0.35 + turn * 0.4;
    rimMat.color.copy(rimCold).lerp(rimHot, turn);
    const pulse = turn * (0.5 + 0.5 * Math.sin(t * 4));
    rimMat.opacity = Math.min(1, draw * 0.95 + pulse * 0.2);
    glowMat.opacity = draw * (0.16 + 0.2 * turn + pulse * 0.1);
    innerRimMat.opacity = solid * 0.55;
    rims.forEach((r, i) => r.geometry.setDrawRange(0, Math.floor((i < 3 ? draw : solid) * SEGS) * 6 * 6));
    backLight.intensity = 30 * solid + 40 * turn;

    stage.visible = env > 0.001;
    ringUniforms.uTime.value = t;
    ringUniforms.uOpacity.value = env;
    ringUniforms.uHot.value = turn;
    ring.rotation.y = t * 0.12;
    ringTilt.scale.setScalar(0.85 + 0.15 * env);
    const bob = (ph: number) => Math.sin(t * 0.8 + ph) * 0.09;
    calendar.position.set(-3.0 - (1 - env) * 0.8, 1.05 + bob(0), -1.0);
    calendar.rotation.set(0.05 + pt.y * 0.1, 0.42 + pt.x * 0.2, -0.06);
    calendar.scale.setScalar(Math.max(0.001, env));
    clock.position.set(3.05 + (1 - env) * 0.8, 1.15 + bob(1.7), -0.8);
    clock.rotation.set(0.05 + pt.y * 0.1, -0.4 + pt.x * 0.2, 0.04);
    clock.scale.setScalar(Math.max(0.001, env * (1 + pulse * 0.06)));
    const turns = t * 0.35 + s.wait * Math.PI * 3;
    minuteHand.rotation.z = -turns;
    hourHand.rotation.z = -turns / 12 - 0.9;
    clockRimMat.opacity = env * (0.6 + 0.4 * pulse + 0.2 * turn);
    pedestal.position.set(0, -TH / 2 - 0.6 - (1 - env) * 0.6, 0);
    pedMat.opacity = 0.95 * env;
    pedRimMat.opacity = env * (0.8 + 0.2 * Math.sin(t * 1.6)) + pulse * 0.3;
    padGlowMat.opacity = env * (0.14 + 0.26 * turn);
    floorMat.opacity = env * 0.6;
    beamMat.opacity = env * (0.12 + 0.18 * turn);

    const hot = turn > 0.5;
    const fk = `${s.ahead}|${Math.round(s.fill * 60)}|${s.soon}|${hot}|${rtl}|${logoReady}|${labels.title}|${labels.position}|${labels.demo}`;
    if (fk !== faceKey) {
      faceKey = fk;
      drawFace(s.ahead, s.fill, s.soon, hot);
    }
    const nk = `${s.chars}|${hot}`;
    if (nk !== numKey) {
      numKey = nk;
      drawNumber(s.chars, hot);
    }
  };

  return {
    ticket,
    stage,
    setLabels(next, nextRtl) {
      labels = next;
      rtl = nextRtl;
      faceKey = numKey = "";
    },
    update,
    dispose() {
      logo.onload = null;
      geos.forEach((x) => x.dispose());
      mats.forEach((x) => x.dispose());
      texs.forEach((x) => x.dispose());
    },
  };
}
