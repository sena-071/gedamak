import * as THREE from "three";

/*
 * The hero: the supplied GEDAMAK ticket artwork, made into a three.js scene
 * without changing its look.
 *
 * The artwork is cut into its parts (scripts/hero-ticket-layers.cjs): the
 * ticket, the calendar tile and the clock, each with its own alpha, and the
 * light around them (ring, pedestal, glows) with the picture's flat background
 * taken out. The ticket, the tile and the clock are real slabs with thickness,
 * extruded from outlines traced on the artwork; every vertex carries the
 * artwork's own pixels, projected from the resting camera, and sits scaled for
 * its depth so that at rest the scene draws exactly the picture. When the
 * pointer moves (or, at rest, on a slow sway) the camera swings, the ticket
 * turns toward the pointer and shows its glass edge, a light slides across
 * its face, the tile and the clock turn on their own, and the light layer
 * behind stays put: depth you can see. The light is added to the page, so
 * there is no rectangle around the picture.
 */

export interface TicketSceneOptions {
  canvas: HTMLCanvasElement;
  /** Pointer in the frame, about -0.75..0.75, and whether it is over the hero. */
  getPointer: () => { x: number; y: number; active: boolean };
  /** How far the hero has scrolled away, 0..1. */
  getScroll: () => number;
  /** How far the canvas reaches past its frame on each side, as a fraction of the frame's width and height. */
  margin: { x: number; y: number };
  onLost?: () => void;
}

export interface TicketSceneHandle {
  dispose: () => void;
}

type Box = { x: number; y: number; w: number; h: number };

// The artwork, 1280×960 px, is 4×3 world units
const IW = 1280;
const IH = 960;
const PW = 4;
const PH = 3;
const FOV = 30;

// Outlines traced on the artwork (px), and the boxes their textures were cut to
const TICKET: [number, number][] = [
  [300.7, 130], [305, 113], [316.7, 93], [333, 73], [350, 63], [370, 57], [390, 55], [400, 55], [433, 63], [490, 75],
  [840, 141.7], [900, 156.7], [920, 166.7], [940, 183], [950, 200], [958, 220], [965, 247], [971.7, 293], [985, 350], [991.7, 406.7],
  [980, 410], [971.7, 420], [968, 436.7], [973, 456.7], [983, 468], [1000, 475], [1006.7, 480], [1011.7, 506.7], [1016.7, 530],
  [1028, 600], [1040, 633], [1046.7, 680], [1047, 700], [1043, 723], [1033, 740], [1017, 757], [1000, 765], [983, 769], [950, 770],
  [900, 770], [520, 770], [453, 768], [433, 763], [407, 750], [387, 733], [370, 717], [360, 697], [355, 677], [350, 650], [345, 600],
  [326.7, 460], [325, 420], [330, 413], [345, 402], [352, 393], [358, 380], [358, 367], [348, 350], [333, 338], [318, 330], [316.7, 326.7],
  [312.7, 280], [311.7, 273],
];
const CAL: [number, number][] = [
  [320, 205.5], [300, 200], [253, 187], [207, 171], [192, 172], [178, 178], [170, 190], [167, 200], [157, 257], [147, 327], [143, 340],
  [147, 353], [160, 367], [180, 373], [247, 387], [300, 397], [321, 401],
];
const CLOCK = { cx: 1061.5, cy: 300.5, r: 77 };
const BOX = {
  ticket: { x: 294, y: 49, w: 759, h: 727 },
  calendar: { x: 137, y: 165, w: 190, h: 242 },
  clock: { x: 978, y: 217, w: 167, h: 167 },
} satisfies Record<string, Box>;
const GROW = 4; // the slabs reach this far past the traced outlines (the cut-outs reach 3, then feather)

const toX = (px: number) => (px / IW - 0.5) * PW;
const toY = (py: number) => (0.5 - py / IH) * PH;

/** Expands a closed outline outward by `d` px (vertex normals of a polygon in image space). */
function grow(pts: [number, number][], d: number): [number, number][] {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  const s = area > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    return [p[0] + (s * ty * d) / l, p[1] - (s * tx * d) / l];
  });
}

const VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vObjN;
varying vec3 vViewN;
void main() {
  vUv = uv;
  vObjN = normal;
  vViewN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// A slab: the artwork on its face, its glass edge lit with the rim's own colour, a light across it
const SLAB_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uInset;
uniform vec2 uLight;
uniform float uSheen;
varying vec2 vUv;
varying vec3 vObjN;
varying vec3 vViewN;
void main() {
  float side = 1.0 - abs(vObjN.z);
  if (side > 0.5) {
    // the glass edge: the rim's colour from just inside the outline, lit by the light it faces
    vec3 rim = texture2D(uMap, vUv - vObjN.xy * uInset).rgb;
    float lit = 0.75 + 0.55 * clamp(dot(normalize(vObjN.xy), normalize(uLight + vec2(0.0001))) , 0.0, 1.0);
    vec3 col = min(rim * 1.15 * lit + vec3(0.0, 0.05, 0.08), vec3(1.0));
    gl_FragColor = vec4(col, 1.0);
    return;
  }
  vec4 c = texture2D(uMap, vUv);
  vec3 col = c.rgb;
  if (vObjN.z < 0.0) col *= 0.45; // the back, if it ever shows
  // a light sliding across the glass with the pointer, and a lift as the face turns
  float band = (vUv.x * 0.9 + (1.0 - vUv.y) * 0.42) - (0.6 + uLight.x * 0.55 + uLight.y * 0.2);
  float spec = exp(-band * band * 34.0) * uSheen;
  float turn = clamp(1.0 - vViewN.z, 0.0, 1.0);
  col += (spec + turn * 0.35) * vec3(0.55, 0.85, 1.0) * c.a * 0.5;
  gl_FragColor = vec4(min(col, vec3(1.0)) * c.a, c.a);
}`;

// The light: added to the page (alpha 0), the pedestal breathing slowly
const GLOW_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
varying vec2 vUv;
void main() {
  vec3 g = texture2D(uMap, vUv).rgb;
  float ped = 1.0 - smoothstep(0.13, 0.2, vUv.y);
  g *= 1.0 + ped * 0.14 * sin(uTime * 1.5);
  gl_FragColor = vec4(g, 0.0);
}`;

const loadTexture = (url: string) =>
  new Promise<THREE.Texture>((resolve, reject) => {
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = THREE.NoColorSpace; // passed through exactly as authored
        t.premultiplyAlpha = false;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.anisotropy = 4;
        resolve(t);
      },
      undefined,
      reject,
    );
  });

