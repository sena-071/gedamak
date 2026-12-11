/*
 * Cuts the supplied ticket artwork (public/images/gedamak-hero-ticket.jpg) into
 * the hero's three.js layers, in public/images/ticket3d:
 *
 *   ticket.webp, calendar.webp, clock.webp  the objects, each with its own alpha
 *   glow.webp                               the light around them (ring, pedestal,
 *                                           glows), the flat background taken out
 *
 * The outlines were traced on the artwork; src/components/three/ticket-scene.ts
 * uses the same outlines and the boxes this prints. Run: node scripts/hero-ticket-layers.cjs
 */
const path = require("path");
const sharp = require("sharp");
const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "public/images/gedamak-hero-ticket.jpg");
const OUT = path.join(ROOT, "public/images/ticket3d");
const W = 1280, H = 960, N = W * H;
const pts = (a) => a.map((p) => p.join(",")).join(" ");
const mask = async (inner, blur) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#000"/>${inner}</svg>`;
  let s = sharp(Buffer.from(svg)).greyscale();
  if (blur) s = s.blur(blur);
  const { data } = await s.raw().toBuffer({ resolveWithObject: true });
  const m = new Float32Array(N);
  for (let i = 0; i < N; i++) m[i] = data[i] / 255;
  return m;
};
const poly = (a, grow) => `<polygon points="${pts(a)}" fill="#fff" stroke="#fff" stroke-width="${grow * 2}" stroke-linejoin="round"/>`;
const bbox = (m, pad = 2) => {
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x] > 0.004) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: Math.max(0, x0 - pad), y: Math.max(0, y0 - pad), w: Math.min(W, x1 + pad + 1) - Math.max(0, x0 - pad), h: Math.min(H, y1 + pad + 1) - Math.max(0, y0 - pad) };
};
const rgba = async (file, rgb, a, b) => {
  const buf = Buffer.alloc(b.w * b.h * 4);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const i = (b.y + y) * W + (b.x + x), o = (y * b.w + x) * 4;
    buf[o] = rgb[i * 3]; buf[o + 1] = rgb[i * 3 + 1]; buf[o + 2] = rgb[i * 3 + 2]; buf[o + 3] = Math.round(a[i] * 255);
  }
  await sharp(buf, { raw: { width: b.w, height: b.h, channels: 4 } }).webp({ quality: 92, alphaQuality: 100, smartSubsample: true }).toFile(`${OUT}/${file}.webp`);
};

// Outlines traced from the supplied ticket artwork (1280×960 px)
const TICKET = [
  [300.7,130],[305,113],[316.7,93],[333,73],[350,63],[370,57],[390,55],[400,55],[433,63],[490,75],
  [840,141.7],[900,156.7],[920,166.7],[940,183],[950,200],[958,220],[965,247],[971.7,293],[985,350],[991.7,406.7],
  [980,410],[971.7,420],[968,436.7],[973,456.7],[983,468],[1000,475],[1006.7,480],[1011.7,506.7],[1016.7,530],
  [1028,600],[1040,633],[1046.7,680],[1047,700],[1043,723],[1033,740],[1017,757],[1000,765],[983,769],[950,770],
  [900,770],[520,770],[453,768],[433,763],[407,750],[387,733],[370,717],[360,697],[355,677],[350,650],[345,600],
  [326.7,460],[325,420],[330,413],[345,402],[352,393],[358,380],[358,367],[348,350],[333,338],[318,330],[316.7,326.7],
  [312.7,280],[311.7,273],
];
// The calendar tile, with its hidden right side continued under the ticket
const CAL = [
  [320,205.5],[300,200],[253,187],[207,171],[192,172],[178,178],[170,190],[167,200],[157,257],[147,327],[143,340],
  [147,353],[160,367],[180,373],[247,387],[300,397],[321,401],
];
const CLOCK = { cx: 1061.5, cy: 300.5, r: 77 };

