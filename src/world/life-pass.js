import { damp, sat } from '../core/math.js';
/**
 * Yanından geçilenler. Hız en çok yakından geçen şeyle duyulur: duvar ucu, direk, ağaç, insan ve araç yanından geçerken "vup" der ('gec' ipucu),
 * dar sokakta iki yandaki duvar sürüşün sesini geri verir (dönen değer 0..1, ride.js).
 * Kare başına iki bakış (sağ, sol) çarpışma ızgarasına, bir geçiş de canlıların listesine; nesne üretmez.
 */
const SIDE = 1.25, REACH = 0.85, SLOW = 4.2, CLEAR = 0.05, GAP = 0.15; // yoklanan dairenin yana uzaklığı ve yarıçapı (m), ses başlayan hız (m/s), geçiş sayılması için önce açık kalması gereken süre ve aynı yanda iki geçişin en az arası (sn)

export function createPass({ ground, sound, walkers = [], cars = [] }) {
  const col = {}, open = new Float32Array(2), rest = new Float32Array(2), front = new Float32Array(walkers.length + cars.length); let wall = 0, px = 0, pz = 0;
  /** Canlı ya da araç hizadan geçti mi? Ses tepesine 70 ms'de varır, o kadar erken başlar. */
  function mover(i, o, P, ux, uz, v, wide, g) {
    const dx = o.x - P.pos.x, dz = o.z - P.pos.z, f = dx * ux + dz * uz - v * 0.07, side = dx * uz - dz * ux, old = front[i]; front[i] = f;
    if (old > 0 && f <= 0 && old < 4 && Math.abs(side) < wide && Math.abs(o.y - P.pos.y) < 2.2) sound('gec', o.x, P.pos.y + 1, o.z, g * (1.15 - 0.4 * Math.abs(side) / wide));
  }
  return {
    /** Dönen: yanlardaki duvarın yakınlığı. */
    update(dt, P) {
      const vx = P.vel?.x || 0, vz = P.vel?.z || 0, v = Math.sqrt(vx * vx + vz * vz), y = P.pos.y, jump = (P.pos.x - px) ** 2 + (P.pos.z - pz) ** 2 > 9; px = P.pos.x; pz = P.pos.z; // ışınlanan kimsenin yanından geçmedi
      if (P.mode !== 'ride' || v < SLOW || jump) { wall = damp(wall, 0, 8, dt); front.fill(0); open[0] = open[1] = 0; return wall; }
      const ux = vx / v, uz = vz / v, g = sat((v - SLOW + 1) / 10); let sum = 0;
      for (let i = 0; i < 2; i++) {
        const s = i ? -1 : 1, x = px + uz * s * SIDE, z = pz - ux * s * SIDE; ground.collide(x, z, REACH, y + 0.55, y + 1.6, col); const c = col.hit ? sat(col.depth / 0.75) : 0; sum += c; rest[i] -= dt;
        if (c < 0.06) open[i] += dt; else if (c > 0.22) { if (open[i] > CLEAR && rest[i] < 0) { rest[i] = GAP; sound('gec', x, y + 1, z, g * 0.85); } open[i] = 0; }
      }
      let n = 0; for (const w of walkers) { if (!w.gone) mover(n, w, P, ux, uz, v, 2.2, g); n++; } for (const c of cars) mover(n++, c, P, ux, uz, v, 3, g * 1.3);
      return wall = damp(wall, Math.min(1, sum), sum > wall ? 14 : 6, dt);
    },
  };
}
