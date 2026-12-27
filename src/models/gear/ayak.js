/** Ayakkabı ve çorap boyası. Resim uzayı (z, θ): z topuktan buruna, θ ayak ekseni çevresinde (+ dış yan). İki ayak aynı resmi paylaşır (sağ ayna), bu yüzden yazı yerine simge kullanılır. */
import { dark, grain, inkOn, light, lum, mix } from './boya.js';

const model = i => i.model || (i.id?.startsWith('sh_dh') ? 'dh' : i.id?.startsWith('sh_flat') ? 'flat' : i.id?.startsWith('sh_bez') ? 'bez' : 'spor');
const SOLE = { spor: i => ['#f3eddf', '#b07a45'], bez: i => [i.colors[1], '#a9743f'], flat: i => [lum(i.colors[1]) > 0.75 ? '#b98a55' : i.colors[1], '#a3713e'], dh: i => ['#2b2e33', '#8f6236'] };
export default {
  pack: 'ayak', box: [0, 0.25, 0.5, 0.25],
  parts: (i, g) => {
    const m = model(i), dh = m === 'dh', paca = dh && g.pants.style === 'jean' ? 'paca' : null, out = [[m, paca]]; if (dh) out.push(['dh.topuk', paca]); // botun bileği bol paçada içeri çekilir
    if (g.pants.style === 'short' && !dh) out.push([m + '.bag']); // düğüm yalnız şortla: uzun paçanın altında kalır
    return out; // çorap: canta.js
  },
  mats: (i, g) => {
    const m = model(i), [a, b] = i.colors, [s, t] = SOLE[m](i), w = m === 'bez' ? b : m === 'spor' ? '#efe9dc' : lum(a) < 0.3 ? (m === 'dh' ? light(b, 0.1) : '#d9d3c6') : lum(a) > 0.7 ? '#2b2e33' : '#efe9dc';
    return { leather: { color: a, rough: m === 'bez' ? 0.92 : m === 'dh' ? 0.6 : 0.82, kind: 1 }, leatherB: { color: a, rough: 0.9, kind: 1 }, liner: { color: m === 'spor' ? '#2b3040' : '#1d1f23', rough: 0.95 }, sole: { color: s, rough: 0.78 }, soleB: { color: t, rough: 0.85, kind: 1 }, lace: { color: w, rough: 0.9 }, metal: { color: '#aeb3b8', rough: 0.35, metal: 1 }, strap: { color: b, rough: 0.85, kind: 1 }, plateB: { color: b, rough: 0.55, coat: 0.15 } };
  },
  paint(c, i, W, H, meta) {
    const m = model(i), [a, b] = i.colors, [z0, z1] = meta.z, T = meta.t, P = meta.panel[m], U = W / 2, X = z => (z - z0) / (z1 - z0) * U, Y = t => (0.5 - t / T / 2) * H, K = U / (z1 - z0) / 1000, path = L => { c.beginPath(); L.forEach(([z, t], k) => (k ? c.lineTo(X(z), Y(t)) : c.moveTo(X(z), Y(t)))); c.closePath(); };
    const [burun, topuk, goz] = m === 'bez' ? [P[0], null, P[1]] : P, st = m === 'bez' ? b : lum(a) < 0.3 ? light(a, 0.42) : dark(a, 0.35), low = lum(a) < 0.2 ? light(a, 0.08) : dark(a, 0.2);
    /** Panel kenarı: gölge çizgisi, içinde çift dikiş. */
    const edge = L => { path(L); c.save(); c.clip(); c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 2.4 * K; c.stroke(); c.strokeStyle = st; c.lineWidth = Math.max(1, 0.9 * K); c.setLineDash([2.6 * K, 1.5 * K]); for (const d of [3.0, 5.4]) { c.save(); c.setLineDash([]); c.restore(); path(L.map(([z, t]) => { const q = L.reduce((s, p) => [s[0] + p[0] / L.length, s[1] + p[1] / L.length], [0, 0]); const dx = X(q[0]) - X(z), dy = Y(q[1]) - Y(t), l = Math.hypot(dx, dy) || 1; return [z + dx / l * d * K / (U / (z1 - z0)), t - dy / l * d * K / (H / T / 2)]; })); c.stroke(); } c.setLineDash([]); c.restore(); };
    c.save(); c.beginPath(); c.rect(0, 0, U, H); c.clip(); c.fillStyle = a; c.fillRect(0, 0, U, H); grain(c, 0, 0, U, H, { a: m === 'bez' ? 0.6 : 0.4 });
    const tiny = 2.4 * K < 1; /* uzaktaki sürücünün küçük tuvali (far-model.js): bir pikselden ince desen tek düz tondur, yirmi bin kare çizilmez */ if (m === 'spor' && tiny) { c.fillStyle = 'rgba(0,0,0,.03)'; c.fillRect(0, 0, U, H); } else if (m === 'spor') { c.fillStyle = 'rgba(0,0,0,.13)'; for (let y = 0; y < H; y += 2.4 * K) for (let x = (y / 2.4 / K) % 2 * 1.2 * K; x < U; x += 2.4 * K) c.fillRect(x, y, 1.1 * K, 1.1 * K); }
    for (const s of [1, -1]) { // yan simge: bir kalın, iki ince eğik şerit (flat, dh), kanat (spor)
      const bar = (z, w, col, lo = 88, hi = 34, lean = 0.030) => { path([[z, s * lo], [z + w, s * lo], [z + w - lean, s * hi], [z - lean, s * hi]]); c.fillStyle = col; c.fill(); };
      if (m === 'flat' || m === 'dh') { const col = m === 'dh' ? b : lum(b) > 0.4 ? b : light(a, 0.5); bar(0.026, 0.021, col, 92, 32); bar(0.053, 0.0062, col, 92, 31); bar(0.064, 0.0062, mix(col, a, 0.45), 92, 30); } else if (m === 'spor') { path([[0.118, s * 66], [0.060, s * 80], [0.010, s * 70], [-0.036, s * 40], [-0.030, s * 52], [0.004, s * 88], [0.066, s * 94]]); c.fillStyle = b; c.fill(); }
    }
    if (topuk) { path(topuk); c.fillStyle = m === 'spor' ? dark(a, 0.1) : m === 'dh' ? '#0f1012' : low; c.fill(); edge(topuk); } // oyunda ayakkabının en çok topuğu görünür: rengi oradan okunur
    path(goz); c.fillStyle = m === 'bez' ? a : low; c.fill(); edge(goz); path(burun); c.fillStyle = m === 'bez' || m === 'spor' ? b : m === 'dh' ? '#0f1012' : low; c.fill(); if (m !== 'bez') edge(burun); else { path(burun); c.strokeStyle = dark(b, 0.35); c.lineWidth = 1.2 * K; c.stroke(); }
    { // topuk oyuncunun hep gördüğü yerdir: ortada çekme şeridi, bileğin altında yumuşak gölge, fincanın üst kenarında ışık
      const w = m === 'dh' ? 0 : 9, zt = topuk ? topuk : [[0.016, 220], [0.006, 92], [-0.016, 62], [-0.036, 36], [-0.058, 14], [-0.058, -14], [-0.036, -36], [-0.016, -62], [0.006, -92], [0.016, -220]]; c.lineCap = 'round';
      if (w) { const g = c.createLinearGradient(X(-0.10), 0, X(-0.03), 0); g.addColorStop(0, b); g.addColorStop(1, dark(b, 0.12)); path([[-0.0860, w * 0.9], [-0.034, w], [-0.034, -w], [-0.0860, -w * 0.9], [-0.0880, 0]]); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.1 * K; c.stroke(); }
      c.beginPath(); zt.slice(1, -1).forEach(([z, t], k) => (k ? c.lineTo(X(z) + 1.6 * K, Y(t)) : c.moveTo(X(z) + 1.6 * K, Y(t)))); c.strokeStyle = light(a, 0.35); c.globalAlpha = 0.5; c.lineWidth = 1.1 * K; c.stroke(); c.globalAlpha = 1;
      for (const [x0, x1, k] of [[-0.080, -0.030, 0.30], [0.030, -0.005, 0.18]]) { const q = c.createLinearGradient(X(x0), 0, X(x1), 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, `rgba(0,0,0,${k})`); c.fillStyle = q; c.fillRect(Math.min(X(x0), X(x1)), Y(46), Math.abs(X(x1) - X(x0)), Y(-46) - Y(46)); }
    }
    path(meta.agiz); c.fillStyle = m === 'spor' ? b : m === 'dh' ? low : dark(a, 0.12); c.fill(); path([[0.010, 7], [0.010, -7], [-0.030, -7], [-0.030, 7]]); c.fillStyle = m === 'dh' || m === 'flat' ? b : inkOn(a); c.fill(); // dildeki etiket
    for (const s of [1, -1]) { const q = c.createLinearGradient(0, Y(s * 104), 0, Y(s * 74)); q.addColorStop(0, 'rgba(48,36,26,.62)'); q.addColorStop(0.45, 'rgba(60,48,34,.22)'); q.addColorStop(1, 'rgba(60,48,34,0)'); c.fillStyle = q; c.fillRect(0, Math.min(Y(s * 104), Y(s * 74)), U, Math.abs(Y(104) - Y(74))); } c.restore();
    // taban altı: altıgen dişler
    { const t = SOLE[m](i)[1]; c.save(); c.beginPath(); c.rect(U, H / 2, U, H / 2); c.clip(); c.fillStyle = dark(t, 0.28); c.fillRect(U, H / 2, U, H / 2); const r = 3.1 * K; c.fillStyle = light(t, 0.10); if (tiny) { c.globalAlpha = 0.45; c.fillRect(U, H / 2, U, H / 2); } else for (let y = H / 2, j = 0; y < H + r; y += r * 1.95, j++) for (let x = U + (j % 2) * r * 1.13; x < W + r; x += r * 2.26) { c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(x + Math.cos(k * 1.0472) * r * 0.86, y + Math.sin(k * 1.0472) * r * 0.86); c.fill(); } c.restore(); }
    // bilek bandı
    { const x = U + 0.04 * U, w = 0.92 * U, y = 0.08 * H, h = 0.30 * H; c.save(); c.beginPath(); c.rect(U, 0, U, H / 2); c.clip(); c.fillStyle = b; c.fillRect(U, 0, U, H / 2); const k = inkOn(b); c.fillStyle = k; c.fillRect(x, y + h * 0.10, w, h * 0.05); c.fillRect(x, y + h * 0.85, w, h * 0.05); for (let q = 0; q < 3; q++) { c.beginPath(); c.moveTo(x + w * (0.60 + q * 0.05), y + h * 0.75); c.lineTo(x + w * (0.625 + q * 0.05), y + h * 0.75); c.lineTo(x + w * (0.655 + q * 0.05), y + h * 0.25); c.lineTo(x + w * (0.63 + q * 0.05), y + h * 0.25); c.fill(); } c.restore(); }
  },
};
