import { Quaternion, Vector3 } from 'three';
import { clamp, smooth } from '../core/math.js';
import { BIND, L } from './rider-rig.js';

/**
 * Düşen sürücünün yerden kalkışı. Ragdoll'un 16 noktasını (rider-ragdoll.js) yattığı yerden üç duruşa götürür: ellerle itip dört ayak (sırtüstü düşen: oturup dizleri çeker),
 * tek diz üstü (oturan çömelir), ayakta. Uzuv boyları iki kemikli çözümden gelir, el ve ayak bastığı yerin zeminini sorar: merdivende de basamağa basar. Düşüşten kalan hız kısa sürede söner, beden kayarken de doğrulabilir.
 */
const NECK = 0, HEAD = 1, S = 2, E = 4, W = 6, H = 8, K = 10, A = 12, T = 14, COUNT = 16, V = () => new Vector3();
const SH = BIND.shoulder.clone().setX(0), HP = BIND.hip.clone().setX(0).sub(BIND.pelvis), SPINE = SH.clone().sub(BIND.pelvis), NK = BIND.neck.clone().sub(SH), SK = BIND.skull.clone().sub(BIND.neck), TOE = new Vector3(0, -0.05, 0.13);
/**
 * Duruşlar. p: leğen [yükseklik, ileri, öne eğim], c: göğsün eğimi, h: başın eğimi, w: göğsün dönüşü; el [yan, yükseklik, ileri], ayak (bilek) [yan, yükseklik, ileri, parmakların yere eğimi], sol ve sağ ayrı. ew, kn: dirsek ve diz yönü.
 */
const ALL4 = { p: [0.45, -0.3, 1.02], c: 1.22, h: 0.55, w: 0, hand: [[0.23, 0.045, 0.2], [0.23, 0.045, 0.16]], foot: [[0.13, 0.085, -0.66, 0.9], [0.15, 0.085, -0.62, 0.9]], ew: [0.8, 0.1, -0.6], kn: [0.12, -0.5, 1] };
const SIT = { p: [0.13, -0.2, -0.12], c: 0.42, h: 0.2, w: 0.2, hand: [[0.2, 0.42, 0.2], [0.36, 0.045, -0.36]], foot: [[0.14, 0.09, 0.4, 0], [0.13, 0.09, 0.24, 0]], ew: [0.7, -0.1, -0.7], kn: [0.25, 0.7, 0.7] };
const KNEEL = { p: [0.5, -0.1, 0.3], c: 0.62, h: 0.18, w: -0.12, hand: [[0.17, 0.57, 0.3], [0.33, 0.3, 0.2]], foot: [[0.13, 0.09, 0.27, 0], [0.12, 0.1, -0.44, 1]], ew: [0.8, -0.1, -0.6], kn: [0.12, 0.1, 1] };
/** Oturan, ayaklarını kaydırmadan çömelip doğrulur. */
const SQUAT = { p: [0.4, -0.02, 0.62], c: 0.78, h: 0.15, w: 0.1, hand: [[0.2, 0.5, 0.42], [0.4, 0.06, -0.12]], foot: [[0.14, 0.09, 0.3, 0], [0.13, 0.09, 0.14, 0]], ew: [0.8, -0.1, -0.6], kn: [0.3, 0.35, 0.9] };
const STAND = { p: [0.93, 0.13, 0.04], c: 0.14, h: 0.02, w: 0, hand: [[0.31, 0.93, 0.2], [0.32, 0.92, 0.17]], foot: [[0.13, 0.09, 0.23, 0], [0.13, 0.09, 0.03, 0]], ew: [0.4, -0.2, -1], kn: [0.15, 0, 1] };
const AT = [0, 0.36, 0.66, 1], num = (f, k, u) => { // eğrinin duruşlardan durmadan geçmesi için aradaki eğim komşularınkidir
  const i = u < AT[1] ? 1 : u < AT[2] ? 1 : 2, a = f(k[i]), b = f(k[i + 1]), d = AT[i + 1] - AT[i], x = clamp((u - AT[i]) / d, 0, 1), mid = (f(k[3]) - f(k[1])) / (AT[3] - AT[1]) * d, m0 = i > 1 ? mid : 0, m1 = i > 1 ? 0 : mid, x2 = x * x, x3 = x2 * x;
  return a * (2 * x3 - 3 * x2 + 1) + m0 * (x3 - 2 * x2 + x) + b * (3 * x2 - 2 * x3) + m1 * (x3 - x2);
};

