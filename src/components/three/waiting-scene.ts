import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { canvasTexture, roundRect } from "./glass-ticket";
import { sceneBox } from "./waiting-box";

/*
 * "Waiting belongs to the past": a scroll-driven isometric diorama in three acts.
 *
 *   01  A waiting room in muted, desaturated tones: people queue at a counter
 *       whose board is stuck on one number, others sit and wonder, paper
 *       tickets hang in the air, the clock on the wall runs fast.
 *   02  The paper tickets burst into particles, the people dissolve into them,
 *       the room sinks away; a phone rises from where the floor was and the
 *       particles stream into its screen, which lights up with a ticket.
 *   03  The GEDAMAK alternative: the phone shows the ticket counting down
 *       (position, estimated time, live), and around it three small islands,
 *       a café, a sofa, a park bench, each with someone waiting there instead,
 *       reached by light pulses from the queue.
 *
 * Real geometry under an orthographic camera, lit and shadowed; the colours
 * move from grey to the brand's navy, electric blue and turquoise. Every
 * figure on the phone is a demonstration and is labelled as one.
 */

export interface WaitingLabels {
  wordmark: string;
  title: string;
  demo: string;
  position: string;
  eta: string;
  live: string;
  ordinal: (n: number) => string;
  minutes: (n: number) => string;
}

export interface WaitingOptions {
  canvas: HTMLCanvasElement;
  /** Progress through the pinned story, 0..1. */
  getProgress: () => number;
  /** How far the stage has come into view, 0..1 (1 once it is pinned). */
  getEnter: () => number;
  getPointer: () => { x: number; y: number };
  /** The box, in page px, the scene should fill (it is placed and sized to sit inside it). */
  getSlot: () => DOMRect | null;
  /** Called if the GPU drops the context; the page then shows its stills. */
  onLost?: () => void;
  labels: WaitingLabels;
  rtl: boolean;
}

export interface WaitingHandle {
  setLabels: (labels: WaitingLabels, rtl: boolean) => void;
  dispose: () => void;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeBack = (t: number) => {
  const c = 1.5;
  return t <= 0 ? 0 : t >= 1 ? 1 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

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

// The old room, desaturated; the people in muted clothes
const MUTED = { floor: 0x3e4552, wall: 0x515a67, wallB: 0x4a535f, counter: 0x6a7079, top: 0x9ba1a8, chair: 0x58606a, base: 0x3a4049, paper: 0xe6e1d6 };
const PEOPLE = [0x8d8a85, 0x6f7a84, 0x9a8f80, 0x66726a, 0x7d706a, 0x5f6670, 0xa39a8c, 0x77808a];
const SKIN = 0xc9c1b5;
const MINUTES = [2, 5, 7, 10, 12]; // by people ahead, 1..5
const NUMBER = "A-042";

const PARTICLE_VERT = /* glsl */ `
attribute vec3 aStart;
attribute vec3 aEnd;
attribute float aSeed;
uniform float uP;
uniform float uTime;
uniform float uSize;
uniform float uFade;
varying float vA;
varying float vT;
varying float vSeed;
void main() {
  float d = aSeed * 0.35;
  float t = clamp((uP - d) / 0.65, 0.0, 1.0);
  float e = t * t * (3.0 - 2.0 * t);
  vec3 mid = mix(aStart, aEnd, 0.45) + vec3(sin(aSeed * 41.0), 1.1 + fract(aSeed * 7.3) * 1.6, cos(aSeed * 33.0)) * 1.3;
  vec3 p = mix(mix(aStart, mid, e), mix(mid, aEnd, e), e);
  p += vec3(sin(uTime * 1.3 + aSeed * 20.0), cos(uTime * 1.1 + aSeed * 13.0), sin(uTime * 0.9 + aSeed * 7.0)) * 0.07 * (1.0 - e * e);
  vT = e;
  vSeed = aSeed;
  vA = smoothstep(0.0, 0.04, uP - d) * uFade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.5 + fract(aSeed * 13.7) * 0.8) * (0.7 + e * 0.45);
}`;

const PARTICLE_FRAG = /* glsl */ `
varying float vA;
varying float vT;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c));
  vec3 paper = vec3(0.86, 0.84, 0.79);
  vec3 brand = mix(vec3(0.0, 0.87, 0.86), vec3(0.09, 0.55, 1.0), fract(vSeed * 5.1));
  vec3 col = mix(paper, brand, smoothstep(0.0, 0.32, vT)) * (0.8 + vT * 0.7);
  gl_FragColor = vec4(col * a * vA, 0.0);
}`;

const DUST_VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uSize;
varying float vSeed;
void main() {
  vec3 p = position + vec3(sin(uTime * 0.21 + aSeed * 40.0), sin(uTime * 0.17 + aSeed * 23.0) * 1.4, cos(uTime * 0.19 + aSeed * 31.0)) * 0.35;
  vSeed = aSeed;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.4 + fract(aSeed * 9.7));
}`;

const DUST_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uA;
uniform float uTime;
varying float vSeed;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  float tw = 0.5 + 0.5 * sin(uTime * (0.6 + fract(vSeed * 3.1)) + vSeed * 50.0);
  gl_FragColor = vec4(uColor * a * uA * (0.35 + 0.65 * tw), 0.0);
}`;

export function createWaiting(opts: WaitingOptions): WaitingHandle | null {
  const { canvas } = opts;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  if (!renderer.getContext() || renderer.getContext().isContextLost()) {
    renderer.dispose();
    return null;
  }
  const wideAtStart = window.matchMedia("(min-width: 1024px)").matches;
  renderer.setPixelRatio(Math.min(wideAtStart ? 1.75 : 1.5, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = wideAtStart;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  let labels = opts.labels;
  let rtl = opts.rtl;
  const sans = getComputedStyle(document.documentElement).fontFamily || "sans-serif";

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [env];
  const keep = <G extends THREE.BufferGeometry>(g: G) => (geos.push(g), g);
  const keepM = <M extends THREE.Material>(m: M) => (mats.push(m), m);

  /* ── Camera: isometric, orthographic ── */
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
  const VIEW = new THREE.Vector3(1, 0.86, 1).normalize();
  const R = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), VIEW).normalize();
  const U = new THREE.Vector3().crossVectors(VIEW, R).normalize();
  const target = new THREE.Vector3();
  const ROOM_T = new THREE.Vector3(0, 0.6, 0);
  const PHONE_POS = new THREE.Vector3(0.3, 2.6, 0.5);
  const fromScreen = (sx: number, sy: number, back = 0) => PHONE_POS.clone().addScaledVector(R, sx).addScaledVector(U, sy).addScaledVector(VIEW, -back);

  /* ── Light ── */
  const hemi = new THREE.HemisphereLight(0xc4cdd8, 0x272c34, 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffeedd, 2.5);
  key.position.set(-3.5, 11, 6.5);
  key.castShadow = renderer.shadowMap.enabled;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 3;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xa9b8cc, 0.55);
  fill.position.set(9, 5, -2);
  scene.add(fill);
  const tealLight = new THREE.PointLight(0x00dfdb, 0, 30, 1.4);
  tealLight.position.set(3.5, 5, 4.5);
  const blueLight = new THREE.PointLight(0x168bff, 0, 30, 1.4);
  blueLight.position.set(-4.5, 6, -1);
  scene.add(tealLight, blueLight);

