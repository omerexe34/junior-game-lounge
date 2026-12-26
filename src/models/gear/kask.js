/**
 * Kask boyası (tam kasklar burada, açık kasklar kaskyarim.js'te; üreten: tools/models/gear/kask.py, kabuk.py). Kabuğun bölgeleri kendi malzemesini taşır (shell, shellB..D): renk sınırı ağdadır, her uzaklıkta keskindir.
 * Resim karesi yalnız üstlerine binen çizimdir, boyanmayan yer saydam kalır: yan resim dairesi (a ileri, b yukarı; birim ≈ 21 cm, iki yan aynı daireyi okur), yazı kareleri, petek, siperlik, gözlük kayışı.
 */
import { dark, inkOn, light, lum, mix, word } from './boya.js';
import { kayisBoya } from './gozluk.js';
import { kaskb } from './kaskb.js';

/** Kalıp -> [kaskın üstündeki marka, model]. Uydurma adlar, çevrilmez. */
export const MARKA = { rampa: ['VULPA', 'RAMPART'], d4: ['LT DESIGN', 'D5'], anayol: ['SMYTHE', 'TRUNKLINE'], onsoz: ['SMYTHE', 'VANGUARD'], hiz: ['VULPA', 'SWIFTFRAME'], mahalle: ['CHIME', 'LOCAL'] };
export const kalip = i => i.model || (i.style === 'full' ? 'rampa' : 'mahalle');
const KOYU = '#17181b', ACIK = '#f3efe4', chroma = c => { const n = parseInt(c.slice(1), 16), v = [n >> 16, (n >> 8) & 255, n & 255]; return (Math.max(...v) - Math.min(...v)) / 255; };
/** Bölge renkleri. Katalogdaki tones: { shellC, shellD, petek, vida } ile tek tek değiştirilebilir. */
export function tonlar(i) {
  const [a, b] = i.colors, canli = chroma(b) > 0.25 ? b : chroma(a) > 0.25 ? a : '#d9382c', cizgi = i.motif === 'yaris' ? '#d9382c' : lum(b) > 0.5 ? KOYU : i.motif ? light(b, 0.62) : ACIK;
  return { shell: a, shellB: b, shellC: lum(a) < 0.12 ? '#2b2d32' : KOYU, shellD: cizgi, petek: chroma(b) > 0.25 ? b : '#8fd13f', vida: canli, ...i.tones };
}
export function kabukMats(i, g) {
  const t = tonlar(i), mat = i.mat ? { rough: 0.55, coat: 0.12 } : { rough: 0.3, coat: 0.9 }, k = i.carbon ? { rough: 0.36, coat: 0.7, kind: 2, freq: 520 } : { ...mat, kind: 1 };
  return { shell: { color: t.shell, ...k }, shellB: { color: t.shellB, ...mat, kind: 1 }, shellC: { color: t.shellC, rough: 0.6, coat: 0.1 }, shellD: { color: t.shellD, ...mat, kind: 1 }, vida: { color: t.vida, rough: 0.32, metal: 0.75 }, petek: { color: dark(t.petek, 0.35), rough: 0.7, kind: 1 },
    liner: { color: '#24262a', rough: 0.95 }, pad: { color: '#303238', rough: 0.95 }, foam: { color: '#1b1c1f', rough: 0.95 }, rubber: { color: '#101113', rough: 0.72 }, plastic: { color: '#16171a', rough: 0.5, coat: 0.15 }, mesh: { color: '#2a2c31', rough: 0.6, metal: 0.4, kind: 5, freq: 330 }, metal: { color: '#b9bec4', rough: 0.28, metal: 1 }, buckle: { color: '#131417', rough: 0.45, coat: 0.2 }, velcro: { color: '#1b1c1f', rough: 0.9 }, strap: { color: g.goggles?.frame || '#22252a', rough: 0.85, kind: 1 } };
}

