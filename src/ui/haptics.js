import { clamp, lerp, sat } from '../core/math.js';
import { heft } from '../game/impact.js';
import { accent, stepRate } from '../game/stair-beat.js';

const ALONE = 160;               // ms: merdiven deseni, araya giren başka bir vuruşu bu kadar yalnız bırakır
const SPAN = 700, NEAR = 480, MOST = 9; // düz tempolu desenin ve sayacı izleyen desenin boyu (ms; bisiklet hızlanır, uzağı kestirilemez); motorun ayrı ayrı vurabildiği en sık vuruş (sn'de)
const TAP = [18, 26], HIT = [15, 36]; // ms: basamak vuruşu; TAP düz tempoda, HIT zayıf ve güçlü vuruşta. Daha kısasını ucuz motorlar hiç duyurmaz
const FAINT = 0.62;              // bundan zayıf vuruş titretilmez: aralar açılır, desen dikiş makinesine dönmez
const LEAD = 25;                 // ms: motorun dönmeye başlama süresi; desen bu kadar erken yollanır

/**
 * Titreşim: oyunun olaylarını telefonun motoruna çevirir; elin duyduğu, gözün gördüğü ve kulağın işittiği aynı andır. Aynı karedeki olayların yalnız en güçlüsü duyulur ve olay başına köprüye tek
 * çağrı gider; merdivenin vuruşları da tek tek değil, desen olarak yollanır: ortak sayacın (stair-beat.js) sıradaki vuruşları, kendi güçleriyle.
 * İniş düşüşün enerjisi kadar uzundur (impact.js): 30 ms'ye dek kısa bir tık, büyük inişte 70 ms'lik tam güçte bir darbe.
 *   buzz(p): süre (ms), desen [vur, sus, vur, ...] ya da 0 (sustur)
 */
export function createHaptics({ bus, buzz }) {
  let strong = 0, pulse = 0, mult = 1, tempo = 0, until = 0, S = null, wall = -1e9, clock = 0; // until: çalan merdiven deseninin bitişi; S: fiziğin merdiven sayacı
  function feel(p, rank) { if (rank > strong) { strong = rank; pulse = p; } }
  bus.on('jump', () => feel(11, 2));
  bus.on('caught', () => feel(12, 3));
  bus.on('land', e => { if (e.quality === 'crash' || e.airTime <= 0.2) return; if (e.seat) return feel([26, 40, 18], 6); const h = heft(e.impact), k = Math.round(9 + 64 * Math.min(1, h)); if (h < 0.05) return; feel(e.score > 0 ? [k, 55, 12] : k, 5); }); // hareketle inen ikinci bir tık duyar
  bus.on('combo', e => { if (e.state === 'add' && e.mult > mult) feel(9, 1); mult = e.state === 'add' ? e.mult : 1; });
  bus.on('transfer', () => feel([14, 45, 22], 6)); bus.on('chain', e => { if (e.phase === 'link') feel([26, 40, 14 + 3 * Math.min(8, e.n), 40, 16 + 4 * Math.min(8, e.n)], 7); }); // halka: iniş ve ardından zincirle büyüyen iki vuruş
  bus.on('stairs', e => { if (e.stair) S = e.stair; if (e.phase === 'in') feel([Math.round(13 + e.v), 48, 20], 4); else if (e.phase === 'floor') feel(Math.round(20 + 60 * heft(e.v)), 4); }); // girişte iki teker art arda düşer
  bus.on('bump', e => { if (clock - wall < 250 || !(e.impact > 1)) return; wall = clock; feel(Math.round(clamp(8 + 5 * e.impact, 14, 50)), 4); });
  bus.on('mile', e => { if (e.phase === 'medal') feel([20, 40, 26], 3); }); bus.on('wheelie', e => { if (e.phase === 'start') feel(e.tail ? 22 : 14, 3); else if (e.phase === 'edge') feel(e.back ? [16, 34, 16] : 10, 3); else if (e.phase === 'mark') feel(12, 2); else if (e.how === 'down') feel(16, 3); }); bus.on('stoppie', e => { if (e.phase === 'start') feel(e.land ? 22 : 14, 3); else if (e.phase === 'edge') feel([16, 34, 16], 3); else if (e.phase === 'mark') feel(12, 2); else if (e.phase === 'turn') feel(18, 3); else if (e.how === 'down') feel(16, 3); }); bus.on('stepoff', () => feel([30, 60, 18], 6)); // bölgeden çıkış: geriye kaçan iki, öne düşen tek tık
  bus.on('skid', () => feel([12, 24, 9, 31, 14, 22, 8], 3)); // tutup bırakan lastik: kısa, düzensiz
  bus.on('crash', () => feel([64, 70, 26, 95, 14], 9)); // yere çarpış, takla, son sürtünme

  /** Ortak sayacın sıradaki vuruşları: ilk süre vuruşa kalan boşluktur (0 ms'lik darbe duyulmaz), sonra güçlüler uzun, zayıflar kısa ya da hiç. Sakin süspansiyon (calm) hepsini kısaltır. */
  function beats(v, now) {
    const ms = 1000 / stepRate(S, v), T = ms * S.every, k = sat((v - 2) / 9), soft = 1 - 0.7 * (S.calm || 0), p = [0]; let gap = Math.max(1, ms * (S.next - S.step) - LEAD), i = S.next, end = gap;
    while (end < NEAR) { const a = accent(i), on = a < FAINT ? 0 : Math.round(lerp(HIT[0], HIT[1], sat((a - FAINT) / 0.63) * (0.45 + 0.55 * k) * soft)); if (on) { p.push(Math.round(gap), on); gap = T - on; } else gap += T; end += T; i += S.every; }
    until = now + end; if (p.length > 1) buzz(p);
  }
  return {
    feel, clear() { strong = 0; },
    /** Kare sonunda. beat: merdivende saniyedeki basamak (0: merdiven yok), v: hız (m/s), now: ms. Desen hız değişince yenilenir, basamak bitince susar. */
    update(beat, v, now) {
      clock = now; const own = S?.on && S.every > 0; if (own) beat = stepRate(S, v);
      if (strong) { buzz(pulse); strong = 0; if (until || own) { until = now + (Array.isArray(pulse) ? Math.max(ALONE, pulse.reduce((a, b) => a + b, 0) + 40) : ALONE); tempo = beat; } return; }
      if (beat < 2) { if (until > now) buzz(0); until = 0; return; } if (now < until && Math.abs(beat - tempo) < tempo * 0.3) return; tempo = beat;
      if (own) return beats(v, now);
      const every = Math.round(1000 * Math.ceil(beat / MOST) / beat), on = Math.round(clamp(14 + v, TAP[0], TAP[1])), n = Math.max(2, Math.round(SPAN / every)), p = [];
      for (let i = 0; i < n; i++) p.push(on, every - on); until = now + n * every; buzz(p);
    },
  };
}