  /* ── The waiting room ── */
  const room = new THREE.Group();
  scene.add(room);
  const roomMats: THREE.MeshStandardMaterial[] = [];
  const mat = (hex: number, rough = 0.85, metal = 0) => {
    const m = keepM(new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, transparent: true, envMapIntensity: 0.35 }));
    roomMats.push(m);
    return m;
  };
  const place = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = room) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Floor, tiled
  const tiles = canvasTexture(640, 480);
  texs.push(tiles.tex);
  {
    const g = tiles.g;
    g.fillStyle = "#c9ced6";
    g.fillRect(0, 0, 640, 480);
    g.strokeStyle = "rgba(40,46,56,0.16)";
    g.lineWidth = 2;
    for (let x = 0; x <= 640; x += 64) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 480);
      g.stroke();
    }
    for (let y = 0; y <= 480; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(640, y);
      g.stroke();
    }
    tiles.tex.needsUpdate = true;
  }
  const floorMat = mat(MUTED.floor, 0.9);
  floorMat.map = tiles.tex;
  const floor = place(keep(new RoundedBoxGeometry(10, 0.4, 7.5, 3, 0.1)), floorMat, 0, -0.2, 0);
  floor.castShadow = false;
  const wallA = place(keep(new THREE.BoxGeometry(0.24, 2.6, 7.5)), mat(MUTED.wall), -4.88, 1.3, 0);
  const wallB = place(keep(new THREE.BoxGeometry(10, 2.6, 0.24)), mat(MUTED.wallB), 0, 1.3, -3.63);
  const walls = [wallA, wallB];

  // A window of pale daylight
  const win = canvasTexture(256, 144);
  texs.push(win.tex);
  {
    const g = win.g;
    const grad = g.createLinearGradient(0, 0, 0, 144);
    grad.addColorStop(0, "#b4c0cf");
    grad.addColorStop(1, "#8e9bab");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 144);
    g.fillStyle = "#3f4752";
    g.fillRect(0, 0, 256, 8);
    g.fillRect(0, 136, 256, 8);
    g.fillRect(0, 0, 8, 144);
    g.fillRect(248, 0, 8, 144);
    g.fillRect(124, 0, 8, 144);
    win.tex.needsUpdate = true;
  }
  const winMat = mat(0xffffff, 0.6);
  winMat.map = win.tex;
  winMat.emissive = new THREE.Color(0x46505e);
  const winMesh = place(keep(new THREE.PlaneGeometry(2.2, 1.24)), winMat, -4.755, 1.5, 1.3);
  winMesh.rotation.y = Math.PI / 2;
  winMesh.castShadow = false;

  // Daylight from the window, lying on the floor
  const shaft = canvasTexture(256, 128);
  texs.push(shaft.tex);
  {
    const g = shaft.g;
    const lg = g.createLinearGradient(0, 0, 256, 0);
    lg.addColorStop(0, "rgba(255,240,215,0.34)");
    lg.addColorStop(0.55, "rgba(255,240,215,0.12)");
    lg.addColorStop(1, "rgba(255,240,215,0)");
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(0, 22);
    g.lineTo(256, 0);
    g.lineTo(256, 128);
    g.lineTo(0, 106);
    g.closePath();
    g.fill();
    shaft.tex.needsUpdate = true;
  }
  const shaftMat = keepM(new THREE.MeshBasicMaterial({ map: shaft.tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  roomMats.push(shaftMat as unknown as THREE.MeshStandardMaterial);
  const shaftMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.4, 2.4)), shaftMat);
  shaftMesh.rotation.x = -Math.PI / 2;
  shaftMesh.position.set(-3.05, 0.012, 1.55);
  room.add(shaftMesh);

  // The clock, running fast
  const clock = new THREE.Group();
  clock.position.set(-2.3, 1.9, -3.49);
  room.add(clock);
  const face = place(keep(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 48)), mat(0xdcd8d0, 0.5), 0, 0, 0, clock);
  face.rotation.x = Math.PI / 2;
  const rimC = place(keep(new THREE.TorusGeometry(0.42, 0.04, 10, 48)), mat(0x2f343c, 0.4, 0.3), 0, 0, 0.02, clock);
  rimC.castShadow = false;
  const dial = canvasTexture(128, 128);
  texs.push(dial.tex);
  {
    const g = dial.g;
    g.strokeStyle = "#4a4f57";
    g.lineCap = "round";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.lineWidth = i % 3 ? 3 : 6;
      g.beginPath();
      g.moveTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54);
      g.lineTo(64 + Math.cos(a) * (i % 3 ? 47 : 42), 64 + Math.sin(a) * (i % 3 ? 47 : 42));
      g.stroke();
    }
    dial.tex.needsUpdate = true;
  }
  const dialMat = keepM(new THREE.MeshBasicMaterial({ map: dial.tex, transparent: true, depthWrite: false }));
  roomMats.push(dialMat as unknown as THREE.MeshStandardMaterial);
  const dialMesh = new THREE.Mesh(keep(new THREE.CircleGeometry(0.4, 40)), dialMat);
  dialMesh.position.z = 0.035;
  clock.add(dialMesh);
  const handMat = mat(0x2a2e35, 0.5);
  const hand = (len: number, w: number) => {
    const g = keep(new THREE.BoxGeometry(w, len, 0.02));
    g.translate(0, len / 2 - w / 2, 0);
    const m = new THREE.Mesh(g, handMat);
    m.position.z = 0.05;
    clock.add(m);
    return m;
  };
  const hourHand = hand(0.22, 0.05);
  const minuteHand = hand(0.33, 0.035);

  // The counter, its glass, and a board stuck on one number
  place(keep(new THREE.BoxGeometry(3.6, 1.0, 0.8)), mat(MUTED.counter), 2.3, 0.5, -2.85);
  place(keep(new THREE.BoxGeometry(3.8, 0.08, 0.95)), mat(MUTED.top, 0.6), 2.3, 1.04, -2.85);
  const glassMat = mat(0xbac4d0, 0.15);
  glassMat.opacity = 0.18;
  glassMat.depthWrite = false;
  const glassPane = place(keep(new THREE.PlaneGeometry(3.5, 0.7)), glassMat, 2.3, 1.43, -2.55);
  glassPane.castShadow = false;
  place(keep(new THREE.BoxGeometry(2.1, 0.66, 0.1)), mat(0x2a2f37, 0.5), 2.3, 2.1, -3.47);
  const board = canvasTexture(512, 144);
  texs.push(board.tex);
  {
    const g = board.g;
    g.fillStyle = "#15181d";
    g.fillRect(0, 0, 512, 144);
    g.font = `700 92px ${sans}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "rgba(201,162,90,0.55)";
    g.shadowBlur = 16;
    g.fillStyle = "#c9a25a";
    g.fillText("A-017", 256, 78);
    board.tex.needsUpdate = true;
  }
  const boardMat = keepM(new THREE.MeshBasicMaterial({ map: board.tex, transparent: true, toneMapped: false }));
  roomMats.push(boardMat as unknown as THREE.MeshStandardMaterial);
  const boardMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.92, 0.54)), boardMat);
  boardMesh.position.set(2.3, 2.1, -3.415);
  room.add(boardMesh);

  // Queue barriers
  const postGeo = keep(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 10));
  const baseGeo = keep(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 16));
  const postMat = mat(0x8b9098, 0.35, 0.6);
  const ropeMat = mat(0x6e5a56, 0.7);
  const posts: [number, number][] = [];
  for (const x of [1.65, 2.95]) for (const z of [-2.1, -0.9, 0.3]) posts.push([x, z]);
  for (const [x, z] of posts) {
    place(postGeo, postMat, x, 0.45, z);
    place(baseGeo, postMat, x, 0.02, z);
  }
  const ropeGeo = keep(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8));
  for (const x of [1.65, 2.95])
    for (const z of [-1.5, -0.3]) {
      const r = place(ropeGeo, ropeMat, x, 0.82, z);
      r.rotation.x = Math.PI / 2;
    }

  // Chairs in rows facing the board
  const seatGeo = keep(new THREE.BoxGeometry(0.58, 0.1, 0.52));
  const backGeo = keep(new THREE.BoxGeometry(0.58, 0.55, 0.08));
  const chairBaseGeo = keep(new THREE.BoxGeometry(0.5, 0.38, 0.44));
  const chairMat = mat(MUTED.chair, 0.75);
  const chairBaseMat = mat(MUTED.base, 0.8);
  const seats: [number, number][] = [];
  for (const z of [-1.55, -0.25, 1.05]) for (const x of [-4.1, -3.4, -2.7, -2.0, -1.3]) seats.push([x, z]);
  for (const [x, z] of seats) {
    place(seatGeo, chairMat, x, 0.44, z);
    place(backGeo, chairMat, x, 0.74, z + 0.24);
    place(chairBaseGeo, chairBaseMat, x, 0.19, z);
  }

  // A plant, a ticket machine by the door
  place(keep(new THREE.CylinderGeometry(0.24, 0.2, 0.45, 20)), mat(0x6b6157), -4.3, 0.225, -3.05);
  const leafMat = mat(0x5c6a59, 0.8);
  leafMat.flatShading = true;
  for (const [r, x, y, z] of [
    [0.34, 0, 0.72, 0],
    [0.27, 0.16, 0.98, 0.06],
    [0.22, -0.12, 1.14, -0.05],
  ] as const)
    place(keep(new THREE.IcosahedronGeometry(r, 1)), leafMat, -4.3 + x, y, -3.05 + z);
  place(keep(new THREE.BoxGeometry(0.42, 1.2, 0.36)), mat(0x6b7078, 0.6, 0.2), 4.25, 0.6, 2.7);
  place(keep(new THREE.BoxGeometry(0.46, 0.26, 0.4)), mat(0x8a5a55, 0.6), 4.25, 1.33, 2.7);
  const paperMat = mat(MUTED.paper, 0.9);
  paperMat.side = THREE.DoubleSide;
  const stub = place(keep(new THREE.PlaneGeometry(0.16, 0.24)), paperMat, 4.25, 1.02, 2.9);
  stub.rotation.x = -0.5;

  /* ── People ── */
  const bodyGeo = keep(new THREE.CapsuleGeometry(0.19, 0.4, 6, 14));
  const headGeo = keep(new THREE.SphereGeometry(0.15, 20, 14));
  const skinMat = mat(SKIN, 0.7);
  const peopleMats = PEOPLE.map((c) => mat(c, 0.8));
  type Fig = { g: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; seated: boolean; phase: number; order: number };
  const people: Fig[] = [];
  const figure = (x: number, z: number, seated: boolean, ci: number, parent: THREE.Object3D, bodyMat?: THREE.Material, headMat?: THREE.Material) => {
    const g = new THREE.Group();
    const by = seated ? 0.74 : 0.4;
    const body = new THREE.Mesh(bodyGeo, bodyMat ?? peopleMats[ci % peopleMats.length]);
    body.position.y = by;
    const head = new THREE.Mesh(headGeo, headMat ?? skinMat);
    head.position.y = by + 0.54;
    body.castShadow = head.castShadow = true;
    g.add(body, head);
    g.position.set(x, 0, z);
    parent.add(g);
    return { g, body, head, seated };
  };
  const QUEUE: [number, number][] = [
    [2.3, -2.05],
    [2.3, -1.4],
    [2.3, -0.75],
    [2.3, -0.1],
    [2.3, 0.6],
    [1.75, 1.22],
    [1.05, 1.58],
    [0.35, 1.92],
  ];
  const empty = new Set([2, 6, 9, 13, 14]);
  const rand = rng(7);
  let ci = 0;
  QUEUE.forEach(([x, z], i) => people.push({ ...figure(x, z, false, ci++, room), phase: rand() * 6, order: i }));
  seats.forEach(([x, z], i) => {
    if (!empty.has(i)) people.push({ ...figure(x, z, true, ci++, room), phase: rand() * 6, order: 8 + i });
  });
  people.push({ ...figure(2.3, -3.3, false, 5, room), phase: 1, order: 30 }); // behind the counter

  // Paper tickets in the air
  const NUMS = ["087", "112", "094", "131", "076", "118"];
  const paperMats = NUMS.map((n) => {
    const t = canvasTexture(128, 200);
    texs.push(t.tex);
    const g = t.g;
    g.fillStyle = "#e6e1d6";
    g.fillRect(0, 0, 128, 200);
    g.strokeStyle = "rgba(60,64,72,0.35)";
    g.setLineDash([6, 6]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(10, 150);
    g.lineTo(118, 150);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = "#3c4048";
    g.font = `700 52px ${sans}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(n, 64, 84);
    g.fillStyle = "rgba(60,64,72,0.45)";
    for (let i = 0; i < 12; i++) g.fillRect(22 + i * 7, 166, i % 3 ? 2 : 4, 18);
    t.tex.needsUpdate = true;
    const m = mat(0xffffff, 0.9);
    m.map = t.tex;
    m.side = THREE.DoubleSide;
    return m;
  });
  const ticketGeo = keep(new THREE.PlaneGeometry(0.34, 0.54));
  type Paper = { m: THREE.Mesh; base: THREE.Vector3; rot: THREE.Euler; phase: number };
  const papers: Paper[] = [];
  const pr = rng(19);
  for (let i = 0; i < 13; i++) {
    const m = new THREE.Mesh(ticketGeo, paperMats[i % paperMats.length]);
    const base = new THREE.Vector3(-4 + pr() * 8.2, 2.1 + pr() * 1.4, -2.6 + pr() * 5.2);
    const rot = new THREE.Euler(-0.3 + pr() * 0.6, Math.PI / 4 + (pr() - 0.5) * 1.2, (pr() - 0.5) * 0.8);
    m.position.copy(base);
    m.rotation.copy(rot);
    m.castShadow = true;
    room.add(m);
    papers.push({ m, base, rot, phase: pr() * 6 });
  }

  // Question marks over the seated
  const qT = canvasTexture(128, 128);
  texs.push(qT.tex);
  qT.g.fillStyle = "rgba(226,222,214,0.92)";
  qT.g.font = `700 104px ${sans}`;
  qT.g.textAlign = "center";
  qT.g.textBaseline = "middle";
  qT.g.fillText("?", 64, 70);
  qT.tex.needsUpdate = true;
  const qMat = keepM(new THREE.SpriteMaterial({ map: qT.tex, transparent: true, depthWrite: false }));
  const questions: { s: THREE.Sprite; base: THREE.Vector3; phase: number }[] = [];
  for (const [x, z] of [seats[0], seats[7], seats[11], QUEUE[3], QUEUE[6]]) {
    const s = new THREE.Sprite(qMat);
    const seated = seats.some((p) => p[0] === x && p[1] === z);
    const base = new THREE.Vector3(x, seated ? 2.0 : 1.75, z);
    s.position.copy(base);
    s.scale.setScalar(0.48);
    room.add(s);
    questions.push({ s, base, phase: questions.length * 1.7 });
  }

  // Soft contact shadows where the shadow map is off
  if (!renderer.shadowMap.enabled) {
    const blob = canvasTexture(64, 64);
    texs.push(blob.tex);
    const gr = blob.g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(10,14,20,0.55)");
    gr.addColorStop(1, "rgba(10,14,20,0)");
    blob.g.fillStyle = gr;
    blob.g.fillRect(0, 0, 64, 64);
    blob.tex.needsUpdate = true;
    const blobMat = mat(0xffffff, 1);
    blobMat.map = blob.tex;
    blobMat.depthWrite = false;
    const blobGeo = keep(new THREE.PlaneGeometry(0.8, 0.8));
    for (const f of people) {
      const b = new THREE.Mesh(blobGeo, blobMat);
      b.rotation.x = -Math.PI / 2;
      b.position.set(0, 0.01, 0);
      f.g.add(b);
    }
  }

  /* ── The phone ── */
  const phone = new THREE.Group();
  scene.add(phone);
  const phoneMat = keepM(
    new THREE.MeshPhysicalMaterial({
      color: 0x123d80,
      metalness: 0.85,
      roughness: 0.26,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.25,
      transparent: true,
      opacity: 0,
    }),
  );
  const phoneBody = new THREE.Mesh(keep(new RoundedBoxGeometry(2.1, 4.3, 0.22, 6, 0.32)), phoneMat);
  phoneBody.castShadow = true;
  phone.add(phoneBody);
  const screenT = canvasTexture(540, 1150);
  texs.push(screenT.tex);
  const screenMat = keepM(new THREE.MeshBasicMaterial({ map: screenT.tex, transparent: true, opacity: 0, toneMapped: false }));
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.92, 4.09)), screenMat);
  screen.position.z = 0.115;
  phone.add(screen);
  const phoneGlow = new THREE.PointLight(0x2ee6e2, 0, 8, 1.6);
  phoneGlow.position.set(0, 0, 1.2);
  phone.add(phoneGlow);

  // Its final pose faces the camera, turned a little to show its depth
  const qFinal = new THREE.Quaternion();
  {
    const o = new THREE.Object3D();
    o.position.copy(PHONE_POS);
    o.lookAt(PHONE_POS.clone().add(VIEW));
    o.rotateY(-0.32);
    o.rotateX(0.06);
    qFinal.copy(o.quaternion);
  }
  const qStart = qFinal.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1, 0.9, 0.2)));
  const phoneMatrix = new THREE.Matrix4().compose(PHONE_POS, qFinal, new THREE.Vector3(1, 1, 1));

  /* ── Particles: from the paper and the people into the screen ── */
  const starts: number[] = [];
  const ends: number[] = [];
  const seeds: number[] = [];
  const prt = rng(5);
  const v = new THREE.Vector3();
  const screenPoint = () => {
    // most land on the screen; a share trace the ticket card on it
    if (prt() < 0.3) {
      const s = prt() * 4;
      const w = 1.5;
      const h = 1.3;
      const side = Math.floor(s);
      const f = s - side;
      const x = side === 0 ? -w / 2 + f * w : side === 1 ? w / 2 : side === 2 ? w / 2 - f * w : -w / 2;
      const y = side === 0 ? h / 2 : side === 1 ? h / 2 - f * h : side === 2 ? -h / 2 : -h / 2 + f * h;
      return v
        .set(x, y + 0.55, 0.14)
        .applyMatrix4(phoneMatrix)
        .clone();
    }
    return v
      .set((prt() - 0.5) * 1.8, (prt() - 0.5) * 3.9, 0.14)
      .applyMatrix4(phoneMatrix)
      .clone();
  };
  room.updateMatrixWorld(true);
  for (const p of papers) {
    p.m.updateMatrixWorld(true);
    for (let i = 0; i < 64; i++) {
      v.set((prt() - 0.5) * 0.34, (prt() - 0.5) * 0.54, 0).applyMatrix4(p.m.matrixWorld);
      starts.push(v.x, v.y, v.z);
      const e = screenPoint();
      ends.push(e.x, e.y, e.z);
      seeds.push(prt() * 0.5);
    }
  }
  for (const f of people) {
    for (let i = 0; i < 26; i++) {
      const head = prt() < 0.3;
      const by = f.seated ? 0.74 : 0.4;
      v.set((prt() - 0.5) * (head ? 0.26 : 0.36), head ? by + 0.54 + (prt() - 0.5) * 0.26 : by + (prt() - 0.5) * 0.7, (prt() - 0.5) * (head ? 0.26 : 0.36)).add(f.g.position);
      starts.push(v.x, v.y, v.z);
      const e = screenPoint();
      ends.push(e.x, e.y, e.z);
      seeds.push(0.5 + prt() * 0.5);
    }
  }
  const pGeo = keep(new THREE.BufferGeometry());
  pGeo.setAttribute("position", new THREE.Float32BufferAttribute(starts, 3));
  pGeo.setAttribute("aStart", new THREE.Float32BufferAttribute(starts, 3));
  pGeo.setAttribute("aEnd", new THREE.Float32BufferAttribute(ends, 3));
  pGeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
  const pUniforms = { uP: { value: 0 }, uTime: { value: 0 }, uSize: { value: 7 * renderer.getPixelRatio() }, uFade: { value: 1 } };
  const pMat = keepM(
    new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: pUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  );
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  particles.renderOrder = 20;
  scene.add(particles);

  /* ── Dust in the light, drifting on its own ── */
  const dustN = wideAtStart ? 220 : 120;
  const dustPos: number[] = [];
  const dustSeed: number[] = [];
  const dr = rng(23);
  for (let i = 0; i < dustN; i++) {
    dustPos.push(-6 + dr() * 12, 0.2 + dr() * 6, -4 + dr() * 9);
    dustSeed.push(dr());
  }
  const dustGeo = keep(new THREE.BufferGeometry());
  dustGeo.setAttribute("position", new THREE.Float32BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(dustSeed, 1));
  const dustU = { uTime: { value: 0 }, uSize: { value: 5 * renderer.getPixelRatio() }, uColor: { value: new THREE.Color(0.78, 0.75, 0.68) }, uA: { value: 0 } };
  const dustMat = keepM(
    new THREE.ShaderMaterial({
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      uniforms: dustU,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  );
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 18;
  scene.add(dust);
  const dustMute = new THREE.Color(0.78, 0.75, 0.68);
  const dustBrand = new THREE.Color(0.32, 0.86, 1.0);

  /* ── Elsewhere: three places to wait instead ── */
  const elsewhere = new THREE.Group();
  scene.add(elsewhere);
  const brand = (hex: number, rough = 0.6, metal = 0.1, emissive = 0x000000, ei = 0) =>
    keepM(new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei, envMapIntensity: 0.8 }));
  const islandMat = brand(0x0d2a55, 0.45, 0.35);
  const rimMat = keepM(new THREE.MeshBasicMaterial({ color: 0x5fd8e6, transparent: true, opacity: 0.55, toneMapped: false }));
  const iceMat = brand(0xdfe9f7, 0.55);
  const sapphireMat = brand(0x1a4c9a, 0.5, 0.2);
  const tealMat = brand(0x1a8f98, 0.7, 0, 0x0a4a55, 0.25);
  tealMat.flatShading = true;
  const screenGlowMat = keepM(new THREE.MeshBasicMaterial({ color: 0x5ff6f2, toneMapped: false }));
  const islandGeo = keep(new THREE.CylinderGeometry(1.15, 1.05, 0.26, 56));
  const islandRimGeo = keep(new THREE.TorusGeometry(1.15, 0.012, 6, 96));
  type Island = { g: THREE.Group; base: THREE.Vector3; phase: number; glow: THREE.Mesh };
  const islands: Island[] = [];
  const island = (sx: number, sy: number, back: number, build: (g: THREE.Group) => void) => {
    const g = new THREE.Group();
    const base = fromScreen(sx, sy, back);
    g.position.copy(base);
    const disc = new THREE.Mesh(islandGeo, islandMat);
    disc.position.y = -0.13;
    disc.receiveShadow = disc.castShadow = true;
    const rim = new THREE.Mesh(islandRimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    g.add(disc, rim);
    build(g);
    // the person there, with a phone that lights when the queue moves
    const glow = new THREE.Mesh(keep(new THREE.BoxGeometry(0.1, 0.16, 0.02)), screenGlowMat);
    g.add(glow);
    elsewhere.add(g);
    islands.push({ g, base, phase: islands.length * 2.1, glow });
    return { g, glow };
  };
  const box = (g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(keep(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.2)), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  // café
  const cafe = island(-3.55, -1.25, 0.6, (g) => {
    const top = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 32)), iceMat);
    top.position.set(0.35, 0.62, -0.1);
    const stem = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.04, 0.06, 0.6, 12)), sapphireMat);
    stem.position.set(0.35, 0.3, -0.1);
    const cup = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.07, 0.06, 0.11, 16)), iceMat);
    cup.position.set(0.42, 0.7, -0.05);
    for (const m of [top, stem, cup]) ((m.castShadow = true), g.add(m));
    box(g, 0.46, 0.08, 0.44, sapphireMat, -0.35, 0.44, 0.15);
    box(g, 0.46, 0.46, 0.07, sapphireMat, -0.35, 0.7, 0.36);
  });
  // sofa at home
  const home = island(3.4, -1.8, 0.4, (g) => {
    box(g, 1.3, 0.34, 0.56, sapphireMat, 0, 0.27, 0.05);
    box(g, 1.3, 0.5, 0.16, sapphireMat, 0, 0.55, 0.3);
    box(g, 0.16, 0.42, 0.56, sapphireMat, -0.6, 0.38, 0.05);
    box(g, 0.16, 0.42, 0.56, sapphireMat, 0.6, 0.38, 0.05);
    const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8)), iceMat);
    pole.position.set(0.85, 0.55, -0.35);
    const shade = new THREE.Mesh(
      keep(new THREE.ConeGeometry(0.2, 0.24, 24, 1, true)),
      keepM(new THREE.MeshBasicMaterial({ color: 0xf1f7ff, side: THREE.DoubleSide, toneMapped: false })),
    );
    shade.position.set(0.85, 1.14, -0.35);
    g.add(pole, shade);
  });
  // a bench in the park
  const park = island(3.05, 1.75, 1.6, (g) => {
    box(g, 1.1, 0.08, 0.4, iceMat, -0.15, 0.42, 0.1);
    box(g, 1.1, 0.34, 0.07, iceMat, -0.15, 0.66, 0.28);
    box(g, 0.08, 0.38, 0.36, sapphireMat, -0.62, 0.19, 0.1);
    box(g, 0.08, 0.38, 0.36, sapphireMat, 0.32, 0.19, 0.1);
    const trunk = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.08, 0.8, 10)), sapphireMat);
    trunk.position.set(0.65, 0.42, -0.35);
    g.add(trunk);
    for (const [r, x, y, z] of [
      [0.42, 0.65, 1.18, -0.35],
      [0.24, 0.42, 0.96, -0.2],
    ] as const) {
      const leaf = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(r, 2)), tealMat);
      leaf.position.set(x, y, z);
      leaf.castShadow = true;
      g.add(leaf);
    }
  });
  const iceBody = brand(0xdfe9f7, 0.6);
  const iceHead = brand(0xf1f7ff, 0.5);
  const relaxed: THREE.Group[] = [];
  for (const [isl, x, z, gx, gy, gz] of [
    [cafe, -0.35, 0.12, -0.18, 0.95, -0.12],
    [home, -0.25, 0.02, 0.0, 0.92, -0.22],
    [park, -0.3, 0.08, -0.1, 0.94, -0.16],
  ] as const) {
    const f = figure(x, z, true, 0, isl.g, iceBody, iceHead);
    relaxed.push(f.g);
    isl.glow.position.set(x + gx * 0.6 + 0.12, gy, z + gz);
    isl.glow.rotation.set(-0.5, 0.6, 0);
  }

  // Light threads from the phone to each place, with pulses along them
  const threadMat = keepM(new THREE.MeshBasicMaterial({ color: 0x2ee6e2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const pulseMat = keepM(new THREE.MeshBasicMaterial({ color: 0xc8fffd, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const pulseGeo = keep(new THREE.SphereGeometry(0.06, 12, 8));
  const threads: { curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; pulse: THREE.Mesh }[] = islands.map((isl) => {
    const a = PHONE_POS.clone();
    const b = isl.base.clone().add(new THREE.Vector3(0, 0.9, 0));
    const mid = a
      .clone()
      .lerp(b, 0.5)
      .addScaledVector(VIEW, 1.2)
      .add(new THREE.Vector3(0, 0.8, 0));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const mesh = new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 64, 0.012, 6, false)), threadMat);
    mesh.renderOrder = 15;
    const pulse = new THREE.Mesh(pulseGeo, pulseMat);
    pulse.renderOrder = 16;
    elsewhere.add(mesh, pulse);
    return { curve, mesh, pulse };
  });

  /* ── The phone's screen ── */
  const drawScreen = (ahead: number, lit: boolean) => {
    const g = screenT.g;
    const W = screenT.c.width;
    const H = screenT.c.height;
    g.clearRect(0, 0, W, H);
    g.save();
    roundRect(g, 0, 0, W, H, 64);
    g.clip();
    const bg = g.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#0b2447");
    bg.addColorStop(1, "#041020");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#01060f";
    roundRect(g, W / 2 - 74, 24, 148, 40, 20);
    g.fill();
    g.textBaseline = "middle";
    g.direction = "ltr";
    g.textAlign = "left";
    g.fillStyle = "#f1f7ff";
    g.font = `600 28px ${sans}`;
    g.fillText("9:41", 40, 46);
    g.font = `700 44px ${sans}`;
    const wm = labels.wordmark;
    const half = g.measureText(wm.slice(0, 4)).width;
    const full = g.measureText(wm).width;
    g.fillStyle = "#f1f7ff";
    g.fillText(wm.slice(0, 4), W / 2 - full / 2, 136);
    g.fillStyle = "#00dfdb";
    g.fillText(wm.slice(4), W / 2 - full / 2 + half, 136);

    if (lit) {
      g.direction = rtl ? "rtl" : "ltr";
      const start = rtl ? "right" : "left";
      const sx = rtl ? W - 56 : 56;
      g.textAlign = start;
      g.fillStyle = "#cddcee";
      g.font = `500 30px ${sans}`;
      g.fillText(labels.title, sx, 222);
      g.fillStyle = "rgba(169,196,222,0.7)";
      g.font = `500 22px ${sans}`;
      g.fillText(labels.demo, sx, 260);

      // the ticket card
      const cy = 300;
      const card = g.createLinearGradient(0, cy, 0, cy + 420);
      card.addColorStop(0, "rgba(26,86,200,0.55)");
      card.addColorStop(1, "rgba(8,28,56,0.75)");
      g.fillStyle = card;
      roundRect(g, 40, cy, W - 80, 420, 40);
      g.fill();
      g.strokeStyle = "rgba(95,246,242,0.7)";
      g.lineWidth = 3;
      g.stroke();
      g.save();
      g.direction = "ltr";
      g.textAlign = "center";
      g.shadowColor = "rgba(0,223,219,0.9)";
      g.shadowBlur = 30;
      const ng = g.createLinearGradient(0, cy + 120, 0, cy + 240);
      ng.addColorStop(0, "#ffffff");
      ng.addColorStop(1, "#9ff2ff");
      g.fillStyle = ng;
      g.font = `700 132px ${sans}`;
      g.fillText(NUMBER, W / 2, cy + 190);
      g.restore();
      // live pill
      g.textAlign = "center";
      g.fillStyle = "rgba(0,200,150,0.14)";
      roundRect(g, W / 2 - 92, cy + 300, 184, 56, 28);
      g.fill();
      g.strokeStyle = "rgba(46,230,170,0.8)";
      g.lineWidth = 2.5;
      g.stroke();
      g.fillStyle = "#5ff0c4";
      g.font = `600 26px ${sans}`;
      g.fillText(labels.live, W / 2 + 12, cy + 329);
      g.beginPath();
      g.arc(W / 2 + (rtl ? 58 : -58), cy + 328, 7, 0, Math.PI * 2);
      g.fill();

      // position and estimated time
      const tile = (x: number, label: string, value: string) => {
        g.fillStyle = "rgba(241,247,255,0.06)";
        roundRect(g, x, 760, 212, 170, 28);
        g.fill();
        g.strokeStyle = "rgba(169,196,222,0.2)";
        g.lineWidth = 2;
        g.stroke();
        g.textAlign = "center";
        g.fillStyle = "#a9c4de";
        g.font = `500 26px ${sans}`;
        g.fillText(label, x + 106, 810, 190);
        g.fillStyle = "#f1f7ff";
        g.font = `700 54px ${sans}`;
        g.fillText(value, x + 106, 878, 190);
      };
      const a = rtl ? W - 252 : 40;
      const b = rtl ? 40 : W - 252;
      tile(a, labels.position, labels.ordinal(ahead));
      tile(b, labels.eta, labels.minutes(MINUTES[ahead - 1] ?? 2));

      // progress
      const fill = 0.12 + ((5 - ahead) / 4) * 0.7;
      g.fillStyle = "rgba(169,196,222,0.2)";
      roundRect(g, 56, 990, W - 112, 14, 7);
      g.fill();
      g.save();
      g.shadowColor = "rgba(0,223,219,0.9)";
      g.shadowBlur = 14;
      g.fillStyle = "#2ee6e2";
      const fw = (W - 112) * fill;
      roundRect(g, rtl ? W - 56 - fw : 56, 990, fw, 14, 7);
      g.fill();
      g.restore();
    }
    g.fillStyle = "rgba(241,247,255,0.5)";
    roundRect(g, W / 2 - 84, H - 34, 168, 9, 5);
    g.fill();
    g.restore();
    screenT.tex.needsUpdate = true;
  };
  let screenKey = "";
  document.fonts?.ready
    .then(() => {
      screenKey = "";
    })
    .catch(() => {});

  /* ── Frame ── */
  let need = { w: 13.4, h: 10.2 };
  let unitPerPx = 0.016;
  const fit = () => {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;
    let rx = 0;
    let ry = 0;
    let rw = cw;
    let rh = ch;
    const slot = opts.getSlot();
    if (slot && slot.width > 8 && slot.height > 8) {
      const b = sceneBox(slot, canvas.getBoundingClientRect(), rtl);
      rx = b.left;
      ry = b.top;
      rw = b.width;
      rh = b.height;
    }
    // world units per css px, so the scene fills the slot without leaving it
    const u = Math.max(need.w / rw, need.h / rh);
    unitPerPx = u;
    const W = cw * u;
    const H = ch * u;
    const fx = (rx + rw / 2) / cw;
    const fy = (ry + rh / 2) / ch;
    camera.left = -fx * W;
    camera.right = (1 - fx) * W;
    camera.top = fy * H;
    camera.bottom = -(1 - fy) * H;
    camera.updateProjectionMatrix();
  };

  const pt = { x: 0, y: 0 };
  let smooth = 0;
  let enterS = 0;
  let last = performance.now();
  const t0 = performance.now();
  const col = new THREE.Color();
  const muteHemiSky = new THREE.Color(0xc4cdd8);
  const brandHemiSky = new THREE.Color(0x5d8fe0);
  const muteHemiGround = new THREE.Color(0x272c34);
  const brandHemiGround = new THREE.Color(0x041226);
  const muteKey = new THREE.Color(0xfff0dc);
  const brandKey = new THREE.Color(0xcfe3ff);
  const navy = new THREE.Color(0x0b1f3d);
  const baseColors = roomMats.map((m) => (m as THREE.MeshStandardMaterial).color?.clone() ?? new THREE.Color(1, 1, 1));
  const baseOpacity = roomMats.map((m) => m.opacity);

  const frame = () => {
    const now = performance.now();
    const t = (now - t0) / 1000;
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
    last = Math.max(last, now);
    smooth += (opts.getProgress() - smooth) * (1 - Math.exp(-dt * 6));
    enterS += (opts.getEnter() - enterS) * (1 - Math.exp(-dt * 5));
    const p = smooth;
    const ptr = opts.getPointer();
    const k = 1 - Math.exp(-dt * 3.5);
    pt.x += (ptr.x - pt.x) * k;
    pt.y += (ptr.y - pt.y) * k;

    // the acts
    const assemble = easeOut(seg(enterS, 0.25, 1));
    const burst = seg(p, 0.34, 0.44); // paper to particles
    const dissolve = seg(p, 0.38, 0.5); // people too
    const sink = ease(seg(p, 0.4, 0.56)); // the room goes
    const grade = ease(seg(p, 0.36, 0.6)); // grey to brand
    const rise = ease(seg(p, 0.49, 0.6)); // the phone, once the room has gone
    const stream = seg(p, 0.36, 0.62);
    const lit = ease(seg(p, 0.58, 0.64));
    const away = ease(seg(p, 0.6, 0.74)); // the places to wait instead
    const threadsIn = ease(seg(p, 0.66, 0.78));
    const live = seg(p, 0.72, 0.95);
    const exit = seg(p, 0.96, 1);

    // camera: the room, then the phone and its places
    const zoom = ease(seg(p, 0.42, 0.66));
    need = { w: 12.8 + (10.2 - 12.8) * zoom, h: 9.2 + (8.2 - 9.2) * zoom };
    fit();
    target.lerpVectors(ROOM_T, PHONE_POS.clone().add(new THREE.Vector3(0.1, -0.3, 0)), zoom);
    target.addScaledVector(R, pt.x * 0.25).addScaledVector(U, -pt.y * 0.18);
    camera.position.copy(target).addScaledVector(VIEW, 40);
    camera.lookAt(target);

    // light: grey daylight, then the brand
    hemi.color.copy(muteHemiSky).lerp(brandHemiSky, grade);
    hemi.groundColor.copy(muteHemiGround).lerp(brandHemiGround, grade);
    hemi.intensity = 0.9 - 0.15 * grade;
    key.color.copy(muteKey).lerp(brandKey, grade);
    key.intensity = 2.5 - 1.0 * grade;
    tealLight.intensity = 70 * grade;
    blueLight.intensity = 90 * grade;

    // the room: assembles on entry, runs, then sinks and darkens
    room.visible = sink < 0.999;
    room.position.y = (1 - assemble) * -1.2 - sink * 1.6;
    room.scale.setScalar(0.92 + 0.08 * assemble);
    room.rotation.y = pt.x * 0.05;
    walls.forEach((w) => (w.scale.y = Math.max(0.001, easeOut(seg(enterS, 0.35, 1)))));
    roomMats.forEach((m, i) => {
      const sm = m as THREE.MeshStandardMaterial;
      if (sm.color) sm.color.copy(baseColors[i]).lerp(navy, grade * 0.7);
      m.opacity = baseOpacity[i] * (1 - sink) * clamp(assemble * 1.4);
    });
    minuteHand.rotation.z = -t * 2.6;
    hourHand.rotation.z = -t * 0.22 - 1.1;

    for (const f of people) {
      const pop = easeBack(seg(enterS, 0.4 + (f.order % 12) * 0.03, 0.75 + (f.order % 12) * 0.03));
      const out = ease(clamp((dissolve - (f.order % 10) * 0.04) / 0.6));
      const s = Math.max(0.001, pop * (1 - out));
      f.g.scale.setScalar(s);
      f.g.visible = s > 0.002;
      f.g.rotation.z = Math.sin(t * 0.8 + f.phase) * 0.025;
      f.body.scale.y = 1 + Math.sin(t * 1.3 + f.phase) * 0.015;
      f.head.position.x = Math.sin(t * 0.5 + f.phase) * 0.02;
    }
    papers.forEach((pa, i) => {
      const gone = ease(clamp((burst - (i % 5) * 0.08) / 0.6));
      pa.m.position.set(pa.base.x, pa.base.y + Math.sin(t * 0.9 + pa.phase) * 0.08 * (1 - burst), pa.base.z);
      pa.m.rotation.set(pa.rot.x + Math.sin(t * 0.6 + pa.phase) * 0.12, pa.rot.y + Math.sin(t * 0.4 + pa.phase) * 0.2, pa.rot.z);
      pa.m.scale.setScalar(Math.max(0.001, (1 - gone) * clamp(assemble * 1.5 - 0.3)));
    });
    for (const q of questions) {
      q.s.position.set(q.base.x, q.base.y + Math.sin(t * 1.4 + q.phase) * 0.06, q.base.z);
      qMat.opacity = (0.7 + 0.2 * Math.sin(t * 2 + q.phase)) * (1 - dissolve) * clamp(assemble * 1.4 - 0.4);
    }

    // dust: grey motes in the room's light, then the brand's
    // points keep their size in the world, so a phone sees them as small as a desktop does
    const pr = renderer.getPixelRatio();
    pUniforms.uSize.value = clamp(0.11 / unitPerPx, 2.5, 9) * pr;
    dustU.uSize.value = clamp(0.08 / unitPerPx, 2, 6.5) * pr;
    dustU.uTime.value = t;
    dustU.uColor.value.copy(dustMute).lerp(dustBrand, grade);
    dustU.uA.value = clamp(assemble * 1.2) * (0.42 + 0.3 * grade) * (1 - exit * 0.5);

    // particles
    pUniforms.uP.value = stream;
    pUniforms.uTime.value = t;
    pUniforms.uFade.value = 1 - ease(seg(p, 0.6, 0.66));
    particles.visible = stream > 0 && p < 0.67;

    // the phone rises and lights
    phone.visible = rise > 0.001;
    phone.position.copy(PHONE_POS).add(new THREE.Vector3(0, (1 - rise) * -2.4 + Math.sin(t * 0.9) * 0.06 * lit, 0));
    phone.quaternion.slerpQuaternions(qStart, qFinal, rise);
    phone.rotateY(pt.x * 0.18 * lit);
    phone.rotateX(pt.y * 0.12 * lit);
    phone.scale.setScalar((0.82 + 0.18 * rise) * (1 - exit * 0.06));
    phoneMat.opacity = clamp(rise * 1.8);
    phoneMat.transparent = rise < 0.99;
    phoneMat.depthWrite = rise > 0.5;
    screenMat.opacity = clamp(rise * 1.8);
    screenMat.color.setScalar(0.35 + 0.65 * lit);
    phoneGlow.intensity = 18 * lit;

    // elsewhere
    elsewhere.visible = away > 0.001;
    islands.forEach((isl, i) => {
      const a = easeBack(clamp((away - i * 0.15) / 0.7));
      isl.g.scale.setScalar(Math.max(0.001, a));
      isl.g.position.copy(isl.base).add(new THREE.Vector3(0, Math.sin(t * 0.8 + isl.phase) * 0.07 - (1 - a) * 0.8, 0));
      isl.g.rotation.y = Math.sin(t * 0.3 + isl.phase) * 0.08 + pt.x * 0.1;
    });
    threadMat.opacity = 0.45 * threadsIn;
    threads.forEach((th, i) => {
      const n = Math.floor(threadsIn * 64) * 6 * 6;
      th.mesh.geometry.setDrawRange(0, n);
      const u = (t * 0.32 + i / 3) % 1;
      th.pulse.position.copy(th.curve.getPoint(u));
      const arrive = u > 0.9 ? (u - 0.9) / 0.1 : 0;
      islands[i].glow.scale.setScalar(1 + arrive * 0.6 * threadsIn);
    });
    pulseMat.opacity = threadsIn * 0.9;
    screenGlowMat.color.setRGB(0.37 + 0.3 * threadsIn, 0.96, 0.95);

    // the ticket on the phone counts down
    const ahead = Math.max(2, Math.round(5 - 3 * live));
    const key2 = `${ahead}|${lit > 0.02}|${rtl}|${labels.title}|${labels.position}`;
    if (key2 !== screenKey) {
      screenKey = key2;
      drawScreen(ahead, lit > 0.02);
    }

    renderer.render(scene, camera);
  };

  /* ── Lifecycle ── */
  const size = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    fit();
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
  const lost = (e: Event) => {
    e.preventDefault();
    running = false;
    cancelAnimationFrame(raf);
    opts.onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  io.observe(canvas);
  document.addEventListener("visibilitychange", update);

  renderer.compile(scene, camera);
  frame();

  return {
    setLabels(next, nextRtl) {
      labels = next;
      rtl = nextRtl;
      screenKey = "";
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", update);
      canvas.removeEventListener("webglcontextlost", lost);
      geos.forEach((x) => x.dispose());
      mats.forEach((x) => x.dispose());
      texs.forEach((x) => x.dispose());
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
