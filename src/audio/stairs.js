import { lerp, sat } from '../core/math.js';
import { beatAhead, beatEvery, beatFirst, stepRate } from '../game/stair-beat.js';
/**
 * Merdiven inişinin sesi: tac-toc, tac-toc. Her vuruşta ön tekerin keskin "tac"ı, ardından arka tekerin tok "toc"u duyulur; aradaki basamaklar çok kısıktır.
 * Dört vuruşta bir dönen vurgu (SWAY) dizinin makineli tüfeğe dönmesini önler. Darbeler ses saatinde, önceden planlanır: kare hızı ritmi bozmaz.
 * Bisiklet duyulur: arkası sert kadro takırdar ve tizdir, uzun süspansiyonlu inişte basamakları tok bir pofla yutar.
 */
const LOOK = 0.085, REAR = 0.4, RUN = 0.3, SWAY = [1, 0.74, 0.88, 0.7], TUNE = [1, 0.95, 0.985, 0.93], rr = (a, b) => a + Math.random() * (b - a);

export function createStairs(M) {
  const { ctx } = M, tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 6000; tone.connect(M.bus.fx); M.bus.stair = tone;
  const climb = { step: 0, rate: 0, t: 1 }; let src = null, next = 0, at = 0, last = 0, every = 1, n = 0, bright = 6000;
  const H = (name, g, rate, t, wet = 0) => M.hit('stair', name, g, rate, t - ctx.currentTime, 0, wet);
  /** t anındaki vuruş; T iki vuruşun arası, hard 0 (uzun süspansiyon) .. 1 (sert kadro), g güç. */
  function beat(t, T, hard, g) {
    const k = SWAY[n & 3], low = lerp(0.8, 1, hard) * TUNE[n & 3], j = () => rr(-0.002, 0.002); H('tac', g * k * rr(0.94, 1.06), low * rr(0.98, 1.02), t, 0.1); H('toc', g * 0.34 * k * rr(0.92, 1.08), low * rr(0.97, 1.03), t + T * REAR + j(), 0.06);
    if (hard > 0.3) { H('takir', g * 0.3 * hard * k, rr(0.92, 1.12), t + 0.011 + j()); if (n % 2 === 0) H('chain', g * 0.2 * hard, rr(0.95, 1.2), t + T * 0.55); } else H('pof', g * 0.62 * (1 - hard) * k, rr(0.94, 1.06), t + 0.004);
    if (hard < 0.6 && n % 4 === 2) H('psss', g * 0.14 * (1 - hard), rr(1.15, 1.35), t + 0.02);
    const rear = Math.round(every * REAR); for (let i = 1, m = 0; i < every && m < 2; i++) if (i !== rear) { m++; H('ta', g * 0.12 * rr(0.8, 1.15), low * rr(0.92, 1.06), t + i / every * T + j()); } // arka tekerin düştüğü basamak zaten duyuluyor
    n++;
  }
  return {
    /** on: tekerler basamakta mı, v hız, hard kadronun sertliği. İnişte fiziğin basamak sayacını (P.stair) izler; tırmanırken sayaç durur, basamak hızdan sayılır. */
    update(dt, P, on, v, hard) {
      const S = P.stair?.on ? P.stair : climb; climb.step += v / RUN * dt; climb.rate = v / RUN; if (S !== src || !on || v < 0.7 || (S === climb && P.vel?.y < -0.3)) next = 0; else next ||= -1; src = S; if (!next) return;
      const now = ctx.currentTime, lag = Math.min(ctx.outputLatency || 0, 0.12), rate = stepRate(S, v); every = beatEvery(S, rate, every); const T = every / rate;
      if (next < 0) { next = beatFirst(S, every); at = 0; n = 0; last = now - T; }
      let seen = now + beatAhead(S, every, next) / rate - lag; if (seen < last + T * 0.5) seen += T; at = at ? at + (seen - at) * 0.2 : seen; // basamak sayacına yumuşakça bağlı kalır: ses saatinin sıçraması ritme geçmez
      const open = lerp(2600, 7600, hard); if (Math.abs(open - bright) > 50) tone.frequency.value = bright = open; const g = lerp(0.34, 0.62, sat((v - 2) / 8));
      for (let i = 0; i < 4 && at < now + LOOK; i++) { if (at > now - 0.03) { beat(Math.max(at, now + 0.001), T, hard, g); last = at; } next += every; at += T; }
    },
  };
}
