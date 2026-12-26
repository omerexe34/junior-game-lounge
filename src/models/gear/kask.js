/** Tam kask boyası. Çizim uzayı (a ileri, b yukarı): yandan bakan eş uzaklıklı daire, birim ≈ 20 cm (üreten: tools/models/gear/kask.py). Paneller META'dan gelir, renkler onların kenarını izler. */
import { dark, glow, inkOn, light, lum, mix, word } from './boya.js';

const model = i => (i.carbon ? 'karbon' : i.id?.startsWith('he_ff') ? 'siper' : 'zirve'), NAME = { siper: 'VULPA', zirve: 'SMYTHE', karbon: 'VULPA' };
const visorTone = i => (i.motif === 'yaris' ? i.colors[1] : i.carbon ? i.colors[0] : i.motif === 'simsek' ? i.colors[1] : i.motif === 'dalga' ? dark(i.colors[0], 0.25) : i.colors[i.id === 'he_dh' ? 0 : 1]);

export function trace(c, P) { c.beginPath(); const n = P.length, m = i => [(P[i % n][0] + P[(i + 1) % n][0]) / 2, (P[i % n][1] + P[(i + 1) % n][1]) / 2]; let near = q => q; const s = m(n - 1); c.moveTo(s[0], s[1]); for (let i = 0; i < n; i++) { const e = near(m(i)); c.quadraticCurveTo(P[i][0], P[i][1], e[0], e[1]); } c.closePath(); }
const sharp = (c, P) => { c.beginPath(); P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
/** Kuyruklu dalga: merkez çizgisi boyunca kalınlığı değişen şerit. L: [[a, b, yarı kalınlık]...] */
export function ribbon(c, L, col) {
  const pts = [], N = 40; for (let i = 0; i <= N; i++) { const t = i / N * (L.length - 1), k = Math.min(Math.floor(t), L.length - 2), f = t - k, g = j => L[Math.max(0, Math.min(L.length - 1, j))], cr = q => { const [p0, p1, p2, p3] = [g(k - 1)[q], g(k)[q], g(k + 1)[q], g(k + 2)[q]]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }; pts.push([cr(0), cr(1), Math.max(0, cr(2))]); }
  const up = [], dn = []; pts.forEach(([x, y, w], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; up.push([x + nx * w, y + ny * w]); dn.push([x - nx * w, y - ny * w]); }); sharp(c, [...up, ...dn.reverse()]); c.fillStyle = col; c.fill();
}

/** Gözlük kayışı: sol kulaktan enseye, sağ kulağa. kare: atlastaki [x, y, g, y]. */
export function paintStrap(c, kare, W, H, g) { const [x, y, w, h] = kare, fr = g.goggles.frame || '#22252a', ln = g.goggles.lens || '#d9532c', L = lum(fr) > 0.5, X = x * W, Y = (1 - y - h) * H, w1 = w * W, h1 = h * H; c.save(); c.beginPath(); c.rect(X - 1, Y - 1, w1 + 2, h1 + 2); c.clip(); c.fillStyle = fr; c.fillRect(X - 1, Y - 1, w1 + 2, h1 + 2); const st = lum(ln) > 0.8 && L ? '#17181a' : ln; c.fillStyle = st; c.fillRect(X, Y + h1 * 0.10, w1, h1 * 0.09); c.fillRect(X, Y + h1 * 0.81, w1, h1 * 0.09); c.fillStyle = L ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.08)'; for (let q = 0; q < w1; q += 3) c.fillRect(X + q, Y, 1, h1);
      for (const [q, t] of [[0.23, 'JUNIOR'], [0.5, 'KIYI'], [0.77, 'JUNIOR']]) word(c, t, X + w1 * q, Y + h1 * 0.5, h1 * 0.42, { fill: L ? '#17181a' : '#f4efe2', skew: 0.18 }); c.restore(); }

