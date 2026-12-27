/**
 * Sürücünün çantası (sırt ya da bel), boyunluğu ve çorabı. Paket: canta.bin (tools/models/gear/canta.py), çorabınki ayak.bin. Amblemler takım atlasının boş köşesindedir.
 * Çantanın kayışı bol formanın üstünden geçer: kumaş orada oyun tarafından bastırılır (fit; rider-build.js part).
 */
import { pack } from '../packs.js';
import { dark, inkOn, light, lum, mix, word } from './boya.js';

const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, worn = i => !!i?.style && i.style !== 'none', plated = g => worn(g.armor);
/** İki tepeli hörgüç ve altında ad. */
const badge = (c, W, H, bg, ink, name) => {
  c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = ink; c.lineWidth = H * 0.035; c.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H * 0.86); const x = W / 2, y = H * 0.52, k = H * 0.40; c.fillStyle = ink; c.beginPath(); c.moveTo(x - 1.05 * k, y); c.bezierCurveTo(x - 0.8 * k, y - 0.15 * k, x - 0.75 * k, y - 0.85 * k, x - 0.45 * k, y - 0.85 * k); c.bezierCurveTo(x - 0.2 * k, y - 0.85 * k, x - 0.18 * k, y - 0.45 * k, x, y - 0.45 * k); c.bezierCurveTo(x + 0.18 * k, y - 0.45 * k, x + 0.2 * k, y - 0.85 * k, x + 0.45 * k, y - 0.85 * k); c.bezierCurveTo(x + 0.75 * k, y - 0.85 * k, x + 0.8 * k, y - 0.15 * k, x + 1.05 * k, y); c.fill();
  if (name) word(c, name, W / 2, H * 0.74, H * 0.20, { fill: ink, max: W * 0.86 });
};

export const canta = {
  pack: 'canta', box: [0.5, 0.9555, 0.11, 0.043], parts: (i, g) => (worn(i) ? [[i.style, plated(g) ? 'zirh' : null]] : []),
  mats: i => { const [a, b, d = b] = i.colors || ['#24272c', '#e8641c']; return {
    canvas: { color: a, rough: 0.88 }, leather: { color: b, rough: 0.80 }, label: { color: '#16171a', rough: 0.55, kind: 1 }, mesh: { color: '#1b1d20', rough: 0.96 }, strap: { color: '#121316', rough: 0.9 }, buckle: { color: '#0d0e10', rough: 0.42 }, dark: { color: lum(a) < 0.12 ? light(a, 0.10) : dark(a, 0.45), rough: 0.7 },
    rubber: { color: d, rough: 0.35, coat: 0.4 }, plate: { color: lum(d) > 0.6 ? d : light(d, 0.05), rough: 0.36, coat: 0.3 }, plateB: { color: '#16171a', rough: 0.5 } }; },
  paint(c, i, W, H) { if (worn(i)) badge(c, W, H, '#141518', '#f1efe8', 'DROMEDARY'); },
};
export const boyun = {
  pack: 'canta', box: [0.62, 0.9555, 0.045, 0.043], parts: (i, g) => (worn(i) ? [['boyun', plated(g) || g.bag?.style === 'sirt' ? 'zirh' : null]] : []),
  mats: i => { const [a, b] = i.colors || ['#1d2024', '#d9532c']; return { plate: i.carbon ? { color: '#1a1b1e', rough: 0.30, coat: 0.9 } : { color: a, rough: 0.42, coat: 0.35 }, plateB: { color: b, rough: 0.45, coat: 0.2 }, pad: { color: '#202327', rough: 0.95 }, metal: { color: '#c3c7cb', rough: 0.28, metal: 1 }, label: { color: b, rough: 0.5, kind: 1 } }; },
  paint(c, i, W, H) { if (!worn(i)) return; const [, b] = i.colors, k = inkOn(b); c.fillStyle = b; c.fillRect(0, 0, W, H); word(c, 'LETT', W / 2, H / 2, H * 0.36, { fill: k, max: W * 0.84 }); },
};

