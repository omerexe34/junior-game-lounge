import { clamp, sat } from '../core/math.js';
/**
 * Havadaki hareketlerin sesi. Puan inişte yazılır; ses ise hareketin kendisinden, oyuncu durumundan okunur: ne savruluyorsa o duyulur, toplandığında tutuş gelir.
 * Uçuş sessizdir: lastik susar, geriye boşta dönen göbek ve çırpınan giysi kalır; inişin sesi bu sessizliği böler.
 * Gidon kısa ve parlak savrulur, kadro uzun ve titrek döner, bırakılan forma çırpınır, takla ağır ve pestir; dönüş her yarım turda bir nefes alır.
 */
const TAU = Math.PI * 2, rr = (a, b) => a + Math.random() * (b - a);
/** hareket -> [örnek, düzey, hız, ikinci örnek, düzeyi, hızı] */
const MOVES = {
  barspin: ['savur', 0.5, 1.15, 'chain', 0.1, 1.5], tailwhip: ['firil', 0.62, 1, 'chain', 0.12, 1.1], superman: ['bez', 0.55, 0.85, 'devir', 0.4, 1.1], nohander: ['bez', 0.5, 1.05], cancan: ['savur', 0.42, 0.85, 'bez', 0.3, 1.1],
  nofoot: ['bez', 0.46, 1.2], onehand: ['bez', 0.4, 1.35], tabletop: ['devir', 0.45, 1.25, 'savur', 0.22, 0.75], xup: ['savur', 0.4, 0.9], whip: ['savur', 0.42, 0.68, 'bez', 0.34, 0.95],
};
export function createMoves(M) {
  const cloth = M.loop('kumas', 'ride', { type: 'lowpass', f: 2400 }); let blow = 0; // havada çırpınan giysi: uçuş uzadıkça ve hızlandıkça açılır, inişte susar
  let id = '', swung = false, turn = 0, shut = false, spin = 0, flip = 0; const H = (n, g, rate, at = 0, pan = 0, wet = 0.12) => M.hit('fx', n, g, rate * rr(0.95, 1.05), at, pan, wet);
  const go = q => { const m = MOVES[q]; if (!m) return; H(m[0], m[1], m[2]); if (m[3]) H(m[3], m[4], m[5], 0.03); };
  const shutIt = () => { shut = true; if (id === 'whip') { H('savur', 0.24, 0.86, 0, 0); H('soft', 0.2, 1.1, 0.05); return; } // arka geri çekilir, tutuş yerinden ayrılmamıştır
    H('clack', 0.34, id === 'tailwhip' ? 0.85 : 1.05, 0, 0, 0.06); H('soft', 0.2, 1.3); }; // ayrılan el, ayak ya da gidon yerine oturdu
  return {
    update(P, on) {
      const fly = on && P.mode === 'ride' && P.airborne ? sat(((P.airTime || 0) - 0.14) / 0.4) : 0, wind = fly && P.vel ? Math.hypot(P.vel.x, P.vel.y, P.vel.z) : 0; blow += ((0.34 + (P.trick ? 0.2 : 0)) * fly * sat((wind - 2) / 12) - blow) * (fly ? 0.12 : 0.5); cloth.set(blow > 0.004 ? blow : 0, 0.82 + wind * 0.022, 1500 + wind * 110, 0.05);
      const T = on && P.mode === 'ride' && P.airborne ? P.trick : null, now = T?.id || '';
      if (now !== id) { if (id && !shut && on && P.mode === 'ride') shutIt(); id = now; shut = false; turn = 0; if (now) go(now); }
      if (now === 'whip') { if (T.k > 0.25 && !swung) { swung = true; H('devir', 0.16 + 0.26 * (T.size || 0.7), 1.3, 0, clamp((T.side || 1) * -0.3, -1, 1)); } } else swung = false; // boşta dönen tekerlerin savruluşu
      if (now === 'barspin' || now === 'tailwhip') { const k = Math.floor((now === 'barspin' ? P.barspin : P.whip) / TAU + 0.02); if (T.done && !shut) shutIt(); else if (k > turn) { turn = k; go(now); } } // tur bitti: tutuldu ya da ikincisine geçti
      if (!on || !P.airborne) { spin = flip = 0; return; }
      const s = Math.floor((Math.abs(P.spin) + 1.2) / Math.PI), f = Math.floor((Math.abs(P.flip) + 1.9) / Math.PI);
      if (s > spin) { spin = s; H('savur', 0.34 + 0.05 * Math.min(s, 4), 0.72 + 0.05 * s, 0, clamp(Math.sign(P.spin) * 0.35, -1, 1)); } if (f > flip) { flip = f; H('devir', 0.6, 0.86 + 0.07 * f); }
    },
  };
}
