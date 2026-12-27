import { lerp, sat, smooth } from '../core/math.js';

/**
 * Hareketlerin süresi ve boyu. Fizik (başlasın mı, ne kadar büyük olsun) ile yardımın seçicisi (hangisi sığar) aynı hesabı kullanır:
 * seçilen hareketi fizik geri çevirmez. t: inişe kalan süre (sn), q: 0..1 bisikletin havası (P.deft), able: sürücünün ustalığı (P.able, data/skills.js 'tricks'): elini ayağını o kadar kat hızlı götürür, en iyi bisiklette de.
 */
// need: başlaması için kalan en az süre (sn). way: tam boyda en hızlı el ya da ayağın aldığı yol (m, ölçülmüş): açılış ve kapanış hızı bununla SWIFT'te tutulur
const MOVES = {
  onehand: { need: 0.14, way: 1.15 }, nofoot: { need: 0.14, way: 1.1 }, xup: { need: 0.32, way: 0.9 }, tabletop: { need: 0.42, way: 1.1 }, nohander: { need: 0.42, way: 1.35 }, whip: { need: 0.26, way: 1 },
  cancan: { need: 0.62, way: 1.7 }, superman: { need: 0.66, way: 2.3 },
};
const SWIFT = 9.5; // m/s: el ve ayak bundan hızlı savrulmaz; vakit azsa hareket hızlanmaz, küçülür
/** Tam tur isteyenler: en hızlı dönüş süresi (acemi, usta) ve eller ya da ayaklar yerine dönene dek geçen süre (sn). */
const SPINS = { barspin: { turn: [0.44, 0.36], grab: 0.13 }, tailwhip: { turn: [0.56, 0.48], grab: 0.2 } };
export const spins = id => !!SPINS[id];
/** Turun en kısa süresi ve toplanma payı (sn). */
export const turnOf = (id, q) => lerp(...SPINS[id].turn, q), grabOf = id => SPINS[id].grab;
/** Bu hareketi bitirmeye yeten en az süre (sn). */
export const needOf = (id, q = 0.4, able = 1) => (SPINS[id] ? turnOf(id, q) + SPINS[id].grab + 0.03 : MOVES[id]?.need ?? 0.4) / able;
/** Uçuşun boyu -> hareketin büyüklüğü: 0,45 sn'de 0,45, 0,6 sn'de 0,65, 0,9 sn'den sonra tam. air: uçuşun baştan sona süresi. */
const sizeOf = air => (air < 0.45 ? lerp(0.24, 0.45, sat((air - 0.2) / 0.25)) : air < 0.6 ? lerp(0.45, 0.65, (air - 0.45) / 0.15) : lerp(0.65, 1, sat((air - 0.6) / 0.3)));
/** Hareketin biçimi: size büyüklüğü, in açılış, out kapanış süresi (sn). Kısa uçuşta küçük ve sakin kalır, acele etmez. */
export function shapeOf(id, t, air, q, able = 1) {
  const M = MOVES[id] || MOVES.onehand, far = M.way > 1.5 ? 1.25 : 1, inn = Math.min(0.34, Math.max(0.09, t * 0.36)) * far, out = Math.min(0.32, Math.max(0.09, t * 0.32)) * far, cap = SWIFT * Math.min(inn, out) / M.way;
  return { size: Math.min(1, sizeOf((air + 0.05 * smooth(0.3, 1, q)) * able), cap), in: inn / able, out: out / able };
}
