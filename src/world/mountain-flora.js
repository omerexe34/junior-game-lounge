import * as THREE from 'three';
import { clamp, lerp, rng } from '../core/math.js';
/**
 * Bitki kalıpları: yaprak atlası (canvas), yakın ağaç geometrileri ve uzak "afiş" atlası.
 * Yakın ağaç: eğri gövde + dallar + alfa kartlardan yaprak kümeleri. Uzak ağaç: aynı kartların 2B canvas'a
 * derinlik sırasıyla boyanmış hâli, tek dörtgen.
 */
const TAU = Math.PI * 2, T = 256;
export const TILE = { needle: 0, olive: 1, plane: 2, cypress: 3, maki: 4, heath: 5, grass: 6, bark: 7 };
const BASE = ['#56703a', '#7d8a62', '#6f8d40', '#3f5a34', '#5f7038', '#8a6f6a', '#c9ad68', '#7d5a44'];
const tileUV = (t, u, v) => [((t % 4) + 0.012 + u * 0.976) / 4, 1 - (((t >> 2) + 0.012 + (1 - v) * 0.976) / 2)];
const mixHex = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

/** 8 karo: çam iğnesi, zeytin, çınar, servi, maki, funda, kuru ot, kabuk. {canvas, data} */
export function paintLeafAtlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  const tile = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * T, (i >> 2) * T, T, T); g.clip(); g.translate((i % 4) * T, (i >> 2) * T); fn(rng(400 + i)); g.restore(); };
  const spot = (r, R = 104) => { const a = r() * TAU, q = Math.sqrt(r()) * R; return [128 + Math.cos(a) * q, 128 + Math.sin(a) * q, q / R]; };
  tile(0, r => { // çam: sürgünlerden fırçalar
    for (let k = 0; k < 46; k++) {
      const [x, y] = spot(r, 84), a = Math.atan2(y - 128, x - 128) + r.range(-0.7, 0.7), f = k / 46, L = r.range(26, 42);
      for (let i = 0; i < 26; i++) { const b = a + r.range(-1.15, 1.15), l = L * r.range(0.65, 1.05), bx = x + Math.cos(a) * r.range(-8, 8), by = y + Math.sin(a) * r.range(-8, 8); g.strokeStyle = mixHex('#33491f', r() < 0.2 ? '#a9b465' : '#7f9a48', clamp(f * 0.75 + r.range(0, 0.3), 0, 1)); g.lineWidth = r.range(1.5, 2.7); g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(b) * l, by + Math.sin(b) * l); g.stroke(); }
    }
  });
  const leaf = (x, y, a, l, w, c, rib) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -w, l, 0); g.quadraticCurveTo(l * 0.5, w, 0, 0); g.fill(); if (rib) { g.strokeStyle = rib; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); } g.restore(); };
  tile(1, r => { for (let k = 0; k < 60; k++) { const [x, y] = spot(r, 82), a = r() * TAU, f = k / 60; g.strokeStyle = '#6b6450'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 34, y + Math.sin(a) * 34); g.stroke(); for (let i = 0; i < 9; i++) { const t = i / 8 * 36, s = i % 2 ? 1 : -1; leaf(x + Math.cos(a) * t, y + Math.sin(a) * t, a + s * r.range(0.4, 0.9), r.range(17, 26), r.range(3.4, 5), mixHex('#4a5638', r() < 0.3 ? '#c3c9ac' : '#8f9c6c', clamp(f * 0.8 + r.range(0, 0.3), 0, 1)), null); } } });
  tile(2, r => { for (let k = 0; k < 95; k++) { const [x, y] = spot(r, 92), a = r() * TAU, f = k / 95, c = mixHex('#40591f', r() < 0.15 ? '#c6bb58' : '#8fae4c', clamp(f * 0.8 + r.range(0, 0.25), 0, 1)), s = r.range(15, 24); for (let i = -2; i <= 2; i++) leaf(x, y, a + i * 0.55, s * (1.15 - Math.abs(i) * 0.17), s * 0.3, c, i ? null : 'rgba(40,60,20,.45)'); } });
  tile(3, r => { for (let k = 0; k < 120; k++) { const x = r.range(38, 218), y = r.range(60, 236), f = k / 120, l = r.range(26, 58); for (let i = 0; i < 6; i++) { g.strokeStyle = mixHex('#1f3320', '#6d8850', clamp(f * 0.6 + r.range(0, 0.4), 0, 1)); g.lineWidth = r.range(2.5, 5); g.beginPath(); const b = -Math.PI / 2 + r.range(-0.4, 0.4); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * l * 0.4, y + Math.sin(b) * l * 0.5, x + Math.cos(b) * l * 0.7 + (128 - x) * 0.08, y - l); g.stroke(); } } });
  tile(4, r => { for (let k = 0; k < 330; k++) { const [x, y] = spot(r, 100), f = k / 330; leaf(x, y, r() * TAU, r.range(13, 21), r.range(5, 8), mixHex('#2f4220', r() < 0.12 ? '#b0a04a' : '#7c9242', clamp(f * 0.75 + r.range(0, 0.3), 0, 1)), null); } });
  tile(5, r => { for (let k = 0; k < 70; k++) { const x0 = 128 + r.range(-40, 40), a = -Math.PI / 2 + r.range(-0.85, 0.85), l = r.range(110, 215), bx = r.range(-26, 26); g.strokeStyle = mixHex('#4a5230', '#7a7a48', r()); g.lineWidth = 2; const ex = x0 + Math.cos(a) * l * 0.8 + bx * 0.2, ey = 250 + Math.sin(a) * l; g.beginPath(); g.moveTo(x0, 252); g.quadraticCurveTo(x0, 190, ex, ey); g.stroke(); for (let i = 0; i < 26; i++) { const t = r.range(0.35, 1), px = lerp(x0, ex, t * t) + r.range(-6, 6), py = lerp(252, ey, t) + r.range(-5, 5); g.fillStyle = t > 0.62 ? mixHex('#a34a7c', '#e0a0c0', r()) : mixHex('#4a5a30', '#7d8848', r()); g.beginPath(); g.arc(px, py, r.range(2, 4), 0, TAU); g.fill(); } } });
  tile(6, r => { for (let k = 0; k < 120; k++) { const x0 = 128 + r.range(-54, 54), a = -Math.PI / 2 + r.range(-0.62, 0.62) + (x0 - 128) * 0.004, l = r.range(90, 235); const ex = x0 + Math.cos(a) * l, ey = 254 + Math.sin(a) * l, c = mixHex(r() < 0.3 ? '#8e9148' : '#a88743', '#ecd796', r()); g.strokeStyle = c; g.lineWidth = r.range(1.8, 3.4); g.beginPath(); g.moveTo(x0, 256); g.quadraticCurveTo(x0 + (ex - x0) * 0.2, 256 - l * 0.6, ex, ey); g.stroke(); if (r() < 0.4) { g.lineWidth = 4.4; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(a) * 12, ey + Math.sin(a) * 12 + 2); g.stroke(); } } });
  tile(7, r => { g.fillStyle = '#6a4a38'; g.fillRect(0, 0, T, T); for (let k = 0; k < 420; k++) { const x = r.range(-10, 256), y = r.range(-16, 256), w = r.range(10, 24), h = r.range(16, 46); g.fillStyle = mixHex('#5a3d2e', r() < 0.4 ? '#c08a66' : '#94705a', r()); g.beginPath(); g.roundRect(x, y, w, h, 5); g.fill(); g.strokeStyle = 'rgba(40,24,16,.55)'; g.lineWidth = 2; g.stroke(); } });
  return { canvas: cv, tex: toTexture(cv, i => BASE[i], 4, 2) };
}
/** Saydam piksellere taban rengi yayar (kenarda siyah hâle olmasın), DataTexture döndürür. */
function toTexture(cv, base, cols, rows) {
  const W = cv.width, H = cv.height, img = cv.getContext('2d').getImageData(0, 0, W, H).data, out = new Uint8Array(W * H * 4), C = [];
  for (let i = 0; i < cols * rows; i++) { const n = parseInt(base(i).slice(1), 16); C.push([n >> 16, (n >> 8) & 255, n & 255]); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, d = ((H - 1 - y) * W + x) * 4, a = img[s + 3], b = C[Math.floor(y / H * rows) * cols + Math.floor(x / W * cols)], k = a / 255; for (let q = 0; q < 3; q++) out[d + q] = Math.round(b[q] * (1 - k) + img[s + q] * k); out[d + 3] = a; }
  const t = new THREE.DataTexture(out, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Tek ağaç/çalı kalıbı kurar. */
class Plant {
  constructor(seed) { this.r = rng(seed); this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.cards = []; this.tubes = []; }
  tube(pts, rad, seg, tint = [1, 1, 1]) {
    const o = this.p.length / 3; let v = 0; this.tubes.push({ pts, rad, tint });
    for (let k = 0; k < pts.length; k++) { if (k) v += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]); for (let q = 0; q <= seg; q++) { const a = q / seg * TAU, c = Math.cos(a), s = Math.sin(a); this.p.push(pts[k][0] + c * rad[k], pts[k][1], pts[k][2] + s * rad[k]); this.n.push(c, 0.1, s); this.u.push(...tileUV(7, q / seg, (v * 0.45) % 1)); const d = clamp(0.75 + pts[k][1] * 0.08, 0.7, 1); this.c.push(tint[0] * d, tint[1] * d, tint[2] * d); } }
    for (let k = 0; k < pts.length - 1; k++) for (let q = 0; q < seg; q++) { const a = o + k * (seg + 1) + q, b = a + seg + 1; this.i.push(a, b, b + 1, a, b + 1, a + 1); }
  }
  /** Kart: merkez, sağ ve yukarı yarım vektörler, karo; normal = ışık için yapay (kümeden dışa). */
  card(c, R, U, tile, N, k) {
    const o = this.p.length / 3; this.cards.push({ c, R, U, tile, k });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(c[0] + R[0] * a + U[0] * b, c[1] + R[1] * a + U[1] * b, c[2] + R[2] * a + U[2] * b); this.n.push(N[0], N[1], N[2]); this.u.push(...tileUV(tile, a / 2 + 0.5, b / 2 + 0.5)); this.c.push(k, k, k * 0.98); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** Yaprak kümesi: elipsoit yüzeyine dağılmış, rastgele dönük kartlar. */
  clump(x, y, z, rx, ry, n, size, tile, crown) {
    const { r } = this;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n * 2 - 1, a = i * 2.39996 + r() * 0.6, q = Math.sqrt(1 - u * u), dx = q * Math.cos(a), dy = u, dz = q * Math.sin(a), f = r.range(0.35, 0.75), s = size * r.range(0.82, 1.18) / 2;
      const c = [x + dx * rx * f, y + dy * ry * f, z + dz * rx * f], t = r() * TAU, lean = r.range(-0.55, 0.55), R = [Math.cos(t) * s, 0, Math.sin(t) * s], w = [-Math.sin(t), 0, Math.cos(t)], U = [w[0] * Math.sin(lean) * s, Math.cos(lean) * s, w[2] * Math.sin(lean) * s];
      const ox = c[0] - crown[0], oy = (c[1] - crown[1]) * 1.2, oz = c[2] - crown[2], l = Math.hypot(ox, oy, oz) || 1, N = [ox / l, oy / l * 0.8 + 0.45, oz / l], m = Math.hypot(...N), rel = clamp(l / crown[3], 0, 1);
      this.card(c, R, U, tile, [N[0] / m, N[1] / m, N[2] / m], clamp(0.52 + rel * 0.34 + dy * 0.16 + (c[1] - crown[1]) / crown[3] * 0.12, 0.42, 1.12) * r.range(0.92, 1.08));
    }
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const curve = (r, a, b, wob, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = Math.sin(t * Math.PI) * wob; return [lerp(a[0], b[0], t) + r.range(-w, w), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + r.range(-w, w)]; });
/** Kızılçam: kızıl gövde, seyrek dal, yassı bulut kümeleri. tall: orman içi dar form. */
function pine(seed, H, spread, low, lean) {
  const P = new Plant(seed), { r } = P, top = [lean, H * 0.93, r.range(-0.3, 0.3)], trunk = curve(r, [0, -0.5, 0], top, 0.28, 5), rad = trunk.map((_, i) => lerp(0.3, 0.07, i / 5) * H / 9); rad[0] *= 1.35; P.tube(trunk, rad, 6, [1.12, 0.92, 0.82]);
  const at = t => { const f = clamp(t, 0, 0.999) * 5, i = f | 0; return trunk[i].map((v, q) => lerp(v, trunk[i + 1][q], f - i)); }, crown = [lean * 0.7, H * 0.7, 0, H * 0.42], n = 9;
  for (let i = 0; i < n; i++) {
    const t = lerp(low, 0.93, i / (n - 1)), a = i * 2.4 + r() * 0.7, L = spread * Math.sin(clamp(0.35 + (t - low) / (1 - low) * 0.62, 0, 1) * Math.PI) ** 0.7 * r.range(0.75, 1.15), b = at(t - 0.05), e = [b[0] + Math.cos(a) * L, b[1] + L * r.range(0.15, 0.42), b[2] + Math.sin(a) * L];
    if (i < n - 1) P.tube(curve(r, b, e, 0.1, 2), [0.07 * H / 9, 0.05, 0.025], 3, [0.95, 0.8, 0.72]); const q = r.range(0.9, 1.15) * H / 9; P.clump(e[0], e[1] + 0.15, e[2], 1.25 * q, 0.62 * q, i < 3 ? 6 : 7, 1.75 * q, 0, crown);
    if (i % 2) P.clump(lerp(b[0], e[0], 0.5), lerp(b[1], e[1], 0.5) + 0.25, lerp(b[2], e[2], 0.5), 0.8 * q, 0.4 * q, 3, 1.4 * q, 0, crown);
  }
  P.clump(top[0], H * 0.96, top[2], 0.75 * H / 9, 0.6 * H / 9, 5, 1.5 * H / 9, 0, crown); return P;
}
function cypress(seed, H, w) {
  const P = new Plant(seed), { r } = P, crown = [0, H * 0.5, 0, H * 0.5]; P.tube([[0, -0.4, 0], [0, 0.9, 0], [0, H * 0.6, 0]], [0.17, 0.14, 0.05], 5, [0.85, 0.85, 0.85]); const n = 11;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), R = w * Math.sin(clamp(0.1 + t * 0.86, 0, 1) * Math.PI) ** 0.6 * (1 - t * 0.5), y = 0.6 + t * (H - 1.4), h = H / n * 1.7; for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + i * 0.55 + r.range(-0.2, 0.2), nx = Math.cos(a), nz = Math.sin(a), s = R * 1.18; P.card([nx * R * 0.42, y + r.range(-0.1, 0.2), nz * R * 0.42], [-nz * s, 0, nx * s], [-nx * h * 0.13, h, -nz * h * 0.13], 3, [nx * 0.9, 0.4, nz * 0.9], 0.62 + t * 0.35 + r.range(-0.05, 0.08)); } } void crown; return P;
}
/** Zeytin: burulmuş, çoğu kez çift gövde; gümüşi, alçak geniş taç. */
function olive(seed, H, twin) {
  const P = new Plant(seed), { r } = P, g = [0.95, 0.98, 0.95], fork = [0.12, H * 0.33, 0], crown = [0, H * 0.66, 0, H * 0.5]; P.tube([[0, -0.4, 0], [0.09, 0.25, 0.05], [-0.07, 0.75, -0.04], fork], [0.42, 0.29, 0.22, 0.2], 7, g); if (twin) P.tube([[0.28, -0.4, 0.12], [0.24, 0.4, 0.2], [0.02, 1.0, 0.1]], [0.2, 0.14, 0.12], 5, g);
  const n = 7; for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.5, L = H * r.range(0.27, 0.36), e = [Math.cos(a) * L, H * r.range(0.56, 0.72), Math.sin(a) * L]; P.tube(curve(r, fork, e, 0.14, 2), [0.13, 0.08, 0.035], 4, g); P.clump(e[0], e[1] + 0.1, e[2], H * 0.23, H * 0.18, 8, H * 0.36, 1, crown); }
  P.clump(0.1, H * 0.84, 0, H * 0.27, H * 0.15, 8, H * 0.38, 1, crown); return P;
}
function plane(seed, H) {
  const P = new Plant(seed), { r } = P, g = [1.35, 1.45, 1.4], fork = [0.1, H * 0.27, 0], crown = [0, H * 0.64, 0, H * 0.46]; P.tube([[0, -0.5, 0], [0.05, 0.6, 0], [-0.05, H * 0.15, 0.05], fork], [0.75, 0.46, 0.4, 0.36], 8, g);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, up = i / 8, L = H * lerp(0.34, 0.12, up) * r.range(0.9, 1.1), e = [Math.cos(a) * L, H * lerp(0.5, 0.88, up), Math.sin(a) * L]; P.tube(curve(r, fork, e, 0.25, 3), [0.26, 0.17, 0.1, 0.05], 4, g); P.clump(e[0], e[1], e[2], H * 0.18, H * 0.13, 10, H * 0.27, 2, crown); } return P;
}
function bush(seed, h, tile, n, size) { const P = new Plant(seed), c = [0, h * 0.3, 0, h * 0.9]; P.clump(0, h * 0.42, 0, h * 0.75, h * 0.42, n, size, tile, c); return P; }
/** Dik kartlı ot/funda. */
function tuft(seed, w, h, tile, n, k) { const P = new Plant(seed), { r } = P; for (let i = 0; i < n; i++) { const a = i / n * Math.PI + r() * 0.4, x = r.range(-0.12, 0.12), z = r.range(-0.12, 0.12); P.card([x, h / 2 - 0.05, z], [Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2], [r.range(-0.06, 0.06), h / 2, r.range(-0.06, 0.06)], tile, [0, 1, 0], k); } return P; }

