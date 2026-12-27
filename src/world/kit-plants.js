import { rng } from '../core/math.js';
/** Kitin bitkileri: taçlar koyu çekirdek + dokulu yaprak kartlarından oluşur; uzakta daha az, daha büyük kart kalır. */
/** Yaprak atlasının karoları (textures.js makeLeafCard). */
export const TILE = { broad: 0, narrow: 1, fine: 2, bloom: 3 };
/**
 * Bir taç kümesi: koyu çekirdek + dallı yaprak kartları ('leaf' malzemesi). Çekirdek yaprakların arasından görünen iç gölgedir, kendisi seçilmez.
 * n ayrıntı ölçüsü (0 = uzak sürüm), size kart yarı boyu / küme yarıçapı, core 0: yalnız yapraklar. tile/bloomTile: yaprağın ve çiçeğin karosu.
 * lit: ışığı geçiren ince taç için parlaklık. crown: [x, y, z, r] bütün tacın ortası ve yarıçapı; ışık ve koyuluk kümeye değil taca göre döner, yoksa her küme ayrı bir top gibi okunur.
 */
export function clump(S, r, cx, cy, cz, rx, ry, rz, { col, n = 60, size = 0.78, seed = 1, core = 0.6, sway = 0.02, bloom = null, bloomP = 0, bloomTint = 0, tile = TILE.broad, bloomTile = TILE.bloom, crown = null, lit = 1 }) {
  const cards = n ? Math.round(10 + n / 5) : 8, big = n ? 1 : 1.3, m = (rx + ry + rz) / 3, R = [rx, ry, rz], C = crown && [cx - crown[0], cy - crown[1], cz - crown[2], crown[3]]; S.at(cx, cy, cz).use('fx'); if (core) S.brush(col, { gloss: 0.05, sway: sway * 0.4 }).blob(rx * core, ry * core, rz * core, { detail: 0, wob: 0.16, seed, kb: 0.12, kt: 0.3 });
  S.use('leaf'); for (let i = 0; i < cards; i++) {
    const u = 1 - 2 * (i + 0.5) / cards, t = i * 2.39996 + r() * 0.7, q = Math.sqrt(1 - u * u), dx = q * Math.cos(t), dy = u, dz = q * Math.sin(t), f = r.range(0.42, 0.78), fl = bloom && r() < bloomP, k = fl ? bloomTile : tile, up = k === TILE.fine;
    S.brush(fl ? bloom : col, { sway, tint: fl ? bloomTint : 0 }); card(S, dx * rx * f, dy * ry * f, dz * rz * f, dx + r.range(-0.75, 0.75), up ? r.range(-0.2, 0.2) : dy * 0.7 + r.range(-0.5, 0.6), dz + r.range(-0.75, 0.75), m * size * big * r.range(0.8, 1.2), up ? r.range(-0.3, 0.3) : r() * 6.283, R, r.range(1.15, 1.65) * (fl ? 1.25 : 1) * lit, k, C);
  } S.use('fx').at();
}
/** Tek çiçek başı: saksı ve çiçek kutusunda yaprağın üstünde duran salkım. Rengi örnekten gelir. */
export function bloomHead(S, r, x, y, z, nx, ny, nz, h, sway = 0.012) { S.use('leaf').brush('#ffffff', { tint: 1, sway }); card(S, x, y, z, nx, ny, nz, h, r() * 6.283, [1, 1, 1], r.range(1.2, 1.6), TILE.bloom, null); S.use('fx'); }
/** Dokulu kart; normaller kümenin (C varsa tacın) ortasından dışa bakar, koyuluk alta ve içe doğru artar. Tacın dışına taşan köşe içeri çekilir: tek yaprak göğe diken gibi uzamaz. */
function card(S, x, y, z, nx, ny, nz, h, ang, [rx, ry, rz], k, tile, C) {
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; let ax = nz, ay = 0, az = -nx; const la = Math.hypot(ax, az); if (la < 0.1) { ax = 1; az = 0; } else { ax /= la; az /= la; } const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax, c = Math.cos(ang) * h, s = Math.sin(ang) * h, o = [], tu = (tile & 1) / 2, tv = (tile >> 1) / 2;
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = u * c - v * s, q = u * s + v * c; let X = x + ax * p + bx * q, Y = y + ay * p + by * q, Z = z + az * p + bz * q; const far = C ? Math.hypot(X + C[0], Y + C[1], Z + C[2]) / C[3] / 1.14 : Math.hypot(X / rx, Y / ry, Z / rz) / 1.45; if (far > 1) { const k = 1 / far - 1, o = C || [0, 0, 0]; X += (X + o[0]) * k; Y += (Y + o[1]) * k; Z += (Z + o[2]) * k; } let ex = X / rx, ey = Y / ry, ez = Z / rz, shade = 0.8 + 0.3 * Math.max(-1, Math.min(1, ey));
    if (C) { const gx = (X + C[0]) / C[3], gy = (Y + C[1]) / C[3], gz = (Z + C[2]) / C[3], out = Math.min(1, Math.hypot(gx, gy, gz)); ex = ex * 0.45 + gx; ey = ey * 0.45 + gy; ez = ez * 0.45 + gz; shade *= (0.62 + 0.4 * out) * (0.88 + 0.18 * Math.max(-1, Math.min(1, gy))); }
    o.push(S.v(X, Y, Z, ex, ey + 0.35, ez, tu + (u + 1) / 4, tv + (v + 1) / 4, k * shade));
  }
  S.tri(o[0], o[1], o[2]); S.tri(o[0], o[2], o[3]);
}
const curve = (r, a, b, wob, n = 4) => { const P = []; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * Math.PI) * wob; P.push([a[0] + (b[0] - a[0]) * t + r.range(-w, w), a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + r.range(-w, w)]); } return P; };