// Üst şeritler arka egzoz deliğinin önünde biter (a = -0.58), ensede iki deliğin arasında sürer: yazıyı da şeridi de delik kesmez.
const MOTIF = {
  duz(c, i, M, [a, b]) {
    const [tac, yanak, kanat] = M.panel, deep = '#141518';
    if (yanak) { trace(c, yanak); c.fillStyle = b; c.fill(); trace(c, kanat); c.fillStyle = b; c.fill(); ribbon(c, [[0.62, 0.30, 0], [0.30, 0.205, 0.016], [-0.10, 0.175, 0.020], [-0.52, 0.205, 0.017], [-0.74, 0.226, 0.012], [-1.0, 0.272, 0.009]], deep); ribbon(c, [[0.60, -0.50, 0.006], [0.20, -0.455, 0.013], [-0.20, -0.385, 0.012], [-0.62, -0.26, 0]], deep); }
    else { ribbon(c, [[0.70, -0.47, 0.055], [0.30, -0.36, 0.050], [-0.10, -0.26, 0.040], [-0.50, -0.20, 0.022], [-0.92, -0.20, 0.004]], b); ribbon(c, [[0.42, -0.255, 0.004], [0.10, -0.235, 0.013], [-0.40, -0.155, 0.012], [-0.92, -0.13, 0.003]], light(b, 0.35)); ribbon(c, [[0.52, 0.285, 0.004], [0.20, 0.296, 0.046], [-0.20, 0.320, 0.062], [-0.48, 0.338, 0.060], [-0.575, 0.344, 0.056]], b); ribbon(c, [[-0.785, 0.365, 0.048], [-1.0, 0.395, 0.044]], b); ribbon(c, [[0.36, 0.220, 0.003], [-0.15, 0.226, 0.010], [-0.70, 0.238, 0.009], [-1.0, 0.275, 0.007]], light(b, 0.35)); }
  },
  dalga(c, i, M, [a, b]) {
    const [t1, t2, t3] = [mix(a, b, 0.42), b, light(b, 0.55)];
    ribbon(c, [[0.86, -0.42, 0.10], [0.45, -0.40, 0.095], [0.05, -0.33, 0.085], [-0.40, -0.16, 0.10], [-0.80, 0.02, 0.10], [-1.0, 0.08, 0.11]], t1); ribbon(c, [[0.90, -0.50, 0.075], [0.42, -0.455, 0.055], [0, -0.36, 0.050], [-0.42, -0.205, 0.055], [-0.80, -0.04, 0.048], [-1.0, 0.01, 0.055]], t2); ribbon(c, [[0.72, -0.40, 0.004], [0.30, -0.33, 0.012], [-0.15, -0.21, 0.014], [-0.60, -0.01, 0.018], [-1.0, 0.15, 0.010]], t3);
    ribbon(c, [[0.62, 0.36, 0.02], [0.22, 0.33, 0.07], [-0.15, 0.352, 0.088], [-0.45, 0.340, 0.074], [-0.580, 0.332, 0.058]], t1); ribbon(c, [[0.40, 0.34, 0], [0.05, 0.345, 0.044], [-0.28, 0.350, 0.056], [-0.580, 0.338, 0.036]], t2); ribbon(c, [[0.24, 0.42, 0], [-0.14, 0.452, 0.010], [-0.45, 0.428, 0.010], [-0.585, 0.405, 0.005]], t3); ribbon(c, [[-0.785, 0.360, 0.062], [-1.0, 0.390, 0.056]], t1); ribbon(c, [[-0.785, 0.362, 0.034], [-1.0, 0.394, 0.030]], t2);
  },
  simsek(c, i, M, [a, b]) {
    const d = lum(a) > 0.5 ? '#ffffff' : light(b, 0.5), bolt = (P, f) => { sharp(c, P); c.fillStyle = f; c.fill(); };
    bolt([[0.62, 0.42], [0.10, 0.268], [0.16, 0.340], [-0.36, 0.258], [-0.30, 0.325], [-0.592, 0.285], [-0.562, 0.448], [-0.32, 0.478], [-0.38, 0.418], [0.02, 0.525], [-0.04, 0.445]], b); bolt([[-0.785, 0.290], [-1.0, 0.350], [-1.0, 0.475], [-0.765, 0.410]], b); bolt([[0.50, 0.345], [0.12, 0.238], [0.17, 0.298], [-0.30, 0.212], [-0.24, 0.262], [-0.98, 0.240], [-0.22, 0.288], [-0.28, 0.236], [0.20, 0.328], [0.15, 0.278]], d);
    bolt([[0.80, -0.62], [0.52, -0.33], [0.42, -0.42], [0.10, -0.20], [0.06, -0.30], [-0.40, -0.08], [-0.38, -0.17], [-1.0, 0.05], [-0.40, -0.30], [-0.40, -0.21], [0.02, -0.44], [0.04, -0.35], [0.40, -0.60], [0.44, -0.50]], b); bolt([[0.56, -0.42], [0.42, -0.47], [0.05, -0.27], [0.02, -0.36], [-0.42, -0.16], [-0.41, -0.22], [-0.95, 0.0], [-0.43, -0.265], [-0.44, -0.205], [0.0, -0.40], [0.03, -0.315], [0.40, -0.52]], d);
  },
  yaris(c, i, M, [a, b]) {
    const [tac, yanak, kanat] = M.panel, red = '#d9382c'; if (yanak) { trace(c, yanak); c.fillStyle = b; c.fill(); }
    ribbon(c, [[0.66, 0.35, 0.018], [0.20, 0.292, 0.046], [-0.25, 0.334, 0.064], [-0.48, 0.350, 0.062], [-0.580, 0.356, 0.060]], b); ribbon(c, [[-0.785, 0.375, 0.050], [-1.0, 0.400, 0.046]], b); ribbon(c, [[0.66, 0.30, 0.004], [0.20, 0.220, 0.011], [-0.30, 0.232, 0.012], [-0.70, 0.232, 0.010], [-1.0, 0.278, 0.009]], red); ribbon(c, [[0.52, 0.455, 0.006], [0.10, 0.415, 0.011], [-0.25, 0.432, 0.012], [-0.592, 0.455, 0.010]], red); ribbon(c, [[-0.765, 0.475, 0.010], [-1.0, 0.505, 0.009]], red); ribbon(c, [[0.62, -0.53, 0.006], [0.20, -0.465, 0.013], [-0.22, -0.39, 0.012], [-0.66, -0.25, 0]], red);
  },
};