/** kind -> {plant, r gövde, h gövde yüksekliği, w,H afiş boyutu} */
export function makePlants() {
  const L = {
    cam0: { plant: pine(11, 9.5, 2.7, 0.42, 0.5), r: 0.27 }, cam1: { plant: pine(23, 11.5, 2.5, 0.52, -0.4), r: 0.3 }, cam2: { plant: pine(37, 7, 2.6, 0.32, 0.9), r: 0.22 }, servi: { plant: cypress(5, 9, 0.95), r: 0.3 },
    zeytin0: { plant: olive(61, 4.2, true), r: 0.36 }, zeytin1: { plant: olive(67, 3.6, false), r: 0.3 }, cinar: { plant: plane(71, 12.5), r: 0.5 }, cali: { plant: bush(81, 1.3, 4, 11, 1.25), r: 0 },
    cali2: { plant: bush(83, 0.75, 4, 7, 0.95), r: 0 }, funda: { plant: tuft(85, 0.95, 0.62, 5, 4, 1), r: 0 }, ot: { plant: tuft(87, 0.95, 0.62, 6, 3, 1), r: 0 }, ot2: { plant: tuft(89, 0.75, 0.38, 6, 3, 1.05), r: 0 },
  };
  for (const k in L) { const e = L[k]; e.geo = e.plant.geometry(); e.geo.computeBoundingBox(); const b = e.geo.boundingBox; e.H = b.max.y; e.W = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * 2; e.tris = e.plant.i.length / 3; } return L;
}
/** Uzak afişler: 4x2 karo. Işık soldan ve yukarıdan; asıl ışık yine malzemeden gelir. */
export const FAR = ['cam0', 'cam1', 'cam2', 'servi', 'zeytin0', 'zeytin1', 'cinar', 'cali'];
export function paintFarAtlas(leaf, plants) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d'), tiles = new Map();
  const tinted = (tile, k) => { const q = Math.round(clamp(k, 0.4, 1.2) * 10), id = tile * 100 + q; let c = tiles.get(id); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 128; const h = c.getContext('2d'); h.drawImage(leaf, (tile % 4) * T, (tile >> 2) * T, T, T, 0, 0, 128, 128); h.globalCompositeOperation = 'source-atop'; const d = q / 10; if (d < 1) { h.fillStyle = `rgba(14,22,10,${(1 - d) * 0.95})`; h.fillRect(0, 0, 128, 128); } tiles.set(id, c); return c; };
  FAR.forEach((id, i) => {
    const e = plants[id], P = e.plant, s = 250 / Math.max(e.H, e.W), ox = (i % 4) * T + 128, oy = (i >> 2) * T + 253, X = p => ox + p[0] * s, Y = p => oy - Math.max(0, p[1]) * s; g.save(); g.beginPath(); g.rect((i % 4) * T, (i >> 2) * T, T, T); g.clip();
    const items = [...P.tubes.map(t => ({ z: t.pts[t.pts.length - 1][2] - 0.2, t })), ...P.cards.map(c => ({ z: c.c[2], c }))].sort((a, b) => a.z - b.z);
    for (const it of items) {
      if (it.t) { const { pts, rad, tint } = it.t; g.strokeStyle = '#' + new THREE.Color('#8a6450').multiply(new THREE.Color().setRGB(...tint)).getHexString(); g.lineCap = 'round'; for (let k = 0; k < pts.length - 1; k++) { g.lineWidth = Math.max(1.2, (rad[k] + rad[k + 1]) * s); g.beginPath(); g.moveTo(X(pts[k]), Y(pts[k])); g.lineTo(X(pts[k + 1]), Y(pts[k + 1])); g.stroke(); } continue; }
      const { c, R, U, tile, k } = it.c, rl = Math.hypot(...R) * s, w = Math.max(Math.abs(R[0]) * s, rl * 0.72) * (R[0] < 0 ? -1 : 1), ux = U[0] * s, uy = -U[1] * s, light = k + clamp(-c[0] * 0.03, -0.08, 0.08) + it.z * 0.02;
      g.setTransform(w / 64, 0, -ux / 64, -uy / 64, X(c), oy - c[1] * s); g.drawImage(tinted(tile, light), -64, -64, 128, 128); g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.restore(); e.far = { i, size: 250 / s * (T / 250) };
  });
  return toTexture(cv, i => ['#4d6533', '#4d6533', '#4d6533', '#33492b', '#707c56', '#707c56', '#64803a', '#55662f'][i], 4, 2);
}
export const farUV = (i, u, v) => [((i % 4) + 0.004 + u * 0.992) / 4, 1 - ((i >> 2) + 0.004 + (1 - v) * 0.992) / 2];
