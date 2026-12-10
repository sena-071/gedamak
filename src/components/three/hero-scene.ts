import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/*
 * The hero as a three.js scene. The supplied render lies on a finely divided
 * plane whose vertices the hand-authored depth map pushes forward or back, so
 * the phone really stands off its background: when the camera moves with the
 * pointer, near and far parts shift against each other and the phone occludes
 * what is behind it. From the rest position the displaced mesh projects exactly
 * onto the flat image (each vertex is scaled back by its depth), so the switch
 * from the page's <img> is seamless. The plane's shader keeps the light work of
 * the earlier pass: rim light on the edges facing the pointer, a glass band,
 * a pool of light under the cursor, the pedestal's wave and the scan over the
 * on-screen QR; its edges fade exactly like the image's CSS mask.
 *
 * Glass cubes are one InstancedMesh with physical material: some float in
 * front, some sit between the background and the phone and disappear behind
 * it. They drift, turn, and move out of the cursor's way.
 */

export interface HeroSceneOptions {
  canvas: HTMLCanvasElement;
  image: HTMLImageElement;
  depth: HTMLImageElement;
  /** How far the canvas reaches past the image on each side, as a fraction of the image's width and height. */
  margin: { x: number; y: number };
  /** Pointer in the image's frame, about -0.75..0.75, and whether it is over the hero. */
  getPointer: () => { x: number; y: number; active: boolean };
  /** How far the hero has scrolled away, 0..1. */
  getScroll: () => number;
  /** Right-to-left page: the text sits on the other side, so the cubes mirror away from it. */
  getRtl: () => boolean;
  onLost?: () => void;
}

export interface HeroSceneHandle {
  dispose(): void;
}

const VERT = /* glsl */ `
uniform sampler2D uDepth;
uniform float uRelief;
uniform float uFocus;
uniform float uDist;
varying vec2 vUv;
void main() {
  vUv = uv;
  float d = texture2D(uDepth, uv).r;
  float z = (d - uFocus) * uRelief;
  vec3 p = position;
  // seen from the rest position, every vertex lands where the flat image has it
  p.xy *= (uDist - z) / uDist;
  p.z = z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D uImg;
uniform sampler2D uDepth;
uniform vec2 uMouse;
uniform vec2 uPoint;
uniform float uTime;
uniform vec2 uTexel;
varying vec2 vUv;

void main() {
  vec2 s = vec2(vUv.x, 1.0 - vUv.y); // top-down, as the image is read
  vec3 col = texture2D(uImg, vUv).rgb;
  float d = texture2D(uDepth, vUv).r;

  float dx = texture2D(uDepth, vUv + vec2(uTexel.x * 2.5, 0.0)).r - texture2D(uDepth, vUv - vec2(uTexel.x * 2.5, 0.0)).r;
  float dy = texture2D(uDepth, vUv - vec2(0.0, uTexel.y * 2.5)).r - texture2D(uDepth, vUv + vec2(0.0, uTexel.y * 2.5)).r;
  vec2 g = vec2(dx, dy);
  float edge = clamp(length(g) * 7.0, 0.0, 1.0);
  vec2 L = uMouse + vec2(0.0001);
  float facing = clamp(dot(-normalize(g + 0.00001), normalize(L)), 0.0, 1.0);
  float nearMask = smoothstep(0.5, 0.72, d);
  float lightAmt = clamp(length(uMouse) * 1.6, 0.25, 1.0);
  vec3 rim = vec3(0.0, 0.87, 0.86) * edge * facing * nearMask * 0.75 * lightAmt;

  float band = (s.x * 0.92 + s.y * 0.42) - (0.62 + uMouse.x * 0.28 + uMouse.y * 0.12);
  float spec = exp(-band * band * 70.0) * smoothstep(0.66, 0.82, d) * 0.2;

  vec2 pd = (s - uPoint) * vec2(1.333, 1.0);
  float pool = exp(-dot(pd, pd) * 7.0) * (1.0 - smoothstep(0.3, 0.6, d)) * 0.22;

  vec2 pc = (s - vec2(0.5, 0.905)) * vec2(1.0, 6.2);
  float r = length(pc);
  float w = fract(uTime * 0.16);
  float ring = exp(-pow((r - w * 0.62) * 26.0, 2.0)) * (1.0 - w) * 0.42 * (1.0 - smoothstep(0.52, 0.66, d)) * step(0.6, s.y);

  float qr = smoothstep(0.845, 0.86, d);
  float ys = 0.325 + 0.255 * (0.5 - 0.5 * cos(uTime * 1.25));
  float line = exp(-pow((s.y - ys - (s.x - 0.5) * 0.03) * 230.0, 2.0)) * qr;

  col += rim + spec * vec3(0.86, 0.95, 1.0) + pool * vec3(0.09, 0.55, 1.0) + ring * vec3(0.0, 0.87, 0.86) + line * 0.55 * vec3(0.6, 1.0, 1.0);

  // the same soft edges as the image's CSS mask
  float a = clamp(s.x / 0.13, 0.0, 1.0) * clamp((1.0 - s.x) / 0.13, 0.0, 1.0)
          * clamp(s.y / 0.09, 0.0, 1.0) * clamp((0.97 - s.y) / 0.25, 0.0, 1.0);
  gl_FragColor = vec4(min(col, vec3(1.0)) * a, a);
}`;

