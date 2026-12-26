/**
 * Aksiyon kamerası: tam kaskın çenesinde duran küçük kamera. Paket dosyası yoktur, üçgenleri burada kurulur: yapışkanı takılı kaskın kendi kabuğuna oturur (tutamak), hangi kask olursa olsun arada boşluk kalmaz.
 * Kamera gerçek ölçüsündedir ve biraz yukarı bakar: sürerken baş öne eğilir. Açık kaskta ve şapkada çizilmez, sahibinde kalır (catalog.js kamerali).
 */
import { B } from '../rider-rig.js';
import { pack } from '../packs.js';
import { word } from './boya.js';
import { kaskb } from './kaskb.js';

const MATS = ['govde', 'on', 'halka', 'cam', 'lamba', 'plastik', 'yapiskan', 'vida', 'ekran'], M = Object.fromEntries(MATS.map((n, i) => [n, i]));
/** Kalıplar (m): b gövdenin eni, boyu, derinliği; r köşesi; lens [sağa, yukarı, yarı en, köşe yarıçapı, çıkıntı]; ekran öndeki [sağa, yukarı, en, boy] ya da null. */
const KALIP = {
  hero: { b: [0.0718, 0.0508, 0.0300], r: 0.0075, lens: [0.0195, 0.0075, 0.0140, 0.0045, 0.0065], ekran: [-0.0165, 0.0035, 0.0270, 0.0270], ad: [-0.0165, -0.0180, 0.030, 0.0055] },
  osmo: { b: [0.0705, 0.0442, 0.0300], r: 0.0090, lens: [0.0190, 0.0030, 0.0145, 0.0060, 0.0060], ekran: [-0.0155, 0.0020, 0.0310, 0.0270], ad: [-0.0155, -0.0165, 0.026, 0.0045] },
  ace: { b: [0.0719, 0.0522, 0.0320], r: 0.0065, lens: [0.0180, 0.0070, 0.0150, 0.0149, 0.0070], ekran: [-0.0190, 0.0110, 0.0190, 0.0140], ad: [-0.0120, -0.0165, 0.036, 0.0060] },
  mini: { b: [0.0544, 0.0256, 0.0215], r: 0.0127, lens: [0.0140, 0, 0.0102, 0.0101, 0.0030], ekran: null, ad: [-0.0110, 0, 0.022, 0.0050] },
};
const PAY = 0.003, TILT = 0.2, YARI = 0.019; // yapışkanın kabuktan payı, kameranın yukarı bakışı (rad), yapışkanın yarı eni

