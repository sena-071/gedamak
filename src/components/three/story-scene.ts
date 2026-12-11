import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { NUMBER, TH, TW, canvasTexture, createGlassTicket, roundRect, ticketShape, type TicketLabels } from "./glass-ticket";

/*
 * The landing page's "how it works" sequence, driven by scroll progress (0..1):
 *
 *   a phone shows the service → glass cubes leave its screen → they converge
 *   into the outline of a ticket, which draws its neon edge and solidifies
 *   into glass → the number resolves → position and waiting time count down
 *   along the progress track → your turn.
 *
 * The ticket itself (glass-ticket.ts) is shared with the hero. It is an
 * illustration and the page labels it as one; real ticket numbers only ever
 * come from the backend.
 */

export interface StoryLabels extends TicketLabels {
  institution: string;
  service: string;
  waiting: string;
  cta: string;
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

const AHEAD_START = 5;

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

function inside(poly: THREE.Vector2[], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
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

  /* ── The glass ticket and its stage ── */
  const gt = createGlassTicket({ labels, rtl, sans });
  root.add(gt.ticket, gt.stage);
  const shape = ticketShape();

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


  /* ── The phone's screen ── */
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


  let screenKey = "";
  document.fonts?.ready
    .then(() => {
      screenKey = "";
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
    const sk = `${pressed}|${rtl}|${labels.cta}|${labels.service}`;
    if (sk !== screenKey) {
      screenKey = sk;
      drawScreen(pressed);
    }

    // ticket: arrives turned, settles facing the reader, then follows the pointer
    const settle = ease(seg(p, 0.36, 0.56));
    gt.ticket.position.set(T.x, T.y + Math.sin(t * 0.9) * 0.06 * settle, T.z);
    gt.ticket.rotation.set(0.06 - pt.y * 0.14 + (1 - settle) * 0.25, -0.16 + pt.x * 0.3 + (1 - settle) * 0.7, (1 - settle) * -0.08);
    gt.ticket.scale.setScalar(0.9 + 0.1 * settle);
    gt.stage.position.copy(T);
    const ahead = Math.max(1, Math.round(AHEAD_START - (AHEAD_START - 1) * wProg));
    gt.update({
      t,
      draw,
      solid,
      ink: ease(seg(p, 0.47, 0.56)),
      env,
      chars: Math.round(wNum * NUMBER.length),
      ahead,
      fill: wTurn > 0.5 ? 1 : wProg < 0.6 ? 0.5 * (wProg / 0.6) : 0.5 + 0.35 * ((wProg - 0.6) / 0.4),
      soon: ahead <= 2,
      turn: wTurn,
      wait: wProg,
      pt,
    });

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
      screenKey = "";
      gt.setLabels(next, nextRtl);
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", update);
      gt.dispose();
      geos.forEach((x) => x.dispose());
      mats.forEach((x) => x.dispose());
      texs.forEach((x) => x.dispose());
      cubes.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