export async function createTicketScene(o: TicketSceneOptions): Promise<TicketSceneHandle | null> {
  const { canvas } = o;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  if (!renderer.getContext() || renderer.getContext().isContextLost()) {
    renderer.dispose();
    return null;
  }
  const small = window.matchMedia("(max-width: 639px)").matches;
  renderer.setPixelRatio(Math.min(small ? 1.5 : 2, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);

  let maps: THREE.Texture[];
  try {
    maps = await Promise.all(["ticket", "calendar", "clock", "glow"].map((n) => loadTexture(`/images/ticket3d/${n}.webp`)));
  } catch {
    renderer.dispose();
    return null;
  }
  const [ticketMap, calMap, clockMap, glowMap] = maps;

  // The resting camera sees the artwork's frame plus the canvas margins
  const viewH = PH * (1 + 2 * o.margin.y);
  const D = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 0, D);
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const premultiplied = {
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  } as const;

  /** A slab extruded from an outline, its pixels projected from the resting camera, pivoting on its centre. */
  const slab = (outline: [number, number][], box: Box, map: THREE.Texture, zBase: number, depth: number, order: number) => {
    const shape = new THREE.Shape(outline.map(([px, py]) => new THREE.Vector2(toX(px), toY(py))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -depth / 2);
    const cx = toX(box.x + box.w / 2);
    const cy = toY(box.y + box.h / 2);
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const px = (x / PW + 0.5) * IW;
      const py = (0.5 - y / PH) * IH;
      uv[i * 2] = (px - box.x) / box.w;
      uv[i * 2 + 1] = 1 - (py - box.y) / box.h;
      // scaled for its depth: from the resting camera it lands exactly on the artwork
      const k = (D - zBase - z) / D;
      pos.setXYZ(i, x * k - cx * ((D - zBase) / D), y * k - cy * ((D - zBase) / D), z);
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geos.push(geo);
    const uniforms = {
      uMap: { value: map },
      uInset: { value: new THREE.Vector2(7 / box.w, 7 / box.h) },
      uLight: { value: new THREE.Vector2() },
      uSheen: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: SLAB_FRAG, uniforms, ...premultiplied, depthWrite: true, depthTest: true });
    mats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = order;
    const pivot = new THREE.Group();
    pivot.position.set(cx * ((D - zBase) / D), cy * ((D - zBase) / D), zBase);
    pivot.add(mesh);
    root.add(pivot);
    return { pivot, uniforms };
  };

  // The light behind everything
  const zGlow = -0.34;
  const kg = (D - zGlow) / D;
  const glowGeo = new THREE.PlaneGeometry(PW * kg, PH * kg);
  geos.push(glowGeo);
  const glowUniforms = { uMap: { value: glowMap }, uTime: { value: 0 } };
  const glowMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GLOW_FRAG, uniforms: glowUniforms, ...premultiplied, depthWrite: false, depthTest: false });
  mats.push(glowMat);
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.position.z = zGlow;
  glow.renderOrder = 0;
  root.add(glow);

  const clockOutline: [number, number][] = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    return [CLOCK.cx + Math.cos(a) * (CLOCK.r + GROW), CLOCK.cy + Math.sin(a) * (CLOCK.r + GROW)];
  });
  const cal = slab(grow(CAL, GROW), BOX.calendar, calMap, -0.22, 0.045, 1);
  const clock = slab(clockOutline, BOX.clock, clockMap, -0.12, 0.05, 2);
  const ticket = slab(grow(TICKET, GROW), BOX.ticket, ticketMap, 0, 0.06, 3);

  /* ── Frame ── */
  const m = { x: 0, y: 0 };
  let last = performance.now();
  const t0 = performance.now();

  const frame = () => {
    const now = performance.now();
    const t = (now - t0) / 1000;
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
    last = Math.max(last, now);

    // the pointer, eased; at rest a slow sway that starts from the artwork's own pose
    const p = o.getPointer();
    const wake = Math.min(1, t / 2.5);
    const tx = p.active ? p.x : Math.sin(t * 0.42) * 0.3 * wake;
    const ty = p.active ? p.y : Math.sin(t * 0.31 + 0.8) * 0.18 * wake;
    const k = 1 - Math.exp(-dt * 3.2);
    m.x += (tx - m.x) * k;
    m.y += (ty - m.y) * k;

    const sc = o.getScroll();
    camera.position.set(m.x * 0.55, -m.y * 0.4 + sc * 0.5, D);
    camera.lookAt(0, sc * 0.1, 0);
    root.rotation.x = sc * 0.22;

    ticket.pivot.rotation.set(m.y * 0.22, m.x * 0.3, 0);
    ticket.pivot.position.z = Math.sin(t * 0.9) * 0.02;
    cal.pivot.rotation.set(m.y * 0.16 + Math.sin(t * 0.7 + 1) * 0.04, m.x * 0.26 + Math.sin(t * 0.55) * 0.06, 0);
    clock.pivot.rotation.set(m.y * 0.16 + Math.sin(t * 0.6 + 2) * 0.04, m.x * 0.26 + Math.sin(t * 0.5 + 2.4) * 0.06, 0);

    const sheen = Math.min(1, Math.hypot(m.x, m.y) * 2.2) * 0.32;
    for (const s of [ticket, cal, clock]) {
      s.uniforms.uLight.value.set(m.x, -m.y);
      s.uniforms.uSheen.value = sheen;
    }
    glowUniforms.uTime.value = t;
    renderer.render(scene, camera);
  };

  /* ── Lifecycle: size, visibility, loop ── */
  const size = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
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
  const lost = (e: Event) => {
    e.preventDefault();
    running = false;
    cancelAnimationFrame(raf);
    o.onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);

  renderer.compile(scene, camera);
  frame();

  return {
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", update);
      canvas.removeEventListener("webglcontextlost", lost);
      geos.forEach((g) => g.dispose());
      mats.forEach((x) => x.dispose());
      maps.forEach((x) => x.dispose());
      renderer.dispose();
    },
  };
}
