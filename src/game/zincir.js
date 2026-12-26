import { ALL_STAIRS as STAIRS, MACKA_STAIRS, TAILS } from '../world/macka-plan.js';
import { stairPay } from './missions-econ.js';

/**
 * Merdivenden merdivene zincir. Halka: bir merdivenden gelip uçarak BAŞKA bir merdivene inmek. Kalkış basamaktan, sahanlıktan ya da merdivenden çıkar çıkmaz geçilen dar sokaktan olabilir (REACH).
 * Zincir sürücü yuvarlandıkça yaşar; kaza, durmak, bisikletten inmek ya da yerde LIFE saniye yeni halka gelmemesi bitirir (uçuş sayılmaz: zinciri uzatacak atlayış havadayken süre dolmaz). Parası bitince keseye girer; kazada komboda olduğu kadarı kalır (P.rules.keep).
 * Olay: chain { phase: 'link', n, stair, pos, best } | { phase: 'end', n, money, fell }. money: o anda ödenen (bank'in önceden ödediği dışında). best: eski rekor geçildi (zincirde bir kez, üçten uzunsa).
 * missions.js kurar ve yürütür: iniş onLand'den gelir, transferin ödülünden önce sayılır.
 */
export const LIFE = 7, REACH = 2.2; // sn: iki halkanın arasında yerde geçen; merdivenden ayrılalı beri geçen süre
/** Tek çizgi olan merdivenler: aralarındaki teras uzun koşudur, REACH aranmaz. Üç, bir, üç böylece üç halkadır; zincir yine LIFE'a bağlıdır. */
const DIZI = new Set(MACKA_STAIRS.map(s => s.id));
const AIR = 0.35, FAR = 2.5, IDLE = 0.6; // sn, m: bundan kısa uçuş atlayış değil, basamaktan taşmadır; sn: bu kadar duran zinciri bitirir
const BEAT = { from: 3, hold: 0.12, k: 0.35 }; // üçüncü halkadan sonra inişte dünya bu kadar (gerçek sn) ağırlaşır: ayrı bir an gibi durmaz, iniş daha tok gelir

/** Merdivenlerin kolları ve sahanlıkları: yatay yeri, uzun ekseni ve yüzeyinin kotu. */
const PARTS = [...STAIRS.flatMap(s => s._parts.map(p => ({ ...p, id: s.id }))), ...TAILS.map(p => ({ ...p, kind: 'flight' }))].map(p => ({ id: p.id, x: p.x, z: p.z, s: Math.sin(p.yaw), c: Math.cos(p.yaw), a: p.kind === 'fan' ? p.r : p.w / 2, l: p.kind === 'fan' ? p.r : p.len / 2, y: p.kind === 'flight' ? (p.yTop + p.yBot) / 2 : p.y, k: p.kind === 'flight' ? (p.yTop - p.yBot) / p.len : 0 }));
/** Bu noktanın altındaki merdivenin kimliği; yoksa ''. pad: eşiğin ne kadar gerisi de onundur (m; eksiyse kenarından bu kadar içeri girmiş olmalı), high: yüzeyden en çok bu kadar yukarısı. Üstünden geçilen (ikizinin yanından uçulan) merdiven basılmış sayılmaz. */
export function stairAt({ x, y, z }, pad = 0, high = 0.35) {
  for (let i = 0; i < PARTS.length; i++) {
    const p = PARTS[i], dx = x - p.x, dz = z - p.z, u = dx * p.s + dz * p.c; if (u > p.l + pad || u < -p.l - pad || Math.abs(dx * p.c - dz * p.s) > p.a + Math.min(0, pad)) continue;
    const h = y - (p.y - p.k * u); if (h > -0.8 && h < high) return p.id;
  } return '';
}

export function createStairChain({ store, bus, pay }) {
  let n = 0, t = 0, last = '', since = 99, idle = 0, hold = 0, slow = 1, record = 0, paid = 0;
  /** Zincir sürerken de o ana kadarkini öder: ekran açılınca, kart çıkınca. Uzayan zincir sonra yalnız artanını alır. */
  function bank(share = 1) { const money = Math.max(0, Math.round(stairPay(n) * share) - paid); if (money) { paid += money; pay(money, n); } return money; }
  function end(share = 1) { if (!n) return; const money = bank(share), was = n; n = paid = 0; bus.emit('chain', { phase: 'end', n: was, money, fell: share < 1 }); }
  return {
    get n() { return n; }, end, bank,
    /** Yerdeyken basılan merdiveni aklında tutar. */
    update(dt, P) {
      if (P.mode !== 'ride') { since = 99; if (P.mode === 'walk') end(); return; } if (P.airborne) return;
      t += dt; since += dt; const on = P.lift?.t < 0.25 ? '' : stairAt(P.pos, -0.5); /* zıplayıp kopan teker ilk basamağın üstünden geçer, ona basmış sayılmaz */ if (on) { last = on; since = 0; } idle = Math.abs(P.speed) < 1 ? idle + dt : 0; if (t > LIFE || idle > IDLE) end();
    },
    /** İniş; halka sayılırsa sırası (1, 2, ...), yoksa 0. */
    land(e) {
      if (!(e.airTime > AIR) || !e.from || Math.hypot(e.pos.x - e.from.x, e.pos.z - e.from.z) < FAR || e.from.y - e.pos.y < 0.4) return 0;
      const stair = stairAt(e.pos, 0.8, 0.8); if (!stair || stair === last || (since > REACH && !DIZI.has(stair))) return 0; last = stair; t = 0; n++;
      if (n === 1) record = store.data.stats.stairRun || 0; const best = record > 0 && n > 3 && n > record; if (best) record = Infinity; store.stat('stairRun', n, 'max'); if (n >= BEAT.from) hold = BEAT.hold; bus.emit('chain', { phase: 'link', n, stair, pos: e.pos, best }); return n;
    },
    /** Başka yere konan sürücü: eldeki yazılır, son merdiven unutulur. Silinen kayda bir şey yazılmaz (share 0). */
    drop(share) { end(share); since = 99; hold = 0; },
    /** Dünyanın zaman çarpanı; real: gerçek zaman. */
    beat(real) { const on = hold > 0; hold -= real; slow += ((on ? BEAT.k : 1) - slow) * Math.min(1, real * (on ? 40 : 14)); return slow > 0.99 ? 1 : slow; },
  };
}
