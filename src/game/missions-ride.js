import { mark } from '../i18n/index.js';
import { BOUNDS } from '../world/layout.js';

/**
 * Sürüş parası: görevsiz gezmek de kazandırır. Yeni yer görmek, aşağı inmek ve düzgün inmek kavanozda küçük küçük birikir;
 * bir Coin dolunca kasaya yazılır, küsuru kavanozda kalır. Aynı yerde dönüp durmak ve telefonu bırakıp gitmek kazandırmaz.
 * xp: kavanozdaki bir Coin'in deneyimi. Transferin tekrarı da buraya damlar (small), deneyimini kendi getirdiği için ondan ayrıca verilmez.
 */
export const RIDE_PAY = { cell: 0.02, metre: 0.01, clean: 0.04, perfect: 0.08, drop: 0.05, lump: 1, xp: 100 / 3 };
const CELL = 14, FRESH = 150, SLACK = 3; // m, sn, m: SLACK kadar inip çıkmak iniş sayılmaz (pump parkuru)
const NX = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / CELL), NZ = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / CELL);

export function createRidePurse(pay) {
  const seen = new Float32Array(NX * NZ).fill(-1e9), landed = new Float32Array(NX * NZ).fill(-1e9);
  let purse = 0, extra = 0, at = -1, high = 0, set = false;
  const cell = q => {
    const i = Math.floor((q.x - BOUNDS.x0) / CELL), j = Math.floor((q.z - BOUNDS.z0) / CELL);
    return i >= 0 && j >= 0 && i < NX && j < NZ ? j * NX + i : -1;
  };
  /** purse sürüşün, extra transfer tekrarlarının birikeni; ikisi birlikte ödenir, deneyimi yalnız sürüş getirir. */
  const drop = () => {
    const n = Math.floor(purse + extra + 1e-9); if (n < RIDE_PAY.lump) return; const own = Math.min(purse, n); purse -= own; extra = Math.max(0, extra - (n - own)); pay(n, Math.round(own * RIDE_PAY.xp), mark('Riding'));
  };
  return {
    small(v) { extra += v; },
    /** time: görev saati. jump: bu karede ışınlandı. */
    update(time, p, jump) {
      const y = p.pos.y; if (jump || !set || p.mode !== 'ride') { set = p.mode === 'ride'; high = y; at = -1; return; }
      if (y < high) { purse += (high - y) * RIDE_PAY.metre; high = y; } else if (y > high + SLACK) high = y - SLACK;
      const i = cell(p.pos); if (i !== at && i >= 0) { if (p.speed > 2.5 && time - seen[i] > FRESH) purse += RIDE_PAY.cell; seen[i] = time; at = i; }
      if (!p.airborne) drop();
    },
    land(time, e) {
      const i = cell(e.pos); if (i < 0 || !(e.airTime > 0.45) || time - landed[i] < FRESH) return; landed[i] = time;
      purse += (e.quality === 'perfect' ? RIDE_PAY.perfect : e.quality === 'clean' ? RIDE_PAY.clean : 0) + (e.drop > 2 ? RIDE_PAY.drop : 0);
    },
    reset() { seen.fill(-1e9); landed.fill(-1e9); purse = extra = 0; set = false; },
  };
}
