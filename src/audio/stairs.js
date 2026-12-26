import { lerp, sat } from '../core/math.js';
import { accent, countBeats, stepRate } from '../game/stair-beat.js';
import { MACKA_STAIRS, STREET } from '../world/macka-plan.js';
/**
 * Merdiven inişinin sesi. Her vuruşta ön tekerin "tac"ı, ardından arka tekerin ağır "toc"u duyulur, aradaki basamaklar kısık birer "tıp"tır. Vuruşun gücü ortak sayaçtan gelir (stair-beat.js, accent):
 * gözün gördüğü sert vuruş sert, yumuşağı yumuşak duyulur ve hiçbir ikisi birbirine benzemez; güçlü vuruş taşa çakar ve kadroyu takırdatır, zayıfı yalnız lastiğin tok basışıdır.
 * Hız duyulur: yavaş inişte her basamak tek başına, dolgun bir "tup"tur; hızlandıkça sertleri çoğalır, aradaki basamaklar sıkışıp gevşeyen bir takırtıya döner. Makineli tüfek gibi eşit saymaz: hiçbir basamak öncekinin örneğini, perdesini, anını yinelemez. Darbeler ses saatinde önceden planlanır: kare hızı ritmi bozmaz.
 * Bisiklet duyulur: arkası sert kadro kurudur, uzun süspansiyonlu basamakları tok bir pofla yutar ve yağı fısıldar; yalnız ucuz bisikletin gevşek parçaları takırdar.
 * Basamak duyulur: taş, Maçka'nın tuğlası, ahşap ve saç ızgara ayrı kayıtlardır (KIT); aradaki kısık tıpırtı da o malzemedendir.
 */
export const KIT = { stone: ['tac', 'tok', 'toc', 1, 'ta'], brick: ['tugon', 'tugon', 'tugar', 1.05, 'ta'], wood: ['ahson', 'ahson', 'ahsar', 1.05, 'ahson'], metal: ['izgon', 'izgon', 'izgar', 1, 'izgon'] }; // [ön teker sert, ön teker yumuşak, arka teker, düzey, aradakiler]
/** Fizik tuğlayı bilmez, ona taştır; kulak yerinden tanır: Maçka parkının sürülen şeridi. */
const son = MACKA_STAIRS.at(-1), BRICK = { x0: 174, x1: 204, z0: STREET.z1, z1: son.z + son.go.reduce((s, q) => s + (q.land || q * son.run), 0) + 2 };
export const floorOf = P => (P.pos && (P.mat === 'stone' || P.mat === 'concrete') && P.pos.x > BRICK.x0 && P.pos.x < BRICK.x1 && P.pos.z > BRICK.z0 && P.pos.z < BRICK.z1 ? 'brick' : P.mat);
export const kitOf = mat => KIT[mat] || KIT.stone;
const LOOK = 0.085, REAR = 0.4, RUN = 0.3, rr = (a, b) => a + Math.random() * (b - a);

export function createStairs(M) {
  const { ctx } = M, tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 6000; tone.connect(M.bus.fx); M.bus.stair = tone;
  const climb = { step: 0, rate: 0, t: 1, every: 0, next: -1, last: -1 }; let src = null, live = false, sent = -1, want = -1, at = 0, bright = 6000;
  const H = (name, g, rate, t, wet = 0) => M.hit('stair', name, g, rate, t - ctx.currentTime, 0, wet);
  /** t anındaki i. vuruş; T iki vuruşun arası, n kaç basamakta bir vurulduğu, hard 0 (uzun süspansiyon) .. 1 (sert kadro), loose gevşek parça payı, fast 0..1 hız, g güç, K basamağın kayıtları. */
  function beat(i, t, T, n, hard, loose, fast, g, K) {
    const a = accent(i), b = accent(i + 7.3), low = lerp(0.8, 1, hard) * (1 + accent(i + 2.9, -0.06, 0.06)), late = accent(i + 4.4, -0.05, 0.05), top = a > 0.72 - 0.2 * fast;
    t += 0.005 * accent(i + 5.1, 0, 1); H(K[top ? 0 : 1], g * a, low * rr(0.95, 1.03), t, 0.08); H(K[2], g * lerp(0.58, 0.7, fast) * b, low * rr(0.94, 1.04), t + T * (REAR + late), 0.06);
    if (loose > 0.05 && top) H('takir', g * loose * lerp(0.2, 0.46, fast) * a, rr(0.9, 1.14), t + 0.009 + 0.05 * Math.abs(late)); if (b > 1) H('chain', g * (0.35 + 0.65 * hard) * lerp(0.08, 0.22, fast) * b, rr(0.88, 1.12), t + T * 0.55); if (hard < 0.35) H('pof', g * 0.6 * (1 - hard) * a, rr(0.92, 1.08), t + 0.004);
    if (hard < 0.6 && b > 1.05) H('psss', g * 0.24 * (1 - hard), rr(1.05, 1.35), t + 0.012);
    const rear = Math.round(n * REAR); for (let j = 1, m = 0; j < n && m < 2; j++) if (j !== rear) { m++; H(K[4], g * lerp(0.17, 0.2, fast) * accent(i + j * 1.7, 0.4, 0.89), low * rr(0.86, 1.1), t + (j + accent(i + j * 3.1, -0.16, 0.16)) / n * T); } // arka tekerin düştüğü basamak zaten duyuluyor
  }
  return {
    /** on: tekerler basamakta mı, v hız, hard kadronun sertliği. İnişte fiziğin basamak sayacını (P.stair) izler; tırmanırken sayaç durur, basamak hızdan sayılır. */
    update(dt, P, on, v, hard, loose = 0, mat = P.mat) {
      const S = P.stair?.on ? P.stair : climb; hard *= 1 - 0.4 * (S.calm || 0); climb.step += v / RUN * dt; climb.rate = v / RUN; const go = on && v >= 0.7 && !(S === climb && P.vel?.y < -0.3), fresh = !live || S !== src; src = S; live = go; if (!go) return;
      if (fresh) { climb.next = -1; want = -1; } countBeats(S, v); if (fresh) sent = S.last; const now = ctx.currentTime, lag = Math.min(ctx.outputLatency || 0, 0.12), rate = stepRate(S, v), n = S.every, T = n / rate, fast = sat((v - 1.5) / 9.5);
      let i = S.next; while (i < sent + 0.5) i += n; // sıraya konmuş vuruşları atlar
      const seen = now + (i - S.step) / rate - lag; at = i === want ? at + (seen - at) * 0.2 : seen; // basamak sayacına yumuşakça bağlı kalır: ses saatinin sıçraması ritme geçmez
      const K = kitOf(mat), open = lerp(3800, 7800, hard) * lerp(0.8, 1.05, fast); if (Math.abs(open - bright) > 80) tone.frequency.value = bright = open; const g = K[3] * lerp(0.33, 0.8, Math.pow(fast, 0.8));
      for (let k = 0; k < 4 && at < now + LOOK; k++) { if (at > now - 0.03) beat(i, Math.max(at, now + 0.001), T, n, hard, loose, fast, g, K); sent = i; i += n; at += T; } want = i;
    },
  };
}
