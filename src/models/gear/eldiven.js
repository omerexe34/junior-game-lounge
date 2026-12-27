/**
 * Eldivenler. Yapı (item.model) hangi parçaların giyileceğini (tools/models/gear/eldiven.py) ve boyanın düzenini seçer: warden bantlı, ince yarış, file delikli patika, zirh mafsal kalkanlı iniş,
 * dolgu kapitone, kis kışlık, retro seksenlerin motokros eldiveni. colors: [el sırtı, vurgu, plaka ya da lastik]. Avuç koyu sentetik deridir.
 * Kare: sol yarı sol el; sağ el u ekseninde aynası (yazı iki elde de düz).
 */
import { dark, grain, inkOn, light, lum, mix, word } from './boya.js';

const OF = { warden: 'el', ince: 'el', file: 'el', zirh: 'el', dolgu: 'el', kis: 'kalin', retro: 'el' }, modelOf = i => (OF[i.model] ? i.model : 'warden');
/** El sırtı metre cinsindendir: x başparmak yanı, y bileğe doğru; mafsallar y -0.03'te. K: çizim yardımcıları (aşağıda). */
const DESIGN = {
  warden(K, a, b) { K.bar(0.004, 0.026, 0.008, mix(a, b, 0.85)); K.bar(-0.006, 0.016, 0.003, mix(a, b, 0.85)); K.word('ROX', 0, -0.012, 0.0115, { skew: 0.16 }); },
  ince(K, a, b) { for (let i = 0; i < 4; i++) K.finger(i, 0.35, 2.2, 21, b); K.tips(inkOn(b)); K.shape([[-0.060, 0.050], [-0.060, 0.006], [0.060, 0.030], [0.060, 0.050]], b); K.word(K.said[0], 0.001, -0.004, 0.0185, { skew: 0.14, max: 0.044 }); K.word(K.said[1], 0.002, 0.0135, 0.0046, { track: 26 }); },
  file(K, a, b) { K.holes(3.6, 1.5, 0.34); for (let i = 0; i < 4; i++) K.finger(i, 0.12, 0.42, 21, b); K.shape([[0.020, -0.050], [0.060, -0.050], [0.060, 0.050], [0.030, 0.050]], b); K.shape([[0.0165, -0.050], [0.0185, -0.050], [0.0285, 0.050], [0.0265, 0.050]], K.ink); K.word('LT', -0.006, 0.000, 0.0130, { skew: 0.12 }); },
  zirh(K, a, b) { K.shape([[-0.060, -0.014], [0.060, -0.022], [0.060, -0.006], [-0.060, 0.002]], b); K.shape([[-0.060, 0.006], [0.060, -0.002], [0.060, 0.001], [-0.060, 0.009]], b); for (let i = 0; i < 4; i++) K.finger(i, 0.9, 2.2, 21, dark(a, 0.35)); K.word('ROX', 0, 0.0155, 0.0125, { skew: 0.16 }); },
  dolgu(K, a, b) { for (let i = 0; i < 4; i++) K.finger(i, 0.05, 2.2, 21, b); K.shape([[-0.060, -0.060], [0.060, -0.060], [0.060, -0.034], [-0.060, -0.030]], b); },
  kis(K, a, b) { K.quilt(9.5, dark(a, 0.42)); for (let i = 0; i < 4; i++) K.finger(i, 0.95, 2.2, 23, b); K.label(0, 0.0005, 0.030, 0.017, K.c, '99%', 0.0095); },
  retro(K, a, b) { for (let i = 0; i < 4; i++) K.finger(i, 0.05, 2.2, 21, a); K.shape([[-0.060, 0.004], [0.060, 0.004], [0.060, 0.060], [-0.060, 0.060]], b); K.shape([[-0.060, -0.001], [0.060, -0.001], [0.060, 0.002], [-0.060, 0.002]], K.ink); },
};
/** Yüzeyler: parçadaki malzeme adı -> renk. */
function mats(i) {
  const [a, b, c = b] = i.colors || ['#22252a', '#6a6f76'], m = modelOf(i), k = lum(a) < 0.2 ? light(a, 0.10) : dark(a, 0.45), hard = lum(c) > 0.75 && m === 'warden' ? k : c, cuff = { color: i.cuff || (lum(a) < 0.2 ? '#17181b' : '#1d1f23'), rough: 0.95, kind: 4, freq: 300 };
  const deep = lum(hard) < 0.25 ? light(hard, 0.16) : dark(hard, 0.34), tpr = i.carbon ? { color: '#16171a', rough: 0.3, coat: 0.9, kind: 2, freq: 520 } : { color: hard, rough: 0.42, coat: 0.3 };
  return { leather: { color: a, rough: m === 'kis' ? 0.72 : 0.82, kind: 1 }, canvas: cuff, cloth: { color: a, rough: 0.74 }, strap: { color: m === 'warden' ? b : i.strap || (lum(a) < 0.2 ? '#101114' : dark(a, 0.62)), rough: 0.7 }, plate: tpr, plateB: m === 'kis' ? { color: c, rough: 0.6, kind: 1 } : { color: m === 'warden' ? hard : m === 'zirh' ? (i.carbon ? b : deep) : c, rough: 0.55 }, pad: { color: m === 'dolgu' ? c : mix(a, b, 0.5), rough: 0.78 }, leatherB: { color: b, rough: 0.6 }, rubber: { color: c, rough: 0.5, coat: 0.12 } };
}