const sekil = (c, P, col) => { c.beginPath(); P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = col; c.fill(); };
/** Kuyruklu dalga: merkez çizgisi boyunca kalınlığı değişen şerit. L: [[a, b, yarı kalınlık]...] */
export function ribbon(c, L, col) {
  const pts = [], N = 40; for (let i = 0; i <= N; i++) { const t = i / N * (L.length - 1), k = Math.min(Math.floor(t), L.length - 2), f = t - k, g = j => L[Math.max(0, Math.min(L.length - 1, j))], cr = q => { const [p0, p1, p2, p3] = [g(k - 1)[q], g(k)[q], g(k + 1)[q], g(k + 2)[q]]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }; pts.push([cr(0), cr(1), Math.max(0, cr(2))]); }
  const up = [], dn = []; pts.forEach(([x, y, w], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; up.push([x + nx * w, y + ny * w]); dn.push([x - nx * w, y - ny * w]); }); sekil(c, [...up, ...dn.reverse()], col);
}
/** Yan resim dairesindeki desen (i.motif). */
const MOTIF = {
  dalga(c, [a, b]) { const t = light(b, 0.55), u = mix(a, b, 0.5); ribbon(c, [[0.55, 0.30, 0], [0.20, 0.17, 0.030], [-0.20, 0.13, 0.040], [-0.55, 0.20, 0.030], [-0.95, 0.34, 0.012]], u); ribbon(c, [[0.45, 0.22, 0], [0.10, 0.10, 0.012], [-0.30, 0.075, 0.016], [-0.65, 0.15, 0.012], [-0.98, 0.27, 0]], t); },
  simsek(c, [a, b]) { sekil(c, [[0.52, 0.22], [0.12, 0.08], [0.18, 0.15], [-0.28, 0.02], [-0.22, 0.10], [-0.86, 0.10], [-0.20, 0.20], [-0.27, 0.12], [0.22, 0.25], [0.15, 0.17]], b); },
  yaris(c, [, b]) { ribbon(c, [[0.50, 0.060, 0], [0.10, 0.030, 0.010], [-0.40, 0.045, 0.012], [-0.95, 0.12, 0.004]], '#d9382c'); ribbon(c, [[0.42, 0.095, 0], [0.05, 0.068, 0.006], [-0.40, 0.082, 0.007], [-0.95, 0.155, 0.002]], b); },
};
/** Kaskın resim karesi. K: paket kaydı (kareler), W x H tuval. */
export function kabukBoya(c, i, W, H, K, g) {
  const m = kalip(i), [marka, ad] = MARKA[m], t = tonlar(i), kare = ([x, y, w, h], fn, pay = 0) => { c.save(); c.beginPath(); c.rect(x * W - pay, (1 - y - h) * H - pay, w * W + 2 * pay, h * H + 2 * pay); c.clip(); c.translate((x + w / 2) * W, (1 - y - h / 2) * H); fn(w * W, h * H); c.restore(); }, R = K.r * W;
  if (MOTIF[i.motif]) { c.save(); c.translate(K.daire[0] * W, (1 - K.daire[1]) * H); c.scale(R, -R); MOTIF[i.motif](c, i.colors); c.restore(); }
  (K.yazi[m] || []).forEach(([x, y, w, h, en, boy], n) => kare([x, y, w, h], (pw, ph) => { const zemin = m === 'rampa' || m === 'd4' ? t.shellB : t.shell, ink = i.motif && lum(zemin) > 0.12 && lum(zemin) < 0.42 ? '#fbf7ee' : inkOn(zemin); c.scale(pw / en, ph / boy); word(c, n ? ad : marka, 0, 0, boy * 0.74, { fill: ink, skew: 0.18, max: en * 0.94 }); }));
  kare(K.petek, (pw, ph) => { const s = ph / 7.5, d = dark(t.petek, 0.55); c.fillStyle = d; c.fillRect(-pw / 2, -ph / 2, pw, ph); c.lineWidth = s * 0.26; c.strokeStyle = light(t.petek, 0.12); for (let r = -5; r <= 5; r++) for (let q = -10; q <= 10; q++) { c.beginPath(); c.arc((q + (r & 1) / 2) * s, r * s * 0.87, s * 0.40, 0, 7); c.stroke(); } });
  // siperlik: tuvalde yukarısı ön; yazı karşıdan bakana düz
  if (K.uc[m]) kare(K.siper, (pw, ph) => { const [z0, z1] = K.sz, vt = m === 'd4' || m === 'mahalle' ? t.shellB : t.shell, k = pw / (2 * K.su), q = ph / (z1 - z0); c.scale(k, q); c.translate(0, (z0 + z1) / 2 - (K.uc[m] - 0.030)); c.scale(1, -k / q); word(c, marka, 0, 0, m === 'rampa' ? 0.0125 : 0.0150, { fill: inkOn(vt), skew: 0.18, max: m === 'rampa' ? 0.030 : 0.080 }); });
  if (g.goggles.style !== 'none') kare(K.kayis, (pw, ph) => kayisBoya(c, g.goggles, pw, ph), 3);
}

export default {
  pack: 'kask', box: [0, 0.5, 0.5, 0.5],
  parts: (i, g) => (i.style === 'full' && !kaskb(i) ? [[kalip(i)], ...(g.goggles.style !== 'none' ? [[kalip(i) + '.kayis']] : [])] : []),
  mats: (i, g) => (i.style === 'full' && !kaskb(i) ? kabukMats(i, g) : {}),
  paint: kabukBoya,
};
