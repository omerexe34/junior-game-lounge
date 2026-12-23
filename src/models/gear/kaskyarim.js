/** Açık başlıkların boyası: kabuk kask, bere ve kep (üreten: tools/models/gear/kaskyarim.py). Kask, tam kaskla aynı yan resim dairelerini kullanır (a ileri, b yukarı). */
import { dark, glow, grain, inkOn, light, line, lum, mix, offset, word } from './boya.js';
import { paintStrap, ribbon } from './kask.js';

const model = i => (i.style === 'half' ? 'yarim' : i.hat === 'cap' ? 'kep' : 'bere'), worn = g => g.goggles.style !== 'none';
export default {
  pack: 'kaskyarim', box: [0, 0.5, 0.5, 0.5],
  parts: (i, g) => (i.style === 'full' ? [] : [[model(i), model(i) === 'kep' && worn(g) ? 'ters' : null], ...(worn(g) ? [[model(i) + '.kayis']] : [])]), // gözlükle kep ters giyilir: siperlik çerçeveye değmez
  mats: (i, g) => {
    const [a, b] = i.colors || ['#33475b', '#e9e2d0']; return {
      shell: { color: a, rough: 0.34, coat: 0.7, kind: 1 }, foam: { color: '#1c1d20', rough: 0.95 }, rubber: { color: '#101113', rough: 0.75 }, metal: { color: '#b9bec4', rough: 0.3, metal: 1 }, buckle: { color: '#121316', rough: 0.5 }, strap: { color: g.goggles.frame || '#1a1b1e', rough: 0.85, kind: 1 }, velcro: { color: '#1a1b1e', rough: 0.88 },
      knit: { color: a, rough: 0.95, kind: 4, freq: 250 }, knitB: { color: b, rough: 0.95, kind: 4, freq: 250 }, label: { color: b, rough: 0.8, kind: 1 }, canvas: { color: a, rough: 0.92, kind: 1 }, padB: { color: mix(a, '#0b1a14', 0.55), rough: 0.95 }, liner: { color: '#1f2125', rough: 0.95 },
    };
  },
  paint(c, i, W, H, meta, g) {
    const m = model(i), [a, b] = i.colors, ink = inkOn(a), seam = lum(a) < 0.3 ? light(a, 0.30) : dark(a, 0.30), rect = ([x, y, w, h]) => [x * W, (1 - y - h) * H, w * W, h * H], clip = r => { c.save(); c.beginPath(); c.rect(r[0] - 2, r[1] - 2, r[2] + 4, r[3] + 4); c.clip(); };
    if (m === 'yarim') for (const s of [0, 1]) {
      const [cx, cy] = meta.daire[s], X = cx * W, Y = (1 - cy) * H, R = meta.r * W, f = s ? 1 : -1; c.save(); c.beginPath(); c.rect(s * W / 2, 0, W / 2, H / 2); c.clip(); c.save(); c.translate(X, Y); c.scale(R * f, -R);
      const q = c.createLinearGradient(0, 0.95, 0, -0.5); q.addColorStop(0, light(a, 0.07)); q.addColorStop(1, dark(a, 0.12)); c.fillStyle = q; c.fillRect(-1.05, -1.05, 2.1, 2.1);
      ribbon(c, [[0.98, 0.330, 0.030], [0.60, 0.270, 0.040], [0.10, 0.215, 0.050], [-0.40, 0.200, 0.050], [-0.98, 0.260, 0.036]], b); ribbon(c, [[0.98, 0.395, 0.006], [0.60, 0.338, 0.008], [0.10, 0.294, 0.010], [-0.40, 0.280, 0.010], [-0.98, 0.325, 0.008]], mix(b, a, 0.25)); c.restore();
      c.save(); c.translate(X - 0.16 * f * R, Y - 0.206 * R); c.rotate(0.02 * f); c.scale(R, R); word(c, 'KABUK', 0, 0, 0.066, { fill: inkOn(b), skew: 0.16 }); c.restore(); c.restore();
    } else if (m === 'kep') {
      const T = rect(meta.tepe), S = rect(meta.siper), px = T[2] / 0.616, K = T[3] / 0.150, at = (deg, k) => [T[0] + T[2] * (deg / 360 + 0.5), T[1] + T[3] * (1 - k)]; clip(T); c.fillStyle = a; c.fillRect(T[0] - 2, T[1] - 2, T[2] + 4, T[3] + 4); grain(c, T[0], T[1], T[2], T[3], { a: 0.5 });
      for (const d of [-180, -120, -60, 0, 60, 120, 180]) { const [x] = at(d, 0); c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(x - 0.0011 * px, T[1], 0.0022 * px, T[3]); for (const o of [-0.0042, 0.0042]) line(c, [[x + o * px, T[1] + T[3] * 0.06], [x + o * px, T[1] + T[3]]], 0.0009 * px, seam, { dash: [0.0024 * K, 0.0014 * K] }); }
      for (const d of [-150, -90, -30, 30, 90, 150]) { const [x, y] = at(d, 0.62); c.save(); c.translate(x, y); c.scale(px * 1.7, K); c.lineWidth = 0.0014; c.strokeStyle = seam; c.fillStyle = 'rgba(0,0,0,.65)'; c.beginPath(); c.arc(0, 0, 0.0030, 0, 7); c.fill(); c.stroke(); c.restore(); }
      { const y = at(0, 0.055)[1]; line(c, [[T[0], y], [T[0] + T[2], y]], 0.0009 * K, seam, { dash: [0.0024 * px, 0.0014 * px] }); const [x, yy] = at(0, worn(g) ? 0.45 : 0.315); c.save(); c.translate(x, yy); c.scale(px * 1.22, K); word(c, 'KIYI', 0, 0, 0.0265, { fill: b, stroke: dark(a, 0.35), lw: 0.0016, skew: 0.12 }); line(c, [[-0.030, 0.0215], [0.027, 0.0195]], 0.0030, b); c.restore(); for (const d of [-180, 180]) { const [u, v] = at(d, 0.19); c.save(); c.translate(u, v); c.scale(px * 1.1, K); word(c, 'JUNIOR', 0, 0, 0.0105, { fill: b, skew: 0.12 }); c.restore(); } } c.restore(); // arkadaki küçük nakış dikişin iki yanına bölünür
      clip(S); c.fillStyle = a; c.fillRect(S[0] - 2, S[1] - 2, S[2] + 4, S[3] + 4); grain(c, S[0], S[1], S[2], S[3], { a: 0.5 }); { const sx = S[2] / (2 * meta.spx), sy = S[3] / (meta.spz[1] - meta.spz[0]), X = u => S[0] + S[2] / 2 + u * sx, Y = z => S[1] + S[3] - (z - meta.spz[0]) * sy; for (let k = 0; k < 6; k++) line(c, offset(meta.sip, -(0.005 + 0.0085 * k)).filter(q => q[1] > 0.112 + 0.006 * k).map(([u, z]) => [X(u), Y(z)]), 0.0009 * sx, seam, { dash: [0.0024 * sx, 0.0014 * sx] }); } c.restore();
    } else { const E = rect(meta.etiket); clip(E); c.fillStyle = b; c.fillRect(E[0] - 2, E[1] - 2, E[2] + 4, E[3] + 4); const k = inkOn(b), u = E[2] / 0.036, v = E[3] / 0.018; c.translate(E[0] + E[2] / 2, E[1] + E[3] / 2); c.scale(u, v); word(c, 'KIYI', 0, 0, 0.0088, { fill: lum(a) < 0.55 ? a : k, skew: 0.12 }); line(c, [[-0.0165, -0.0075], [0.0165, -0.0075], [0.0165, 0.0075], [-0.0165, 0.0075]], 0.0006, k, { dash: [0.0016, 0.0010], close: true, a: 0.6 }); c.restore(); }
    if (worn(g)) paintStrap(c, meta.kayis, W, H, g); else { const [x, y, w, h] = rect(meta.kayis); c.fillStyle = '#1a1b1e'; c.fillRect(x - 1, y - 1, w + 2, h + 2); }
  },
};
