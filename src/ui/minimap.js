import { h } from './dom.js';
import { drawMap, drawDot, drawMate, drawPlayer, mark } from './pafta.js';

const GAP = 70, STEP = 0.4, TURN = 0.025; // en sık çizim aralığı (ms), çizmeye değer yol (m) ve dönüş (rad)
const NEAR = 236, SLACK = 24, BOX = 26;   // yakın kopyanın kenarı ve oyuncunun ortadan kayabileceği pay (m); işaret resminin kenarı (px)
/** Görevlerin işaret türü -> haritadaki işaret (pafta.js mark). Yarışın kendi işareti yoktur, hattı çizilidir. */
const KIND = { transfer: 'gecis', score: 'meydan', scoreZone: 'meydan', mile: 'mil', shuttle: 'durak', cafe: 'koli', delivery: 'koli', garage: 'kapi', shop: 'kapi' }, GOALS = new Set(['objective', 'marker', 'bike', 'checkpoint']); // hedefler haritadan taşınca kenarda kalır

/**
 * Köşedeki kare harita: paftadan kesilmiş koyu parça, bakış yönü yukarıda. Yalnız bir şey kıpırdayınca, saniyede en çok 14 kez çizilir.
 * Oyuncunun çevresi bir kez küçük bir kopyaya çizilir, her çizimde o kopya döndürülür; işaretler de hazır resimdir.
 */
export function createMinimap() {
  const cv = h('canvas', { 'aria-hidden': 'true' }), g = cv.getContext('2d'), near = document.createElement('canvas'), q = near.getContext('2d'), sprites = {};
  let size = 0, d = 1, k0 = 1, last = -1e9, x0 = 1e9, z0 = 1e9, yaw0 = 0, head0 = 0, blips0 = null, ox0 = 0, oz0 = 0, mark0 = null, mates0 = 0.5, fresh = false, nx = 1e9, nz = 1e9;

  function resize() { const w = cv.clientWidth; if (!w) return; d = Math.min(3, devicePixelRatio || 1); size = w; cv.width = cv.height = Math.round(w * d); k0 = w * d / 150; near.width = near.height = Math.round(NEAR * k0); nx = 1e9; fresh = false; for (const k in sprites) delete sprites[k]; }
  /** Oyuncunun çevresini yakın kopyaya çizer; payı aşınca yenilenir. */
  function copy(p) { if (Math.abs(p.x - nx) < SLACK && Math.abs(p.z - nz) < SLACK) return; nx = p.x; nz = p.z; drawMap(q, { w: NEAR * k0 / d, h: NEAR * k0 / d, cx: nx, cz: nz, s: k0 / d }, d, { koyu: true }); }
  function sprite(kind, done) {
    const id = kind + (done ? '-' : ''); let c = sprites[id]; if (c) return c; c = sprites[id] = document.createElement('canvas'); c.width = c.height = BOX * d; const t = c.getContext('2d'); t.scale(d, d); mark(t, kind, BOX / 2, kind === 'bayrak' ? BOX - 5 : BOX / 2, { done, koyu: true }); return c;
  }
  if (globalThis.ResizeObserver) new ResizeObserver(resize).observe(cv); // boyu kumandanın düzeniyle de değişir (touch.js --harita)
  return {
    el: cv, resize,
    draw(s, now) {
      if (now - last < GAP) return; const p = s.player, yaw = s.camYaw ?? p.yaw, o = s.objective, ox = o && o.x != null ? o.x : 1e9, oz = ox < 1e9 ? o.z : 0;
      let mates = 0.5; if (s.others) for (const q of s.others) mates += Math.round(q.x * 2) + Math.round(q.z * 2) * 1.37 + Math.round(q.yaw * 8) * 0.071; if (s.dots) for (const q of s.dots) if (Math.abs(q.x - p.x) < 90 && Math.abs(q.z - p.z) < 90) mates += Math.round(q.x) + Math.round(q.z) * 1.37; // biri kıpırdadıysa yeniden çizilir
      if (fresh && mates === mates0 && Math.abs(p.x - x0) + Math.abs(p.z - z0) < STEP && Math.abs(yaw - yaw0) < TURN && Math.abs(p.yaw - head0) < TURN && s.blips === blips0 && ox === ox0 && oz === oz0 && s.marker === mark0) return;
      if (!size) { resize(); if (!size) return; } last = now; fresh = true; x0 = p.x; z0 = p.z; yaw0 = yaw; head0 = p.yaw; blips0 = s.blips; ox0 = ox; oz0 = oz; mark0 = s.marker; mates0 = mates;
      const R = size / 2, a = yaw - Math.PI, view = 62, k = R / view, ca = Math.cos(a), sa = Math.sin(a); copy(p); // view: karenin yarı kenarı (m)
      g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#0c151d'; g.fillRect(0, 0, size, size); g.translate(R, R); g.rotate(a); g.scale(k, k); g.drawImage(near, nx - p.x - NEAR / 2, nz - p.z - NEAR / 2, NEAR, NEAR); g.setTransform(d, 0, 0, d, 0, 0);
      const lim = R - 11, put = (kind, wx, wz, done, goal) => {
        const dx = (wx - p.x) * k, dz = (wz - p.z) * k; let x = dx * ca - dz * sa, y = dx * sa + dz * ca; const far = Math.max(Math.abs(x), Math.abs(y)); if (!goal && far > R + 8) return;
        if (goal && far > lim) { x *= lim / far; y *= lim / far; } g.drawImage(sprite(kind, done), R + x - BOX / 2, R + y - (kind === 'bayrak' ? BOX - 5 : BOX / 2), BOX, BOX);
      };
      for (const b of s.blips || []) if (KIND[b.type]) put(KIND[b.type], b.x, b.z, b.done); else if (GOALS.has(b.type)) put('bayrak', b.x, b.z, false, true);
      if (s.marker) put('bayrak', s.marker.x, s.marker.z, true, true); if (ox < 1e9) put('bayrak', ox, oz, false, true); if (s.dots) for (const q of s.dots) { const dx = (q.x - p.x) * k, dz = (q.z - p.z) * k, x = dx * ca - dz * sa, y = dx * sa + dz * ca; if (Math.abs(x) < R && Math.abs(y) < R) drawDot(g, R + x, R + y, 2.6); } if (s.others) for (const q of s.others) { const dx = (q.x - p.x) * k, dz = (q.z - p.z) * k; let x = dx * ca - dz * sa, y = dx * sa + dz * ca; const far = Math.max(Math.abs(x), Math.abs(y)); if (far > R && s.others.length > 8) continue; if (far > lim) { x *= (R - 7) / far; y *= (R - 7) / far; } drawMate(g, R + x, R + y, far > lim ? 5 : 7, yaw - q.yaw, q.color); } drawPlayer(g, R, R, 9, yaw - p.yaw); // kareden taşan arkadaş kenarda küçük durur; kalabalıkta kenar dolmasın diye çizilmez
    },
  };
}