function olive(S, far, v) {
  const r = rng(31 + v * 7); S.brush('#7b6a55', { gloss: 0.05 }); const seg = far ? 5 : 7;
  S.tube([[0, -0.3, 0], [0.05, 0.25, 0.02], [-0.06, 0.8, 0.05], [0.06, 1.35, 0]], [0.34, 0.24, 0.19, 0.17], seg); if (!far) S.tube([[0.18, -0.2, 0.1], [0.12, 0.4, 0.12], [0.02, 0.9, 0.12]], [0.18, 0.13, 0.08], 5).tube([[-0.2, -0.2, -0.05], [-0.14, 0.4, -0.08], [-0.02, 1, -0.05]], [0.17, 0.11, 0.07], 5);
  const C = [[0.85, 2.3, 0.2, 0.85], [-0.8, 2.35, 0.35, 0.9], [0.05, 2.45, -0.8, 0.85], [0.1, 2.95, 0.1, 1.0], [0.25, 2.15, 0.85, 0.7]];
  C.forEach(([x, y, z, q], i) => { x += r.range(-0.15, 0.15); z += r.range(-0.15, 0.15); S.brush('#7b6a55'); if (!far || i < 3) S.tube(curve(r, [0, 1.25, 0], [x * 0.8, y - 0.2, z * 0.8], 0.12, 3), [0.12, 0.09, 0.06, 0.04], 4, false); clump(S, r, x, y, z, q, q * 0.72, q, { col: i % 2 ? '#b7c49f' : '#a3b48a', n: far ? 0 : 95, seed: i + v * 3, tile: TILE.narrow, crown: [0.05, 2.2, 0.1, 1.75] }); });
}
function pine(S, far, v) { // kızılçam: eğik gövde, basık katmanlı taç
  const r = rng(51 + v * 11), lx = v ? 0.5 : -0.3, H = v ? 6.6 : 7.6; S.brush('#80604c', { gloss: 0.05 }).tube([[0, -0.4, 0], [lx * 0.2, H * 0.25, 0.05], [lx * 0.7, H * 0.55, -0.05], [lx, H * 0.9, 0]], [0.3, 0.22, 0.17, 0.07], far ? 5 : 7);
  const C = [[1.1, 0.62, 0.3, 1.15], [-1.15, 0.68, -0.2, 1.2], [0.3, 0.72, -1.1, 1.1], [-0.2, 0.75, 1.05, 1.1], [0.55, 0.86, 0.2, 1.15], [-0.4, 0.9, -0.3, 1.0], [0, 1.0, 0.1, 0.8]];
  C.forEach(([x, y, z, q], i) => { x += lx; y *= H; S.brush('#80604c'); if (!far && i < 6) S.tube(curve(r, [lx * y / H, y - 0.7, 0], [x * 0.85, y - 0.1, z * 0.85], 0.08, 2), [0.08, 0.06, 0.03], 4, false); clump(S, r, x, y, z, q, q * 0.52, q, { col: i % 2 ? '#7c9656' : '#6e894e', n: far ? 0 : 85, seed: i + v * 5, tile: TILE.fine }); });
}
function cypress(S, far, v) {
  const r = rng(71 + v), H = v ? 6.2 : 7.8, w = v ? 0.72 : 0.62; S.brush('#6b5340').tube([[0, -0.3, 0], [0, 1.2, 0]], [0.16, 0.13], 5); const n = 5;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), R = w * (0.72 + 0.5 * Math.sin((0.12 + t * 0.82) * Math.PI)) * (1 - t * 0.62); clump(S, r, r.range(-0.06, 0.06), 0.9 + H * (0.08 + t * 0.72), r.range(-0.06, 0.06), R, H * 0.17, R, { col: i % 2 ? '#66824f' : '#5a7647', n: far ? 0 : 90, size: 0.66, seed: i + v, sway: 0.03, tile: TILE.fine }); }
}
/** Çınarın taç kümeleri: yedisi çevrede, biri tepede, biri ortada (yaprakları dalların çatalına sarkmayacak yükseklikte). */
const planeCrown = r => { const C = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + r() * 0.4; C.push([Math.cos(a) * 2.3, r.range(4.1, 5.0), Math.sin(a) * 2.3, r.range(1.45, 1.8)]); } C.push([0.2, 5.9, 0.1, 2.1], [0, 5.2, 0, 1.9]); return C; };
/** Kalın dallar: [tacın hangi kümelerine gider]. Komşu iki küme tek daldan çatallanır. */
const PLANE_LIMBS = [[0, 1], [2, 3], [4, 5], [6], [7]];
function plane(S, far, v) { // çınar: meydan ağacı. Yakındaki gövdesi planeTrunk'tır; burada yalnız uzakta onun yerini tutan sade çubuklar vardır
  const C = planeCrown(rng(91 + v)), r = rng(far ? 1009 : 32); // tohumlar ölçülerek seçildi: taçtan diken gibi çıkan yan kart en az, uzaktaki taç yakındakine en çok benzer
  if (far) { S.brush('#a89d88', { gloss: 0.05 }).tube([[0, -0.3, 0], [0, 0.7, 0], [0, 2.7, 0]], [0.52, 0.34, 0.33], 6, false); for (const g of PLANE_LIMBS.slice(0, 4)) { const c = C[g[0]], d = C[g[g.length - 1]]; S.tube([[0, 2.2, 0], [(c[0] + d[0]) * 0.36, 3.8, (c[2] + d[2]) * 0.36]], [0.17, 0.09], 3, false); } }
  C.forEach(([x, y, z, q], i) => clump(S, r, x, y, z, q, q * 0.75, q, { col: ['#93aa5e', '#829d52', '#a0b06a'][i % 3], n: far ? 0 : 130, size: 0.66, seed: i, sway: 0.025, crown: [0, 4.6, 0, 3.7] }));
}
/**
 * Çınarın yakın gövdesi: kökte yayılan, yukarıda dalların oluklarına ayrılan yivli gövde ile ondan doğan, dışa kıvrılıp çatallanan dallar.
 * s: ağacın ölçeği (kabuk dokusu gerçek boyunda kalır). Büyük ağaç (s > 1) daha ince yontulur.
 */
