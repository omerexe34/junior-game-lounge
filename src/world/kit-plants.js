import { rng } from '../core/math.js';
/** Kitin bitkileri: taçlar koyu çekirdek + dokulu yaprak kartlarından oluşur; uzakta daha az, daha büyük kart kalır. */

/**
 * Bir taç kümesi: koyu çekirdek küre + dallı yaprak kartları ('leaf' malzemesi, doku world/materials.js leafcard).
 * n ayrıntı ölçüsü (eski yaprak sayısı; 0 = uzak sürüm), size kart yarı boyu / küme yarıçapı.
 */
export function clump(S, r, cx, cy, cz, rx, ry, rz, { col, n = 60, size = 0.78, seed = 1, core = 0.62, sway = 0.02, bloom = null, bloomP = 0, bloomTint = 0, detail = 1 }) {
  const cards = n ? Math.round(9 + n / 7) : 7, big = n ? 1 : 1.3, m = (rx + ry + rz) / 3; S.at(cx, cy, cz).use('fx').brush(col, { gloss: 0.05, sway: sway * 0.4 }).blob(rx * core, ry * core, rz * core, { detail: n ? detail : 0, wob: 0.1, seed, kb: 0.26, kt: 0.55 });
  S.use('leaf'); for (let i = 0; i < cards; i++) {
    const u = 1 - 2 * (i + 0.5) / cards, t = i * 2.39996 + r() * 0.7, q = Math.sqrt(1 - u * u), dx = q * Math.cos(t), dy = u, dz = q * Math.sin(t), f = r.range(0.5, 0.68), fl = bloom && r() < bloomP;
    S.brush(fl ? bloom : col, { sway, tint: fl ? bloomTint : 0 }); card(S, dx * rx * f, dy * ry * f, dz * rz * f, dx + r.range(-0.75, 0.75), dy * 0.7 + r.range(-0.5, 0.6), dz + r.range(-0.75, 0.75), m * size * big * r.range(0.82, 1.15), r() * 6.283, [rx, ry, rz], r.range(1.15, 1.5) * (fl ? 1.5 : 1));
  } S.use('fx').at();
}
/** Dokulu kart; normaller küme merkezinden dışa bakar, koyuluk yüksekliğe göredir. */
function card(S, x, y, z, nx, ny, nz, h, ang, [rx, ry, rz], k) {
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; let ax = nz, ay = 0, az = -nx; const la = Math.hypot(ax, az); if (la < 0.1) { ax = 1; az = 0; } else { ax /= la; az /= la; } const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax, c = Math.cos(ang) * h, s = Math.sin(ang) * h, o = [];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = u * c - v * s, q = u * s + v * c, X = x + ax * p + bx * q, Y = y + ay * p + by * q, Z = z + az * p + bz * q; o.push(S.v(X, Y, Z, X / rx, Y / ry + 0.35, Z / rz, (u + 1) / 2, (v + 1) / 2, k * (0.62 + 0.38 * Math.max(-1, Math.min(1, Y / ry)) * 0.9 + 0.1))); }
  S.tri(o[0], o[1], o[2]); S.tri(o[0], o[2], o[3]);
}
const curve = (r, a, b, wob, n = 4) => { const P = []; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * Math.PI) * wob; P.push([a[0] + (b[0] - a[0]) * t + r.range(-w, w), a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + r.range(-w, w)]); } return P; };