export class GetUp {
  /** p: noktalar, v: bedenin kalan hızı (m/s), front: göğsün baktığı yön (birim), dur: süre (sn). */
  constructor(rig, p, v, front, dur) {
    this.rig = rig; this.t = 0; this.dur = dur; this.from = p.map(q => q.clone()); this.v = v.clone().setY(0).clampLength(0, 3.5); this.off = V(); this.at = V().copy(p[H]).add(p[H + 1]).multiplyScalar(0.5); this.floor = null; this.base = this.at.y; this.g = {};
    const up = V().copy(p[S]).add(p[S + 1]).multiplyScalar(0.5).sub(this.at), back = front.y > 0.3; if (back) up.negate(); if (Math.hypot(up.x, up.z) < 0.1) up.copy(front).setY(0); this.yaw = Math.atan2(up.x, up.z); // sırtüstü yatan ayaklarına doğru, yüzükoyun yatan başına doğru kalkar
    this.k = [null, back ? SIT : ALL4, back ? SQUAT : KNEEL, STAND]; this.a = V(); this.b = V(); this.c = V(); this.m = V(); this.q = new Quaternion(); this.q2 = new Quaternion(); this.X = new Vector3(1, 0, 0); this.Y = new Vector3(0, 1, 0); this.to = Array.from({ length: COUNT }, V); this.hq = [new Quaternion(), new Quaternion()];
  }
  get k01() { return clamp(this.t / this.dur, 0, 1); }
  ground(x, z, y) { return this.floor ? this.floor.height(x, z, y, this.g) : 0; }
  /** Duruşun yerel noktası dünyaya. */
  put(out, x, y, z, g) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), o = this.at, X = o.x + this.off.x + x * c + z * s, Z = o.z + this.off.z - x * s + z * c; return out.set(X, (g ?? this.ground(X, Z, this.base + 0.45)) + y, Z); }
  /** Bir adım: noktaları P'ye yazar. */
  step(dt, P, floor) {
    this.floor = floor; this.t += dt; this.off.addScaledVector(this.v, dt); this.v.multiplyScalar(Math.exp(-6 * dt)); const u = this.k01, k = this.k, N = f => num(f, k, u), to = this.to, a = this.a, q = this.q, sh = this.b;
    const lean = N(o => o.p[2]), chest = N(o => o.c), look = N(o => o.h), turn = N(o => o.w), z0 = N(o => o.p[1]);
    // yerin yüksekliği: iki ayağın ortası ile leğenin altı; basamakta beden bastığı yere göre doğrulur
    const foot = [0, 1].map(s => [N(o => o.foot[s][0]) * (s ? -1 : 1), N(o => o.foot[s][1]), N(o => o.foot[s][2]), N(o => o.foot[s][3])]); let gy = 0; for (let s = 0; s < 2; s++) { this.put(to[A + s], foot[s][0], foot[s][1], foot[s][2]); gy += (to[A + s].y - foot[s][1]) / 2; }
    const pel = this.put(this.c, 0, N(o => o.p[0]), z0, gy), yaw = this.q2.setFromAxisAngle(this.Y, this.yaw); q.copy(yaw).multiply(this.hq[0].setFromAxisAngle(this.X, lean)); for (let s = 0; s < 2; s++) to[H + s].copy(BIND.hip).setX(BIND.hip.x * (s ? -1 : 1)).sub(BIND.pelvis).applyQuaternion(q).add(pel);
    this.hq[1].copy(yaw).multiply(this.hq[0].setFromAxisAngle(this.X, chest)).multiply(this.hq[0].setFromAxisAngle(this.Y, turn)); sh.copy(SPINE).multiplyScalar(0.45).applyQuaternion(q).add(pel).add(a.copy(SPINE).multiplyScalar(0.55).applyQuaternion(this.hq[1])); // bel iki eğimin arasında kıvrılır
    for (let s = 0; s < 2; s++) to[S + s].set(BIND.shoulder.x * (s ? -1 : 1), 0, 0).applyQuaternion(this.hq[1]).add(sh); to[NECK].copy(NK).applyQuaternion(this.hq[1]).add(sh); q.copy(yaw).multiply(this.hq[0].setFromAxisAngle(this.X, look)); to[HEAD].copy(SK).applyQuaternion(q).add(to[NECK]);
    for (let s = 0; s < 2; s++) {
      const x = s ? -1 : 1, hy = N(o => o.hand[s][1]); this.put(to[W + s], x * N(o => o.hand[s][0]), hy, N(o => o.hand[s][2]), hy < 0.1 ? undefined : gy); this.rig.solve(to[S + s], to[W + s], a.set(x * N(o => o.ew[0]), N(o => o.ew[1]), N(o => o.ew[2])).applyQuaternion(yaw), L.upper, L.fore, to[E + s]);
      this.rig.solve(to[H + s], to[A + s], a.set(x * N(o => o.kn[0]), N(o => o.kn[1]), N(o => o.kn[2])).applyQuaternion(yaw), L.thigh, L.shin, to[K + s]); to[T + s].copy(TOE).applyAxisAngle(this.X, foot[s][3]).applyQuaternion(yaw).add(to[A + s]);
    }
    const w = smooth(0, AT[1], u); for (let i = 0; i < COUNT; i++) P[i].copy(this.from[i]).add(this.off).lerp(to[i], w); return w;
  }
}
