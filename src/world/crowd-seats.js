import { rng } from '../core/math.js';
import { BOYA, OTURAK, PARK } from './crowd-looks.js';
/**
 * Kahve bahçelerinde oturanlar: masaların bir kısmına ikişer kişi, arada tek başına telefonuna bakan. Duran seyirciyle aynı sürüdendir (kit.fan), yaklaşınca canlanır (life-fans.js).
 * Masalar dolaşmadan önce karıştırılır; dolu masalar birbirinden uzak seçilir ki şehrin her yanında oturan olsun.
 */
const PAIRS = [['sohbet', 'sohbetS'], ['arkalan', 'sohbetS'], ['sohbet', 'arkalan'], ['oku', 'telefonla'], ['sohbet', 'telefonla']], ALONE = ['telefonla', 'oku', 'arkalan'], SEAT = 0.465, APART = 11; // SEAT: iskemlenin oturağı (kit-props.js), APART: dolu masaların en az aralığı (m)

/** Oturanları koyar. Dönen: world.seyirci'ye eklenecek kişiler. */
export function seatCafes(kit, level) {
  if (!Array.isArray(kit.tables)) return []; // denemelerin çizimsiz kiti masa saymaz
  const R = rng(731), out = [], full = [], most = level === 'low' ? 14 : 34, order = kit.tables.map(t => [R(), t]).sort((a, b) => a[0] - b[0]).map(q => q[1]); let k = 0;
  const sit = ({ x, y, z, yaw }, pose) => { const o = { x: x + Math.sin(yaw) * 0.03, y: y + SEAT - OTURAK, z: z + Math.cos(yaw) * 0.03, yaw, s: R.range(0.96, 1.03), tip: PARK[pose], c: BOYA[(k++ * 5 + 2) % BOYA.length] }; out.push({ ...o, i: kit.fan({ ...o, color: o.c }) }); };
  for (const t of order) {
    if (out.length >= most) break; const n = t.seats.length; if (!n || full.some(q => Math.hypot(q.x - t.x, q.z - t.z) < APART)) continue; full.push(t); const i = R.int(0, n - 1);
    if (n < 2 || full.length % 4 === 0) sit(t.seats[i], ALONE[full.length % ALONE.length]); else { const [a, b] = PAIRS[full.length % PAIRS.length], j = i || (n === 4 ? 4 : 1); sit(t.seats[j % n], a); sit(t.seats[(j - 1) % n], b); } // konuşan solundakine döner: o bir önceki iskemlededir
  } return out;
}
