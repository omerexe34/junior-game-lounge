/**
 * Küçük cihazların üçgen kurucusu (aksiyon.js, aksiyon-cihaz.js). Ölçüler milimetredir. Her parça, z ekseninde dizilen yuvarlak köşeli kesitlerden örülür (`kat`): gövde, mercek çerçevesi, düğme, vida, mil hepsi budur.
 * Üçgenin yönü köşe normalinden bulunur, elle sıra tutulmaz. `ic(dönüşüm, iş)`: iş boyunca parçalar o yere taşınır ve döner.
 */
import { B } from '../rider-rig.js';

const mm = 0.001, BIR = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const carp = (a, b) => { const r = new Array(12); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; for (let i = 0; i < 3; i++) r[9 + i] = a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i]; return r; };
/** Dönüşümler: 3x3 satır satır, sonra yer. */
export const yer = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
export const egX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0]; }; // + burnu aşağı
export const donZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0]; };
/** Yüzler: parçanın önü (z) bu yöne bakar, üstü (y) yukarıda ya da arkada kalır. */
export const SAG = [0, 0, 1, 0, 1, 0, -1, 0, 0, 0, 0, 0], SOL = [0, 0, -1, 0, 1, 0, 1, 0, 0, 0, 0, 0], UST = [1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0], ALT = [1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 0, 0], ARKA = [-1, 0, 0, 0, 1, 0, 0, 0, -1, 0, 0, 0];
export const ard = (...l) => l.reduce(carp);