export default {
  pack: 'eldiven', box: [0.5, 0.25, 0.5, 0.25], mats,
  parts: i => { const m = modelOf(i); return i.style === 'none' ? [] : [[OF[m]], [m]]; },
  paint(c, i, W, H, meta) {
    const [a, b, e2 = b] = i.colors || ['#22252a', '#6a6f76'], m = modelOf(i), palm = i.palm || (lum(a) < 0.2 ? '#2a2d32' : '#1b1d20'), M = meta, S = M.sirt, ink = i.ink || inkOn(a);
    for (const s of [0, 1]) {
      c.save(); c.beginPath(); c.rect(s * W / 2, 0, W / 2, H); c.clip(); const U = u => (s ? W * (1 - u) : W * u), Y = v => (1 - v) * H, mm = H * Math.hypot(S.y[0] * W / H, S.y[1]) / 1000; // 1 mm kaç piksel
      c.fillStyle = a; c.fillRect(s * W / 2, 0, W / 2, H); grain(c, s * W / 2, 0, W / 2, H, { a: 0.45 });
      const dots = (p, r, k) => { c.fillStyle = `rgba(0,0,0,${k})`; for (let y = 0, q = 0; y < H; y += p * mm, q++) for (let x = s * W / 2 + (q % 2) * p / 2 * mm; x < (s + 1) * W / 2; x += p * mm) { c.beginPath(); c.arc(x, y, r / 2 * mm, 0, 7); c.fill(); } };
      if (m !== 'kis' && m !== 'file') dots(2.1, 1.0, 0.17); // delikli örgü
      /** El sırtı çatkısı: x başparmak yanı, y bileğe doğru (metre). */
      const back = fn => { c.save(); const x = s ? -1 : 1; c.transform(S.x[0] * W * x, -S.x[1] * H, -S.y[0] * W * x, S.y[1] * H, U(S.o[0]), Y(S.o[1])); fn(); c.restore(); }, put = (t, x, y, h, o) => back(() => { c.translate(x, y); c.scale(s ? -1 : 1, 1); word(c, t, 0, 0, h, { fill: ink, ...o }); });
      const along = (q, t) => { const n = Math.min(1, Math.floor(t)), f = t - n, [p, r] = [q[n], q[n + 1]]; return [U(p[0] + (r[0] - p[0]) * f), Y(p[1] + (r[1] - p[1]) * f)]; };
      const K = {
        ink, c: e2, said: i.yazi || ['99%', 'RIDELITE'], holes: dots, word: put, shape: (pts, col) => back(() => { c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); }), bar: (y0, y1, w, col) => K.shape([[-0.045, y0], [0.045, y1], [0.045, y1 + w], [-0.045, y0 + w]], col),
        /** Parmağın t0..t1 arası (0 mafsal, 1 orta boğum, 2 uç boğum) boyanır. */
        finger(k, t0, t1, w, col) { const q = M.eklem[k]; c.strokeStyle = col; c.lineWidth = w * mm; c.lineCap = 'butt'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(...along(q, t0)); if (t0 < 1 && t1 > 1) c.lineTo(...along(q, 1)); c.lineTo(...along(q, t1)); c.stroke(); },
        /** Parmak ucunda kaydırmaz silikon çizgiler. */
        tips(col) { for (const q of M.eklem) for (const t of [1.42, 1.56, 1.70]) { const [x, y] = along(q, t), [x1, y1] = along(q, 1), l = Math.hypot(x - x1, y - y1) || 1, dx = (x - x1) / l, dy = (y - y1) / l; c.strokeStyle = col; c.lineWidth = 0.9 * mm; c.beginPath(); c.moveTo(x - dy * 3.6 * mm, y + dx * 3.6 * mm); c.lineTo(x + dx * 1.8 * mm, y + dy * 1.8 * mm); c.lineTo(x + dy * 3.6 * mm, y - dx * 3.6 * mm); c.stroke(); } },
        quilt(p, col) { back(() => { c.strokeStyle = col; c.lineWidth = 0.0009; for (let y = -0.06; y < 0.07; y += p / 1000) { c.beginPath(); c.moveTo(-0.07, y + 0.006); c.lineTo(0, y); c.lineTo(0.07, y + 0.006); c.stroke(); } }); },
        label(x, y, w, h, col, text, size) { K.shape([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]].map(([p, q]) => [p, q]), col); put(text, x, y, size, { fill: inkOn(col), skew: 0.14 }); },
      };
      const joint = (p, q, k, w, col) => { const x0 = U(p[0]), y0 = Y(p[1]), x1 = U(q[0]), y1 = Y(q[1]), l = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / l, dy = (y1 - y0) / l; for (let j = 0; j < 4; j++) { const e = (j - 1.5) * 2.3 * mm, cx = x0 + (x1 - x0) * k + dx * e, cy = y0 + (y1 - y0) * k + dy * e; c.strokeStyle = col; c.lineWidth = 1.1 * mm; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - dy * w * mm, cy + dx * w * mm); c.lineTo(cx + dy * w * mm, cy - dx * w * mm); c.stroke(); } };
      DESIGN[m](K, a, b);
      if (m === 'warden' || m === 'zirh') for (const e of M.eklem) { joint(e[0], e[1], 1, 5.6, dark(a, 0.4)); joint(e[1], e[2], 1, 4.8, dark(a, 0.4)); }
      for (const P of M.avuc) { c.beginPath(); P.forEach(([u, v], k) => (k ? c.lineTo(U(u), Y(v)) : c.moveTo(U(u), Y(v)))); c.closePath(); c.fillStyle = palm; c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,.13)'; c.setLineDash([2.2 * mm, 1.3 * mm]); c.lineWidth = 6.4 * mm; c.stroke(); c.setLineDash([]); c.strokeStyle = palm; c.lineWidth = 5.0 * mm; c.stroke(); c.restore(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1.3 * mm; c.stroke(); }
      c.restore();
    }
  },
};
