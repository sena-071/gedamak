import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/*
 * The landing page's signature sequence, driven by scroll progress (0..1):
 *
 *   phone appears → glass cubes emerge from its screen → they assemble into a
 *   QR → a scan passes over it → the modules separate → they rebuild into a
 *   ticket → the number is revealed → the queue counts down → your turn.
 *
 * One InstancedMesh carries every cube, so the whole story is one draw call
 * for the modules. The QR is decorative on purpose: random modules around
 * three finder patterns, no format or data encoding, so it cannot be scanned.
 * The ticket is an illustration (the page labels it as such); real numbers
 * only ever come from the backend.
 */

export interface StoryLabels {
  wordmark: string;
  institution: string;
  service: string;
  waiting: string;
  cta: string;
  yourNumber: string;
  ahead: string;
  yourTurn: string;
  goTo: string;
  demo: string;
  issued: string;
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
const S = 0.235; // module pitch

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

/** Ticket slab cells: 24×10, with a notch on each side and a perforation. */
function ticketCells() {
  const cols = 24;
  const rows = 10;
  const cells: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const notch = (cc: number) => Math.hypot(c - cc, r - 4.5) < 1.9;
      if (notch(-0.5) || notch(cols - 0.5)) continue;
      if (c === 17 && r % 2 === 1) continue; // perforation
      cells.push([c, r]);
    }
  }
  return { cells, cols, rows };
}

