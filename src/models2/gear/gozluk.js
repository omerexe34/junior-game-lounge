/** Gözlük: çerçeve, sünger ve aynalı cam. Resim karesi: enine ±11.8 cm (cam yayı boyunca), boyuna ±5 cm. */
import { dark, glow, inkOn, light, lum, mix, word } from './boya.js';

const hue = (hex, d) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, c = mx - mn; if (!c) return hex; let h = (mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4) * 60 + d; const s = c / (1 - Math.abs(2 * l - 1)), k = q => { const v = (q + ((h % 360) + 360) % 360 / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(v - 3, 9 - v, 1)); }; return '#' + [k(0), k(8), k(4)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join(''); };
const clear = i => i.id === 'go_seffaf';
export default {
  pack: 'gozluk', box: [0.5, 0.75, 0.5, 0.25],
  parts: i => (i.style === 'none' ? [] : [['cerceve'], ['cam']]),
  mats: i => ({ frame: { color: i.frame || '#22252a', rough: 0.42, coat: 0.3 }, foam: { color: '#26282c', rough: 1 }, lens: { color: i.lens || '#888888', rough: clear(i) ? 0.12 : 0.06, metal: clear(i) ? 0.35 : 0.88, coat: 1, kind: 1 }, metal: { color: '#c4c8cc', rough: 0.3, metal: 1 } }),
  paint(c, i, W, H) {
    const l = i.lens || '#888888', q = c.createLinearGradient(0, 0, 0, H); q.addColorStop(0.12, dark(hue(l, -26), 0.18)); q.addColorStop(0.42, l); q.addColorStop(0.75, light(hue(l, 24), 0.12)); q.addColorStop(1, hue(l, 44)); c.fillStyle = clear(i) ? '#9fb3ba' : q; c.fillRect(0, 0, W, H);
    for (const s of [-1, 1]) glow(c, W * (0.5 + s * 0.40), H * 0.5, W * 0.16, H * 0.6, hue(l, s > 0 ? 52 : -40), clear(i) ? 0.15 : 0.55); glow(c, W * 0.42, H * 0.36, W * 0.26, H * 0.20, light(l, 0.6), 0.28, -0.12);
    c.globalAlpha = 0.55; word(c, 'KIYI', W * 0.5, H * 0.30, H * 0.045, { fill: lum(l) > 0.5 ? '#17181a' : '#fbf7ee', skew: 0.18 }); c.globalAlpha = 1;
  },
};
