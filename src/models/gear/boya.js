/** Giysi ve ekipman resimleri için ortak 2B çizim yardımcıları. Yazılar yol verisidir (logos.js): cihazın yazı tiplerine bağlı değildir. */
import { rng } from '../../core/math.js';
import { CAP, GLYPH, HEAVY, LOGO } from '../logos.js';
import { MARK } from '../marks.js';

const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Göz ağırlıklı parlaklık 0..1. */
export const lum = hex => { const [r, g, b] = rgb(hex); return (0.3 * r + 0.6 * g + 0.1 * b) / 255; };
/** İki rengi karıştırır (k: ikincinin payı). */
export const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
export const dark = (c, k) => mix(c, '#000000', k), light = (c, k) => mix(c, '#ffffff', k);
/** Üstünde okunacak yazı rengi. */
export const inkOn = c => (lum(c) < 0.42 ? '#f1ebdc' : '#17181a');

const PATHS = new Map(), pathOf = d => PATHS.get(d) || (PATHS.set(d, new Path2D(d)), PATHS.get(d));
/** Yazının dizgisi: -> { w, list: [[yol, x]] } (CAP birimi). set: 'heavy' (kalın) | 'text' (ince eğik) | 'logo', 'mark' (hazır marka yazısı ya da amblem; boyu CAP). */
export function setText(s, set = 'heavy', track = set === 'heavy' ? 6 : 0) {
  const L = set === 'logo' ? LOGO[s] : set === 'mark' ? MARK[s] : null; if (L) return { w: L[0], list: [[L[1], 0]] }; const G = set === 'heavy' ? HEAVY : GLYPH, list = []; let x = 0;
  for (const c of s.toUpperCase()) { if (c === ' ') { x += CAP * 0.42; continue; } const g = G[c] || GLYPH[c]; if (!g) continue; list.push([g[1], x]); x += g[0] + track; } return { w: x - track, list };
}
/** (x, y) merkezli yazı; h: büyük harf boyu. max: en çok genişlik (aşarsa yatay daralır, sonra küçülür). skew: eğiklik. */
export function word(g, s, x, y, h, { fill, stroke = null, lw = 0, max = 0, skew = 0, set = 'heavy', sx = 1, track } = {}) {
  const t = setText(s, set, track); let k = h / CAP, q = sx; const w = t.w * k * q; if (max && w > max) { const f = max / w; q *= Math.max(f, 0.78); k *= Math.min(1, f / Math.max(f, 0.78)); }
  g.save(); g.translate(x, y); g.transform(k * q, 0, -skew * k, k, 0, 0); g.translate(-t.w / 2 - skew * CAP * 0, CAP / 2); g.lineJoin = 'round';
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw * 2 / k; for (const [d, dx] of t.list) { g.save(); g.translate(dx, 0); g.stroke(pathOf(d)); g.restore(); } } g.fillStyle = fill; for (const [d, dx] of t.list) { g.save(); g.translate(dx, 0); g.fill(pathOf(d)); g.restore(); } g.restore();
}
export const poly = (g, pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
/** Kırık çizgi; dash: [dolu, boş]. */
export function line(g, pts, w, col, { dash = null, a = 1, close = false } = {}) { g.save(); g.globalAlpha *= a; g.strokeStyle = col; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; if (dash) { g.lineCap = 'butt'; g.setLineDash(dash); } g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); g.stroke(); g.restore(); }
/** Çizgiyi yana kaydırır (d > 0: ilerleme yönünün solu, y aşağı). */
export function offset(pts, d) { return pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [p[0] + y / l * d, p[1] - x / l * d]; }); }
/** Yumuşak leke: solma, kir, ışık. */
export function glow(g, x, y, rx, ry, col, a, rot = 0) { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1), [r, gg, b] = rgb(col); for (const [t, k] of [[0, 1], [0.35, 0.82], [0.7, 0.28], [1, 0]]) q.addColorStop(t, `rgba(${r},${gg},${b},${a * k})`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }
/**
 * Kırışık haritasına yumuşak oluk (xy eğim, z gölge). P: [baş, orta, son], w: yarı en, k: derinlik. Yontulan ağdaki kırışıklar 6 m arkadan görünmeyecek kadar incedir: kumaş boyalı plastik gibi dururdu.
 */
export function groove(n, P, w, k) {
  const L = Array.from({ length: 15 }, (_, i) => { const t = i / 14, u = 1 - t; return [0, 1].map(c => P[0][c] * u * u + 2 * P[1][c] * u * t + P[2][c] * t * t); }), dx = P[2][0] - P[0][0], dy = P[2][1] - P[0][1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const band = (o0, o1, c, a) => { n.globalAlpha = a; n.fillStyle = c; n.beginPath(); const at = (i, o) => { const f = Math.sin(Math.PI * i / 14) ** 0.7 * w * o; return [L[i][0] + nx * f, L[i][1] + ny * f]; }; for (let i = 0; i < 15; i++) n.lineTo(...at(i, o0)); for (let i = 14; i >= 0; i--) n.lineTo(...at(i, o1)); n.fill(); };
  for (const s of [1, -1]) { const c = `rgb(${128 - s * nx * 84},${128 + s * ny * 84},255)`; for (const o of [1.4, 1.1, 0.8, 0.5]) band(0, s * o, c, 0.2 * k); } // oluğa inen iki yamaç: eğim eksene döner
  n.globalCompositeOperation = 'multiply'; for (const o of [0.9, 0.6, 0.3]) band(-o, o, 'rgb(255,255,208)', 0.4 * k); n.globalCompositeOperation = 'source-over'; n.globalAlpha = 1;
}
const GRAIN = {};
/** Dokuma greni: düz rengi kırar. dir: iplik yönü payı. */
export function grain(g, x, y, w, h, { a = 0.5, kind = 'cotton' } = {}) {
  if (g.canvas?.width < 256) return; // uzaktaki sürücünün küçük tuvalinde (far-model.js) gren görünmez, ama her giysi deseni baştan döşetir
  let c = GRAIN[kind]; if (!c) { c = GRAIN[kind] = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), d = q.createImageData(128, 128), r = rng(kind.length * 7 + 5); for (let i = 0; i < 128 * 128; i++) { const X = i % 128, Y = i >> 7, tw = kind === 'denim' ? ((X + Y * 2) % 4 < 2 ? 1 : -1) * 16 : 0, v = 128 + (r() - 0.5) * (kind === 'denim' ? 70 : 34) + tw; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v > 128 ? 255 : 0; d.data[i * 4 + 3] = Math.abs(v - 128) * 0.9; } q.putImageData(d, 0, 0); }
  g.save(); g.globalAlpha = a; g.fillStyle = g.createPattern(c, 'repeat'); g.fillRect(x, y, w, h); g.restore();
}