(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const img = await sharp(SRC).removeAlpha().raw().toBuffer();
  const ticket = await mask(poly(TICKET, 3), 0.7);
  const ticketHard = await mask(poly(TICKET, 3), 0);
  const cal = await mask(poly(CAL, 3), 0.7);
  const clock = await mask(`<circle cx="${CLOCK.cx}" cy="${CLOCK.cy}" r="${CLOCK.r + 3}" fill="#fff"/>`, 0.7);

  // Calendar: the part behind the ticket is continued from its last visible column
  const calRgb = Buffer.from(img);
  for (let y = 0; y < H; y++) {
    let xb = -1;
    for (let x = 100; x < 340; x++) if (cal[y * W + x] > 0.01 && ticketHard[y * W + x] > 0.5) { xb = x; break; }
    if (xb < 0) continue;
    const s = (y * W + Math.max(0, xb - 4)) * 3;
    for (let x = xb; x < 340; x++) { const i = (y * W + x) * 3; calRgb[i] = img[s]; calRgb[i + 1] = img[s + 1]; calRgb[i + 2] = img[s + 2]; }
  }

  const tb = bbox(ticket), cb = bbox(cal), kb = bbox(clock);
  await rgba("ticket", img, ticket, tb);
  await rgba("calendar", calRgb, cal, cb);
  await rgba("clock", img, clock, kb);

  // The light: the artwork minus its flat background, with the objects taken out
  const objs = new Float32Array(N);
  for (let i = 0; i < N; i++) objs[i] = Math.max(ticket[i], clock[i], cal[i] * (1 - ticketHard[i]));
  const C = 40, gw = W / C, gh = H / C;
  const cells = new Float32Array(gw * gh * 3).fill(-1);
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    const ls = [];
    for (let y = cy * C; y < cy * C + C; y++) for (let x = cx * C; x < cx * C + C; x++) { const i = y * W + x; if (objs[i] < 0.05) ls.push([0.2126 * img[i * 3] + 0.7152 * img[i * 3 + 1] + 0.0722 * img[i * 3 + 2], i]); }
    if (ls.length < 40) continue;
    ls.sort((a, b) => a[0] - b[0]);
    const i = ls[Math.floor(ls.length * 0.08)][1];
    for (let k = 0; k < 3; k++) cells[(cy * gw + cx) * 3 + k] = img[i * 3 + k];
  }
  for (let pass = 0; pass < 40; pass++) for (let c = 0; c < gw * gh; c++) if (cells[c * 3] < 0) {
    const cx = c % gw, cy = Math.floor(c / gw); let n = 0; const acc = [0, 0, 0];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= gw || y >= gh) continue; const j = y * gw + x; if (cells[j * 3] < 0) continue; n++; for (let k = 0; k < 3; k++) acc[k] += cells[j * 3 + k]; }
    if (n) for (let k = 0; k < 3; k++) cells[c * 3 + k] = acc[k] / n;
  }
  const small = Buffer.alloc(gw * gh * 3);
  const CAP = [3, 26, 62];
  for (let c = 0; c < gw * gh; c++) for (let k = 0; k < 3; k++) small[c * 3 + k] = Math.min(CAP[k], Math.round(cells[c * 3 + k]));
  const floor = await sharp(small, { raw: { width: gw, height: gh, channels: 3 } }).resize(W, H, { kernel: "cubic" }).blur(24).raw().toBuffer();
  const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const glow = Buffer.alloc(N * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = x / W, v = y / H;
    const edge = ss(0, 0.07, u) * ss(0, 0.07, 1 - u) * ss(0, 0.05, v) * (1 - ss(0.9, 1, v));
    const keep = (1 - objs[i]) * edge;
    for (let k = 0; k < 3; k++) glow[i * 3 + k] = Math.round(Math.max(0, img[i * 3 + k] - floor[i * 3 + k]) * keep);
  }
  await sharp(glow, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toFile(`${OUT}/glow.webp`);

  console.log(JSON.stringify({ ticket: tb, calendar: cb, clock: kb }));
})();