// Cubes, in the image's own frame: u, v (0..1, top-down), depth z, size, hue (0 teal, 1 electric)
const CUBES: [number, number, number, number, number][] = [
  [0.93, 0.3, 1.25, 0.3, 0],
  [0.87, 0.63, 0.7, 0.17, 1],
  [0.8, 0.09, 0.45, 0.12, 0],
  [1.06, 0.78, 0.95, 0.15, 0],
  [0.67, 0.2, 0.06, 0.1, 1],
  [0.73, 0.84, 0.18, 0.11, 0],
  [0.2, 0.7, 1.05, 0.15, 1],
  [0.13, 0.24, 0.32, 0.1, 0],
  [0.3, 0.1, -0.05, 0.08, 1],
  [0.55, 0.04, 0.9, 0.07, 0],
];

/**
 * Copies an image at its natural size. A page <img> shown smaller than its file
 * reports its displayed size, and three.js would allocate the texture at that
 * size and then fail to upload the larger file into it.
 */
const raster = (img: HTMLImageElement) => {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext("2d")?.drawImage(img, 0, 0);
  return c;
};

export function createHeroScene(o: HeroSceneOptions): HeroSceneHandle | null {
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
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;

  // World: the image is 4 units wide; the canvas adds the margins around it.
  const aspect = o.image.naturalWidth / o.image.naturalHeight || 1448 / 1086;
  const PW = 4;
  const PH = PW / aspect;
  const FOV = 30;
  const viewH = PH * (1 + 2 * o.margin.y);
  const DIST = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 0, DIST);

  const root = new THREE.Group();
  scene.add(root);

  // The render on its depth
  const imgTex = new THREE.Texture(raster(o.image));
  imgTex.colorSpace = THREE.NoColorSpace; // passed through as authored
  imgTex.minFilter = THREE.LinearFilter;
  imgTex.generateMipmaps = false;
  imgTex.needsUpdate = true;
  const depthTex = new THREE.Texture(raster(o.depth));
  depthTex.colorSpace = THREE.NoColorSpace;
  depthTex.minFilter = THREE.LinearFilter;
  depthTex.generateMipmaps = false;
  depthTex.needsUpdate = true;

  const uniforms = {
    uImg: { value: imgTex },
    uDepth: { value: depthTex },
    uRelief: { value: 1.15 },
    uFocus: { value: 0.42 },
    uDist: { value: DIST },
    uMouse: { value: new THREE.Vector2() },
    uPoint: { value: new THREE.Vector2(0.5, 0.5) },
    uTime: { value: 0 },
    uTexel: { value: new THREE.Vector2(1 / (o.depth.naturalWidth || 724), 1 / (o.depth.naturalHeight || 543)) },
  };
  const planeGeo = new THREE.PlaneGeometry(PW, PH, 220, Math.round(220 / aspect));
  const planeMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: false });
  const plane = new THREE.Mesh(planeGeo, planeMat);
  root.add(plane);

  // Light for the glass
  scene.add(new THREE.AmbientLight(0x9cc7ff, 0.2));
  const key = new THREE.DirectionalLight(0xe8f4ff, 1.4);
  key.position.set(-3, 4, 6);
  scene.add(key);
  const tealLight = new THREE.PointLight(0x00dfdb, 18, 12, 1.6);
  tealLight.position.set(2.4, 0.4, 2.5);
  scene.add(tealLight);
  const cursorLight = new THREE.PointLight(0x2b8fff, 0, 6, 1.6);
  scene.add(cursorLight);

  // The cubes
  const cubeGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.16);
  // tinted like the glass cubes already in the render: a lit cyan body, bright edges, some see-through
  const cubeMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.05,
    roughness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.74,
    envMapIntensity: 1.5,
    emissive: 0x0b6fa0,
    emissiveIntensity: 0.75,
    iridescence: 0.25,
    iridescenceIOR: 1.25,
  });
  const n = CUBES.length;
  const cubes = new THREE.InstancedMesh(cubeGeo, cubeMat, n);
  cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const teal = new THREE.Color(0x00c6d4);
  const electric = new THREE.Color(0x1f74ff);
  const home: THREE.Vector3[] = [];
  const push: THREE.Vector2[] = [];
  const spin: THREE.Euler[] = [];
  const axis: THREE.Vector3[] = [];
  const phase: number[] = [];
  const sizes: number[] = [];
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  CUBES.forEach(([u, v, z, s, hue], i) => {
    home.push(new THREE.Vector3((u - 0.5) * PW, (0.5 - v) * PH, z));
    push.push(new THREE.Vector2());
    spin.push(new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI));
    axis.push(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize());
    phase.push(rand() * Math.PI * 2);
    sizes.push(s);
    cubes.setColorAt(i, hue ? electric : teal);
  });
  if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
  root.add(cubes);

  const dummy = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const m = { x: 0, y: 0, px: 0.5, py: 0.5, light: 0 };
  const t0 = performance.now();
  let last = t0;
  let raf = 0;
  let running = false;
  let visible = true;
  let disposed = false;

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const frame = (now: number) => {
    const t = (now - t0) / 1000;
    // A frame's timestamp can fall before the previous one after a long task (shader compile);
    // a negative step would turn the easing below into an amplifier.
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = Math.max(last, now);
    const p = o.getPointer();
    // With no pointer the light and camera drift on their own, so the scene keeps breathing.
    const idleX = Math.sin(t * 0.35) * 0.35;
    const idleY = Math.cos(t * 0.27) * 0.22;
    const tx = p.active ? p.x * 2 : idleX;
    const ty = p.active ? p.y * 2 : idleY;
    const k = 1 - Math.exp(-dt * 3.6);
    m.x += (tx - m.x) * k;
    m.y += (ty - m.y) * k;
    m.px += ((p.active ? p.x + 0.5 : 0.5 + idleX * 0.4) - m.px) * k;
    m.py += ((p.active ? p.y + 0.5 : 0.45 + idleY * 0.4) - m.py) * k;
    m.light += ((p.active ? 1 : 0) - m.light) * k;

    uniforms.uMouse.value.set(m.x, m.y);
    uniforms.uPoint.value.set(m.px, m.py);
    uniforms.uTime.value = t;

    // The camera swings around the phone; scrolling away tips the scene back.
    const sc = o.getScroll();
    camera.position.set(m.x * 0.55, -m.y * 0.4 + sc * 0.6, DIST);
    camera.lookAt(0, sc * 0.15, 0);
    root.rotation.x = -sc * 0.22;

    // A light under the cursor, which the nearest cubes catch
    const cx = (m.px - 0.5) * PW;
    const cy = (0.5 - m.py) * PH;
    cursorLight.position.set(cx, cy, 1.6);
    cursorLight.intensity = 14 * m.light;

    const grow = THREE.MathUtils.clamp((t - 0.15) / 1.1, 0, 1);
    const side = o.getRtl() ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const h = home[i];
      const hx = h.x * side;
      // move out of the cursor's way, then drift back
      const dxp = hx - cx;
      const dyp = h.y - cy;
      const dist2 = dxp * dxp + dyp * dyp;
      const f = p.active ? Math.exp(-dist2 * 2.2) * 0.42 : 0;
      const len = Math.sqrt(dist2) || 1;
      const kp = 1 - Math.exp(-dt * 5);
      push[i].x += ((dxp / len) * f - push[i].x) * kp;
      push[i].y += ((dyp / len) * f - push[i].y) * kp;

      const appear = THREE.MathUtils.clamp(grow * 1.6 - i * 0.05, 0, 1);
      const e = 1 - Math.pow(1 - appear, 3);
      dummy.position.set(
        hx + push[i].x + Math.sin(t * 0.5 + phase[i]) * 0.03,
        h.y + push[i].y + Math.sin(t * 0.7 + phase[i]) * 0.07,
        h.z + Math.cos(t * 0.45 + phase[i]) * 0.05,
      );
      q.setFromAxisAngle(axis[i], t * (0.18 + (i % 3) * 0.06) + phase[i] + push[i].length() * 2.5);
      dummy.quaternion.setFromEuler(spin[i]).multiply(q);
      dummy.scale.setScalar(sizes[i] * e);
      dummy.updateMatrix();
      cubes.setMatrixAt(i, dummy.matrix);
    }
    cubes.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);
    if (running) raf = requestAnimationFrame(frame);
  };

  const update = () => {
    const should = visible && document.visibilityState === "visible" && !disposed;
    if (should && !running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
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

  const onLost = (e: Event) => {
    e.preventDefault();
    running = false;
    cancelAnimationFrame(raf);
    o.onLost?.();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  // first frame now, so the canvas is never shown empty
  renderer.compile(scene, camera);
  frame(performance.now());
  update();

  return {
    dispose() {
      disposed = true;
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", update);
      canvas.removeEventListener("webglcontextlost", onLost);
      [planeGeo, cubeGeo].forEach((x) => x.dispose());
      [planeMat, cubeMat].forEach((x) => x.dispose());
      [imgTex, depthTex, env].forEach((x) => x.dispose());
      cubes.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
