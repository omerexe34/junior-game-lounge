/** Eldiven boyası: avuç koyu sentetik deri, el sırtı renkli örgü, mafsalda esnek paneller. Sol yarı sol el; sağ el u ekseninde aynası (yazı iki elde de düz). */
import { dark, grain, inkOn, light, lum, mix, word } from './boya.js';

export default {
  pack: 'eldiven', box: [0.5, 0.25, 0.5, 0.25],
  parts: i => (i.style === 'none' ? [] : [['eldiven']]),
  mats: i => { const [a, b] = i.colors || ['#22252a', '#6a6f76'], k = lum(a) < 0.2 ? light(a, 0.10) : dark(a, 0.45); return { leather: { color: a, rough: 0.82, kind: 1 }, canvas: { color: lum(a) < 0.2 ? '#17181b' : '#1d1f23', rough: 0.95, kind: 4, freq: 300 }, strap: { color: b, rough: 0.7 }, plate: { color: lum(b) > 0.75 ? k : b, rough: 0.42, coat: 0.3 }, plateB: { color: lum(b) > 0.75 ? k : b, rough: 0.55 } }; },
  paint(c, i, W, H, meta) {
    const [a, b] = i.colors || ['#22252a', '#6a6f76'], palm = lum(a) < 0.2 ? '#2a2d32' : '#1b1d20', st = lum(palm) > 0.3 ? '#17181a' : '#6b7078', M = meta, S = M.sirt, ink = inkOn(a);
    for (const s of [0, 1]) {
      c.save(); c.beginPath(); c.rect(s * W / 2, 0, W / 2, H); c.clip(); const X = u => (s ? 1.5 - u - 0.5 + 0.0 : u) * W, U = u => (s ? W * (1 - u) : W * u), Y = v => (1 - v) * H; void X;
      c.fillStyle = a; c.fillRect(s * W / 2, 0, W / 2, H); grain(c, s * W / 2, 0, W / 2, H, { a: 0.45 }); const mm = H * Math.hypot(S.y[0] * W / H, S.y[1]) / 1000; // 1 mm kaç piksel
      c.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < H; y += 2.1 * mm) for (let x = s * W / 2 + (Math.round(y / 2.1 / mm) % 2) * 1.05 * mm; x < (s + 1) * W / 2; x += 2.1 * mm) c.fillRect(x, y, 0.9 * mm, 0.9 * mm); // delikli örgü
      /** El sırtı çatkısı: x başparmak yanı, y parmak uçlarına (metre). */
      const back = fn => { c.save(); const sx = s ? -1 : 1; c.transform(S.x[0] * W * sx, -S.x[1] * H, -S.y[0] * W * sx, S.y[1] * H, U(S.o[0]), Y(S.o[1])); fn(); c.restore(); };
      const joint = (p, q, k, w, col) => { const x0 = U(p[0]), y0 = Y(p[1]), x1 = U(q[0]), y1 = Y(q[1]), l = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / l, dy = (y1 - y0) / l, n = 4; for (let j = 0; j < n; j++) { const e = (j - (n - 1) / 2) * 2.3 * mm, cx = x0 + (x1 - x0) * k + dx * e, cy = y0 + (y1 - y0) * k + dy * e; c.strokeStyle = col; c.lineWidth = 1.1 * mm; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - dy * w * mm, cy + dx * w * mm); c.lineTo(cx + dy * w * mm, cy - dx * w * mm); c.stroke(); } };
      back(() => { c.fillStyle = mix(a, b, lum(b) > 0.75 ? 0.9 : 0.85); c.beginPath(); c.moveTo(-0.045, 0.004); c.lineTo(0.045, 0.026); c.lineTo(0.045, 0.034); c.lineTo(-0.045, 0.012); c.fill(); c.beginPath(); c.moveTo(-0.045, -0.006); c.lineTo(0.045, 0.016); c.lineTo(0.045, 0.019); c.lineTo(-0.045, -0.003); c.fill(); }); // y aşağı: bileğe doğru
      for (const e of M.eklem) { joint(e[0], e[1], 1, 5.6, dark(a, 0.4)); joint(e[1], e[2], 1, 4.8, dark(a, 0.4)); }
      for (const P of M.avuc) { c.beginPath(); P.forEach(([u, v], k) => (k ? c.lineTo(U(u), Y(v)) : c.moveTo(U(u), Y(v)))); c.closePath(); c.fillStyle = palm; c.fill(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1.3 * mm; c.stroke(); c.save(); c.clip(); c.strokeStyle = st; c.lineWidth = Math.max(1, 0.7 * mm); c.setLineDash([2.2 * mm, 1.3 * mm]); c.lineWidth = 5.4 * mm; c.globalAlpha = 0; c.stroke(); c.restore(); }
      back(() => { c.scale(s ? -1 : 1, 1); word(c, 'KIYI', 0, -0.012, 0.0115, { fill: ink, skew: 0.16 }); }); c.restore();
    }
  },
};