export function planeTrunk(S, v, s) {
  const r = rng(91 + v), C = planeCrown(r), old = s > 1, B = S.brush('#ffffff').buf, TEX = 1.7, k = rng(7 + v), roots = [0, 1, 2, 3, 4].map(i => i * 1.2566 + k.range(-0.3, 0.3));
  const arms = PLANE_LIMBS.map(g => { const E = g.map(i => C[i]), m = [0, 1, 2].map(j => E.reduce((a, c) => a + c[j], 0) / E.length); return { E, a: Math.atan2(m[2], m[0]), top: g[0] === 7 }; }), bump = (a, b, w) => { const d = Math.cos(a - b); return d > 0 ? d ** w : 0; };
  // gövde: açıya ve yüksekliğe göre yarıçap; normal aynı işlevin eğiminden çıkar
  const R = (a, y) => { const low = Math.max(0, 1 - Math.max(0, y + 0.1) / 1.1) ** 2.4, high = smooth01((y - 1.3) / 1.4); let f = 0, g = 0; for (const q of roots) f = Math.max(f, bump(a, q, 5)); for (const q of arms) if (!q.top) g = Math.max(g, bump(a, q.a, 4)); return (0.355 + 0.02 * Math.cos(2 * a + y * 1.3) + low * (0.1 + 0.2 * f) + high * (0.2 * g - 0.02)) * (1 - 0.6 * smooth01((y - 2.5) / 0.75)); }; // tepesi orta dala doğru incelir
  const mid = y => [0.05 * Math.sin(y * 1.9), 0.04 * Math.sin(y * 1.4 + 1)], P = (a, y) => { const q = R(a, y), [cx, cz] = mid(y); return [cx + Math.cos(a) * q, y, cz + Math.sin(a) * q]; }, Y = old ? [-0.35, 0.02, 0.22, 0.55, 1.1, 1.7, 2.15, 2.55, 2.85, 3.2] : [-0.3, 0.05, 0.5, 1.5, 2.5, 3.1], n = old ? 16 : 8, turns = Math.max(1, Math.round(2.4 * s / TEX)), uv = turns * TEX / 2.4, o = B.p.length / 3;
  for (const y of Y) for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, p = P(a, y), e = 0.02, u = P(a + e, y), w = P(a - e, y), t = P(a, y + e), b = P(a, y - e), A = [u[0] - w[0], u[1] - w[1], u[2] - w[2]], D = [t[0] - b[0], t[1] - b[1], t[2] - b[2]];
    S.v(...p, D[1] * A[2] - D[2] * A[1], D[2] * A[0] - D[0] * A[2], D[0] * A[1] - D[1] * A[0], i / n * turns * TEX, y * uv, 0.66 + 0.34 * smooth01((y + 0.05) / 0.6)); // dipte toprağın gölgesi
  }
  for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + n + 1; S.tri(a, b, a + 1); S.tri(a + 1, b, b + 1); }
  // dallar: gövdenin içinden dik doğar, dışa kıvrılır
  const limb = (a, ta, b, tb, r0, r1, m, seg, k0) => {
    const pts = [], rad = [], f = B.p.length / 3; for (let i = 0; i <= m; i++) { const t = i / m, h1 = 2 * t ** 3 - 3 * t * t + 1, h2 = t ** 3 - 2 * t * t + t, h3 = 3 * t * t - 2 * t ** 3, h4 = t ** 3 - t * t; pts.push([0, 1, 2].map(j => a[j] * h1 + ta[j] * h2 + b[j] * h3 + tb[j] * h4)); rad.push(r0 + (r1 - r0) * t ** 0.8); }
    S.tube(pts, rad, seg, false); const q = TEX / (6.283 * (r0 + r1) / 2); for (let i = 0; i <= m; i++) for (let j = 0; j <= seg; j++) { const c = f + i * (seg + 1) + j, w = k0 + (1.06 - k0) * Math.min(1, i / m * 2.2); B.u[c * 2] = j / seg * TEX; B.u[c * 2 + 1] = B.u[c * 2 + 1] * q; for (let l = 0; l < 3; l++) B.c[c * 3 + l] *= w; }
  };
  for (const { E, a, top } of arms) {
    const c = Math.cos(a), d = Math.sin(a); if (top) { limb([0, 2.1, 0], [0, 1.6, 0], [E[0][0], E[0][1] - 1.1, E[0][2]], [0.3, 1.4, 0.2], 0.26, 0.09, old ? 3 : 2, old ? 7 : 5, 0.7); continue; }
    const F = E.length > 1 ? [c * 1.12, 3.62, d * 1.12] : [E[0][0] * 0.82, E[0][1] - 0.4, E[0][2] * 0.82], T = E.length > 1 ? [c * 1.0, 0.8, d * 1.0] : [c * 1.3, 0.7, d * 1.3];
    limb([c * 0.17, 2.05, d * 0.17], [c * 0.3, 2.2, d * 0.3], F, T, 0.24, E.length > 1 ? 0.15 : 0.07, old ? 5 : 3, old ? 7 : 5, 0.78);
    if (E.length > 1) for (const e of E) limb([F[0] - T[0] * 0.12, F[1] - T[1] * 0.12, F[2] - T[2] * 0.12], [T[0] * 0.9, T[1] * 0.9, T[2] * 0.9], [e[0] * 0.86, e[1] - 0.3, e[2] * 0.86], [e[0] * 0.3, 0.9, e[2] * 0.3], 0.12, 0.045, old ? 3 : 2, old ? 5 : 3, 0.95);
  }
}
/** Palmiyenin yakın gövdesi. Kabuk dokusu yan yatar: çatlakları düşen yaprakların bıraktığı halkalar olur. Dipte soğan gibi şişer, tepede kuru yaprak sapları kalın bir yaka yapar. */
export function palmTrunk(S, v, s) {
  const H = 4.6 + v, m = 17, n = 9, B = S.brush('#f3f1ec', { gloss: 0.05 }).buf, f = B.p.length / 3, P = [], R = []; for (let i = 0; i <= m; i++) { const t = i / m; P.push([Math.sin(t) * 0.25, t * H - 0.2, 0]); R.push((0.25 - t * 0.05 + 0.1 * Math.max(0, 1 - t * 6) + 0.06 * smooth01((t - 0.78) / 0.14)) * (i % 2 ? 0.95 : 1.05)); }
  S.tube(P, R, n, false); for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    const c = f + i * (n + 1) + j, t = i / m, top = smooth01((t - 0.76) / 0.1), k = (i % 2 ? 0.84 : 1.2) * (0.7 + 0.3 * Math.min(1, t * 7)); B.u[c * 2] = B.u[c * 2 + 1] * s * 1.2; B.u[c * 2 + 1] = j / n * 2; [1, 1 - top * 0.08, 1 - top * 0.26].forEach((w, l) => { B.c[c * 3 + l] *= w * k; });
  }
}
const smooth01 = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function fig(S, far, v) {
  const r = rng(111 + v); S.brush('#9b9283', { gloss: 0.05 }); for (const [a, l] of [[0.2, 1], [2.4, 0.9], [4.4, 1.05]]) S.tube(curve(r, [0, -0.2, 0], [Math.cos(a) * l * 0.8, 1.7, Math.sin(a) * l * 0.8], 0.15, 3), [0.17, 0.12, 0.09, 0.05], 5);
  [[0.7, 1.9, 0.2, 0.8], [-0.6, 1.9, 0.5, 0.8], [-0.2, 2.0, -0.7, 0.8], [0, 2.5, 0, 0.9]].forEach(([x, y, z, q], i) => clump(S, r, x, y, z, q, q * 0.75, q, { col: i % 2 ? '#7f9c54' : '#8da65e', n: far ? 0 : 60, seed: i, crown: [0, 2, 0, 1.5] }));
}
function lemon(S, far, v) {
  const r = rng(131 + v); S.brush('#7a6a50').tube([[0, -0.2, 0], [0.04, 0.6, 0], [0, 1.3, 0.03]], [0.12, 0.09, 0.07], 6);
  [[0.4, 1.75, 0.1, 0.62], [-0.38, 1.8, 0.2, 0.62], [0, 1.8, -0.4, 0.6], [0, 2.2, 0, 0.68]].forEach(([x, y, z, q], i) => clump(S, r, x, y, z, q, q * 0.85, q, { col: '#6d9049', n: far ? 0 : 65, seed: i, crown: [0, 1.8, 0, 1.05] }));
  S.brush('#e3c23c', { gloss: 0.4 }); for (let i = 0; i < 16; i++) { const a = r() * 6.28, y = r.range(1.45, 2.4), q = 0.78 - Math.abs(y - 1.9) * 0.3; S.at(Math.cos(a) * q, y, Math.sin(a) * q); far ? S.lathe([[0, -0.07], [0.06, 0], [0, 0.07]], 4) : S.blob(0.055, 0.07, 0.055, { detail: 0, kb: 0.8 }); } S.at();
}
function palm(S, far, v) {
  const r = rng(151 + v), H = 4.6 + v, F = []; for (let i = 0; i < 20; i++) F.push({ up: r.range(-0.25, 1.15), L: r.range(1.9, 2.4), a: i / 20 * 6.283 + r() * 0.25 }); // uzak sürümlerin yaprakları yakındakilerin seyreltilmişidir: geçişte taç yerinde durur
  if (far === 2) { // yaprak başına iki yüzlü, belinden kırık uçurtma
    const X = Math.sin(1) * 0.25; S.brush('#7d6a56', { gloss: 0.05 }).tube([[0, -0.2, 0], [X, H - 0.1, 0]], [0.27, 0.21], 3, false);
    for (let i = 0; i < 20; i += 2) { const { up, L, a } = F[i], f = (t, x) => [x, up * Math.sin(t * 1.7) - t * t * 1.45 - Math.abs(x) * 0.3, L * t * (1.13 - 0.12 * t)], o = f(0, 0), q = f(0.55, 0.58), p = f(0.55, -0.58), e = f(1, 0); S.at(X, H - 0.15, 0, a).brush(i % 4 ? '#7d9150' : '#6d8346', { gloss: 0.3, sway: 0.018 }).tri3(o, p, q, null, 1).tri3(p, e, q, null, 1).tri3(o, q, p, null, 0.72).tri3(p, q, e, null, 0.72); } S.at(); return;
  }
  if (far) { const P = [], R = []; for (let i = 0; i <= 6; i++) { const t = i / 6; P.push([Math.sin(t) * 0.25, t * H - 0.2, 0]); R.push(0.235 - t * 0.04); } S.brush('#7d6a56', { gloss: 0.05 }).tube(P, R, 5); } // yakındaki gövde dokuludur: palmTrunk
  const X = Math.sin(1) * 0.25, Y = H - 0.25, m = 20; S.at(X, Y, 0).brush('#7c6a45').blob(0.26, 0.34, 0.26, { detail: far ? 0 : 1, wob: 0.1 });
  for (let i = 0; i < m; i += far ? 2 : 1) { // yelpaze: orta damar + iki yana sarkan yaprakçıklar
    const { up, L, a } = F[i], f = t => [L * t * (1 - 0.12 * t), up * Math.sin(t * 1.7) - t * t * 1.45], q = far ? 5 : 11; S.at(X, Y + 0.1, 0, a);
    for (let k = 0; k < q; k++) { const t0 = 0.08 + 0.92 * k / q, t1 = Math.min(1, t0 + (far ? 0.2 : 0.075)), [za, ya] = f(t0), [zb, yb] = f(t1), len = 0.62 * Math.sin(Math.min(1, t0 * 0.85 + 0.22) * Math.PI) ** 0.7 + 0.1; S.brush(k % 2 ? '#7d9150' : '#6d8346', { gloss: 0.3, sway: 0.035 * t0 }); for (const e of [1, -1]) { const A = [0, ya, za], B = [0, yb, zb], T = [e * len, (ya + yb) / 2 - len * 0.42, zb + len * 0.55]; e > 0 ? S.tri3(A, B, T, null, 1).tri3(B, A, T, null, 0.72) : S.tri3(B, A, T, null, 1).tri3(A, B, T, null, 0.72); } }
    if (!far) { S.brush('#a39a55'); const [z1, y1] = f(0.5), [z2, y2] = f(0.98); S.tube([[0, 0, 0], [0, y1, z1], [0, y2, z2]], [0.03, 0.02, 0.006], 3, false); }
  } S.at();
  S.brush('#b0803e'); for (let i = 0; i < 4; i++) S.at(X + Math.cos(i * 1.6) * 0.28, Y - 0.2, Math.sin(i * 1.6) * 0.28).blob(0.11, 0.22, 0.11, { detail: 0 }); S.at();
}
const shrub = (col, bloom, p, h, tile, bloomTile, core = 0.6) => (S, far, v) => { const r = rng(171 + v * 3); [[0, 0.55, 0, 0.6], [0.4, 0.42, 0.2, 0.45], [-0.38, 0.45, -0.15, 0.48]].forEach(([x, y, z, q], i) => clump(S, r, x, y * h, z, q, q * h, q, { col, n: far ? 0 : 75, seed: i + v, bloom, bloomP: p, size: 0.85, tile, bloomTile, core: far ? 0.6 : core, crown: [0, 0.35 * h, 0, 0.95 * Math.max(1, h * 0.8)] })); };
/** Begonvil kümesi: yaklaşık 1.2 m çaplı; duvara ya da pergolaya asılır. Çiçek rengi örnek rengidir. Uzak hâli de dört topludur: alttaki atılırsa küme eğik bir çubuk olur, çit on beş metre öteden kollara ayrılır. */
export function bougain(S, far) { const r = rng(7); [[0, 0, 0, 0.5], [0.38, -0.12, 0.08, 0.36], [-0.36, 0.1, 0.05, 0.38], [0.05, -0.42, 0.12, 0.3]].forEach(([x, y, z, q], i) => { clump(S, r, x, y, z, q, q * 0.8, q * 0.7, { col: '#7a9856', n: far ? 0 : 60, size: 0.92, seed: i, bloom: '#ffffff', bloomP: 0.62, bloomTint: 1, sway: 0.02 }); }); }

