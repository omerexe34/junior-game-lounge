import { h } from './dom.js';
import { drawIcon } from './icons.js';

/** Harita işaret türleri: simge + zemin rengi. Bilinmeyen tür düz nokta olur. */
export const BLIP = {
  shop: ['shop', '#1747a6'], garage: ['garage', '#1747a6'], shuttle: ['bus', '#1747a6'], race: ['race', '#c8502b'], transfer: ['transfer', '#0e7f86'],
    score: ['star', '#c72a78'], scoreZone: ['star', '#c72a78'],
  delivery: ['box', '#8a5a2b'], simit: ['simit', '#b06a12'], marker: ['flag', '#14202b'], bike: ['bike', '#14202b'], objective: ['flag', '#e0a400'],
    checkpoint: ['flag', '#e0a400'], cafe: ['simit', '#8a5a2b'], start: ['flag', '#1747a6'],
};
const FAR = new Set(['objective', 'checkpoint', 'marker', 'bike']); // haritadan taşınca kenarda kalanlar

/** Levha biçimli işaret: beyaz konturlu dolu daire + simge. */
export function drawBlip(g, type, x, y, r, dim) {
  const [ic, color] = BLIP[type] || [null, '#14202b'];
  g.globalAlpha = dim ? 0.55 : 1; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = Math.max(1.5, r * 0.18);
  g.strokeStyle = '#fff'; g.stroke();
  if (ic && r > 5) drawIcon(g, ic, x, y, r * 1.25, '#fff'); g.globalAlpha = 1;
}
/** Oyuncu oku; a: tuvalde saat yönünde açı, 0 = yukarı. */
export function drawPlayer(g, x, y, s, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.78); g.lineTo(0, s * 0.36);
  g.lineTo(-s * 0.72, s * 0.78); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = s * 0.5; g.strokeStyle = '#14202b'; g.stroke(); g.fillStyle = '#ffc629'; g.fill(); g.restore();
}

/** Haritanın kenar renkleri: dünya dışı, kıyıda deniz, karada toprak görünsün diye kenarlar dışarı uzatılır. */
const N = 24, edges = new WeakMap();
function edgeOf(m) {
  let e = edges.get(m.canvas); if (e) return e;
  const c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }), w = m.canvas.width, h = m.canvas.height,
    d = Math.round(w / 40);
  c.width = 2; c.height = N;
  q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(m.canvas, 0, 0, d, h, 0, 0, 1, N);
  q.drawImage(m.canvas, w - d, 0, d, h, 1, 0, 1, N);
  const row = y => { const a = q.getImageData(0, y, 2, 1).data; return `rgb(${[0, 1, 2].map(i => (a[i] + a[i + 4]) >> 1)})`; };
  e = { c, top: row(0), bottom: row(N - 1) }; if (!m.busy) edges.set(m.canvas, e); return e;
}
/** Dünya dışını boyar. Bağlam dünya ölçeğinde olmalı; (ox, oz) haritanın sol üst köşesi. */
export function drawOutside(g, m, ox, oz, far = 260) {
  const e = edgeOf(m), w = m.x1 - m.x0, d = m.z1 - m.z0; g.fillStyle = e.top; g.fillRect(ox - far, oz - far, w + 2 * far, far + 1); g.fillStyle = e.bottom;
  g.fillRect(ox - far, oz + d - 1, w + 2 * far, far + 1);
  g.drawImage(e.c, 0, 0, 1, N, ox - far, oz, far + 1, d); g.drawImage(e.c, 1, 0, 1, N, ox + w - 1, oz, far + 1, d);
}

const GAP = 70, STEP = 0.4, TURN = 0.025; // en sık çizim aralığı (ms), çizmeye değer yol (m) ve dönüş (rad)
const NEAR = 236, SLACK = 24;             // yakın kopyanın kenarı ve oyuncunun ortadan kayabileceği pay (m)

/**
 * Köşedeki dönen harita: bakış yönü yukarıda. Yalnız bir şey kıpırdayınca, saniyede en çok 14 kez çizilir.
 * Büyük harita tuvali (5,6 MB) her çizimde ekran kartına taşınmasın diye oyuncunun çevresi küçük bir kopyada tutulur; simgeler de hazır resimdir.
 */