/** Üçgen toplayıcı: köşeler bağlama uzayında, hepsi başa bağlı. Üçgenler dıştan saat yönünün tersinedir. */
class Kur {
  constructor() { this.v = []; this.i = []; this.f = p => p; this.d = n => n; }
  /** Bundan sonrakiler x ekseninde a kadar yukarı bakar ve [y, z] noktasına taşınır. */
  at(a, y, z) { const c = Math.cos(a), s = Math.sin(a); this.f = p => [p[0], y + p[1] * c + p[2] * s, z - p[1] * s + p[2] * c]; this.d = n => [n[0], n[1] * c + n[2] * s, -n[1] * s + n[2] * c]; return this; }
  p(p, n, m, u = 0, w = 0, ao = 255) { return this.v.push([this.f(p), this.d(n), m, ao, u, w]) - 1; }
  /** Yuvarlak köşeli levha: orta (x, y, z), en, boy, kalınlık, köşe r, pah b; k köşedeki, e pahtaki parça. on: önü bu malzemededir ve resmi [u0, w0, u1, w1] karesinden okur. arka: arkası da kapanır. */
  levha(m, x, y, z, w, h, d, { r = 0, b = 0, k = 1, e = 1, on = m, uv = null, arka = true, ao = 255 } = {}) {
    const kose = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= k; i++) { const a = (a0 + (k ? i / k : 0.5)) * Math.PI / 2; kose.push([sx * (w / 2 - r), sy * (h / 2 - r), Math.cos(a), Math.sin(a)]); }
    const n = kose.length, sira = [], halka = (z1, ic, nz) => { const q = Math.sqrt(1 - nz * nz); sira.push(kose.map(([cx, cy, c, s]) => this.p([x + cx + c * (r - ic), y + cy + s * (r - ic), z + z1], [c * q, s * q, nz], m, 0, 0, ao))); };
    if (b) { if (arka) halka(-d / 2, b, -0.9); halka(-d / 2 + (arka ? b : 0), 0, 0); for (let j = 0; j <= e; j++) { const a = j / e * Math.PI / 2; halka(d / 2 - b + b * Math.sin(a), b * (1 - Math.cos(a)), Math.sin(a) * 0.94); } } else { halka(-d / 2, 0, 0); halka(d / 2, 0, 0); }
    for (let j = 1; j < sira.length; j++) for (let i = 0; i < n; i++) { const q = (i + 1) % n, [s, t] = [sira[j - 1], sira[j]]; this.i.push(s[i], s[q], t[q], s[i], t[q], t[i]); }
    const kapak = (z1, nz, mat) => { const ids = kose.map(([cx, cy, c, s]) => { const X = cx + c * (r - b), Y = cy + s * (r - b); return this.p([x + X, y + Y, z + z1], [0, 0, nz], mat, uv ? uv[0] + (X / (w - 2 * b) + 0.5) * (uv[2] - uv[0]) : 0, uv ? uv[1] + (Y / (h - 2 * b) + 0.5) * (uv[3] - uv[1]) : 0, ao); }); for (let i = 1; i < n - 1; i++) nz > 0 ? this.i.push(ids[0], ids[i], ids[i + 1]) : this.i.push(ids[0], ids[i + 1], ids[i]); };
    kapak(d / 2, 1, on); if (arka) kapak(-d / 2, -1, m); return this;
  }
  /** x eksenine yatık silindir. */
  mil(m, x, y, z, w, r, n) { const s = [-1, 1].map(q => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, c = Math.cos(a), t = Math.sin(a); return this.p([x + q * w / 2, y + c * r, z + t * r], [q * 0.35, c * 0.94, t * 0.94], m); })); for (let i = 0; i < n; i++) { const q = (i + 1) % n; this.i.push(s[0][i], s[1][i], s[1][q], s[0][i], s[1][q], s[0][q]); } for (const [k, l] of s.entries()) for (let i = 1; i < n - 1; i++) k ? this.i.push(l[0], l[i], l[i + 1]) : this.i.push(l[0], l[i + 1], l[i]); return this; }
  /** pack.js'in derili parçasıyla aynı biçim. */
  bitir() {
    const lo = [9, 9, 9]; let s = 0; for (const [p] of this.v) for (let c = 0; c < 3; c++) lo[c] = Math.min(lo[c], p[c]); for (const [p] of this.v) for (let c = 0; c < 3; c++) s = Math.max(s, (p[c] - lo[c]) / 65535);
    const nv = this.v.length, raw = new Uint8Array(nv * 24), u16 = new Uint16Array(raw.buffer), i16 = new Int16Array(raw.buffer);
    this.v.forEach(([p, [x, y, z], m, ao, u, w], k) => {
      const h = k * 12, c = k * 24, l = Math.abs(x) + Math.abs(y) + Math.abs(z); for (let j = 0; j < 3; j++) u16[h + j] = (p[j] - lo[j]) / s; raw[c + 6] = m; raw[c + 7] = ao;
      const a = x / l, b = y / l; i16[h + 4] = 32767 * (z >= 0 ? a : (1 - Math.abs(b)) * (a < 0 ? -1 : 1)); i16[h + 5] = 32767 * (z >= 0 ? b : (1 - Math.abs(a)) * (b < 0 ? -1 : 1)); u16[h + 6] = u * 65535; u16[h + 7] = w * 65535; raw[c + 16] = B.head; raw[c + 20] = 255;
    });
    return { raw, u16, i16, idx: Uint32Array.from(this.i), nv, o: lo, s };
  }
}

