import { eachDot } from './codec.js';

/**
 * Açık şehirde yanımda olmayanlar: adları, modelleri bilinmez, haritada nokta olarak akarlar. Sunucu üç saniyede bir hepsinin yerini yollar; nokta iki yer arasında kayar.
 * list: { x, z } dizisi, nesneleri saklanır (draw() çağrılınca yenilenir); count: şehirde kaç kişi (ben dahil).
 */
const EVERY = 3000, LEAP = 120; // ms: iki haritanın arası; m: bundan uzağa geçen ışınlanmıştır, kaymaz
export function createCrowd() {
  const all = new Map(), pool = [], list = []; let turn = 0, count = 0;
  return {
    list, get count() { return count; }, set count(n) { count = n; },
    /** now: ms. */
    take(b, now) {
      turn++; const n = eachDot(b, (n, x, z) => { let q = all.get(n); if (!q) all.set(n, q = { ax: x, az: z, bx: x, bz: z, at: now, turn }); else { const k = Math.min(1, (now - q.at) / EVERY); q.ax += (q.bx - q.ax) * k; q.az += (q.bz - q.az) * k; if (Math.hypot(x - q.ax, z - q.az) > LEAP) { q.ax = x; q.az = z; } q.bx = x; q.bz = z; q.at = now; q.turn = turn; } });
      if (n < 0) return false; count = n; for (const [k, q] of all) if (q.turn !== turn) all.delete(k); return true;
    },
    /** near: numarası burada olan (yanımda, ben) çizilmez. */
    draw(now, near) {
      let i = 0; for (const [n, q] of all) { if (near.has(n)) continue; const o = pool[i] ||= { x: 0.5, z: 0.5 }, k = Math.min(1, (now - q.at) / EVERY); o.x = q.ax + (q.bx - q.ax) * k; o.z = q.az + (q.bz - q.az) * k; list[i++] = o; } list.length = i; return list;
    },
    clear() { all.clear(); list.length = count = 0; },
  };
}
