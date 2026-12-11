import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/*
 * The landing page's "how it works" sequence, driven by scroll progress (0..1):
 *
 *   a phone shows the service → glass cubes leave its screen → they converge
 *   into the outline of a ticket, which draws its neon edge and solidifies
 *   into glass → the number resolves → position and waiting time count down
 *   along the progress track → your turn.
 *
 * The ticket is modelled, not pictured: an extruded, notched glass slab with a
 * raised inner panel and a number plate at their own depths, neon edges, a
 * glass ring in orbit, a floating calendar tile, a clock disc whose hands run
 * as the wait goes by, and a lit pedestal. It is an illustration and the page
 * labels it as one; real ticket numbers only ever come from the backend.
 */

export interface StoryLabels {
  wordmark: string;
  institution: string;
  service: string;
  waiting: string;
  cta: string;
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

export interface StoryOptions {
  canvas: HTMLCanvasElement;
  getProgress: () => number;
  getPointer: () => { x: number; y: number };
  labels: StoryLabels;
  rtl: boolean;
}

export interface StoryHandle {
  setLabels: (labels: StoryLabels, rtl: boolean) => void;
  dispose: () => void;
}

const NUMBER = "A-042";
const AHEAD_START = 5;
const MINUTES = [2, 5, 7, 10, 12]; // by people ahead, 1..5

// Ticket geometry (world units)
const TW = 4.6;
const TH = 4.1;
const NY = 0.3; // notch centre height
const FRONT = 0.13; // front face of the slab
const PANEL = { w: 3.8, h: 2.92, y: -0.42, r: 0.3 };
const PLATE = { w: 3.3, h: 0.98, y: 0.12, r: 0.22 };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Small seeded PRNG so the composition is the same on every visit. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The ticket outline: rounded corners and a semicircular notch in each side. */
function ticketShape() {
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
function outline(shape: THREE.Shape, n: number, off: number, z: number, dy = 0) {
  const pts = shape.getSpacedPoints(n);
  const m = pts.length - 1;
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < m; i++) {
    const a = pts[(i - 1 + m) % m];
    const b = pts[(i + 1) % m];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    out.push(new THREE.Vector3(pts[i].x + (ty / l) * off, pts[i].y + dy - (tx / l) * off, z));
  }
  return new THREE.CatmullRomCurve3(out, true);
}

function inside(poly: THREE.Vector2[], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function canvasTexture(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { c, g: c.getContext("2d")!, tex };
}

/** A soft round light, for glows on the pedestal and the floor. */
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
  // a glass ribbon: bright lip on one edge, softer body, a sheen running round it
  float body = smoothstep(0.0, 0.3, vUv.y) * (0.35 + 0.65 * smoothstep(0.55, 1.0, vUv.y));
  float lip = exp(-pow((vUv.y - 0.93) * 14.0, 2.0));
  float front = 0.2 + 0.8 * smoothstep(-uRadius, uRadius * 0.6, vFront);
  float sheen = pow(0.5 + 0.5 * cos((vUv.x - uTime * 0.045) * 6.2831853), 10.0);
  vec3 cold = mix(vec3(0.07, 0.36, 1.0), vec3(0.0, 0.85, 0.9), vUv.y);
  vec3 col = mix(cold, vec3(0.2, 1.0, 0.95), uHot * 0.6) * (0.55 + 1.4 * sheen) + lip * vec3(0.6, 0.95, 1.0);
  float a = clamp((body * 0.85 + lip * 1.1) * front * (0.6 + 0.4 * sheen) * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}`;

export function createStory(opts: StoryOptions): StoryHandle | null {
  const { canvas } = opts;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;

  let labels = opts.labels;
  let rtl = opts.rtl;
  const css = getComputedStyle(document.documentElement);
  const sans = css.fontFamily || "sans-serif";

  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;

  const BASE_Z = 19;
  const NEAR_Z = 16.8; // once the phone has gone, the ticket fills more of the stage
  let fitZ = 1;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 0, BASE_Z);

  scene.add(new THREE.AmbientLight(0x6f8fd0, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(5, 7, 9);
  scene.add(key);
  const tealLight = new THREE.PointLight(0x00dfdb, 55, 26, 2);
  tealLight.position.set(4, -1.5, 5);
  scene.add(tealLight);
  const blueLight = new THREE.PointLight(0x168bff, 65, 26, 2);
  blueLight.position.set(-5, 3.5, 3);
  scene.add(blueLight);

  const root = new THREE.Group();
  scene.add(root);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [env];
  const keep = <G extends THREE.BufferGeometry>(g: G) => (geos.push(g), g);
  const keepM = <M extends THREE.Material>(m: M) => (mats.push(m), m);

  const T = new THREE.Vector3(0.2, 0.5, 0.6); // where the ticket stands

  /* ── Phone ── */
  const phone = new THREE.Group();
  root.add(phone);
  const bodyMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x123d80, metalness: 0.85, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.3, transparent: true }));
  phone.add(new THREE.Mesh(keep(new RoundedBoxGeometry(3.3, 6.8, 0.36, 8, 0.48)), bodyMat));
  const screenT = canvasTexture(600, 1300);
  texs.push(screenT.tex);
  const screenMat = keepM(new THREE.MeshBasicMaterial({ map: screenT.tex, transparent: true, toneMapped: false }));
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.02, 6.54)), screenMat);
  screen.position.z = 0.185;
  phone.add(screen);

  /* ── The glass ticket ── */
  const ticket = new THREE.Group();
  root.add(ticket);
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

  const panelGeo = keep(new THREE.ExtrudeGeometry(roundedRectShape(PANEL.w, PANEL.h, PANEL.r), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 16 }));
  const panelMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x3c86f0, roughness: 0.12, transparent: true, opacity: 0, depthWrite: false, clearcoat: 0.6, envMapIntensity: 0.5, emissive: 0x0e4fa6, emissiveIntensity: 0.35 }));
  const panel = new THREE.Mesh(panelGeo, panelMat);
  panel.position.set(0, PANEL.y, FRONT + 0.02);
  panel.renderOrder = 3;
  ticket.add(panel);

  const plateGeo = keep(new THREE.ExtrudeGeometry(roundedRectShape(PLATE.w, PLATE.h, PLATE.r), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 16 }));
  const plateMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x061a44, roughness: 0.14, transparent: true, opacity: 0, depthWrite: false, clearcoat: 0.6, envMapIntensity: 0.45, emissive: 0x05173d, emissiveIntensity: 0.5 }));
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, PLATE.y, FRONT + 0.06 + 0.015);
  plate.renderOrder = 4;
  ticket.add(plate);

  // Neon edges, drawn on as the ticket forms
  const rimMat = keepM(new THREE.MeshBasicMaterial({ color: 0x45f2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const glowMat = keepM(new THREE.MeshBasicMaterial({ color: 0x1aa8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const innerRimMat = keepM(new THREE.MeshBasicMaterial({ color: 0x7fd9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const SEGS = 520;
  const rims: THREE.Mesh[] = [];
  const addRim = (curve: THREE.Curve<THREE.Vector3>, radius: number, mat: THREE.Material, y = 0, z = 0) => {
    const m = new THREE.Mesh(keep(new THREE.TubeGeometry(curve, SEGS, radius, 6, true)), mat);
    m.position.set(0, y, z);
    m.renderOrder = 7;
    ticket.add(m);
    rims.push(m);
    return m;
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

  /* ── The stage around it: ring, tiles, pedestal ── */
  const stage = new THREE.Group();
  root.add(stage);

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

  // calendar tile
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

  // clock disc with moving hands
  const clock = new THREE.Group();
  stage.add(clock);
  const clockBody = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.64, 0.64, 0.16, 72)), tileMat);
  clockBody.rotation.x = Math.PI / 2;
  clockBody.renderOrder = 1;
  clock.add(clockBody);
  const clockRimMat = keepM(new THREE.MeshBasicMaterial({ color: 0x45f2ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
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
      g.lineWidth = i % 3 === 0 ? 8 : 4;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
      g.lineTo(128 + Math.cos(a) * (i % 3 === 0 ? 72 : 80), 128 + Math.sin(a) * (i % 3 === 0 ? 72 : 80));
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

  // pedestal
  const pedestal = new THREE.Group();
  stage.add(pedestal);
  const pedMat = keepM(new THREE.MeshPhysicalMaterial({ color: 0x06173a, metalness: 0.4, roughness: 0.3, clearcoat: 0.6, envMapIntensity: 0.35, transparent: true, opacity: 0 }));
  pedestal.add(new THREE.Mesh(keep(new THREE.CylinderGeometry(2.5, 2.62, 0.16, 120)), pedMat));
  const pedRimMat = keepM(new THREE.MeshBasicMaterial({ color: 0x3ef3ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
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
  // light rising from the pedestal to the ticket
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

  /* ── Cubes: they leave the phone and become the ticket ── */
  const rand = rng(42);
  const poly = shape.getPoints(24);
  const targets: THREE.Vector2[] = [];
  const PITCH = 0.3;
  for (let y = -TH / 2 + 0.2; y <= TH / 2 - 0.15; y += PITCH)
    for (let x = -TW / 2 + 0.2; x <= TW / 2 - 0.15; x += PITCH) if (inside(poly, x, y)) targets.push(new THREE.Vector2(x, y));
  const N = targets.length;
  const cubeMat = keepM(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.25,
      roughness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: 0.85,
      emissive: 0x06425c,
      emissiveIntensity: 0.55,
    }),
  );
  const cubeGeo = keep(new RoundedBoxGeometry(1, 1, 1, 2, 0.14));
  const cubes = new THREE.InstancedMesh(cubeGeo, cubeMat, N);
  cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cubes.renderOrder = 8;
  root.add(cubes);
  const teal = new THREE.Color(0x00b9c6);
  const electric = new THREE.Color(0x1670f0);
  type Inst = { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; q: THREE.Quaternion; delay: number; hue: THREE.Color; spin: number };
  const insts: Inst[] = targets.map((tg) => ({
    a: new THREE.Vector3((rand() - 0.5) * 2.4, (rand() - 0.5) * 5.4, 0.3),
    b: new THREE.Vector3((rand() - 0.5) * 4.8, (rand() - 0.5) * 4.4, (rand() - 0.5) * 2.6).add(new THREE.Vector3(T.x - 0.9, T.y, T.z + 0.8)),
    c: new THREE.Vector3(tg.x, tg.y, 0.05 + rand() * 0.08).add(T),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI)),
    // the ticket fills in from the edge nearest the phone
    delay: (tg.x + TW / 2) / TW * 0.8 + rand() * 0.2,
    hue: teal.clone().lerp(electric, rand() * 0.75),
    spin: 0.6 + rand() * 1.4,
  }));

  /* ── Dust ── */
  const dustN = 220;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = (rand() - 0.5) * 16;
    dustPos[i * 3 + 1] = (rand() - 0.5) * 11;
    dustPos[i * 3 + 2] = (rand() - 0.5) * 8 - 1;
  }
  const dustGeo = keep(new THREE.BufferGeometry());
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustMat = keepM(new THREE.PointsMaterial({ color: 0x8af3f0, size: 0.035, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(new THREE.Points(dustGeo, dustMat));

  /* ── 2D drawing ── */
  const logo = new Image();
  let logoReady = false;
  logo.decoding = "async";
  logo.onload = () => {
    logoReady = true;
  };
  logo.src = "/brand/nawbet-mark.png";

  const drawScreen = (pressed: boolean) => {
    const g = screenT.g;
    const W = screenT.c.width;
    const H = screenT.c.height;
    g.clearRect(0, 0, W, H);
    g.save();
    roundRect(g, 0, 0, W, H, 70);
    g.clip();
    const bg = g.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#0b2447");
    bg.addColorStop(1, "#041020");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#01060f";
    roundRect(g, W / 2 - 80, 26, 160, 44, 22);
    g.fill();
    g.fillStyle = "#f1f7ff";
    g.font = `600 30px ${sans}`;
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.direction = "ltr";
    g.fillText("9:41", 44, 50);
    for (let i = 0; i < 4; i++) g.fillRect(W - 120 + i * 13, 58 - i * 7, 8, 8 + i * 7);
    g.font = `700 46px ${sans}`;
    const wm = labels.wordmark;
    const half = g.measureText(wm.slice(0, 4)).width;
    const full = g.measureText(wm).width;
    g.fillStyle = "#f1f7ff";
    g.fillText(wm.slice(0, 4), W / 2 - full / 2, 150);
    g.fillStyle = "#00dfdb";
    g.fillText(wm.slice(4), W / 2 - full / 2 + half, 150);
    g.direction = rtl ? "rtl" : "ltr";
    const sx = rtl ? W - 72 : 72;
    g.textAlign = rtl ? "right" : "left";
    g.fillStyle = "rgba(241,247,255,0.06)";
    roundRect(g, 40, 220, W - 80, 250, 36);
    g.fill();
    g.strokeStyle = "rgba(169,196,222,0.18)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "#a9c4de";
    g.font = `500 30px ${sans}`;
    g.fillText(labels.institution, sx, 285);
    g.fillStyle = "#f1f7ff";
    g.font = `600 44px ${sans}`;
    g.fillText(labels.service, sx, 345);
    g.fillStyle = "#2ee6e2";
    g.font = `500 30px ${sans}`;
    g.fillText(labels.waiting, sx, 410);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = "rgba(241,247,255,0.045)";
      roundRect(g, 40, 510 + i * 130, W - 80, 104, 28);
      g.fill();
      g.fillStyle = "rgba(169,196,222,0.35)";
      roundRect(g, rtl ? W - 300 : 76, 548 + i * 130, 224, 22, 11);
      g.fill();
      g.fillStyle = "rgba(169,196,222,0.18)";
      roundRect(g, rtl ? W - 220 : 76, 582 + i * 130, 144, 16, 8);
      g.fill();
    }
    const by = H - 300;
    if (pressed) {
      g.save();
      g.shadowColor = "rgba(0,223,219,0.95)";
      g.shadowBlur = 60;
    }
    const cg = g.createLinearGradient(0, by, W, by + 120);
    cg.addColorStop(0, pressed ? "#5ff6f2" : "#00dfdb");
    cg.addColorStop(1, pressed ? "#8cd0ff" : "#4fb4ff");
    g.fillStyle = cg;
    roundRect(g, pressed ? 52 : 40, by + (pressed ? 26 : 20), W - (pressed ? 104 : 80), pressed ? 108 : 120, 34);
    g.fill();
    if (pressed) g.restore();
    g.fillStyle = "#041020";
    g.textAlign = "center";
    g.font = `700 44px ${sans}`;
    g.fillText(labels.cta, W / 2, by + 82);
    g.fillStyle = "rgba(241,247,255,0.5)";
    roundRect(g, W / 2 - 90, H - 40, 180, 10, 5);
    g.fill();
    g.restore();
    screenT.tex.needsUpdate = true;
  };

  // panel coordinates: x in -TW/2..TW/2 (mirrored for right-to-left), y up
  const X = (x: number) => (rtl ? TW / 2 - x : x + TW / 2) * SC;
  const Y = (y: number) => (TH / 2 - y) * SC;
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

  /** Sets the largest font up to `size` at which `text` fits `max` px. */
  const fit = (g: CanvasRenderingContext2D, text: string, weight: number, size: number, max: number) => {
    let s = size;
    g.font = `${weight} ${s}px ${sans}`;
    while (s > 18 && g.measureText(text).width > max) {
      s -= 2;
      g.font = `${weight} ${s}px ${sans}`;
    }
  };

  const drawFace = (ahead: number, fill: number, soon: boolean, turn: boolean) => {
    const g = face.g;
    const W = face.c.width;
    const H = face.c.height;
    g.clearRect(0, 0, W, H);
    g.textBaseline = "middle";

    // brand lockup: the official mark on its light tile, then the name
    g.direction = "ltr";
    g.font = `700 88px ${sans}`;
    const wm = labels.wordmark;
    const half = g.measureText(wm.slice(0, 4)).width;
    const full = g.measureText(wm).width;
    const tile = 108;
    const total = tile + 28 + full;
    const lx = W / 2 - total / 2;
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
    // title row, with the demo note at the far end
    icon(g, "ticket", X(-1.56), Y(0.8), 50, "#62ecff");
    g.textAlign = start;
    g.fillStyle = "#d6ebff";
    fit(g, labels.title, 500, 48, 1.75 * SC);
    g.fillText(labels.title, X(-1.3), Y(0.8));
    g.textAlign = end;
    g.fillStyle = "rgba(169,196,222,0.8)";
    fit(g, labels.demo, 500, 30, 1.1 * SC);
    g.fillText(labels.demo, X(1.66), Y(0.8));

    // figures: position and estimated time, then the live chip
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

    // progress track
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

  let screenKey = "";
  let faceKey = "";
  let numKey = "";
  const refresh = (pressed: boolean, ahead: number, fill: number, soon: boolean, turn: boolean, chars: number) => {
    const sk = `${pressed}|${rtl}|${labels.cta}|${labels.service}`;
    if (sk !== screenKey) {
      screenKey = sk;
      drawScreen(pressed);
    }
    const fk = `${ahead}|${Math.round(fill * 60)}|${soon}|${turn}|${rtl}|${logoReady}|${labels.title}|${labels.position}`;
    if (fk !== faceKey) {
      faceKey = fk;
      drawFace(ahead, fill, soon, turn);
    }
    const nk = `${chars}|${turn}`;
    if (nk !== numKey) {
      numKey = nk;
      drawNumber(chars, turn);
    }
  };
  document.fonts?.ready
    .then(() => {
      screenKey = faceKey = numKey = "";
    })
    .catch(() => {});

  /* ── Frame ── */
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const ident = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();
  const royal = new THREE.Color(0x2a6ff0);
  const spinQ = new THREE.Quaternion();
  const tmpQ = new THREE.Quaternion();
  const spinE = new THREE.Euler();
  const phoneA = new THREE.Vector3(-1.4, 0, 0.2);
  const phoneB = new THREE.Vector3(-5.6, -0.8, -4.5);
  const rimCold = new THREE.Color(0x45f2ff);
  const rimHot = new THREE.Color(0xb6fffd);
  const glassCold = new THREE.Color(0x0b3a8c);
  const glassHot = new THREE.Color(0x0aa6ae);
  let smooth = 0;
  let last = performance.now();
  const pt = { x: 0, y: 0 };
  const t0 = performance.now();

  const frame = () => {
    const now = performance.now();
    const t = (now - t0) / 1000;
    // never a negative step: a late frame can carry an earlier timestamp than the last one seen
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
    last = Math.max(last, now);
    // time-based easing toward the scroll position: the same feel at any frame rate
    smooth += (opts.getProgress() - smooth) * (1 - Math.exp(-dt * 7));
    const p = smooth;
    const ptr = opts.getPointer();
    const k = 1 - Math.exp(-dt * 4);
    pt.x += (ptr.x - pt.x) * k;
    pt.y += (ptr.y - pt.y) * k;

    const w0 = easeOut(seg(p, 0, 0.08)); // phone in
    const pressed = p > 0.15 && p < 0.27;
    const w1 = seg(p, 0.18, 0.32); // cubes leave the screen
    const w2 = seg(p, 0.3, 0.45); // they converge into the ticket
    const draw = ease(seg(p, 0.36, 0.5)); // the edge draws itself
    const solid = ease(seg(p, 0.42, 0.54)); // glass forms
    const melt = seg(p, 0.46, 0.57); // cubes dissolve into it
    const env = ease(seg(p, 0.44, 0.6)); // ring, tiles, pedestal
    const wNum = seg(p, 0.52, 0.6);
    const wProg = seg(p, 0.6, 0.84);
    const wTurn = ease(seg(p, 0.84, 0.9));
    const wOut = seg(p, 0.95, 1);
    const away = ease(seg(p, 0.28, 0.5));

    camera.position.z = (BASE_Z + (NEAR_Z - BASE_Z) * ease(seg(p, 0.4, 0.6))) * fitZ;
    root.rotation.y = -0.1 + pt.x * 0.14;
    root.rotation.x = pt.y * 0.06;
    root.scale.setScalar(1 - wOut * 0.08);

    // phone: rises in, offers the button, then steps back and away
    phone.position.lerpVectors(phoneA, phoneB, away);
    phone.position.y += (1 - w0) * -2.2;
    phone.rotation.set(0.05, 0.3 + away * 0.5, -0.04);
    phone.scale.setScalar((0.75 + 0.25 * w0) * (1 - away * 0.2) * (pressed ? 0.985 : 1));
    const phoneFade = 1 - ease(seg(p, 0.38, 0.5));
    bodyMat.opacity = phoneFade;
    screenMat.opacity = (0.35 + 0.65 * w0) * phoneFade;
    phone.visible = phoneFade > 0.01;

    // ticket: arrives turned, settles facing the reader, then follows the pointer
    const settle = ease(seg(p, 0.36, 0.56));
    ticket.position.set(T.x, T.y + Math.sin(t * 0.9) * 0.06 * settle, T.z);
    ticket.rotation.set(0.06 - pt.y * 0.14 + (1 - settle) * 0.25, -0.16 + pt.x * 0.3 + (1 - settle) * 0.7, (1 - settle) * -0.08);
    ticket.scale.setScalar(0.9 + 0.1 * settle);
    ticket.visible = draw > 0.001;
    glassMat.opacity = 0.62 * solid;
    panelMat.opacity = 0.2 * solid;
    plateMat.opacity = 0.8 * solid;
    const ink = ease(seg(p, 0.47, 0.56));
    faceMat.opacity = ink;
    numMat.opacity = ink;
    glassMat.emissive.copy(glassCold).lerp(glassHot, wTurn);
    glassMat.emissiveIntensity = 0.7 + 0.55 * wTurn;
    plateMat.emissive.setHex(0x05173d).lerp(glassHot, wTurn * 0.5);
    panelMat.emissiveIntensity = 0.35 + wTurn * 0.4;
    rimMat.color.copy(rimCold).lerp(rimHot, wTurn);
    const pulse = wTurn * (0.5 + 0.5 * Math.sin(t * 4));
    rimMat.opacity = Math.min(1, draw * 0.95 + pulse * 0.2);
    glowMat.opacity = draw * (0.16 + 0.2 * wTurn + pulse * 0.1);
    innerRimMat.opacity = solid * 0.55;
    rims.forEach((r, i) => {
      const segs = i < 3 ? draw : solid;
      r.geometry.setDrawRange(0, Math.floor(segs * SEGS) * 6 * 6);
    });
    backLight.intensity = 30 * solid + 40 * wTurn;

    // the stage
    stage.position.copy(T);
    stage.visible = env > 0.001;
    ringUniforms.uTime.value = t;
    ringUniforms.uOpacity.value = env;
    ringUniforms.uHot.value = wTurn;
    ring.rotation.y = t * 0.12;
    ringTilt.scale.setScalar(0.85 + 0.15 * env);
    const bob = (ph: number) => Math.sin(t * 0.8 + ph) * 0.09;
    calendar.position.set(-3.0 - (1 - env) * 0.8, 1.05 + bob(0), -1.0);
    calendar.rotation.set(0.05 + pt.y * 0.1, 0.42 + pt.x * 0.2, -0.06);
    calendar.scale.setScalar(env);
    clock.position.set(3.05 + (1 - env) * 0.8, 1.15 + bob(1.7), -0.8);
    clock.rotation.set(0.05 + pt.y * 0.1, -0.4 + pt.x * 0.2, 0.04);
    clock.scale.setScalar(env * (1 + pulse * 0.06));
    const turns = t * 0.35 + wProg * Math.PI * 3;
    minuteHand.rotation.z = -turns;
    hourHand.rotation.z = -turns / 12 - 0.9;
    clockRimMat.opacity = 0.6 + 0.4 * pulse + 0.2 * wTurn;
    pedestal.position.set(0, -TH / 2 - 0.6 - (1 - env) * 0.6, 0);
    pedMat.opacity = 0.95 * env;
    pedRimMat.opacity = env * (0.8 + 0.2 * Math.sin(t * 1.6)) + pulse * 0.3;
    padGlowMat.opacity = env * (0.14 + 0.26 * wTurn);
    floorMat.opacity = env * 0.6;
    beamMat.opacity = env * (0.12 + 0.18 * wTurn);

    // cubes
    const phoneWorld = phone.position;
    const shrinkAll = 1 - wOut * 0.2;
    for (let i = 0; i < N; i++) {
      const it = insts[i];
      const stag = (x: number) => ease(clamp((x - it.delay * 0.4) / 0.6));
      const e1 = stag(w1);
      const e2 = stag(w2);
      const e3 = stag(melt);
      pos.copy(it.a).add(phoneWorld);
      pos.lerp(it.b, e1).lerp(it.c, e2);
      const tumble = e1 * (1 - e2);
      spinE.set(t * it.spin * 0.6, t * it.spin, 0);
      spinQ.setFromEuler(spinE);
      tmpQ.copy(ident).slerp(spinQ, tumble * 0.6);
      quat.copy(ident).slerp(it.q, tumble).multiply(tmpQ);
      const size = 0.26 * e1 * (1 - e3) * shrinkAll;
      scl.set(size, size, size * (1 - 0.5 * e2));
      m4.compose(pos, quat, scl);
      cubes.setMatrixAt(i, m4);
      col.copy(it.hue).lerp(royal, e2 * 0.6);
      cubes.setColorAt(i, col);
    }
    cubes.instanceMatrix.needsUpdate = true;
    if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
    cubes.visible = w1 > 0 && melt < 1;

    // the ticket's live figures
    const ahead = Math.max(1, Math.round(AHEAD_START - (AHEAD_START - 1) * wProg));
    const fill = wTurn > 0.5 ? 1 : wProg < 0.6 ? 0.5 * (wProg / 0.6) : 0.5 + 0.35 * ((wProg - 0.6) / 0.4);
    refresh(pressed, ahead, fill, ahead <= 2, wTurn > 0.5, Math.round(wNum * NUMBER.length));

    tealLight.intensity = 55 + wTurn * 80;

    renderer.render(scene, camera);
  };

  /* ── Lifecycle: size, visibility, loop ── */
  const size = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole composition in frame on narrower stages
    fitZ = w / h < 0.95 ? 1 / Math.max(0.7, w / h / 0.95) : 1;
    camera.updateProjectionMatrix();
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(canvas);

  let raf = 0;
  let running = false;
  let visible = false;
  const loop = () => {
    frame();
    if (running) raf = requestAnimationFrame(loop);
  };
  const update = () => {
    const should = visible && document.visibilityState === "visible";
    if (should && !running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  };
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    update();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", update);
  frame();

  return {
    setLabels(next, nextRtl) {
      labels = next;
      rtl = nextRtl;
      screenKey = faceKey = numKey = "";
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", update);
      logo.onload = null;
      geos.forEach((x) => x.dispose());
      mats.forEach((x) => x.dispose());
      texs.forEach((x) => x.dispose());
      cubes.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