/** Kabuğun çenedeki yüzü: z(x, y) = en öndeki nokta, delikte -1. Yalnız çenenin üçgenleri alınır. */
function yuz({ idx, u16, o, s }) {
  const T = []; for (let i = 0; i < idx.length; i += 3) { const t = [0, 1, 2].map(j => { const h = idx[i + j] * 12; return [o[0] + u16[h] * s, o[1] + u16[h + 1] * s, o[2] + u16[h + 2] * s]; }); if (t.some(p => p[2] > 0.17) && t.some(p => p[1] < 1.6) && Math.min(...t.map(p => Math.abs(p[0]))) < 0.03) T.push(t); }
  return (x, y) => { let z = -1; for (const [a, b, c] of T) { const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; if (u > -1e-6 && w > -1e-6 && u + w < 1 + 1e-6) z = Math.max(z, a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2])); } return z > 0.18 ? z : -1; };
}
/** Yapışkanın yeri: { y0, y1, xs, ys, Z }. Çenenin ortasında durur; altında havalandırma ağzı varsa iki yandaki dolu kabuğa kadar uzar. Yüzü, oluklara girmeden üstlerinden geçer (dışbükey örtü). */
export function tutamak(g, nx = 5, ny = 7) {
  const f = yuz(g), dolu = y => f(0.0004, y) > 0 && f(-YARI + 0.004, y) > 0 && f(YARI - 0.004, y) > 0; let y0 = 1.523, y1 = 1.567; while (y0 > 1.506 && !dolu(y0)) y0 -= 0.003; while (y1 < 1.585 && !dolu(y1)) y1 += 0.003; if (y1 > 1.567) y1 = Math.min(1.588, y1 + 0.006);
  const xs = Array.from({ length: nx }, (_, i) => (i / (nx - 1) * 2 - 1) * YARI), N = 15, Y = Array.from({ length: N }, (_, j) => y0 + (y1 - y0) * j / (N - 1)), ys = Array.from({ length: ny }, (_, j) => y0 + (y1 - y0) * j / (ny - 1));
  const Z = xs.map(x => { const P = Y.map(y => [y, f(x + 0.0003, y)]).filter(p => p[1] > 0), H = []; for (const p of P) { while (H.length > 1) { const [a, b] = H.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0) H.pop(); else break; } H.push(p); } return ys.map(y => { if (!H.length) return 0.225; let k = 1; while (k < H.length - 1 && H[k][0] < y) k++; const a = H[k - 1] || H[0], b = H[Math.min(k, H.length - 1)]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0] || 1))); }); });
  return { xs, ys, Z, y0, y1 };
}