function olive(S, far, v) {
  const r = rng(31 + v * 7); S.brush('#7b6a55', { gloss: 0.05 }); const seg = far ? 5 : 7;
  S.tube([[0, -0.3, 0], [0.05, 0.25, 0.02], [-0.06, 0.8, 0.05], [0.06, 1.35, 0]], [0.34, 0.24, 0.19, 0.17], seg); if (!far) S.tube([[0.18, -0.2, 0.1], [0.12, 0.4, 0.12], [0.02, 0.9, 0.12]], [0.18, 0.13, 0.08], 5).tube([[-0.2, -0.2, -0.05], [-0.14, 0.4, -0.08], [-0.02, 1, -0.05]], [0.17, 0.11, 0.07], 5);
  const C = [[0.85, 2.3, 0.2, 0.85], [-0.8, 2.35, 0.35, 0.9], [0.05, 2.45, -0.8, 0.85], [0.1, 2.95, 0.1, 1.0], [0.25, 2.15, 0.85, 0.7]];
  C.forEach(([x, y, z, q], i) => { x += r.range(-0.15, 0.15); z += r.range(-0.15, 0.15); S.brush('#7b6a55'); if (!far || i < 3) S.tube(curve(r, [0, 1.25, 0], [x * 0.8, y - 0.2, z * 0.8], 0.12, 3), [0.12, 0.09, 0.06, 0.04], 4, false); clump(S, r, x, y, z, q, q * 0.72, q, { col: i % 2 ? '#8c9a6c' : '#7f9064', n: far ? 0 : 95, seed: i + v * 3 }); });
}
function pine(S, far, v) { // kızılçam: eğik gövde, basık katmanlı taç
  const r = rng(51 + v * 11), lx = v ? 0.5 : -0.3, H = v ? 6.6 : 7.6; S.brush('#8a5a40', { gloss: 0.05 }).tube([[0, -0.4, 0], [lx * 0.2, H * 0.25, 0.05], [lx * 0.7, H * 0.55, -0.05], [lx, H * 0.9, 0]], [0.3, 0.22, 0.17, 0.07], far ? 5 : 7);
  const C = [[1.1, 0.62, 0.3, 1.15], [-1.15, 0.68, -0.2, 1.2], [0.3, 0.72, -1.1, 1.1], [-0.2, 0.75, 1.05, 1.1], [0.55, 0.86, 0.2, 1.15], [-0.4, 0.9, -0.3, 1.0], [0, 1.0, 0.1, 0.8]];
  C.forEach(([x, y, z, q], i) => { x += lx; y *= H; S.brush('#8a5a40'); if (!far && i < 6) S.tube(curve(r, [lx * y / H, y - 0.7, 0], [x * 0.85, y - 0.1, z * 0.85], 0.08, 2), [0.08, 0.06, 0.03], 4, false); clump(S, r, x, y, z, q, q * 0.52, q, { col: i % 2 ? '#5d7f3e' : '#527239', n: far ? 0 : 85, seed: i + v * 5 }); });
}
function cypress(S, far, v) {
  const r = rng(71 + v), H = v ? 6.2 : 7.8, w = v ? 0.72 : 0.62; S.brush('#6b5340').tube([[0, -0.3, 0], [0, 1.2, 0]], [0.16, 0.13], 5); const n = 5;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), R = w * (0.72 + 0.5 * Math.sin((0.12 + t * 0.82) * Math.PI)) * (1 - t * 0.62); clump(S, r, r.range(-0.06, 0.06), 0.9 + H * (0.08 + t * 0.72), r.range(-0.06, 0.06), R, H * 0.17, R, { col: i % 2 ? '#3d5a34' : '#36522f', n: far ? 0 : 90, size: 0.62, seed: i + v, sway: 0.03 }); }
}
function plane(S, far, v) { // çınar: meydan ağacı
  const r = rng(91 + v); S.brush('#a99b84', { gloss: 0.05 }).tube([[0, -0.4, 0], [0.05, 0.5, 0], [-0.04, 1.6, 0.04], [0.05, 2.9, 0]], [0.62, 0.42, 0.36, 0.3], far ? 6 : 9); const C = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + r() * 0.4; C.push([Math.cos(a) * 2.3, r.range(4.1, 5.0), Math.sin(a) * 2.3, r.range(1.45, 1.8)]); } C.push([0.2, 5.9, 0.1, 2.1], [0, 4.7, 0, 1.9]);
  C.forEach(([x, y, z, q], i) => { S.brush('#a99b84'); if (i < 7) S.tube(curve(r, [0, 2.6, 0], [x * 0.8, y - 0.5, z * 0.8], 0.2, 3), [0.22, 0.15, 0.11, 0.06], far ? 4 : 5, false); clump(S, r, x, y, z, q, q * 0.75, q, { col: ['#86a548', '#769640', '#90ab52'][i % 3], n: far ? 0 : 130, size: 0.66, seed: i, sway: 0.025 }); });
}
function fig(S, far, v) {
  const r = rng(111 + v); S.brush('#9b9283', { gloss: 0.05 }); for (const [a, l] of [[0.2, 1], [2.4, 0.9], [4.4, 1.05]]) S.tube(curve(r, [0, -0.2, 0], [Math.cos(a) * l * 0.8, 1.7, Math.sin(a) * l * 0.8], 0.15, 3), [0.17, 0.12, 0.09, 0.05], 5);
  [[0.7, 1.9, 0.2, 0.8], [-0.6, 1.9, 0.5, 0.8], [-0.2, 2.0, -0.7, 0.8], [0, 2.5, 0, 0.9]].forEach(([x, y, z, q], i) => clump(S, r, x, y, z, q, q * 0.75, q, { col: i % 2 ? '#5f8a3a' : '#6c9641', n: far ? 0 : 60, seed: i }));
}
function lemon(S, far, v) {
  const r = rng(131 + v); S.brush('#7a6a50').tube([[0, -0.2, 0], [0.04, 0.6, 0], [0, 1.3, 0.03]], [0.12, 0.09, 0.07], 6);
  [[0.4, 1.75, 0.1, 0.62], [-0.38, 1.8, 0.2, 0.62], [0, 1.8, -0.4, 0.6], [0, 2.2, 0, 0.68]].forEach(([x, y, z, q], i) => clump(S, r, x, y, z, q, q * 0.85, q, { col: '#4c7a33', n: far ? 0 : 65, seed: i }));
  S.brush('#f0cf2c', { gloss: 0.5 }); for (let i = 0; i < 16; i++) { const a = r() * 6.28, y = r.range(1.45, 2.4), q = 0.78 - Math.abs(y - 1.9) * 0.3; S.at(Math.cos(a) * q, y, Math.sin(a) * q); far ? S.lathe([[0, -0.07], [0.06, 0], [0, 0.07]], 4) : S.blob(0.055, 0.07, 0.055, { detail: 0, kb: 0.8 }); } S.at();
}
function palm(S, far, v) {
  const r = rng(151 + v), H = 4.6 + v, n = far ? 3 : 7, P = [], R = []; for (let i = 0; i <= n * 2; i++) { const t = i / n / 2; P.push([Math.sin(t) * 0.25, t * H - 0.2, 0]); R.push((0.27 - t * 0.07) * (i % 2 ? 0.95 : 1.05)); } S.brush('#8d7455', { gloss: 0.05 }).tube(P, R, far ? 5 : 8);
  const X = Math.sin(1) * 0.25, Y = H - 0.25, m = far ? 11 : 20; S.at(X, Y, 0).brush('#7c6a45').blob(0.26, 0.34, 0.26, { detail: far ? 0 : 1, wob: 0.1 });
  for (let i = 0; i < m; i++) { // yelpaze: orta damar + iki yana sarkan yaprakçıklar
    const up = r.range(-0.25, 1.15), L = r.range(1.9, 2.4), f = t => [L * t * (1 - 0.12 * t), up * Math.sin(t * 1.7) - t * t * 1.45], q = far ? 5 : 11; S.at(X, Y + 0.1, 0, i / m * 6.283 + r() * 0.25);
    for (let k = 0; k < q; k++) { const t0 = 0.08 + 0.92 * k / q, t1 = Math.min(1, t0 + (far ? 0.2 : 0.075)), [za, ya] = f(t0), [zb, yb] = f(t1), len = 0.62 * Math.sin(Math.min(1, t0 * 0.85 + 0.22) * Math.PI) ** 0.7 + 0.1; S.brush(k % 2 ? '#7aa048' : '#6b9340', { gloss: 0.3, sway: 0.035 * t0 }); for (const e of [1, -1]) { const A = [0, ya, za], B = [0, yb, zb], T = [e * len, (ya + yb) / 2 - len * 0.42, zb + len * 0.55]; e > 0 ? S.tri3(A, B, T, null, 1).tri3(B, A, T, null, 0.72) : S.tri3(B, A, T, null, 1).tri3(A, B, T, null, 0.72); } }
    if (!far) { S.brush('#a39a55'); const [z1, y1] = f(0.5), [z2, y2] = f(0.98); S.tube([[0, 0, 0], [0, y1, z1], [0, y2, z2]], [0.03, 0.02, 0.006], 3, false); }
  } S.at();
  S.brush('#c98a3a'); for (let i = 0; i < 4; i++) S.at(X + Math.cos(i * 1.6) * 0.28, Y - 0.2, Math.sin(i * 1.6) * 0.28).blob(0.11, 0.22, 0.11, { detail: 0 }); S.at();
}
const shrub = (col, bloom, p, h) => (S, far, v) => { const r = rng(171 + v * 3); [[0, 0.55, 0, 0.6], [0.4, 0.42, 0.2, 0.45], [-0.38, 0.45, -0.15, 0.48]].forEach(([x, y, z, q], i) => clump(S, r, x, y * h, z, q, q * h, q, { col, n: far ? 0 : 75, seed: i + v, bloom, bloomP: p, size: 0.85 })); };
/** Begonvil kümesi: yaklaşık 1.2 m çaplı; duvara ya da pergolaya asılır. Çiçek rengi örnek rengidir. */
export function bougain(S, far) { const r = rng(7); [[0, 0, 0, 0.5], [0.38, -0.12, 0.08, 0.36], [-0.36, 0.1, 0.05, 0.38], [0.05, -0.42, 0.12, 0.3]].forEach(([x, y, z, q], i) => { if (far && i === 3) return; clump(S, r, x, y, z, q, q * 0.8, q * 0.7, { col: '#5d7f3c', n: far ? 0 : 60, size: 0.92, seed: i, bloom: '#ffffff', bloomP: 0.72, bloomTint: 1, sway: 0.02, detail: 0 }); }); }

