import { lerp, sat } from '../core/math.js';
import { accent, countBeats, stepRate } from '../game/stair-beat.js';
/**
 * Merdiven inişinin sesi. Her vuruşta ön tekerin "tac"ı, ardından arka tekerin ağır "toc"u duyulur, aradaki basamaklar kısık birer "tıp"tır. Vuruşun gücü ortak sayaçtan gelir (stair-beat.js, accent):
 * gözün gördüğü sert vuruş sert, yumuşağı yumuşak duyulur ve hiçbir ikisi birbirine benzemez; güçlü vuruş taşa çakar ve kadroyu takırdatır, zayıfı yalnız lastiğin tok basışıdır.
 * Hız duyulur: yavaş inişte basamaklar tek tek ve bastırılmış, hızlandıkça gür, keskin ve takırtılıdır. Darbeler ses saatinde önceden planlanır: kare hızı ritmi bozmaz.
 * Bisiklet duyulur: arkası sert kadro takırdar ve tizdir, uzun süspansiyonlu inişte basamakları tok bir pofla yutar.
 */
const LOOK = 0.085, REAR = 0.4, RUN = 0.3, rr = (a, b) => a + Math.random() * (b - a);

export function createStairs(M) {
  const { ctx } = M, tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 6000; tone.connect(M.bus.fx); M.bus.stair = tone;
  const climb = { step: 0, rate: 0, t: 1, every: 0, next: -1, last: -1 }; let src = null, live = false, sent = -1, want = -1, at = 0, bright = 6000;
  const H = (name, g, rate, t, wet = 0) => M.hit('stair', name, g, rate, t - ctx.currentTime, 0, wet);
  /** t anındaki i. vuruş; T iki vuruşun arası, n kaç basamakta bir vurulduğu, hard 0 (uzun süspansiyon) .. 1 (sert kadro), fast 0..1 hız, g güç. */
  function beat(i, t, T, n, hard, fast, g) {
    const a = accent(i), b = accent(i + 7.3), low = lerp(0.8, 1, hard) * (1 + accent(i + 2.9, -0.06, 0.06)), late = accent(i + 4.4, -0.05, 0.05), top = a > 0.72 - 0.2 * fast;
    H(top ? 'tac' : 'tok', g * a, low * (0.97 + 0.03 * a), t, 0.08); H('toc', g * lerp(0.42, 0.62, fast) * b, low * rr(0.97, 1.03), t + T * (REAR + late), 0.06);
    if (hard > 0.3) { if (top) H('takir', g * hard * lerp(0.16, 0.44, fast) * a, rr(0.9, 1.14), t + 0.009 + 0.05 * Math.abs(late)); if (b > 1) H('chain', g * hard * lerp(0.1, 0.26, fast) * b, rr(0.92, 1.2), t + T * 0.55); } else H('pof', g * 0.6 * (1 - hard) * a, rr(0.92, 1.08), t + 0.004);
    if (hard < 0.6 && b > 1.05) H('psss', g * 0.15 * (1 - hard), rr(1.1, 1.35), t + 0.02);
    const rear = Math.round(n * REAR); for (let j = 1, m = 0; j < n && m < 2; j++) if (j !== rear) { m++; H('ta', g * 0.2 * accent(i + j * 1.7, 0.35, 0.86), low * rr(0.92, 1.08), t + (j + late) / n * T); } // arka tekerin düştüğü basamak zaten duyuluyor
  }
  return {
    /** on: tekerler basamakta mı, v hız, hard kadronun sertliği. İnişte fiziğin basamak sayacını (P.stair) izler; tırmanırken sayaç durur, basamak hızdan sayılır. */
    update(dt, P, on, v, hard) {
      const S = P.stair?.on ? P.stair : climb; hard *= 1 - 0.4 * (S.calm || 0); climb.step += v / RUN * dt; climb.rate = v / RUN; const go = on && v >= 0.7 && !(S === climb && P.vel?.y < -0.3), fresh = !live || S !== src; src = S; live = go; if (!go) return;
      if (fresh) { climb.next = -1; want = -1; } countBeats(S, v); if (fresh) sent = S.last; const now = ctx.currentTime, lag = Math.min(ctx.outputLatency || 0, 0.12), rate = stepRate(S, v), n = S.every, T = n / rate, fast = sat((v - 1.5) / 9.5);
      let i = S.next; while (i < sent + 0.5) i += n; // sıraya konmuş vuruşları atlar
      const seen = now + (i - S.step) / rate - lag; at = i === want ? at + (seen - at) * 0.2 : seen; // basamak sayacına yumuşakça bağlı kalır: ses saatinin sıçraması ritme geçmez
      const open = lerp(2600, 7600, hard) * lerp(0.7, 1.05, fast); if (Math.abs(open - bright) > 80) tone.frequency.value = bright = open; const g = lerp(0.27, 0.78, Math.pow(fast, 0.8));
      for (let k = 0; k < 4 && at < now + LOOK; k++) { if (at > now - 0.03) beat(i, Math.max(at, now + 0.001), T, n, hard, fast, g); sent = i; i += n; at += T; } want = i;
    },
  };
}