/** ad: 'kalıp|kask paketi|kask kalıbı'. */
function kur(ad, level) {
  const [model, paket, kask] = ad.split('|'), P = pack(paket), K = KALIP[model], yakin = level < 2, g = P.get(kask, Math.max(level, P.meta.ilk || 0)), T = tutamak(g, yakin ? 7 : 3, yakin ? 9 : 4), k = new Kur(), nx = T.xs.length, ny = T.ys.length;
  // yapışkan: kabuğa oturan yüz ve içeri dönen kenarı
  const ust = T.xs.map((x, i) => T.ys.map((y, j) => { const e = i % (nx - 1) === 0 || j % (ny - 1) === 0, dx = (T.Z[Math.min(nx - 1, i + 1)][j] - T.Z[Math.max(0, i - 1)][j]) / (T.xs[Math.min(nx - 1, i + 1)] - T.xs[Math.max(0, i - 1)]), dy = (T.Z[i][Math.min(ny - 1, j + 1)] - T.Z[i][Math.max(0, j - 1)]) / (T.ys[Math.min(ny - 1, j + 1)] - T.ys[Math.max(0, j - 1)]), l = Math.hypot(dx, dy, 1); return k.p([x, y, T.Z[i][j] + (e ? PAY * 0.55 : PAY)], [-dx / l, -dy / l, 1 / l], M.yapiskan); }));
  for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) k.i.push(ust[i - 1][j - 1], ust[i][j - 1], ust[i][j], ust[i - 1][j - 1], ust[i][j], ust[i - 1][j]);
  if (level < 3) { const tur = []; for (let i = 0; i < nx; i++) tur.push([i, 0, 0, -1]); for (let j = 0; j < ny; j++) tur.push([nx - 1, j, 1, 0]); for (let i = nx - 1; i >= 0; i--) tur.push([i, ny - 1, 0, 1]); for (let j = ny - 1; j >= 0; j--) tur.push([0, j, -1, 0]); const L = tur.map(([i, j, a, b]) => [0, 1].map(d => k.p([T.xs[i], T.ys[j], T.Z[i][j] + (d ? -0.013 : PAY * 0.55)], [a, b, 0.2], M.yapiskan, 0, 0, d ? 110 : 220))); for (let q = 0; q < L.length; q++) { const [a, b] = [L[q], L[(q + 1) % L.length]]; k.i.push(a[0], a[1], b[1], a[0], b[1], b[0]); } }
  const yo = (T.y0 + T.y1) / 2, zo = Math.max(...T.Z[(nx - 1) / 2 | 0]) + PAY, [w, h, d] = K.b;
  if (level > 2) { k.at(TILT, yo - h * 0.4, zo + 0.02); k.levha(M.govde, 0, h / 2, 0.012, w, h, d, { on: M.ekran, k: 0 }); return k.bitir(); }
  const dy = yo - 0.004, my = -0.0235, mz = 0.026, c = yakin ? 2 : 1; // tokanın ortası ve menteşe
  k.at(0, dy, zo).levha(M.plastik, 0, 0, 0.0015, 0.029, 0.036, 0.006, { r: 0.004, b: 0.0012, k: c, arka: false });
  if (yakin) k.levha(M.plastik, 0, -0.002, 0.006, 0.0225, 0.027, 0.006, { r: 0.002, b: 0.001, k: 1, arka: false }).levha(M.vida, 0, 0.011, 0.0065, 0.012, 0.004, 0.006, { r: 0.001, b: 0.0006, arka: false });
  // kol: tokadan aşağı öne, menteşede iki dil
  k.at(0, dy, zo).levha(M.plastik, 0, -0.0165, 0.0125, 0.0165, 0.0125, 0.020, { r: 0.003, b: 0.001, k: yakin ? 1 : 0, ao: 200 }); if (yakin) for (const x of [-0.0058, 0, 0.0058]) k.levha(M.plastik, x, my, mz, 0.0030, 0.0145, 0.0145, { r: 0.005, k: 2, ao: 220 });
  k.mil(M.vida, 0, my, mz, 0.024, 0.0032, yakin ? 10 : 5); if (yakin) k.mil(M.plastik, 0.0145, my, mz, 0.0055, 0.0062, 12);
  // kamera menteşenin üstünde döner
  k.at(TILT, dy + my, zo + mz); const y = 0.0095 + h / 2, z = 0.0055, f = z + d / 2, [lx, ly, lr, lc, lz] = K.lens; if (yakin) for (const x of [-0.0029, 0.0029]) k.levha(M.plastik, x, 0.004, 0, 0.0026, 0.016, 0.013, { r: 0.004, k: 2 }); k.levha(M.plastik, 0, 0.0085, 0, 0.017, 0.004, 0.014, { r: 0.002, k: 0, ao: 200 });
  k.levha(M.govde, 0, y, z, w, h, d, { r: K.r, b: model === 'mini' ? 0.007 : 0.0032, k: yakin ? 5 : 2, e: yakin ? 3 : 1, on: M.on, uv: [0, 0, 1, 0.5] });
  k.levha(M.halka, lx, y + ly, f + lz / 2 - 0.0005, lr * 2, lr * 2, lz + 0.001, { r: lc, b: 0.0014, k: yakin ? (lc > 0.01 ? 7 : 4) : 2, e: yakin ? 2 : 1, arka: false });
  const cr = Math.min(lr * 0.74, 0.0112); if (yakin) k.levha(M.vida, lx, y + ly, f + lz + 0.0004, cr * 2 + 0.0024, cr * 2 + 0.0024, 0.0012, { r: cr + 0.0012, b: 0.0004, k: 6, arka: false }); k.levha(M.cam, lx, y + ly, f + lz + 0.0008, cr * 2, cr * 2, 0.0018, { r: cr, b: yakin ? 0.0008 : 0, k: yakin ? 6 : 2, e: 2, arka: false, uv: [0, 0.5, 0.5, 1] });
  if (yakin) {
    if (K.ekran) { const [ex, ey, ew, eh] = K.ekran; k.levha(M.ekran, ex, y + ey, f + 0.0002, ew, eh, 0.0010, { r: 0.0025, b: 0.0003, k: 2, arka: false, uv: [0.5, 0.5, 1, 1] }); }
    k.levha(M.halka, -w * 0.22, y + h / 2 + 0.0004, z, 0.015, 0.0022, 0.011, { r: 0.001, b: 0.0005 }); k.levha(M.lamba, -w * 0.38, y + h * 0.36, f + 0.0003, 0.0034, 0.0034, 0.0012, { r: 0.0017, k: 3, arka: false }); // deklanşör, kayıt lambası
    k.levha(M.halka, w / 2 + 0.0002, y, z, 0.0012, h * 0.62, d * 0.62, { r: 0.0004, k: 1 }); if (model !== 'mini') k.levha(M.ekran, 0, y, z - d / 2 - 0.0002, w * 0.74, h * 0.72, 0.0008, { r: 0.0003 }); // yandaki kapak, arkadaki ekran
  } else k.levha(M.lamba, -w * 0.38, y + h * 0.36, f + 0.0003, 0.004, 0.004, 0.001, { k: 0, arka: false });
  return k.bitir();
}
const HAZIR = new Map();
/** pack.js'in paketi gibi okunur. */
const paket = { mats: MATS, meta: {}, has: () => true, alt: () => null, get(ad, level) { const key = ad + level; let r = HAZIR.get(key); if (!r) { if (HAZIR.size > 5) HAZIR.clear(); HAZIR.set(key, r = kur(ad, level)); } return r; } };

