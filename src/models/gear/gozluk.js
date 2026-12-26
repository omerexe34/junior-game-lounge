/** Gözlük: çerçeve, kollar, burunluk, sünger ve aynalı (go_seffaf'ta saydam) cam; kayışın resmi (üreten: tools/models/gear/gozluk.py). Resim karesi: enine ±11.8 cm (cam yayı boyunca), boyuna ±5 cm. */
import { dark, glow, inkOn, light, lum, setText, word } from './boya.js';

const hue = (hex, d) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, c = mx - mn; if (!c) return hex; let h = (mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4) * 60 + d; const s = c / (1 - Math.abs(2 * l - 1)), k = q => { const v = (q + ((h % 360) + 360) % 360 / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(v - 3, 9 - v, 1)); }; return '#' + [k(0), k(8), k(4)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join(''); };
const clear = i => i.id === 'go_seffaf', kalip = i => i.model || 'armeha';
/** Uydurma markanın işareti: %99. (x, y) orta, h: boy. */
export function isaret(c, x, y, h, fill, skew = 0.18) {
  const w9 = setText('99').w / 200 * h, p = h * 0.86, w = p + h * 0.10 + w9; c.save(); c.translate(x, y); c.transform(1, 0, -skew, 1, 0, 0); c.translate(-w / 2, 0); c.strokeStyle = c.fillStyle = fill; c.lineWidth = h * 0.15; for (const [u, v] of [[0.21, -0.27], [0.65, 0.27]]) { c.beginPath(); c.arc(u * h, v * h, h * 0.155, 0, 7); c.stroke(); }
  c.beginPath(); c.moveTo(h * 0.60, -h / 2); c.lineTo(h * 0.76, -h / 2); c.lineTo(h * 0.26, h / 2); c.lineTo(h * 0.10, h / 2); c.fill(); c.translate(p + h * 0.10 + w9 / 2, 0); word(c, '99', 0, 0, h, { fill }); c.restore();
}
/** Yarım kayış (kolun ucundan enseye): iki yan aynı resmi okur, ensede desenin iki ucu birleşir. Orta (0, 0), en w, boy h. */
export function kayisBoya(c, i, w, h) {
  const f = i.frame || '#22252a', l = i.lens && !clear(i) ? i.lens : '#d9382c', acik = lum(f) > 0.5, ink = acik ? '#17181a' : '#f4efe2'; const X = -w / 2 - 3, G = w + 6; c.fillStyle = f; c.fillRect(X, -h / 2 - 3, G, h + 6); c.fillStyle = l; for (const s of [-1, 1]) c.fillRect(X, s * h * 0.40 - h * 0.045, G, h * 0.09); // 3 piksel taşar: ensede iki yarının birleştiği yerde çizgi kalmaz
  c.fillStyle = acik ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.09)'; for (const v of [-0.30, 0.285]) c.fillRect(X, v * h, G, h * 0.018); // silikon çizgiler
  for (const u of [-0.5, 0, 0.5]) isaret(c, u * w, 0, h * 0.44, ink); for (const u of [-0.25, 0.25]) for (const [d, q] of [[-0.036, 0.9], [0, 0.9], [0.036, 0.9]]) { const x = (u + d) * w, e = h * 0.055, y = h * 0.22 * q; c.fillStyle = l; c.beginPath(); c.moveTo(x - e + y * 0.4, -y); c.lineTo(x + e + y * 0.4, -y); c.lineTo(x + e - y * 0.4, y); c.lineTo(x - e - y * 0.4, y); c.fill(); }
}
export default {
  pack: 'gozluk', box: [0.5, 0.75, 0.5, 0.25],
  parts: i => (i.style === 'none' ? [] : [[kalip(i)], [kalip(i) + '.cam']]),
  mats: i => { const f = i.frame || '#22252a', l = i.lens || '#888888', acik = lum(f) > 0.5; return { frame: { color: f, rough: 0.42, coat: 0.35 }, frameB: { color: acik && !clear(i) ? dark(l, 0.18) : acik ? '#2a2c31' : '#2b2d32', rough: 0.5, coat: 0.2 }, foam: { color: '#2c2e33', rough: 1 }, vida: { color: clear(i) ? '#d9382c' : l, rough: 0.35, metal: 0.6 }, metal: { color: '#3a3d42', rough: 0.4, metal: 0.3 }, lens: { color: l, coat: 1, kind: 1, ...(clear(i) ? { rough: 0.1, glow: 0.9 } : { rough: 0.06, metal: 0.88 }) } }; },
  paint(c, i, W, H) {
    if (clear(i)) { c.globalAlpha = 0.8; isaret(c, W * 0.80, H * 0.25, H * 0.06, '#fbf7ee'); c.globalAlpha = 1; return; } // boyanmayan yer saydam kalır; yazı köşede, süngerin önünde
    const l = i.lens || '#888888', q = c.createLinearGradient(0, 0, 0, H); q.addColorStop(0.12, dark(hue(l, -26), 0.18)); q.addColorStop(0.42, l); q.addColorStop(0.75, light(hue(l, 24), 0.12)); q.addColorStop(1, hue(l, 44)); c.fillStyle = q; c.fillRect(0, 0, W, H);
    for (const s of [-1, 1]) glow(c, W * (0.5 + s * 0.40), H * 0.5, W * 0.16, H * 0.6, hue(l, s > 0 ? 52 : -40), 0.55); glow(c, W * 0.42, H * 0.36, W * 0.26, H * 0.20, light(l, 0.6), 0.28, -0.12);
    c.globalAlpha = 0.7; isaret(c, W * 0.5, H * 0.155, H * 0.055, inkOn(l)); c.globalAlpha = 1;
  },
};
