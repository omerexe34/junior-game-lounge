/** Göğüs ve sırt koruması boyası. Kare: sol yarı ön plaka, sağ yarı sırt (metre çatkısı: x karşıdan bakana göre sağa, y yukarı; üreten: tools/models/gear/koruma.py). */
import { dark, inkOn, light, line, lum, mix, poly, word } from './boya.js';

const PART = { vest: ['yelek'], chest: ['gogus'], suit: ['gogus', 'kol'] };
export default {
  pack: 'koruma', box: [0.5, 0.5, 0.5, 0.25],
  parts: i => (PART[i.style] || []).map(p => [p]),
  mats: i => {
    const [a, b] = i.colors || ['#1d2024', '#d9532c'], soft = i.style === 'vest', d = lum(a) > 0.45; return {
      plate: { color: a, rough: 0.46, coat: 0.18, kind: 1 }, plateB: { color: b, rough: 0.48, coat: 0.12 }, pad: { color: soft ? a : d ? '#2b2e33' : '#202227', rough: 0.94 }, padB: { color: b, rough: 0.92 }, mesh: { color: soft ? dark(a, 0.25) : '#1b1d20', rough: 0.95, kind: 5, freq: 260 },
      strap: { color: '#191a1d', rough: 0.88 }, velcro: { color: '#26282c', rough: 0.95 }, buckle: { color: '#0f1012', rough: 0.5 }, metal: { color: '#b9bdc2', rough: 0.3, metal: 1 },
    };
  },
  paint(c, i, W, H, meta) {
    if (i.style === 'vest') return; const [a, b] = i.colors, ink = inkOn(a), low = lum(a) > 0.45 ? dark(a, 0.14) : light(a, 0.07), thin = lum(b) > 0.85 && lum(a) > 0.45 ? '#17181a' : b;
    const inBox = (x0, [y0, y1], fn) => { c.save(); c.beginPath(); c.rect((x0 - 0.004) * W, 0, 0.493 * W, H); c.clip(); c.transform(0.485 * W / (2 * meta.uw), 0, 0, -H / (y1 - y0), (x0 + 0.2425) * W, H + y0 * H / (y1 - y0)); fn(); c.restore(); }, text = (t, x, y, h, o) => { c.save(); c.translate(x, y); c.scale(1, -1); word(c, t, 0, 0, h, { skew: 0.12, ...o }); c.restore(); }, two = P => [P, P.map(([x, y]) => [-x, y])], slots = L => { for (const [x, y, l, w, r] of L) { c.save(); c.translate(x, y); c.rotate(r * Math.PI / 180); c.fillStyle = '#0c0d0f'; c.fillRect(-l, -w, 2 * l, 2 * w); c.restore(); } }; // yarıklar uzak düzeylerde boyadır
    inBox(0.005, meta.on, () => {
      for (const P of two(meta.pano)) { c.beginPath(); P.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = low; c.fill(); c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.0022; c.stroke(); }
      for (const s of [-1, 1]) { line(c, [[s * 0.030, 1.353], [s * 0.046, 1.362], [s * 0.072, 1.380], [s * 0.084, 1.379]], 0.0018, thin); line(c, [[s * 0.118, 1.250], [s * 0.121, 1.226], [s * 0.114, 1.180], [s * 0.098, 1.146]], 0.0020, thin); }
      text('VULPA', 0, 1.1960, 0.0165, { fill: ink }); text('IMPACT GUARD', 0, 1.1790, 0.0052, { fill: mix(ink, a, 0.25), set: 'text', track: 0.06, skew: 0 }); line(c, [[-0.034, 1.1690], [0.034, 1.1690]], 0.0016, thin); text('STEPDOWN', 0, 1.1080, 0.0080, { fill: mix(ink, a, 0.2) }); slots(meta.yarik[0]);
    });
    inBox(0.51, meta.arka, () => {
      poly(c, [[-0.13, 1.42], [0.13, 1.42], [0.13, 1.383], [0.045, 1.383], [-0.045, 1.383], [-0.13, 1.383]], low);
      for (const s of [-1, 1]) { line(c, [[s * 0.052, 1.2625], [s * 0.086, 1.2640], [s * 0.1035, 1.2880], [s * 0.1070, 1.3180]], 0.0020, thin); text('VULPA', s * 0.078, 1.3225, 0.0098, { fill: ink }); }
      for (const [y] of meta.omurga) line(c, [[-0.030, y - 0.012], [0, y - 0.0255], [0.030, y - 0.012]], 0.0016, mix(ink, a, 0.55));
      slots(meta.yarik[1]);
    });
  },
};
