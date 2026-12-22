/** Forma boyası. Panolar metre ölçeğindedir (META.pano): ön ve sırt yakadan eteğe, kollar omuzdan bileğe. Desenler: plain, stripe, fade, block, logo. */
import { rng } from '../../core/math.js';

const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.3 * (n >> 16) + 0.6 * ((n >> 8) & 255) + 0.1 * (n & 255)) / 255; };
export const FONT = '"Arial Narrow", "Roboto Condensed", Impact, Arial, sans-serif';
/** Pano çatkısı: x sağa, y aşağı (metre), başlangıç üst orta. dir: orta çizginin yönü aşağı (gövde) ya da sağa (kol). */
function frame(g, W, H, p, fn, along = false) {
  const [[u0, v0], [u1, v1]] = p.orta, x0 = u0 * W, y0 = (1 - v0) * H, x1 = u1 * W, y1 = (1 - v1) * H, L = Math.hypot(x1 - x0, y1 - y0), k = p.k * W, a = Math.atan2(y1 - y0, x1 - x0); g.save(); g.translate(x0, y0); g.rotate(along ? a : a - Math.PI / 2); g.scale(k, k); fn(L / k); g.restore();
}
function word(g, s, x, y, h, { fill, stroke = null, lw = 0, sx = 1, font = '900 italic', max = 0, skew = 0 }) {
  g.save(); g.translate(x, y); g.font = `${font} 100px ${FONT}`; let k = h / 72; const w = g.measureText(s).width * k * sx; if (max && w > max) k *= max / w; g.transform(k * sx, 0, skew, k, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw / k; g.lineJoin = 'round'; g.strokeText(s, 0, 0); } g.fillStyle = fill; g.fillText(s, 0, 0); g.restore();
}
const poly = (g, pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const stitch = (g, x0, y0, x1, y1, col, a = 0.5) => { g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = 0.0012; g.setLineDash([0.004, 0.0026]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore(); };

/** g: bölgeye taşınmış 2B bağlam; W, H: bölgenin pikselleri; P: META.pano. */
export function paintJersey(g, item, W, H, P) {
  const [a, b] = item.colors, dark = lum(a) < 0.42, ink = dark ? '#f1ebdc' : '#17181a', paper = '#fbf7ee', long = item.sleeve === 'long', print = d => (Array.isArray(item.print) ? item.print : [item.print || d, 'BİSİKLET']), no = item.no || '34', pat = item.pattern;
  g.fillStyle = a; g.fillRect(0, 0, W, H);
  // hat: kol boyunca bant (s0..s1 metre)
  const band = (L, s0, s1, c) => { g.fillStyle = c; g.fillRect(s0, -0.35, s1 - s0, 0.7); }, body = fn => { frame(g, W, H, P.on, L => fn(L, 1)); frame(g, W, H, P.sirt, L => fn(L, 0)); }, arms = fn => { frame(g, W, H, P.kolL, L => fn(L, 1), true); frame(g, W, H, P.kolR, L => fn(L, -1), true); };
  g.save(); // panolar birbirine taşmasın diye her çizim kendi karesinde kırpılır
  const inside = (y0, y1, x0, x1, fn) => { g.save(); g.beginPath(); g.rect(x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H); g.clip(); fn(); g.restore(); };
  const torso = fn => { inside(0, 0.65, 0, 0.5, () => frame(g, W, H, P.on, L => fn(L, true))); inside(0, 0.65, 0.5, 1, () => frame(g, W, H, P.sirt, L => fn(L, false))); }, sleeve = fn => { inside(0.65, 0.982, 0, 0.5, () => frame(g, W, H, P.kolL, L => fn(L, 1), true)); inside(0.65, 0.982, 0.5, 1, () => frame(g, W, H, P.kolR, L => fn(L, -1), true)); };
  let collar = b;
  if (pat === 'plain') {
    collar = a; sleeve(L => { g.globalAlpha = 0.25; band(L, L - 0.022, L + 0.05, b); g.globalAlpha = 1; });
    torso((L, on) => { if (!on) return; g.globalAlpha = 0.5; g.strokeStyle = b; g.lineWidth = 0.003; g.beginPath(); g.ellipse(0, 0.165, 0.105, 0.072, 0, 0, 7); g.stroke(); word(g, print('EGE')[0], 0, 0.155, 0.052, { fill: b, font: '900', max: 0.18 }); word(g, print('EGE')[1], 0, 0.204, 0.018, { fill: b, font: '700', max: 0.13 }); g.globalAlpha = 1; });
  } else if (pat === 'stripe') {
    torso((L, on) => { for (let y = L - 0.012; y > (on ? 0.02 : 0.05); y -= 0.05) { g.fillStyle = b; g.fillRect(-0.4, y - 0.021, 0.8, 0.021); } if (on) word(g, print('KÖRFEZ')[0], 0.085, 0.045, 0.014, { fill: b, font: '700', max: 0.08 }); }); sleeve(L => { for (let s = 0.03; s < L; s += 0.05) band(L, s, s + 0.021, b); });
  } else if (pat === 'fade') {
    torso(L => { const q = g.createLinearGradient(0, 0.06, 0, L * 0.92); q.addColorStop(0, a); q.addColorStop(0.3, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(-0.4, -0.2, 0.8, L + 0.4); const r = rng(3); for (let i = 0; i < 110; i++) { const x = -0.34 + r() * 0.68, y = 0.16 + r() * (L - 0.1), w = 0.012 + r() * 0.085, h = 0.003 + r() * 0.011; g.globalAlpha = 0.14 + r() * 0.3; poly(g, [[x, y], [x + w, y - w * 0.32], [x + w + h, y - w * 0.32], [x + h, y + h * 0.3]], r() < 0.55 ? b : '#f4fbf7'); } g.globalAlpha = 1; });
    sleeve(L => { const q = g.createLinearGradient(L * 0.18, 0, L * 0.95, 0); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(-0.2, -0.35, L + 0.4, 0.7); const r = rng(8); for (let i = 0; i < 46; i++) { const x = 0.06 + r() * L, y = -0.22 + r() * 0.44, w = 0.02 + r() * 0.06; g.globalAlpha = 0.16 + r() * 0.26; poly(g, [[x, y], [x + w, y - 0.014], [x + w, y - 0.009], [x, y + 0.006]], r() < 0.5 ? b : '#f4fbf7'); } g.globalAlpha = 1; });
    torso((L, on) => { if (on) word(g, print('JUNIOR')[0], 0, 0.125, 0.056, { fill: paper, stroke: b, lw: 0.009, max: 0.26 }); });
  } else if (pat === 'block') {
    torso((L, on) => { const y = on ? 0.2 : 0.3; poly(g, [[-0.4, y + 0.02], [0.4, y + 0.15], [0.4, L + 0.2], [-0.4, L + 0.2]], b); poly(g, [[-0.4, y - 0.012], [0.4, y + 0.118], [0.4, y + 0.134], [-0.4, y + 0.004]], '#f3eee2'); if (on) word(g, print('KOR')[0], 0, 0.12, 0.062, { fill: '#f3eee2', max: 0.26 }); }); sleeve(L => { band(L, L * 0.36, L + 0.1, b); band(L, L * 0.33, L * 0.36, '#f3eee2'); band(L, L * 0.84, L * 0.88, a); });
  } else if (pat === 'logo') {
    torso((L) => { for (const s of [-1, 1]) { poly(g, [[s * 0.36, -0.1], [s * 0.185, 0.02], [s * 0.155, 0.17], [s * 0.215, L + 0.1], [s * 0.4, L + 0.1]], b); poly(g, [[s * 0.147, 0.17], [s * 0.139, 0.17], [s * 0.196, L + 0.1], [s * 0.206, L + 0.1]], b); } }); sleeve(L => { band(L, L * 0.5, L * 0.54, b); band(L, L * 0.58, L + 0.1, b); });
    torso((L, on) => { if (!on) return; word(g, print('JUNIOR')[0], 0, 0.115, 0.056, { fill: ink, max: 0.255 }); g.fillStyle = '#d9532c'; g.fillRect(-0.1, 0.15, 0.2, 0.0065); word(g, 'FREERIDE', 0, 0.173, 0.02, { fill: ink, font: '700', max: 0.18 }); });
  }
  if (pat !== 'plain' && pat !== 'stripe') torso((L, on) => { // sırt: isim ve numara
    if (on) return; const under = pat === 'fade' ? b : pat === 'block' ? '#17181a' : a, f = pat === 'logo' ? ink : paper, n = print('JUNIOR')[0]; word(g, n === 'KOR' ? 'JUNIOR' : n, 0, 0.115, 0.046, { fill: f, stroke: under, lw: 0.008, font: '900', max: 0.27 }); word(g, no, 0, 0.29, 0.205, { fill: f, stroke: under, lw: 0.014, font: '900', max: 0.3 });
  });
  // dikişler, manşet, fitilli yaka şeridi
  torso(L => { stitch(g, -0.4, L - 0.02, 0.4, L - 0.02, ink); stitch(g, -0.4, L - 0.0165, 0.4, L - 0.0165, ink); }); sleeve(L => { if (long) { g.globalAlpha = 0.9; band(L, L - 0.024, L + 0.05, pat === 'plain' ? a : b); g.globalAlpha = 1; } stitch(g, L - (long ? 0.027 : 0.02), -0.35, L - (long ? 0.027 : 0.02), 0.35, ink); });
  g.restore(); g.fillStyle = collar; g.fillRect(0, H * 0.984, W, H * 0.016 + 1); g.fillStyle = 'rgba(0,0,0,.16)'; for (let x = 0; x < W; x += W / 205) g.fillRect(x, H * 0.984, W / 410, H * 0.016 + 1);
}