/** Resim karesi: alt yarı öndeki yüz (yazı), sol üst cam, sağ üst küçük ekran. */
function boya(c, i, W, H) {
  const K = KALIP[i.model], [bw, bh] = K.b, [ax, ay, aw, ah] = K.ad, y = H / 2, sx = W / bw, sy = H / 2 / bh; c.save(); c.translate(W / 2, y + H / 4); c.scale(sx, sy); word(c, i.yazi, ax, -ay, ah, { fill: i.ink, max: aw }); c.restore();
  const X = W / 4, Y = H / 4, g = c.createRadialGradient(X, Y, 0, X, Y, W / 4); g.addColorStop(0, '#05070c'); g.addColorStop(0.36, '#0b1326'); g.addColorStop(0.42, '#3a4f86'); g.addColorStop(0.5, '#101626'); g.addColorStop(0.72, '#1b2136'); g.addColorStop(1, '#07080c'); c.fillStyle = g; c.fillRect(0, 0, W / 2, H / 2); c.fillStyle = 'rgba(210,225,255,.85)'; c.beginPath(); c.ellipse(X * 0.72, Y * 0.62, W * 0.036, H * 0.05, -0.7, 0, 7); c.fill();
  c.fillStyle = '#07090c'; c.fillRect(W / 2, 0, W / 2, H / 2); c.fillStyle = '#e8262e'; c.beginPath(); c.ellipse(W * 0.60, H * 0.10, W * 0.022, H * 0.044, 0, 0, 7); c.fill(); word(c, '4K 60', W * 0.75, H * 0.26, H * 0.10, { fill: '#f2f4f6', max: W * 0.36 }); c.fillStyle = '#43c667'; c.fillRect(W * 0.60, H * 0.39, W * 0.20, H * 0.035); c.fillStyle = '#4a4e55'; c.fillRect(W * 0.80, H * 0.39, W * 0.10, H * 0.035);
}

export default {
  pack: paket, box: [0.5, 0, 0.5, 0.25],
  parts: (i, g) => (i.style === 'none' || g.helmet.style !== 'full' ? [] : [[`${i.model}|${kaskb(g.helmet) ? 'kaskb' : 'kask'}|${g.helmet.model}`]]),
  mats: i => (i.style === 'none' ? {} : { govde: { color: i.colors[0], rough: 0.55, coat: 0.15 }, on: { color: i.colors[1], rough: 0.6, coat: 0.1, kind: 1 }, halka: { color: i.colors[2], rough: 0.4, coat: 0.4 }, cam: { color: '#070a12', rough: 0.16, coat: 0.35, kind: 1 }, ekran: { color: '#07090c', rough: 0.4, coat: 0.12, kind: 1 }, lamba: { color: '#ff1f1f', rough: 0.3, coat: 0.6 }, plastik: { color: '#17181b', rough: 0.62 }, yapiskan: { color: '#0e0f11', rough: 0.8 }, vida: { color: '#5a5e66', rough: 0.35, metal: 0.8 } }),
  paint: boya,
};