/** A QR-looking 21×21 pattern with exactly `count` dark modules. */
function qrPattern(count: number, rand: () => number) {
  const n = 21;
  const dark: [number, number][] = [];
  const fixed = new Set<string>();
  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        fixed.add(`${rr},${cc}`);
        const ring = r === 0 || r === 6 || c === 0 || c === 6;
        const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        if (r >= 0 && r <= 6 && c >= 0 && c <= 6 && (ring || core)) dark.push([rr, cc]);
      }
  };
  finder(0, 0);
  finder(0, 14);
  finder(14, 0);
  for (let i = 8; i <= 12; i++) {
    fixed.add(`6,${i}`);
    fixed.add(`${i},6`);
    if (i % 2 === 0) dark.push([6, i], [i, 6]);
  }
  const free: [number, number][] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fixed.has(`${r},${c}`)) free.push([r, c]);
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [free[i], free[j]] = [free[j], free[i]];
  }
  const need = Math.max(0, Math.min(free.length, count - dark.length));
  return dark.concat(free.slice(0, need));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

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
  const mono = css.getPropertyValue("--font-geist-mono").trim() || "monospace";

  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 0, 21);

  scene.add(new THREE.AmbientLight(0x6f8fd0, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(5, 7, 9);
  scene.add(key);
  const tealLight = new THREE.PointLight(0x00dfdb, 60, 26, 2);
  tealLight.position.set(4, -1.5, 5);
  scene.add(tealLight);
  const blueLight = new THREE.PointLight(0x168bff, 70, 26, 2);
  blueLight.position.set(-5, 3.5, 3);
  scene.add(blueLight);

  const root = new THREE.Group();
  scene.add(root);

  /* ── Phone ── */
  const phone = new THREE.Group();
  root.add(phone);
  const bodyGeo = new RoundedBoxGeometry(3.3, 6.8, 0.36, 8, 0.48);
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x123d80, metalness: 0.85, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.3 });
  phone.add(new THREE.Mesh(bodyGeo, bodyMat));

  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 600;
  screenCanvas.height = 1300;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 4;
  const screenGeo = new THREE.PlaneGeometry(3.02, 6.54);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, transparent: true, toneMapped: false });
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.185;
  phone.add(screen);

  /* ── Cubes ── */
  const rand = rng(42);
  const slab = ticketCells();
  const N = slab.cells.length;
  const qr = qrPattern(N, rand);
  const cubeGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.14);
  const cubeMat = new THREE.MeshPhysicalMaterial({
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
  });
  const cubes = new THREE.InstancedMesh(cubeGeo, cubeMat, N);
  cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(cubes);

  const QC = new THREE.Vector3(1.5, 0.1, 1.7); // QR and ticket centre
  type Inst = { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; d: THREE.Vector3; e: THREE.Vector3; q: THREE.Quaternion; delay: number; hue: THREE.Color; spin: number };
  // Assign QR modules to slab cells in matching left-to-right order, so the rebuild reads as one movement.
  const qrSorted = qr.map(([r, c]) => ({ r, c })).sort((m, n) => m.c - n.c || m.r - n.r);
  const slabSorted = [...slab.cells].sort((m, n) => m[0] - n[0] || m[1] - n[1]);
  const teal = new THREE.Color(0x00b9c6);
  const electric = new THREE.Color(0x1670f0);
  const insts: Inst[] = qrSorted.map((m, i) => {
    const [tc, tr] = slabSorted[i];
    const c = new THREE.Vector3((m.c - 10) * S, (10 - m.r) * S, rand() * 0.14).add(QC);
    const out = c.clone().sub(QC);
    out.z = 0;
    const d = c.clone().addScaledVector(out.normalize(), 0.55 + rand() * 0.5);
    d.z += rand() * 0.9 - 0.25;
    const e = new THREE.Vector3((tc - (slab.cols - 1) / 2) * S, ((slab.rows - 1) / 2 - tr) * S, 0).add(QC);
    const b = new THREE.Vector3((rand() - 0.5) * 4.2, (rand() - 0.5) * 3.8, (rand() - 0.5) * 2.6).add(new THREE.Vector3(1.1, 0.3, 1.0));
    const a = new THREE.Vector3((rand() - 0.5) * 2.2, (rand() - 0.5) * 4.6, 0.3);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI));
    return { a, b, c, d, e, q, delay: (m.c + m.r * 0.35) / 28, hue: teal.clone().lerp(electric, rand() * 0.75), spin: 0.6 + rand() * 1.4 };
  });

  /* ── Scan beam ── */
  const beamGeo = new THREE.PlaneGeometry(5.2, 0.05);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xbffcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  root.add(beam);
  const washCanvas = document.createElement("canvas");
  washCanvas.width = 4;
  washCanvas.height = 128;
  {
    const g = washCanvas.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, "rgba(0,223,219,0)");
    grad.addColorStop(1, "rgba(0,223,219,0.55)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 128);
  }
  const washTex = new THREE.CanvasTexture(washCanvas);
  const washGeo = new THREE.PlaneGeometry(5.2, 0.9);
  const washMat = new THREE.MeshBasicMaterial({ map: washTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const wash = new THREE.Mesh(washGeo, washMat);
  root.add(wash);

  /* ── Ticket face ── */
  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = 1200;
  faceCanvas.height = 500;
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 4;
  const faceGeo = new THREE.PlaneGeometry(slab.cols * S, slab.rows * S);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.copy(QC).add(new THREE.Vector3(0, 0, 0.13));
  root.add(face);

  /* ── Dust ── */
  const dustN = 220;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = (rand() - 0.5) * 16;
    dustPos[i * 3 + 1] = (rand() - 0.5) * 11;
    dustPos[i * 3 + 2] = (rand() - 0.5) * 8 - 1;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0x8af3f0, size: 0.035, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  /* ── 2D drawing for the phone screen and the ticket face ── */
  const drawScreen = (turn: boolean) => {
    const g = screenCanvas.getContext("2d")!;
    const W = screenCanvas.width;
    const H = screenCanvas.height;
    g.clearRect(0, 0, W, H);
    g.save();
    roundRect(g, 0, 0, W, H, 70);
    g.clip();
    const bg = g.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#0b2447");
    bg.addColorStop(1, "#041020");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // island and status bar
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
    // wordmark
    g.textAlign = "center";
    g.font = `700 46px ${sans}`;
    const wm = labels.wordmark;
    const half = g.measureText(wm.slice(0, 4)).width;
    const full = g.measureText(wm).width;
    g.textAlign = "left";
    g.fillStyle = "#f1f7ff";
    g.fillText(wm.slice(0, 4), W / 2 - full / 2, 150);
    g.fillStyle = "#00dfdb";
    g.fillText(wm.slice(4), W / 2 - full / 2 + half, 150);
    g.direction = rtl ? "rtl" : "ltr";
    const sx = rtl ? W - 56 : 56;
    g.textAlign = rtl ? "right" : "left";
    // institution card
    g.fillStyle = "rgba(241,247,255,0.06)";
    roundRect(g, 40, 220, W - 80, 250, 36);
    g.fill();
    g.strokeStyle = "rgba(169,196,222,0.18)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "#a9c4de";
    g.font = `500 30px ${sans}`;
    g.fillText(labels.institution, sx + (rtl ? -16 : 16), 285);
    g.fillStyle = "#f1f7ff";
    g.font = `600 44px ${sans}`;
    g.fillText(labels.service, sx + (rtl ? -16 : 16), 345);
    g.fillStyle = "#2ee6e2";
    g.font = `500 30px ${sans}`;
    g.fillText(labels.waiting, sx + (rtl ? -16 : 16), 410);
    // rows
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
    // call to action or your-turn banner
    const by = H - 300;
    if (turn) {
      const tg = g.createLinearGradient(0, by, W, by + 170);
      tg.addColorStop(0, "#00dfdb");
      tg.addColorStop(1, "#4fb4ff");
      g.fillStyle = tg;
      roundRect(g, 40, by - 30, W - 80, 200, 40);
      g.fill();
      g.fillStyle = "#041020";
      g.textAlign = "center";
      g.font = `700 50px ${sans}`;
      g.fillText(labels.yourTurn, W / 2, by + 50);
      g.font = `500 32px ${sans}`;
      g.fillText(labels.goTo, W / 2, by + 112);
    } else {
      const cg = g.createLinearGradient(0, by, W, by + 120);
      cg.addColorStop(0, "#00dfdb");
      cg.addColorStop(1, "#4fb4ff");
      g.fillStyle = cg;
      roundRect(g, 40, by + 20, W - 80, 120, 34);
      g.fill();
      g.fillStyle = "#041020";
      g.textAlign = "center";
      g.font = `700 44px ${sans}`;
      g.fillText(labels.cta, W / 2, by + 82);
    }
    // home indicator
    g.fillStyle = "rgba(241,247,255,0.5)";
    roundRect(g, W / 2 - 90, H - 40, 180, 10, 5);
    g.fill();
    g.restore();
    screenTex.needsUpdate = true;
  };

  const drawFace = (chars: number, ahead: number, progress: number, turn: boolean) => {
    const g = faceCanvas.getContext("2d")!;
    const W = faceCanvas.width;
    const H = faceCanvas.height;
    g.clearRect(0, 0, W, H);
    // body with side notches and a perforation, like a boarding pass
    g.save();
    g.beginPath();
    g.roundRect(0, 0, W, H, 46);
    g.moveTo(0, H / 2);
    g.arc(0, H / 2, 46, 0, Math.PI * 2);
    g.moveTo(W + 46, H / 2);
    g.arc(W, H / 2, 46, 0, Math.PI * 2);
    const bg = g.createLinearGradient(0, 0, W, H);
    if (turn) {
      bg.addColorStop(0, "rgba(0,184,196,0.94)");
      bg.addColorStop(0.5, "rgba(13,127,176,0.92)");
      bg.addColorStop(1, "rgba(18,61,128,0.92)");
    } else {
      bg.addColorStop(0, "rgba(27,79,158,0.9)");
      bg.addColorStop(0.5, "rgba(18,61,128,0.9)");
      bg.addColorStop(1, "rgba(8,28,56,0.92)");
    }
    g.fillStyle = bg;
    g.fill("evenodd");
    g.restore();
    g.strokeStyle = "rgba(241,247,255,0.28)";
    g.setLineDash([10, 12]);
    g.lineWidth = 3;
    const perf = W * (17.5 / 24);
    g.beginPath();
    g.moveTo(perf, 40);
    g.lineTo(perf, H - 40);
    g.stroke();
    g.setLineDash([]);

    g.direction = rtl ? "rtl" : "ltr";
    const L = 64;
    const R = perf - 50;
    const sx = rtl ? R : L;
    g.textAlign = rtl ? "right" : "left";
    g.textBaseline = "alphabetic";
    g.fillStyle = "rgba(241,247,255,0.7)";
    g.font = `500 30px ${sans}`;
    g.fillText(`${labels.institution} · ${labels.service}`, sx, 86);
    g.fillStyle = turn ? "#041020" : "#a9c4de";
    g.font = `500 28px ${sans}`;
    g.fillText(turn ? labels.yourTurn : labels.yourNumber, sx, 150);
    // number, revealed character by character
    g.direction = "ltr";
    g.textAlign = rtl ? "right" : "left";
    g.font = `560 150px ${mono}`;
    const shown = NUMBER.slice(0, chars);
    const hidden = "•".repeat(Math.max(0, NUMBER.length - chars));
    g.fillStyle = "#f1f7ff";
    if (rtl) {
      g.fillStyle = "rgba(241,247,255,0.25)";
      g.fillText(hidden, R, 300);
      const hw = g.measureText(hidden).width;
      g.fillStyle = "#f1f7ff";
      g.fillText(shown, R - hw, 300);
    } else {
      g.fillText(shown, L, 300);
      const sw = g.measureText(shown).width;
      g.fillStyle = "rgba(241,247,255,0.25)";
      g.fillText(hidden, L + sw, 300);
    }
    // progress
    g.direction = rtl ? "rtl" : "ltr";
    const barX = L;
    const barW = R - L;
    g.fillStyle = "rgba(241,247,255,0.14)";
    roundRect(g, barX, 370, barW, 14, 7);
    g.fill();
    g.fillStyle = turn ? "#f1f7ff" : "#00dfdb";
    const fw = Math.max(14, barW * progress);
    roundRect(g, rtl ? barX + barW - fw : barX, 370, fw, 14, 7);
    g.fill();
    g.fillStyle = turn ? "#041020" : "#cddcee";
    g.font = `500 30px ${sans}`;
    g.textAlign = rtl ? "right" : "left";
    g.fillText(turn ? labels.goTo : `${ahead} ${labels.ahead}`, sx, 445);
    // stub
    const stubC = perf + (W - perf) / 2;
    g.textAlign = "center";
    g.fillStyle = turn ? "#041020" : "rgba(241,247,255,0.6)";
    g.font = `500 26px ${sans}`;
    g.fillText(labels.demo, stubC, 120, W - perf - 40);
    g.font = `560 96px ${mono}`;
    g.fillStyle = turn ? "#041020" : "#f1f7ff";
    g.fillText(turn ? (rtl ? "←" : "→") : String(ahead), stubC, 290);
    g.font = `500 26px ${sans}`;
    g.fillStyle = turn ? "#041020" : "rgba(241,247,255,0.6)";
    g.fillText(turn ? labels.yourTurn : labels.ahead, stubC, 350, W - perf - 40);
    faceTex.needsUpdate = true;
  };

  let screenKey = "";
  let faceKey = "";
  const refresh = (turn: boolean, chars: number, ahead: number, prog: number, force = false) => {
    const sk = `${turn}|${rtl}|${labels.yourTurn}`;
    if (force || sk !== screenKey) {
      screenKey = sk;
      drawScreen(turn);
    }
    const fk = `${chars}|${ahead}|${Math.round(prog * 40)}|${turn}|${rtl}|${labels.yourNumber}`;
    if (force || fk !== faceKey) {
      faceKey = fk;
      drawFace(chars, ahead, prog, turn);
    }
  };
  refresh(false, 0, AHEAD_START, 0, true);
  document.fonts?.ready.then(() => refresh(false, 0, AHEAD_START, 0, true)).catch(() => {});

  /* ── Frame ── */
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const ident = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();
  const royal = new THREE.Color(0x1d4fae);
  const scanHot = new THREE.Color(1.6, 2.6, 2.7);
  const turnHot = new THREE.Color(0.1, 1.9, 1.9);
  const spinQ = new THREE.Quaternion();
  const tmpQ = new THREE.Quaternion();
  const spinE = new THREE.Euler();
  const phoneA = new THREE.Vector3(0, 0, 0);
  const phoneB = new THREE.Vector3(-2.9, -0.15, -1.6);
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

    const w0 = easeOut(seg(p, 0, 0.09)); // phone in
    const w1 = seg(p, 0.08, 0.24); // emerge
    const w2 = seg(p, 0.22, 0.38); // assemble QR
    const wScan = seg(p, 0.38, 0.48);
    const w3 = seg(p, 0.48, 0.56); // separate
    const w4 = seg(p, 0.55, 0.68); // ticket
    const wNum = seg(p, 0.66, 0.72);
    const wProg = seg(p, 0.72, 0.86);
    const wTurn = seg(p, 0.86, 0.91);
    const wOut = seg(p, 0.95, 1);

    root.rotation.y = -0.28 + p * 0.42 + pt.x * 0.22;
    root.rotation.x = 0.04 + pt.y * 0.12;
    root.position.y = Math.sin(t * 0.8) * 0.06;
    root.scale.setScalar(1 - wOut * 0.08);

    // phone: rises in, then steps back to make room for the code and the ticket
    const back = ease(seg(p, 0.1, 0.3));
    phone.position.lerpVectors(phoneA, phoneB, back);
    phone.position.y += (1 - w0) * -2.2;
    phone.rotation.set(0.05, 0.32 + back * 0.18, -0.04);
    phone.scale.setScalar((0.75 + 0.25 * w0) * (1 - back * 0.12));
    screenMat.opacity = 0.35 + 0.65 * w0;

    // cubes
    const phoneWorld = phone.position;
    for (let i = 0; i < N; i++) {
      const it = insts[i];
      const stag = (x: number) => ease(clamp((x - it.delay * 0.35) / 0.65));
      const e1 = stag(w1);
      const e2 = stag(w2);
      const e3 = stag(w3);
      const e4 = stag(w4);
      pos.copy(it.a).add(phoneWorld);
      pos.lerp(it.b, e1).lerp(it.c, e2).lerp(it.d, e3).lerp(it.e, e4);
      // turn: a soft wave through the slab
      if (wTurn > 0) pos.z += Math.sin(t * 3 - it.e.x * 1.4) * 0.03 * wTurn;
      const tumble = e1 * (1 - e2) + e3 * (1 - e4) * 0.6;
      spinE.set(t * it.spin * 0.6, t * it.spin, 0);
      spinQ.setFromEuler(spinE);
      tmpQ.copy(ident).slerp(spinQ, tumble * 0.6);
      quat.copy(ident).slerp(it.q, tumble).multiply(tmpQ);
      const size = S * 0.86 * e1 * (1 - wOut * 0.2);
      scl.set(size, size, size * (1 - 0.66 * e4));
      m.compose(pos, quat, scl);
      cubes.setMatrixAt(i, m);

      col.copy(it.hue);
      if (wScan > 0 && wScan < 1) {
        const beamY = QC.y + 2.3 - 4.6 * wScan;
        const hot = Math.exp(-Math.pow((pos.y - beamY) / 0.22, 2));
        col.lerp(scanHot, hot * 0.8);
      }
      col.lerp(royal, e4 * 0.85);
      if (wTurn > 0) col.lerp(turnHot, wTurn * (0.55 + 0.45 * Math.sin(t * 4 + it.e.x * 2) ** 2));
      cubes.setColorAt(i, col);
    }
    cubes.instanceMatrix.needsUpdate = true;
    if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;

    // scan beam
    const scanOn = wScan > 0 && wScan < 1 ? Math.sin(wScan * Math.PI) : 0;
    const beamY = QC.y + 2.3 - 4.6 * wScan;
    beam.position.set(QC.x, beamY, QC.z + 0.35);
    wash.position.set(QC.x, beamY + 0.45, QC.z + 0.3);
    beamMat.opacity = scanOn;
    washMat.opacity = scanOn * 0.8;

    // ticket face
    faceMat.opacity = ease(seg(p, 0.64, 0.7));
    const chars = Math.round(wNum * NUMBER.length);
    const ahead = Math.round(AHEAD_START * (1 - wProg));
    refresh(wTurn > 0.5, chars, ahead, wProg, false);

    tealLight.intensity = 60 + wTurn * 80 + scanOn * 40;
    dust.rotation.y = t * 0.02;
    dust.position.y = Math.sin(t * 0.3) * 0.15;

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
    camera.position.z = w / h < 0.95 ? 21 / Math.max(0.7, w / h / 0.95) : 21;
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
      screenKey = "";
      faceKey = "";
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", update);
      [bodyGeo, screenGeo, cubeGeo, beamGeo, washGeo, faceGeo, dustGeo].forEach((x) => x.dispose());
      [bodyMat, screenMat, cubeMat, beamMat, washMat, faceMat, dustMat].forEach((x) => x.dispose());
      [screenTex, washTex, faceTex, env].forEach((x) => x.dispose());
      cubes.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