export class Kur {
  constructor() { this.v = []; this.i = []; this.T = BIR; }
  ic(T, f) { const t = this.T; this.T = carp(t, T); f(this); this.T = t; return this; }
  p([x, y, z], [a, b, c], m, uv = null, ao = 255) {
    const T = this.T, l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
    return this.v.push([[(T[0] * x + T[1] * y + T[2] * z + T[9]) * mm, (T[3] * x + T[4] * y + T[5] * z + T[10]) * mm, (T[6] * x + T[7] * y + T[8] * z + T[11]) * mm], [T[0] * a + T[1] * b + T[2] * c, T[3] * a + T[4] * b + T[5] * c, T[6] * a + T[7] * b + T[8] * c], m, ao, uv ? uv[0] : 0, uv ? uv[1] : 0]) - 1;
  }
  /** Üçgen; alansızı atılır, tersi çevrilir. */
  u(a, b, c) {
    const [A, n] = this.v[a], [P, q] = this.v[b], [Q, r] = this.v[c], x = P[0] - A[0], y = P[1] - A[1], z = P[2] - A[2], X = Q[0] - A[0], Y = Q[1] - A[1], Z = Q[2] - A[2], i = y * Z - z * Y, j = z * X - x * Z, k = x * Y - y * X; if (i * i + j * j + k * k < 1e-18) return this;
    if (i * (n[0] + q[0] + r[0]) + j * (n[1] + q[1] + r[1]) + k * (n[2] + q[2] + r[2]) >= 0) this.i.push(a, b, c); else this.i.push(a, c, b); return this;
  }
  d(a, b, c, e) { return this.u(a, b, c).u(a, c, e); }
  /**
   * Kesitler: [yarı en, yarı boy, köşe yarıçapı, z, sonraki aralığın malzemesi?, gölge?]. Sıra dış yüzün yoludur: arkadan öne, önden içeri, içeride dibe.
   * k: köşe başına bölme. kapak: son kesit bu malzemeyle kapanır; dip: ilk kesit de kapanır. uv(x, y): resimdeki yer (yalnız resimli malzemede okunur). x, y: orta. sert: bu açıdan (kosinüs) dik kırılmalar keskin kalır.
   */
  kat(m, S, { k = 3, x = 0, y = 0, kapak = 0, dip = 0, uv = null, sert = 0.55, ao = 255, kapakAo = 0 } = {}) {
    const n = 4 * (k + 1), yon = Array.from({ length: n }, (_, i) => { const c = Math.floor(i / (k + 1)), a = (c + (k ? (i % (k + 1)) / k : 0.5)) * Math.PI / 2; return [Math.cos(a), Math.sin(a), c === 0 || c === 3 ? 1 : -1, c < 2 ? 1 : -1]; });
    const at = ([w, h, r], [c, s, X, Y]) => [X * (w - r) + c * r, Y * (h - r) + s * r], N = S.length, egim = []; // aralıkların [dışa, öne] normali ve boyu
    for (let j = 1; j < N; j++) { const a = S[j - 1], b = S[j], dh = (b[0] + b[1] - a[0] - a[1]) / 2, dz = b[3] - a[3], l = Math.hypot(dh, dz) || 1; egim.push([dz / l, -dh / l, l]); }
    const ilk = dip ? [0, -1, 6] : null, son = kapak ? [0, 1, 6] : null, mat = j => S[j][4] ?? m, orta = (a, b) => (!b || a[0] * b[0] + a[1] * b[1] < sert ? a : [a[0] * a[2] + b[0] * b[2], a[1] * a[2] + b[1] * b[2]]);
    const halka = (j, q, M) => yon.map(o => { const [X, Y] = at(S[j], o); return this.p([x + X, y + Y, S[j][3]], [o[0] * q[0], o[1] * q[0], q[1]], M, uv && uv(X, Y), S[j][5] ?? ao); });
    for (let j = 0; j < N - 1; j++) { const e = egim[j], A = halka(j, orta(e, j ? egim[j - 1] : ilk), mat(j)), C = halka(j + 1, orta(e, j < N - 2 ? egim[j + 1] : son), mat(j)); for (let i = 0; i < n; i++) { const q = (i + 1) % n; this.d(A[i], A[q], C[q], C[i]); } }
    for (const [j, M, nz] of [[N - 1, kapak, 1], [0, dip, -1]]) if (M) { const o = this.p([x, y, S[j][3]], [0, 0, nz], M - 1, uv && uv(0, 0), kapakAo || (S[j][5] ?? ao)), H = halka(j, [0, nz], M - 1).map(v => { if (kapakAo) this.v[v][3] = kapakAo; return v; }); for (let i = 0; i < n; i++) this.u(o, H[i], H[(i + 1) % n]); }
    return this;
  }
  /** Köşeleri ve kenarları yumuşatılmış kutu: orta (x, y, z), en, boy, derinlik; r köşe, b pah, e pahtaki parça. on: ön yüzün malzemesi. arka false: arkası açık (gömülü parça). */
  kutu(m, x, y, z, w, h, d, { r = 1, b = 0.5, k = 2, e = 1, on = m, uv = null, arka = true, ao = 255, onAo = 0 } = {}) {
    const S = [], W = w / 2, H = h / 2, R = Math.max(r, b + 0.01), pah = (j, z0, s) => { const a = j / e * Math.PI / 2, q = b * (1 - Math.cos(a)); return [W - q, H - q, R - q, z0 + s * b * Math.sin(a)]; };
    if (b && arka) for (let j = e; j > 0; j--) S.push(pah(j, z - d / 2 + b, -1)); S.push([W, H, R, z - d / 2 + (b && arka ? b : 0)]); if (b) for (let j = 0; j <= e; j++) S.push(pah(j, z + d / 2 - b, 1)); else S.push([W, H, R, z + d / 2]);
    return this.kat(m, S, { x, y, k, kapak: on + 1, dip: arka ? m + 1 : 0, uv, ao, kapakAo: onAo });
  }
  /** Yuvarlak pul: düğme, vida başı, delik. */
  pul(m, x, y, z, r, d, { b = 0.3, k = 3, on = m, ao = 255, uv = null } = {}) { return this.kat(m, b ? [[r, r, r, z], [r, r, r, z + d - b], [r - b, r - b, r - b, z + d]] : [[r, r, r, z], [r, r, r, z + d]], { x, y, k, kapak: on + 1, ao, uv }); }
  /** x eksenine yatık mil; [yarıçap, x] çiftleri soldan sağa. */
  mil(m, y, z, S, k = 3, ao = 255) { return this.ic(ard(yer(0, y, z), SAG), () => this.kat(m, S.map(([r, x]) => [r, r, r, x]), { k, kapak: m + 1, dip: m + 1, ao })); }
  /** Yandan görünüşü verilen parça, x0..x1 arası: orta çizginin noktaları [y, z, kalınlık]; kolun kıvrımı. */
  serit(m, P, x0, x1, ao = 255) {
    const n = P.length, yan = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), nk = (i, s) => [P[i][0] + s * yan[i][0] * P[i][2] / 2, P[i][1] + s * yan[i][1] * P[i][2] / 2];
    for (const s of [1, -1]) for (let i = 1; i < n; i++) { const q = [[i - 1, x0], [i - 1, x1], [i, x1], [i, x0]].map(([j, x]) => this.p([x, ...nk(j, s)], [0, s * yan[j][0], s * yan[j][1]], m, null, ao)); this.d(...q); }
    for (const [x, d] of [[x0, -1], [x1, 1]]) for (let i = 1; i < n; i++) this.d(...[[i - 1, 1], [i, 1], [i, -1], [i - 1, -1]].map(([j, s]) => this.p([x, ...nk(j, s)], [d, 0, 0], m, null, ao)));
    for (const [i, s] of [[0, -1], [n - 1, 1]]) { const d = [s * yan[i][1], -s * yan[i][0]]; this.d(...[[x0, 1], [x1, 1], [x1, -1], [x0, -1]].map(([x, q]) => this.p([x, ...nk(i, q)], [0, ...d], m, null, ao))); } return this;
  }
  /** Paralel nervürler: alan [x0, y0, x1, y1], dik: çubuklar yukarı gider. engel: kesildikleri kareler. Kesiti yamuktur, uçları eğimlidir. */
  nervur(m, [x0, y0, x1, y1], z, { dik = true, adim = 1.6, en = 0.9, boy = 0.6, engel = [] } = {}) {
    const [a0, a1, b0, b1] = dik ? [x0, x1, y0, y1] : [y0, y1, x0, x1], n = Math.max(1, Math.round((a1 - a0) / adim)), P = (a, b, c) => (dik ? [a, b, c] : [b, a, c]), N = (a, b, c) => P(a, b, c);
    for (let i = 0; i < n; i++) {
      const c = a0 + (i + 0.5) * (a1 - a0) / n; let ara = [[b0, b1]]; for (const [u0, v0, u1, v1] of engel) { const [l, h, s, t] = dik ? [u0, u1, v0, v1] : [v0, v1, u0, u1]; if (c + en / 2 <= l || c - en / 2 >= h) continue; ara = ara.flatMap(([p, q]) => [[p, Math.min(q, s)], [Math.max(p, t), q]]).filter(([p, q]) => q - p > 1.6); }
      for (const [p, q] of ara) { const w = en / 2, t = w * 0.62, f = (l, nn) => this.d(...l.map(v => this.p(v, nn, m))); f([P(c - t, p + boy, z + boy), P(c + t, p + boy, z + boy), P(c + t, q - boy, z + boy), P(c - t, q - boy, z + boy)], [0, 0, 1]); for (const s of [-1, 1]) f([P(c + s * w, p, z), P(c + s * t, p + boy, z + boy), P(c + s * t, q - boy, z + boy), P(c + s * w, q, z)], N(s * boy, 0, w - t)); f([P(c - w, p, z), P(c + w, p, z), P(c + t, p + boy, z + boy), P(c - t, p + boy, z + boy)], N(0, -1, 1)); f([P(c - w, q, z), P(c + w, q, z), P(c + t, q - boy, z + boy), P(c - t, q - boy, z + boy)], N(0, 1, 1)); }
    } return this;
  }
  /** pack.js'in derili parçasıyla aynı biçim: hepsi başa bağlı. */
  bitir() {
    const lo = [9, 9, 9]; let s = 0; for (const [p] of this.v) for (let c = 0; c < 3; c++) lo[c] = Math.min(lo[c], p[c]); for (const [p] of this.v) for (let c = 0; c < 3; c++) s = Math.max(s, (p[c] - lo[c]) / 65535);
    const nv = this.v.length, raw = new Uint8Array(nv * 24), u16 = new Uint16Array(raw.buffer), i16 = new Int16Array(raw.buffer);
    this.v.forEach(([p, [x, y, z], m, ao, u, w], k) => {
      const h = k * 12, c = k * 24, l = Math.abs(x) + Math.abs(y) + Math.abs(z); for (let j = 0; j < 3; j++) u16[h + j] = (p[j] - lo[j]) / s; raw[c + 6] = m; raw[c + 7] = ao;
      const a = x / l, b = y / l; i16[h + 4] = 32767 * (z >= 0 ? a : (1 - Math.abs(b)) * (a < 0 ? -1 : 1)); i16[h + 5] = 32767 * (z >= 0 ? b : (1 - Math.abs(a)) * (b < 0 ? -1 : 1)); u16[h + 6] = Math.max(0, Math.min(1, u)) * 65535; u16[h + 7] = Math.max(0, Math.min(1, w)) * 65535; raw[c + 16] = B.head; raw[c + 20] = 255;
    });
    return { raw, u16, i16, idx: Uint32Array.from(this.i), nv, o: lo, s };
  }
}
