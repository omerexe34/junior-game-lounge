import { clamp } from '../core/math.js';

const ALONE = 160;               // ms: merdiven deseni, araya giren başka bir vuruşu bu kadar yalnız bırakır
const SPAN = 700, MOST = 9;      // desenin boyu (ms); motorun ayrı ayrı vurabildiği en sık vuruş (sn'de)
const TAP = [18, 26];            // ms: basamak vuruşu, yavaş ve hızlı inişte; daha kısasını ucuz motorlar hiç duyurmaz

/**
 * Titreşim: oyunun olaylarını telefonun motoruna çevirir. Aynı karedeki olayların yalnız en güçlüsü duyulur ve olay başına köprüye tek
 * çağrı gider; merdivenin vuruşları da tek tek değil, desen olarak yollanır.
 *   buzz(p): süre (ms), desen [vur, sus, vur, ...] ya da 0 (sustur)
 */
export function createHaptics({ bus, buzz }) {
  let strong = 0, pulse = 0, mult = 1, tempo = 0, until = 0; // until: çalan merdiven deseninin bitişi
  function feel(p, rank) { if (rank > strong) { strong = rank; pulse = p; } }
  bus.on('jump', () => feel(11, 2));
  bus.on('caught', () => feel(12, 3));
  bus.on('land', e => { if (e.quality === 'crash' || e.airTime <= 0.3) return; if (e.seat) return feel([26, 40, 18], 6); const k = Math.round(8 + 22 * Math.min(1, (e.impact || 0) / 10)); feel(e.score > 0 ? [k, 55, 12] : k, 5); }); // hareketle inen ikinci bir tık duyar
  bus.on('combo', e => { if (e.state === 'add' && e.mult > mult) feel(9, 1); mult = e.state === 'add' ? e.mult : 1; });
  bus.on('transfer', () => feel([14, 45, 22], 6));
  bus.on('stairs', e => { if (e.phase === 'floor') feel(Math.round(16 + 3 * e.v), 4); });
  bus.on('crash', () => feel(60, 9));
  return {
    feel, clear() { strong = 0; },
    /** Kare sonunda. beat: merdivende saniyedeki vuruş (0: merdiven yok), v: hız (m/s), now: ms. Desen hız değişince yenilenir, basamak bitince susar. */
    update(beat, v, now) {
      if (strong) { buzz(pulse); strong = 0; if (until) until = now + ALONE; return; }
      if (beat < 2) { if (until > now) buzz(0); until = 0; return; } if (now < until && Math.abs(beat - tempo) < tempo * 0.3) return;
      const every = Math.round(1000 * Math.ceil(beat / MOST) / beat), on = Math.round(clamp(14 + v, TAP[0], TAP[1])), n = Math.max(2, Math.round(SPAN / every)), p = [];
      tempo = beat; for (let i = 0; i < n; i++) p.push(on, every - on); until = now + n * every; buzz(p);
    },
  };
}
