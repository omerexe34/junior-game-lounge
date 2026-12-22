import { h } from './dom.js';
import { drawIcon } from './icons.js';

/** Harita işaret türleri: simge + zemin rengi. Bilinmeyen tür düz nokta olur. */
export const BLIP = {
  shop: ['shop', '#1747a6'], garage: ['garage', '#1747a6'], shuttle: ['bus', '#1747a6'], race: ['race', '#c8502b'], transfer: ['transfer', '#0e7f86'], score: ['star', '#c72a78'], scoreZone: ['star', '#c72a78'],
  delivery: ['box', '#8a5a2b'], simit: ['simit', '#b06a12'], marker: ['flag', '#14202b'], bike: ['bike', '#14202b'], objective: ['flag', '#e0a400'], checkpoint: ['flag', '#e0a400'], cafe: ['simit', '#8a5a2b'], start: ['flag', '#1747a6'],
};
const FAR = new Set(['objective', 'checkpoint', 'marker', 'bike']); // haritadan taşınca kenarda kalanlar

/** Levha biçimli işaret: beyaz konturlu dolu daire + simge. */
export function drawBlip(g, type, x, y, r, dim) {
  const [ic, color] = BLIP[type] || [null, '#14202b'];
  g.globalAlpha = dim ? 0.55 : 1; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = Math.max(1.5, r * 0.18); g.strokeStyle = '#fff'; g.stroke();
  if (ic && r > 5) drawIcon(g, ic, x, y, r * 1.25, '#fff'); g.globalAlpha = 1;
}
/** Oyuncu oku; a: tuvalde saat yönünde açı, 0 = yukarı. */
export function drawPlayer(g, x, y, s, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.78); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.72, s * 0.78); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = s * 0.5; g.strokeStyle = '#14202b'; g.stroke(); g.fillStyle = '#ffc629'; g.fill(); g.restore();
}

/** Haritanın kenar renkleri: dünya dışı, kıyıda deniz, karada toprak görünsün diye kenarlar dışarı uzatılır. */
const N = 24, edges = new WeakMap();
function edgeOf(m) {
  let e = edges.get(m.canvas); if (e) return e; const c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }), w = m.canvas.width, h = m.canvas.height, d = Math.round(w / 40); c.width = 2; c.height = N;
  q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(m.canvas, 0, 0, d, h, 0, 0, 1, N); q.drawImage(m.canvas, w - d, 0, d, h, 1, 0, 1, N);
  const row = y => { const a = q.getImageData(0, y, 2, 1).data; return `rgb(${[0, 1, 2].map(i => (a[i] + a[i + 4]) >> 1)})`; }; e = { c, top: row(0), bottom: row(N - 1) }; if (!m.busy) edges.set(m.canvas, e); return e;
}
/** Dünya dışını boyar. Bağlam dünya ölçeğinde olmalı; (ox, oz) haritanın sol üst köşesi. */
export function drawOutside(g, m, ox, oz, far = 260) {
  const e = edgeOf(m), w = m.x1 - m.x0, d = m.z1 - m.z0; g.fillStyle = e.top; g.fillRect(ox - far, oz - far, w + 2 * far, far + 1); g.fillStyle = e.bottom; g.fillRect(ox - far, oz + d - 1, w + 2 * far, far + 1);
  g.drawImage(e.c, 0, 0, 1, N, ox - far, oz, far + 1, d); g.drawImage(e.c, 1, 0, 1, N, ox + w - 1, oz, far + 1, d);
}

/** Köşedeki dönen harita: bakış yönü yukarıda. */
export function createMinimap(ctx) {
  const cv = h('canvas', { 'aria-hidden': 'true' }), g = cv.getContext('2d'); let size = 0, last = 0;
  function resize() {
    const w = cv.clientWidth; if (!w) return; const d = Math.min(2, devicePixelRatio || 1); size = w; cv.width = cv.height = Math.round(w * d); g.setTransform(d, 0, 0, d, 0, 0);
  }
  return {
    el: cv, resize,
    draw(s, now) {
      if (now - last < 33) return; last = now; if (!size) { resize(); if (!size) return; }
      const m = ctx.map, p = s.player, R = size / 2, yaw = s.camYaw ?? p.yaw, a = yaw - Math.PI, view = 62 + Math.min(40, (s.speed || 0) * 0.9), k = R / view; // görünen yarıçap (m)
      const ca = Math.cos(a), sa = Math.sin(a);
      g.save(); g.clearRect(0, 0, size, size); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip(); g.fillStyle = '#12a0a8'; g.fillRect(0, 0, size, size);
      g.translate(R, R); g.rotate(a); g.scale(k, k);
      if (m?.canvas) { g.imageSmoothingEnabled = true; drawOutside(g, m, m.x0 - p.x, m.z0 - p.z); g.drawImage(m.canvas, m.x0 - p.x, m.z0 - p.z, m.x1 - m.x0, m.z1 - m.z0); }
      g.restore(); g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip();
      const put = (type, wx, wz, dim) => {
        const dx = (wx - p.x) * k, dz = (wz - p.z) * k; let x = dx * ca - dz * sa, y = dx * sa + dz * ca; const l = Math.hypot(x, y), lim = R - 11;
        if (l > lim) { if (!FAR.has(type)) { if (l > R + 8) return; } else { x *= lim / l; y *= lim / l; } } drawBlip(g, type, R + x, R + y, 8, dim);
      };
      const B = s.blips; if (B) for (let i = 0; i < B.length; i++) put(B[i].type, B[i].x, B[i].z, B[i].done);
      if (s.marker) put('marker', s.marker.x, s.marker.z);
      if (s.objective && s.objective.x != null) put('objective', s.objective.x, s.objective.z);
      drawPlayer(g, R, R, 9, yaw - p.yaw);
      // kuzey harfi: dünyada -z
      const nx = R + sa * (R - 9), ny = R - ca * (R - 9); g.beginPath(); g.arc(nx, ny, 9, 0, 7); g.fillStyle = '#fff'; g.fill();
      g.font = '700 13px "Asap Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#c8502b'; g.fillText('K', nx, ny + 1);
      g.restore();
    },
  };
}