/**
 * Sonbahar parkının ince ağaçları (Maçka). Gövde alçakta üç dört ana dala ayrılır, dallar göğe dik çıkar; taç seyrektir, arasından gök görünür (koyu çekirdek yok).
 * Yaprağın rengi örnekten gelir: aynı biçim altın, yeşilimsi sarı ya da kızıl kahve olur. dolu: tacın doluluğu; azı, yaprağının çoğunu dökmüş ağaçtır.
 */
const guz = (H, spread, dolu) => (S, far, v) => {
  const r = rng(311 + v * 13 + Math.round(H * 3)), y0 = H * (v ? 0.2 : 0.27), lx = v ? 0.25 : -0.18, m = far === 2 ? 3 : v ? 5 : 4, P = [], az = dolu < 0.5 && v; S.brush('#85786a', { gloss: 0.05 }).tube([[0, -0.35, 0], [lx * 0.3, 0.35, 0.04], [lx, y0 * 1.05, 0]], [0.29, 0.17, 0.13], far ? 4 : 7, false);
  for (let i = 0; i < m; i++) {
    const mid = i === m - 1, a = i / (m - 1) * 6.283 + r() * 0.6, out = mid ? 0.5 : spread * r.range(0.6, 1), up = (H - y0 - 0.9) * (mid ? 1 : r.range(0.66, 0.92)), c = Math.cos(a), s = Math.sin(a), q = t => [lx + c * out * t ** 1.35 + Math.sin(t * 7 + i) * 0.09, y0 + up * t, s * out * t ** 1.35 + Math.cos(t * 6 + i) * 0.09]; S.brush(i % 2 ? '#7d7063' : '#70655a').tube(far ? [q(0), q(0.95)] : [q(0), q(0.35), q(0.7), q(1)], far ? [0.1, 0.02] : [0.11, 0.075, 0.042, 0.008], far ? 3 : 4, false);
    if (far) for (const t of far === 2 ? [0.72] : [0.42, 0.68, 0.94]) P.push(q(t));
    else { P.push(q(0.98)); for (let k = 0; k < 9; k++) { const p = q(0.3 + k * 0.076), b = a + (k % 2 ? 1 : -1) * r.range(0.5, 1.7), l = r.range(0.9, 1.8) * (1.15 - k * 0.05), e = [p[0] + Math.cos(b) * l * 0.75, p[1] + l * 0.95, p[2] + Math.sin(b) * l * 0.75]; S.tube([p, e], [0.022, 0.004], 3, false); P.push(e); if (k % 2) P.push([(p[0] + e[0]) / 2, (p[1] + e[1]) / 2, (p[2] + e[2]) / 2]); } }
  }
  const D = (az ? 0.12 : dolu) * (dolu < 0.5 ? 1.7 : 1), w = dolu < 0.5 ? 0.68 : 1; spray(S, r, P, [0, y0 + (H - y0) * 0.55, 0, H * 0.5], far === 2 ? { n: 13 * D, size: 0.54 * w, yay: 1.6, lit: 1.6 } : far ? { n: 25 * D, size: 0.23 * w, yay: 0.95, lit: 1.6 } : { n: 12 * D, size: 0.2 * w, yay: 0.55, lit: 1.55 });
};
/** Seyrek yaprak: her dal ucuna n küçük kart serpilir (kesir, olasılıktır). Kart küçük kaldığı için aradan dal ve gök görünür; taç yekpare bir top olmaz. C: tacın ortası ve yarıçapı. */
function spray(S, r, P, C, { n, size, yay, col = ['#ffffff'], tint = 1, lit = 1.25 }) {
  S.use('leaf'); P.forEach(([x, y, z], i) => { for (let k = Math.floor(n + r()); k > 0; k--) { const a = r() * 6.283, d = yay * Math.sqrt(r()), dx = Math.cos(a) * d, dy = r.range(-0.55, 0.6) * yay, dz = Math.sin(a) * d; S.at(x, y, z).brush(col[(i + k) % col.length], { sway: 0.03, tint }); card(S, dx, dy, dz, dx + r.range(-0.8, 0.8), dy + r.range(-0.4, 0.9), dz + r.range(-0.8, 0.8), size * r.range(0.75, 1.3), r() * 6.283, [yay, yay, yay], r.range(1.05, 1.7) * lit, k % 3 ? TILE.narrow : TILE.broad, [x - C[0], y - C[1], z - C[2], C[3]]); } }); S.use('fx').at();
}
/** Meydanın ulu ağacı: kalın kütükten altı yedi gövde dimdik çıkar, yapraklar yukarıda. Tektir, ilk basamağın solunda durur. */
function ulu(S, far, v) {
  const r = rng(401 + v), n = far === 2 ? 4 : 7, P = []; S.brush('#8b7f70', { gloss: 0.05 }).tube([[0, -0.4, 0], [0, 0.2, 0], [0.04, 0.9, 0], [0, 2, 0.02]], [1.1, 0.78, 0.66, 0.42], far ? 6 : 12, false);
  for (let i = 0; i < n; i++) { const a = i * 0.898 + r() * 0.3, c = Math.cos(a), s = Math.sin(a), o = i ? r.range(1.5, 3.1) : 0.4, h = r.range(8.2, 11), q = t => [c * (0.42 + o * t ** 1.7) + Math.sin(t * 5 + i) * 0.14, 1.5 + h * t, s * (0.42 + o * t ** 1.7) + Math.cos(t * 5 + i * 2) * 0.14]; S.brush(i % 2 ? '#7f7364' : '#94887a').tube(far ? [q(0), q(0.5), q(1)] : [q(0), q(0.18), q(0.42), q(0.7), q(1)], far ? [0.25, 0.15, 0.04] : [0.28, 0.22, 0.16, 0.09, 0.02], far ? 4 : 7, false); if (far) for (const t of [0.6, 0.8, 1]) P.push(q(t)); else for (let k = 0; k < 11; k++) { const p = q(0.4 + k * 0.057), b = a + r.range(-1.8, 1.8), l = r.range(1.2, 2.6), e = [p[0] + Math.cos(b) * l, p[1] + l * r.range(0.15, 0.7), p[2] + Math.sin(b) * l]; S.tube([p, e], [0.045, 0.006], 3, false); P.push(e, [(p[0] + e[0]) / 2, (p[1] + e[1]) / 2 + 0.1, (p[2] + e[2]) / 2]); } }
  spray(S, r, P, [0, 8, 0, 5.6], { ...(far ? { n: 11, size: 0.5, yay: 1.35 } : { n: 9, size: 0.23, yay: 0.75 }), col: ['#a9b04e', '#8f9f4a', '#bfb552', '#7d9145'], tint: 0 });
}
/** Budana budana kubbe olmuş ağaç: dipten yelpaze gibi açılan ince gövdeler, üstünde yuvarlak, içinden dalları seçilen taç. */
function kubbe(S, far, v) {
  const r = rng(431 + v), n = far ? 4 : 8, P = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * 0.3, o = r.range(1.3, 2.4), q = t => [Math.cos(a) * (0.12 + o * t ** 1.3), 6 * t, Math.sin(a) * (0.12 + o * t ** 1.3)]; S.brush('#7a6d5e', { gloss: 0.05 }).tube([[q(0)[0], -0.3, q(0)[2]], q(0.35), q(0.7), q(1)], [0.16, 0.11, 0.07, 0.03], far ? 3 : 5, false); if (!far) for (let k = 0; k < 4; k++) { const p = q(0.6 + k * 0.12), b = a + r.range(-1.1, 1.1), l = r.range(1.2, 2); S.tube([p, [p[0] + Math.cos(b) * l * 0.8, p[1] + l * 0.8, p[2] + Math.sin(b) * l * 0.8]], [0.03, 0.006], 3, false); } }
  const N = far === 2 ? 14 : far ? 34 : 110; for (let i = 0; i < N; i++) { const u = 1 - 1.35 * (i + 0.5) / N, t = i * 2.39996, w = Math.sqrt(1 - u * u), k = i % 4 ? 1 : 0.62; P.push([Math.cos(t) * w * 3.5 * k, 5.4 + u * 3.3 * k, Math.sin(t) * w * 3.5 * k]); }
  spray(S, r, P, [0, 5.6, 0, 3.9], { ...(far === 2 ? { n: 3.5, size: 0.75, yay: 0.9 } : far ? { n: 3.5, size: 0.5, yay: 0.7 } : { n: 5, size: 0.27, yay: 0.55 }), col: ['#8c9a50', '#7c8d47', '#9ba457'], tint: 0, lit: 1.1 });
}
/** Yuvarlak budanmış mazı: kısa gövde üstünde alev gibi uçlu, canlı yeşil damla. */
function mazi(S, far, v) {
  const r = rng(451 + v), H = v ? 5.6 : 4.9; S.brush('#5f5042', { gloss: 0.05 }).tube([[0, -0.3, 0], [0, 1.2, 0]], [0.14, 0.1], 5, false);
  for (const [t, q] of far === 2 ? [[0.24, 1.42], [0.62, 1.02]] : [[0.1, 1.2], [0.33, 1.42], [0.57, 1.12], [0.79, 0.66]]) clump(S, r, r.range(-0.08, 0.08), 0.75 + H * t, r.range(-0.08, 0.08), q, H * (far === 2 ? 0.34 : 0.2), q, { col: t > 0.5 ? '#7da048' : '#6c913f', n: far ? 0 : 100, size: 0.62, core: 0.78, seed: v + Math.round(t * 9), sway: 0.02, tile: TILE.fine, crown: [0, 0.75 + H * 0.4, 0, H * 0.55] });
}
/** Manolya: dipten tepeye sık, koyu, parlak yapraklı büyük yeşil. */
function manolya(S, far, v) {
  const r = rng(471 + v); S.brush('#57493c', { gloss: 0.05 }).tube([[0, -0.3, 0], [0.05, 2, 0], [0, 4.6, 0]], [0.2, 0.14, 0.06], 5, false);
  const C = far === 2 ? [[0, 5, 0, 1.35], [0.1, 3.3, 0, 2.1], [0, 1.8, 0, 2.3]] : [[0, 5.4, 0, 1.05], [0.1, 4.2, 0, 1.5], [0, 2.4, 0, 1.6]]; if (far !== 2) for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + v; C.push([Math.cos(a) * 1.35, 1.7 + (i % 2) * 1.2, Math.sin(a) * 1.35, 1.3]); } C.forEach(([x, y, z, q], i) => clump(S, r, x, y, z, q, q * 0.95, q, { col: ['#567a45', '#4b6d3d', '#628748'][i % 3], n: far ? 0 : 95, size: 0.7, core: 0.6, seed: i, crown: [0, 3, 0, 3.1] }));
}
/** Budanmış çit: iki metrelik sık, köşeli yeşil öbek. */
const hedge = (S, far, v) => { const r = rng(231 + v); for (let i = 0, n = far === 2 ? 1 : 3; i < n; i++) clump(S, r, n > 1 ? (i - 1) * 0.62 : 0, 0.5, 0, n > 1 ? 0.52 : 1.12, 0.56, 0.6, { col: ['#5f7f45', '#698a4a', '#587640'][(i + v) % 3], n: far ? 0 : 60, size: 0.62, seed: i + v, core: far ? 0.96 : 0.72 }); };
/** kind -> { build(S, far, varyasyon), r gövde yarıçapı, h gövde boyu } */
export const TREES = {
  olive: { build: olive, r: 0.24, h: 1.5 }, pine: { build: pine, r: 0.26, h: 4 }, cypress: { build: cypress, r: 0.45, h: 6 }, plane: { build: plane, r: 0.46, h: 3 }, fig: { build: fig, r: 0.22, h: 1.4 },
  guz: { build: guz(11, 3.1, 1), r: 0.2, h: 3 }, dokuk: { build: guz(12, 2.6, 0.3), r: 0.2, h: 3 }, ulu: { build: ulu, r: 0.85, h: 5 }, kubbe: { build: kubbe, r: 0.3, h: 3 }, mazi: { build: mazi, r: 0.2, h: 1.6 }, manolya: { build: manolya, r: 0.3, h: 2 }, cit: { build: hedge, r: 0, h: 0 }, taflan: { build: shrub('#5b7f4b', null, 0, 1.25, undefined, undefined, 0.45), r: 0, h: 0 }, katir: { build: shrub('#8a9a4a', '#f0c02c', 0.75, 1.5, TILE.fine, TILE.fine), r: 0, h: 0 },
  lemon: { build: lemon, r: 0.12, h: 1.4 }, palm: { build: palm, r: 0.25, h: 4.4 }, bush: { build: shrub('#8fab68', null, 0, 1), r: 0, h: 0 }, oleander: { build: shrub('#7a955c', '#ff7f94', 0.3, 1.7, TILE.narrow), r: 0, h: 0 }, lavender: { build: shrub('#94a688', '#a294d4', 0.6, 0.75, TILE.fine, TILE.fine), r: 0, h: 0 },
};
/** Türkçe adlar da kabul edilir. */
export const TREE_ALIAS = { zeytin: 'olive', cam: 'pine', çam: 'pine', kizilcam: 'pine', servi: 'cypress', selvi: 'cypress', cinar: 'plane', çınar: 'plane', incir: 'fig', limon: 'lemon', palmiye: 'palm', cali: 'bush', çalı: 'bush', zakkum: 'oleander', lavanta: 'lavender', begonvil: 'bougainvillea' };