/** Çorabın kendi u, v'si metredir: u baldırın çevresi (0 .. 0,283), v yükseklik (0,07 .. 0,243). Kare ona göre büyük verilir, resim yalnız bu parçaya çizilir. */
const EN = 0.283, ALT = 0.0685, UST = 0.2435;
export const corap = {
  pack: 'ayak', box: [0.775, 0.7284, 0.742, 0.337],
  parts: (i, g) => (g.pants.style === 'jean' ? [] : [[g.pants.style === 'dh' ? 'corapk' : 'corap', g.shoes.model === 'dh' || g.shoes.id?.startsWith('sh_dh') ? 'bot' : null]]),
  mats: (i, g) => {
    if (i.colors) { const k = { color: i.colors[0], rough: 0.94, kind: 1 }; return { knit: k, knitB: k }; }
    const [a, b] = g.shoes.colors, spor = !g.shoes.model && !/^sh_(dh|flat|bez)/.test(g.shoes.id || ''); return { knit: { color: '#ece7db', rough: 0.95, kind: 4, freq: 420 }, knitB: { color: lum(b) > 0.75 ? (spor ? a : '#c8502b') : b, rough: 0.95, kind: 4, freq: 420 } };
  },
  paint(c, i, W, H) {
    if (!i.colors) return; const [a, b, d = b] = i.colors, X = u => u * EN * W, Y = v => (1 - v) * H, row = (v0, v1, col) => { c.fillStyle = col; c.fillRect(-2, Y(v1), X(1) + 4, Y(v0) - Y(v1)); }, w = X(1);
    row(ALT - 0.003, UST + 0.003, a); row(0.2165, UST + 0.003, i.desen === 'halka' ? a : b);
    if (i.desen === 'halka') for (const v of [0.225, 0.205, 0.185]) row(v - 0.0045, v + 0.0045, v === 0.205 ? d : b);
    if (i.desen === 'blok') { row(0.150, 0.2165, d); row(0.147, 0.150, b); }
    if (i.desen === 'cizgi') for (let v = ALT; v < 0.21; v += 0.014) row(v, v + 0.007, b);
    if (i.desen === 'damali') for (let j = 0; j < 4; j++) for (let k = 0; k < 16; k++) if ((j + k) % 2) { c.fillStyle = b; c.fillRect(w * k / 16, Y(0.2105 - j * 0.0100), w / 16 + 0.5, Y(0) - Y(0.0100) + 0.5); }
    if (i.desen === 'zikzak') for (const [v, col] of [[0.192, b], [0.176, d], [0.160, b]]) { c.strokeStyle = col; c.lineWidth = Y(0) - Y(0.0058); c.lineJoin = 'miter'; c.beginPath(); for (let k = 0; k <= 16; k++) c.lineTo(w * k / 16, Y(v + (k % 2 ? 0.0055 : -0.0055))); c.stroke(); }
    if (i.desen === 'nokta') for (let j = 0; j < 9; j++) for (let k = 0; k < 10; k++) { c.fillStyle = (j + k) % 3 ? b : d; c.beginPath(); c.arc(w * (k + (j % 2) * 0.5 + 0.25) / 10, Y(0.084 + j * 0.0148), w * 0.022, 0, 7); c.fill(); }
    if (i.yazi) for (const u of [0.0, 0.5, 1.0]) { c.save(); c.translate(X(u), Y(0.128)); c.rotate(-Math.PI / 2); word(c, i.yazi, 0, 0, w * 0.10, { fill: inkOn(a) }); c.restore(); } // iki yanda, aşağıdan yukarıya
    c.fillStyle = mix(a, '#000000', 0.5) + '22'; for (let k = 0; k < 40; k++) c.fillRect(w * k / 40, Y(UST), Math.max(1, w / 110), Y(ALT) - Y(UST)); // fitil
  },
};

/** Kemerin çevresinde kumaşın en çok ne kadar açılabileceği: gövdenin yarıçap haritasından (meta.bel). */
function cinch({ y: [y0, dy], c, r }, at, half) {
  const n = r[0].length, m = r.length; return p => {
    const f = Math.max(0, Math.min(m - 1.001, (p[1] - y0) / dy)), i = Math.floor(f), t = f - i, z0 = c[i] + (c[i + 1] - c[i]) * t, x = p[0], z = p[2] - z0, l = Math.hypot(x, z), off = Math.max(0, Math.abs(p[1] - at) - half); if (off > 0.05 || l < 0.03) return;
    const a = ((Math.atan2(x, z) + Math.PI) / (2 * Math.PI) * n) % n, j = Math.floor(a), u = a - j, q = k => r[k][j % n] + (r[k][(j + 1) % n] - r[k][j % n]) * u, lim = q(i) + (q(i + 1) - q(i)) * t + 0.0065 + off * 0.62 + 6 * Math.max(0, off - 0.034) ** 1.5; if (l > lim && l < lim + 0.07) { /* ötesi kolun kumaşıdır */ p[0] = x * lim / l; p[2] = z0 + z * lim / l; }
  };
}
const belt = {};
/** Formanın çanta ve boyunluk altında bastırılması: { alt, dur: göğüslük altındaki biçimler, k(x, y, z): nerede ne kadar, pull(p): kemer }. Göğüslük zaten bastırıyorsa yalnız kemer. */
export function fit(g) {
  const bag = g.bag?.style, neck = worn(g.neck), hard = plated(g), on = !hard && (bag === 'sirt' || neck), pull = bag === 'bel' || (bag === 'sirt' && !hard) ? (belt[bag] ||= cinch(pack('canta').meta.bel, ...(bag === 'bel' ? [1.036, 0.016] : [1.094, 0.012]))) : null; if (!on && !pull) return null;
  const strap = (x, y, z) => 0.82 * (1 - ease(0.0, -0.05, z) * ease(1.405, 1.345, y)), ring = (x, y, z) => 0.70 * ease(0.125, 0.045, Math.abs(x)) * ease(1.26, 1.32, y);
  return { alt: on ? 'gogus' : null, dur: on ? 'durg' : null, k: bag === 'sirt' ? strap : ring, pull };
}