/** kind -> { build(S, far, varyasyon), r gövde yarıçapı, h gövde boyu } */
export const TREES = {
  olive: { build: olive, r: 0.24, h: 1.5 }, pine: { build: pine, r: 0.26, h: 4 }, cypress: { build: cypress, r: 0.45, h: 6 }, plane: { build: plane, r: 0.46, h: 3 }, fig: { build: fig, r: 0.22, h: 1.4 },
  lemon: { build: lemon, r: 0.12, h: 1.4 }, palm: { build: palm, r: 0.25, h: 4.4 }, bush: { build: shrub('#6c8a45', null, 0, 1), r: 0, h: 0 }, oleander: { build: shrub('#5d7f45', '#e2557f', 0.35, 1.7), r: 0, h: 0 }, lavender: { build: shrub('#7f8f6a', '#8a78b8', 0.6, 0.75), r: 0, h: 0 },
};
/** Türkçe adlar da kabul edilir. */
export const TREE_ALIAS = { zeytin: 'olive', cam: 'pine', çam: 'pine', kizilcam: 'pine', servi: 'cypress', selvi: 'cypress', cinar: 'plane', çınar: 'plane', incir: 'fig', limon: 'lemon', palmiye: 'palm', cali: 'bush', çalı: 'bush', zakkum: 'oleander', lavanta: 'lavender', begonvil: 'bougainvillea' };