export default {
  pack: 'kask', box: [0, 0.5, 0.5, 0.5],
  parts: (i, g) => (i.style === 'full' ? [[model(i)], ...(g.goggles.style !== 'none' ? [[model(i) + '.kayis']] : [])] : []),
  mats: (i, g) => {
    const [a] = i.colors || ['#22252a'], k = i.carbon ? 2 : 1; return { shell: { color: a, rough: i.carbon ? 0.4 : 0.3, coat: i.carbon ? 0.55 : 1, kind: k, freq: 520 }, shellB: { color: visorTone(i), rough: i.carbon ? 0.4 : 0.34, coat: i.carbon ? 0.45 : 0.8, kind: i.carbon ? 2 : 1, freq: 520 }, liner: { color: '#2c2f35', rough: 0.95 }, rubber: { color: '#0e0f11', rough: 0.75 }, pad: { color: '#1f2125', rough: 0.95 }, plastic: { color: '#151619', rough: 0.55 }, mesh: { color: '#25272b', rough: 0.6, metal: 0.5, kind: 5, freq: 330 }, metal: { color: '#b9bec4', rough: 0.28, metal: 1 }, strap: { color: g.goggles?.frame || '#22252a', rough: 0.85, kind: 1 } };
  },
  paint(c, i, W, H, meta, g) {
    const m = model(i), M = meta[m], K = meta.kare, [a, b] = i.colors, R = K.r * W, ink = inkOn(a), tone = lum(a) < 0.2 ? light(a, 0.10) : dark(a, 0.38);
    for (const s of [0, 1]) {
      const [cx, cy] = K.daire[s], X = cx * W, Y = (1 - cy) * H, f = s ? 1 : -1; c.save(); c.beginPath(); c.rect(s * W / 2, 0, W / 2, H / 2); c.clip();
      c.save(); c.translate(X, Y); c.scale(R * f, -R);
      if (!i.carbon) { const q = c.createLinearGradient(0, 0.95, 0, -0.7); q.addColorStop(0, light(a, 0.10)); q.addColorStop(0.45, a); q.addColorStop(1, dark(a, 0.16)); c.fillStyle = q; c.fillRect(-1.05, -1.05, 2.1, 2.1); }
      (MOTIF[i.motif] || MOTIF.duz)(c, i, M, i.colors); c.lineJoin = 'round'; M.panel.forEach((P, n) => { trace(c, P); c.strokeStyle = n > 2 ? b : 'rgba(0,0,0,.42)'; c.lineWidth = n > 2 ? 0.012 : 0.007; c.stroke(); }); c.restore();
      const at = (x, y, rot, fn) => { c.save(); c.translate(X + x * f * R, Y - y * R); c.rotate(rot * f); c.scale(R, R); fn(); c.restore(); }, wing = m === 'siper' ? [-0.28, 0.326, -0.05] : m === 'karbon' ? [-0.235, 0.343, -0.02] : [-0.25, 0.348, -0.05], on = i.motif === 'dalga' ? light(b, 0.75) : i.motif === 'simsek' ? (lum(a) > 0.5 ? '#17181a' : '#fbf7ee') : inkOn(b);
      at(...wing, () => word(c, NAME[m], 0, 0, m === 'siper' || i.motif === 'yaris' ? 0.080 : 0.094, { fill: on, skew: 0.18, stroke: i.motif === 'simsek' || i.motif === 'dalga' ? dark(a, 0.3) : null, lw: 0.010, max: 0.42 })); at(0.355, -0.352, 0.27, () => word(c, NAME[m], 0, 0, 0.062, { fill: on, skew: 0.18, stroke: i.motif === 'simsek' || i.motif === 'dalga' ? dark(a, 0.3) : null, lw: 0.008, max: 0.30 }));
      at(-0.30, 0.028, -0.09, () => word(c, 'JUNIOR', 0, 0, 0.034, { fill: ink, skew: 0.18 })); if (i.carbon) at(0.34, 0.265, 0.24, () => word(c, 'KARBON', 0, 0, 0.026, { fill: b, set: 'text' })); if (m !== 'siper') at(0.30, 0.235, 0.24, () => { if (!i.carbon) word(c, 'DH', 0, 0, 0.036, { fill: ink, skew: 0.18 }); }); c.restore();
    }
    // siperlik: tuvalde yukarısı ön; yazı karşıdan bakana düz
    { const [x, y, w, h] = K.siper, vt = visorTone(i), vi = inkOn(vt), sx = w * W / (2 * K.su), sy = h * H / (K.sz[1] - K.sz[0]), zf = M.on; c.save(); c.beginPath(); c.rect(x * W, (1 - y - h) * H, w * W, h * H); c.clip(); c.translate((x + w / 2) * W, (1 - y - h) * H); c.scale(sx, sy); const z = v => K.sz[1] - v, P = (pts, col) => { for (const f of [1, -1]) { c.fillStyle = col; c.beginPath(); pts.forEach(([u, v], j) => (j ? c.lineTo(u * f, z(v)) : c.moveTo(u * f, z(v)))); c.closePath(); c.fill(); } };
      if (!i.carbon) { const q = c.createLinearGradient(0, 0, 0, 0.27); q.addColorStop(0, light(vt, 0.06)); q.addColorStop(1, dark(vt, 0.14)); c.fillStyle = q; c.fillRect(-0.2, 0, 0.4, 0.3); } const s1 = i.motif === 'yaris' ? a : i.motif === 'simsek' ? (lum(vt) > 0.35 ? '#17181a' : a) : vt === b ? a : b, s2 = i.motif === 'yaris' ? '#d9382c' : i.motif === 'dalga' ? light(b, 0.5) : lum(s1) > 0.5 ? '#17181a' : light(s1, 0.4);
      if (i.motif === 'simsek') P([[0.020, zf + 0.01], [0.046, zf - 0.055], [0.034, zf - 0.050], [0.070, 0.120], [0.100, 0.085], [0.150, 0.060], [0.150, 0.095], [0.090, 0.125], [0.064, zf - 0.075], [0.076, zf - 0.080], [0.052, zf + 0.01]], s1); else { P([[0.030, zf + 0.01], [0.052, 0.180], [0.066, 0.115], [0.110, 0.080], [0.190, 0.050], [0.190, 0.085], [0.118, 0.106], [0.086, 0.130], [0.072, 0.190], [0.062, zf + 0.01]], s1); P([[0.066, zf + 0.01], [0.0755, 0.190], [0.089, 0.136], [0.120, 0.111], [0.190, 0.090], [0.190, 0.098], [0.122, 0.118], [0.093, 0.142], [0.080, 0.192], [0.071, zf + 0.01]], s2); }
      c.translate(0, z(zf - 0.034)); c.scale(1, sx / sy); c.rotate(Math.PI); word(c, NAME[m], 0, 0, 0.0145, { fill: vi, skew: 0.18, max: 0.064 }); c.restore(); }
    paintStrap(c, K.kayis, W, H, g);
  },
};