export function createMinimap(ctx) {
  const cv = h('canvas', { 'aria-hidden': 'true' }), g = cv.getContext('2d'), near = document.createElement('canvas'),
    q = near.getContext('2d', { willReadFrequently: true });
  let size = 0, d = 1, last = -1e9, x0 = 1e9, z0 = 1e9, yaw0 = 0, head0 = 0, blips0 = null, ox0 = 0, oz0 = 0, mark0 = null, fresh = false;
  let from = null, nx = 0, nz = 0, busy = false, copied = 0; const sprites = {}, faded = {};

  function resize() {
    const w = cv.clientWidth; if (!w) return; d = Math.min(2, devicePixelRatio || 1); size = w; cv.width = cv.height = Math.round(w * d); fresh = false;
    for (const set of [sprites, faded]) for (const k in set) delete set[k];
  }
  /** Oyuncunun çevresini yakın kopyaya alır; oyuncu payı aşınca, harita değişince ya da daha çizilirken yenilenir. */
  function copy(m, p, now) {
    if (from === m && Math.abs(p.x - nx) < SLACK && Math.abs(p.z - nz) < SLACK && !(busy && now - copied > 700)) return;
    const k = m.canvas.width / (m.x1 - m.x0), side = Math.round(NEAR * k); if (near.width !== side) near.width = near.height = side;
    from = m; nx = p.x; nz = p.z; busy = !!m.busy; copied = now; const ox = m.x0 - nx + NEAR / 2, oz = m.z0 - nz + NEAR / 2;
    q.setTransform(k, 0, 0, k, 0, 0); q.fillStyle = '#12a0a8'; q.fillRect(0, 0, NEAR, NEAR);
    drawOutside(q, m, ox, oz); q.drawImage(m.canvas, ox, oz, m.x1 - m.x0, m.z1 - m.z0);
  }
  const R1 = 8, BOX = 22; // işaret yarıçapı ve resim kenarı
  function sprite(type, dim) {
    const set = dim ? faded : sprites; let c = set[type]; if (c) return c;
    c = set[type] = document.createElement('canvas'); c.width = c.height = BOX * d; const t = c.getContext('2d'); t.scale(d, d);
    drawBlip(t, type, BOX / 2, BOX / 2, R1, dim); return c;
  }
  return {
    el: cv, resize,
    draw(s, now) {
      if (now - last < GAP) return; const p = s.player, yaw = s.camYaw ?? p.yaw, o = s.objective, ox = o && o.x != null ? o.x : 1e9, oz = ox < 1e9 ? o.z : 0;
      if (fresh && Math.abs(p.x - x0) + Math.abs(p.z - z0) < STEP && Math.abs(yaw - yaw0) < TURN && Math.abs(p.yaw - head0) < TURN && s.blips === blips0
        && ox === ox0 && oz === oz0 && s.marker === mark0 && !busy) return;
      if (!size) { resize(); if (!size) return; }
      last = now; fresh = true; x0 = p.x; z0 = p.z; yaw0 = yaw; head0 = p.yaw; blips0 = s.blips; ox0 = ox; oz0 = oz; mark0 = s.marker;
      // view: görünen yarıçap (m)
      const m = ctx.map, R = size / 2, a = yaw - Math.PI, view = 56 + Math.min(28, (s.speed || 0) * 0.6), k = R / view, ca = Math.cos(a), sa = Math.sin(a);
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, size, size); g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip();
      if (m?.canvas) {
        copy(m, p, now); g.translate(R, R); g.rotate(a); g.scale(k, k); g.drawImage(near, nx - p.x - NEAR / 2, nz - p.z - NEAR / 2, NEAR, NEAR);
        g.setTransform(d, 0, 0, d, 0, 0);
      } else { g.fillStyle = '#12a0a8'; g.fillRect(0, 0, size, size); }
      const lim = R - R1 - 3, B = s.blips;
      const put = (type, wx, wz, dim) => {
        const dx = (wx - p.x) * k, dz = (wz - p.z) * k; let l = dx * dx + dz * dz; const far = FAR.has(type); if (!far && l > (R + 8) * (R + 8)) return;
        let x = dx * ca - dz * sa, y = dx * sa + dz * ca; l = Math.sqrt(l); if (far && l > lim) { x *= lim / l; y *= lim / l; }
        g.drawImage(sprite(type, dim), R + x - BOX / 2, R + y - BOX / 2, BOX, BOX);
      };
      if (B) for (let i = 0; i < B.length; i++) put(B[i].type, B[i].x, B[i].z, B[i].done);
      if (s.marker) put('marker', s.marker.x, s.marker.z); if (ox < 1e9) put('objective', ox, oz);
      drawPlayer(g, R, R, 9, yaw - p.yaw);
      // kuzey harfi: dünyada -z
      const kx = R + sa * (R - 9), ky = R - ca * (R - 9); g.beginPath(); g.arc(kx, ky, 8.5, 0, 7); g.fillStyle = '#fff'; g.fill();
      g.font = '700 13px "Asap Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#c8502b';
      g.fillText('K', kx, ky + 1); g.restore();
    },
  };
}
