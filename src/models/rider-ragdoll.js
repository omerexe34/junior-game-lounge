import { Matrix4, Quaternion, Vector3 } from 'three';
import { lerp, clamp, smooth, wrap } from '../core/math.js';
import { B, BIND, L, SIDE_N, frameYZ } from './rider-rig.js';
import { GetUp } from './rider-getup.js';

/**
 * Düşme benzetimi: 16 noktalı Verlet. Uzunluk ve açı sınırları yinelemeli çözülür, her nokta Ground ile çarpışır.
 * Donanım kemiklere bağlı olduğundan kendiliğinden gelir. Konumlar dünya uzayındadır (grup matrisi birim).
 */
const NECK = 0, HEAD = 1, S = 2, E = 4, W = 6, H = 8, K = 10, A = 12, T = 14, COUNT = 16;
const RADIUS = [0.075, 0.135, 0.085, 0.085, 0.052, 0.052, 0.038, 0.038, 0.105, 0.105, 0.068, 0.068, 0.058, 0.058, 0.052, 0.052];
/** Gövdenin eklem çizgisinden taşan kalınlığı: [omuzdan kalçaya yeri, ön, arka]. Giysi ve koruma payı içindedir. */
const TRUNK = [[0.2, 0.182, 0.085], [0.6, 0.168, 0.075], [1, 0.13, 0.105]], WIDE = 0.09;
/** Ters kütle: gövde ağır, uçlar hafif. */
const INV = [0.35, 0.55, 0.4, 0.4, 0.85, 0.85, 1.1, 1.1, 0.3, 0.3, 0.6, 0.6, 0.9, 0.9, 1.2, 1.2];
const G = 12, STEP = 1 / 120, ITER = 9, V = () => new Vector3();
const TOE = new Vector3(0, -0.05, 0.13), HIP_MID = BIND.hip.clone().setX(0).sub(BIND.pelvis), SH_MID = BIND.shoulder.clone().setX(0).sub(BIND.chest), SKULL = BIND.skull.clone().sub(BIND.head);
const FOOT0 = frameYZ(new Quaternion(), TOE, new Vector3(0, 1, 0)).invert(), CURL = [0.3, 0.38, 0.42, 0.46], FIST = [0, 0, 0, 0];
/** [i, j, en az, en çok] : aralık sınırları. Eklem açılarının uzunluk karşılığı. */
const RANGE = [[HEAD, S, 0.2, 0.31], [HEAD, S + 1, 0.2, 0.31], [K, K + 1, 0.13, 0.66], [A, A + 1, 0.11, 1.05], [K, A + 1, 0.12, 9], [K + 1, A, 0.12, 9], [HEAD, H, 0.5, 9], [HEAD, H + 1, 0.5, 9], [W, NECK, 0.17, 9], [W + 1, NECK, 0.17, 9], [HEAD, K, 0.3, 9], [HEAD, K + 1, 0.3, 9], [HEAD, W, 0.17, 9], [HEAD, W + 1, 0.17, 9]];
for (let s = 0; s < 2; s++) RANGE.push([S + s, W + s, 0.2, L.upper + L.fore - 0.006], [H + s, A + s, 0.27, L.thigh + L.shin - 0.006], [S + s, K + s, 0.27, 9], [K + s, T + s, 0.37, 0.475], [E + s, H + s, 0.17, 9], [E + s, H + 1 - s, 0.2, 9], [W + s, H + s, 0.14, 9], [W + s, W + 1 - s, 0.09, 9]);

const scratch = { m: new Matrix4(), q: new Quaternion(), q2: new Quaternion(), q3: new Quaternion(), a: V(), b: V(), c: V(), d: V(), e: V(), n: V(), x: V(), y: V(), z: V() };
/** Sol-sağ çiftinden ve yukarıdan çatkı. */
function bodyFrame(out, left, right, up) { const t = scratch; t.x.copy(left).sub(right).normalize(); t.y.copy(up).addScaledVector(t.x, -up.dot(t.x)); if (t.y.lengthSq() < 1e-8) t.y.set(0, 1, 0.01); t.y.normalize(); t.z.crossVectors(t.x, t.y); return out.setFromRotationMatrix(t.m.makeBasis(t.x, t.y, t.z)); }

const ROLL = 0.85; // savrulan bedenin toplanmış kaldığı süre (sn)
const OPEN_HIP = 0.74, OPEN_KNEE = 0.66, KO = 0.07;
const SOFT = 0.5;
const MS = INV[S] / INV[E], TWIST = [-1.75, 1.3]; // üst kolun kendi çevresinde dönebildiği açı (rad, bağlama duruşuna göre)
const MK = INV[H] / INV[K]; // tepki payı: sınırlar bedene dışarıdan itme vermesin
/** Uzuvlar gövdeden uca doğru: [içteki, dıştaki, boy]. REACH: çarpışma iterken en çok bu kat uzarlar. */
const CHAIN = [[S, E, L.upper], [E, W, L.fore], [H, K, L.thigh], [K, A, L.shin], [A, T, TOE.length()]], REACH = 1.08;
const sum = (a, b) => a + b, LIMB = Array.from({ length: COUNT }, (_, i) => [W, W + 1, E, E + 1, K, K + 1, A, A + 1, T, T + 1].includes(i));
export class Ragdoll {
  /** o: {matrix: araç çerçevesinin dünya matrisi, vel: Vector3 m/s, spin: Vector3 rad/s ya da sayı (öne takla), vault: ayakların alçak engelden sıyrılma süresi (sn), heavy: tepeden çakılan beden (0..1): toplanıp yuvarlanmaz, yere yayılır} */
  constructor(rig, o = {}) {
    this.rig = rig; this.t = 0; this.acc = 0; this.still = 0; this.done = false; this.markT = 0; this.touched = false; this.rest = 0; this.headR = RADIUS[HEAD]; this.turn = this.side = 0; this.flat = [0, 0]; this.palm = [0, 0]; this.tw = [0, 0]; this.bend = [V(), V()]; this.floor = null; this.dt = 0; this.lay = 0; this.mark = Array.from({ length: COUNT }, V); this.p = Array.from({ length: COUNT }, V); this.o = Array.from({ length: COUNT }, V); this.ok = Array.from({ length: COUNT }, V); this.pelvis = V();
    this.g = {}; this.c = {}; this.out = { settled: false, up: 0, x: 0, y: 0, z: 0 }; this.up = null; this.handQ = [new Quaternion(), new Quaternion()]; this.footQ = [new Quaternion(), new Quaternion()]; this.low = 1e9; this.hit = new Uint8Array(COUNT); this.impact = 0;
    const m = o.matrix || new Matrix4(), q = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m)), J = rig.J, P = this.p, w = (i, v) => P[i].copy(v).applyMatrix4(m), t = scratch;
    // Kemikleri dünyaya taşı, noktaları eklemlerden al
    const Q = rig.quat.map(k => q.clone().multiply(k)), skull = SKULL.clone().applyQuaternion(rig.quat[B.head]).add(rig.pos[B.head]);
    w(NECK, rig.pos[B.neck]); w(HEAD, skull); for (let s = 0; s < 2; s++) { w(S + s, J.S[s]); w(E + s, J.E[s]); w(W + s, J.W[s]); w(H + s, J.H[s]); w(K + s, J.K[s]); w(A + s, J.A[s]); w(T + s, t.a.copy(TOE).applyQuaternion(rig.quat[B.foot + s * SIDE_N]).add(J.A[s])); }
    this.arm0 = [0, 1].map(s => [new Vector3(s ? -BIND.armDir.x : BIND.armDir.x, BIND.armDir.y, BIND.armDir.z), new Vector3(0, 0, 1).applyQuaternion(rig.bindQ[B.arm + s * SIDE_N])]);
    this.armPole = J.armPole.map(v => v.clone().applyQuaternion(q)); this.legPole = J.legPole.map(v => v.clone().applyQuaternion(q));
    // Uzunluklar: iskeletin kendi ölçüsü (poz çözümünün santimlik esnemesi yavaşça geri alınır)
    const d = (a, b, l) => [a, b, l ?? P[a].distanceTo(P[b])], Sh = BIND.shoulder, Hp = BIND.hip, N = BIND.neck, dist = (a, b, x = 1) => Math.hypot(a.x - b.x * x, a.y - b.y, a.z - b.z);
    this.links = [d(NECK, HEAD, dist(BIND.neck, BIND.skull)), d(S, S + 1, Sh.x * 2), d(H, H + 1, Hp.x * 2)];
    const bend = clamp(P[S].distanceTo(P[H]) / dist(Sh, Hp), 0.86, 1.02);
    for (let s = 0; s < 2; s++) this.links.push(d(S + s, H + s, dist(Sh, Hp) * bend), d(S + s, H + 1 - s, dist(Sh, Hp, -1) * bend), d(NECK, S + s, dist(N, Sh)), d(NECK, H + s, dist(N, Hp) * bend), d(S + s, E + s, L.upper), d(E + s, W + s, L.fore), d(H + s, K + s, L.thigh), d(K + s, A + s, L.shin), d(A + s, T + s, TOE.length()));
    // Hızla savrulan beden kendini toplar: dizler göğse, topuklar kalçaya, eller yüze. [i, j, başlangıç açıklığı, toplanmış açıklık]
    this.tuck = []; for (let s = 0; s < 2; s++) for (const [i, j, l] of [[S + s, K + s, 0.42], [H + s, A + s, 0.5], [W + s, HEAD, 0.32]]) { const n = P[i].distanceTo(P[j]); this.tuck.push([i, j, n, Math.min(n, l)]); }
    this.heavy = o.heavy || 0; this.fling = smooth(2.5, 6, Math.hypot(o.vel?.x || 0, o.vel?.z || 0)) * (1 - 0.75 * this.heavy); this.tone = this.wall = 0; this.wallN = V(); this.vault = o.vault || 0;
    // Yönelim payları: ham çatkıdan gerçek kemik yönelimine (ilk karede sıçrama olmaz)
    this._frames(); this.offP = this.rawP.clone().invert().multiply(Q[B.pelvis]); this.offC = this.rawC.clone().invert().multiply(Q[B.chest]); this.offH = this.rawH.clone().invert().multiply(Q[B.head]);
    this.offHand = [0, 1].map(s => frameYZ(new Quaternion(), t.a.copy(P[W + s]).sub(P[E + s]), t.b.copy(this.armPole[s]).negate()).invert().multiply(Q[B.hand + s * SIDE_N]));
    this.relax = [0, 1].map(s => rig.bindQ[B.fore + s * SIDE_N].clone().invert().multiply(rig.bindQ[B.hand + s * SIDE_N])); this.offH0 = new Quaternion();
    const vel = o.vel || V(), spin = V(); if (typeof o.spin === 'number') spin.set(o.spin, 0, 0).applyQuaternion(q); else if (o.spin) spin.set(o.spin.x || 0, o.spin.y || 0, o.spin.z || 0);
    if (spin.lengthSq() < 0.04) { const sp = Math.hypot(vel.x || 0, vel.z || 0); spin.set((vel.z || 0) / (sp || 1), 0, -(vel.x || 0) / (sp || 1)).multiplyScalar(Math.min(4, sp * 0.4)); } // hız yönünde yuvarlan
    const c = this._mid(this.pelvis).clone().lerp(P[NECK], 0.45), v = V(), r = V(); spin.clampLength(0, 9);
    for (let i = 0; i < COUNT; i++) { r.copy(P[i]).sub(c); v.crossVectors(spin, r).add(vel).clampLength(0, 28); const n = Math.sin(i * 12.9) * 0.5; v.x += n; v.y += Math.sin(i * 7.7) * 0.4; v.z -= n * 0.6; if (!Number.isFinite(v.x + v.y + v.z)) v.set(0, 0, 0); this.o[i].copy(P[i]).addScaledVector(v, -STEP); this.ok[i].copy(P[i]); }
  }
  _mid(out) { return out.copy(this.p[H]).add(this.p[H + 1]).multiplyScalar(0.5); }
  _frames() {
    const P = this.p, t = scratch, up = t.a.copy(P[S]).add(P[S + 1]).sub(P[H]).sub(P[H + 1]); this.rawP = bodyFrame(this.rawP || new Quaternion(), P[H], P[H + 1], up); this.rawC = bodyFrame(this.rawC || new Quaternion(), P[S], P[S + 1], up);
    this.rawH = frameYZ(this.rawH || new Quaternion(), t.b.copy(P[HEAD]).sub(P[NECK]), t.c.set(0, 0, 1).applyQuaternion(this.rawC));
  }

  /** Bisiklet kalın bir levha sayılır: içinde kalan nokta, bisiklet yatıyorsa üstüne, ayaktaysa bulunduğu yana yavaşça çıkarılır (hız üretmez). */
  _bike(m) {
    const e = m.elements, up = e[1], soft = clamp((this.t - 0.25) / 0.4, 0, 1) * 0.006; if (!soft) return;
    for (let i = 0; i < COUNT; i++) {
      const p = this.p[i], dx = p.x - e[12], dy = p.y - e[13], dz = p.z - e[14], x = dx * e[0] + dy * e[1] + dz * e[2], y = dx * e[4] + dy * e[5] + dz * e[6], z = dx * e[8] + dy * e[9] + dz * e[10], r = RADIUS[i] + 0.05;
      if (Math.abs(x) > r || y < -0.02 || y > 0.98 || Math.abs(z) > 0.92 || (Math.abs(z) > 0.45 && y > 0.7)) continue;
      const side = Math.abs(up) > 0.45 ? Math.sign(up) : Math.sign(x) || 1, d = Math.min(soft, r - side * x) * side; p.x += e[0] * d; p.y += e[1] * d; p.z += e[2] * d; const o = this.o[i]; o.x += e[0] * d; o.y += e[1] * d; o.z += e[2] * d;
    }
  }
  step(dt, ground, bike = null) {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1); this.impact = 0; if (this.up) return this._rise(dt, ground);
    if (!this.done) {
      this.acc = Math.min(this.acc + dt, 0.1); let max = 0; while (this.acc >= STEP) { this.acc -= STEP; this.t += STEP; max = Math.max(max, this._sub(ground)); if (bike) this._bike(bike); }
      this.still = max < 0.32 ? this.still + dt : 0;
      // hız eşiğini titreyen tek bir uzuv geciktirmesin: çeyrek saniyede kimse 3,5 cm'den çok yer değiştirmediyse beden durmuştur
      let calm = false; if (this.t - this.markT > 0.25) { let far = 0; for (let i = 0; i < COUNT; i++) { far = Math.max(far, this.p[i].distanceTo(this.mark[i])); this.mark[i].copy(this.p[i]); } calm = this.markT > 0 && far < 0.035 + Math.max(0, this.t - 1.6) * 0.07; this.markT = this.t; }
      if (((this.still > 0.3 || calm) && this.t > 0.9) || (this.t > 2.4 && this.grip > 1) || this.t > 4.2) { this.done = true; for (let i = 0; i < COUNT; i++) this.o[i].copy(this.p[i]); }
      for (let s = 0; s < 2; s++) this.offHand[s].slerp(this.relax[s], 1 - Math.exp(-5 * dt)); const k = 1 - Math.exp(-1.6 * dt); this.offP.slerp(this.offH0.identity(), k * 0.5); this.offC.slerp(this.offH0, k * 0.5); this.offH.slerp(this.offH0.setFromAxisAngle(scratch.a.set(0, 1, 0), this._look(dt)), 1 - Math.exp(-(1.6 + 3 * Math.abs(this.turn)) * dt)); this.floor = ground; this.dt = dt; this.write();
    }
    const o = this.out; o.settled = this.done; o.x = this.pelvis.x; o.y = this.pelvis.y; o.z = this.pelvis.z; o.impact = this.impact; return o;
  }
  /** Beden yerde ve yavaşladıysa kalkmaya başlar (rider-getup.js). speed: bundan hızlı kayan bekler (m/s), dur: kalkış süresi (sn). -> başladı mı */
  getUp(speed = 1.5, dur = 0.8) {
    if (this.up) return true; if (!this.done && !(this.touched && this.t > 0.45 && (this.grip > 1 || this.hit.reduce(sum, 0) > 1))) return false; const v = V(); if (!this.done) { for (let i = 0; i < COUNT; i++) v.add(this.p[i]).sub(this.o[i]); v.multiplyScalar(1 / COUNT / STEP); if (Math.hypot(v.x, v.z) > speed || Math.abs(v.y) > 1.2) return false; }
    this._frames(); this.up = new GetUp(this.rig, this.p, v, V().set(0, 0, 1).applyQuaternion(this.rawC), dur); return true;
  }
  _rise(dt, ground) {
    const P = this.p, U = this.up, was = U.k01; if (was < 1) {
      const w = U.step(dt, P, ground); this.floor = ground; this.dt = dt; for (let i = 0; i < COUNT; i++) this.ok[i].copy(P[i]); if (w < 1) for (let n = 0; n < 6; n++) { for (const c of this.links) this._pair(c[0], c[1], c[2], 0.9); for (let i = 0; i < COUNT; i++) { const p = P[i], h = ground.height(p.x, p.z, p.y + 0.3, this.g) + RADIUS[i] * 0.9; if (p.y < h && h - p.y < 0.4) p.y = h; } } const clean = smooth(0.6, 1, w); for (let i = 0; i < COUNT; i++) P[i].lerp(this.ok[i], clean); /* duruşa vardıkça düzeltme söner: bittiği karede sıçramasın */ this._reach(); const most = 5 * dt; for (let i = 0; i < COUNT; i++) { const o = this.o[i], d = scratch.d.copy(P[i]).sub(o), n = d.length(); if (n > most) P[i].copy(o).addScaledVector(d, most / n); o.copy(P[i]); } // büzülmüş beden açılırken bir karede ters dönmez
      const k = 1 - Math.exp(-9 * dt), one = this.offH0.identity(); this.offP.slerp(one, k); this.offC.slerp(one, k); this.offH.slerp(one, k); for (let s = 0; s < 2; s++) this.offHand[s].slerp(this.relax[s], k); this.turn = 0; this.write();
    } const o = this.out; o.up = U.k01; o.settled = this.done = o.up >= 1; o.x = this.pelvis.x; o.y = this.pelvis.y; o.z = this.pelvis.z; o.impact = 0; return o;
  }
  /** Yüzükoyun yatan başını yana, gövdenin kalkık omzuna doğru çevirir: burun ya da kaskın çenesi zemine gömülmez. */
  _look(dt) {
    const t = scratch, down = -t.a.set(0, 0, 1).applyQuaternion(this.rawC).y, x = t.b.set(1, 0, 0).applyQuaternion(this.rawC).y; if (!this.side || Math.abs(x) > 0.35) this.side = x < 0 ? -1 : 1;
    const want = this.touched ? this.side * smooth(-0.1, 0.65, down) : 0; this.turn += (want - this.turn) * (1 - Math.exp(-5 * dt)); return this.turn * 1.25;
  }
  /** Yere değen kalça geri sekmez: en alçak yerinden en çok bir karış (15 cm) yükselir, fazlası yukarı hızından silinir. */
  _sit(n) {
    const a = this.p[H], b = this.p[H + 1], y = (a.y + b.y) / 2; if (!n && !this.touched) return; this.low = Math.min(this.low, y); if (this.low > 1e8) return; const v = y - (this.o[H].y + this.o[H + 1].y) / 2, max = Math.max(0, 0.13 - (y - this.low)) * 9 * STEP; if (v > max) for (const i of [H, H + 1]) this.o[i].y += v - max;
  }
  _sub(ground) {
    const P = this.p, O = this.o, t = scratch, n = this.hit.reduce(sum, 0), late = this.t > 2.6 || (this.t > 1.3 && n > 2) ? clamp(1 - (this.t - 1.3) * 0.075, 0.86, 1) : 1; let max = 0;
    // yere yayıldıkça enerji beden içinde erir: yuvarlanma bir iki dönüşte söner, uzuvlar çırpınmaz
    // toplanmış beden taş gibi yuvarlanır: gevşeyene dek sönüm de yayılma da başlamaz
    this.tone = this.fling * (1 - smooth(ROLL, ROLL + 0.3, this.t)); const lay = clamp((n - 1) / 4, 0, 1) * clamp((this.t - 0.25) / 0.9, 0, 1) * (1 - this.tone), drag = 0.9985 * late * (1 - 0.055 * lay);
    // temas düzeltmeleri bedeni zıplatamaz: ağırlık merkezinin yukarı hızı ilk temastan sonra sınırlıdır
    let vy = 0; for (let i = 0; i < COUNT; i++) vy += (P[i].y - O[i].y) / COUNT; if (n) this.touched = true; this._sit(n); const over = this.touched ? Math.max(0, vy - lerp(1.1, 0.15, clamp((this.t - 0.5) / 0.7, 0, 1)) * STEP) : 0; if (over) for (let i = 0; i < COUNT; i++) O[i].y += over;
    // duvara çarpan beden de geri fırlamaz: ağırlık merkezi duvardan yavaşça ayrılır
    if (this.wall > 0) { this.wall -= STEP; let v = 0; for (let i = 0; i < COUNT; i++) v += ((P[i].x - O[i].x) * this.wallN.x + (P[i].z - O[i].z) * this.wallN.z) / COUNT; const back = v - 0.8 * STEP; if (back > 0) for (let i = 0; i < COUNT; i++) O[i].addScaledVector(this.wallN, back); }
    // gevşeme: el ve ayaklar kayar, havada kalan kalça ve omuz çöker (köprü ya da şınav duruşunda donmasın)
    // kalça yere değene dek bacaklar gevşek kalır
    const down = this.hit[H] || this.hit[H + 1]; this.down = down; this.grip = n; this.lay = lay * clamp(((down ? 2 : 2.7) - this.t) / 0.6, 0, 1); const sagG = G * STEP * STEP * (1 + 1.6 * lay);
    // dizüstü kalmışsa kalça alçak yanına devrilir
    if (!down && n > 2 && this.t > 0.7 && this.t < 2) { const l = P[H].y < P[H + 1].y ? 1 : -1, e = t.e.copy(P[H]).sub(P[H + 1]).setY(0).normalize().multiplyScalar(l * 7 * STEP * STEP); for (const i of [H, H + 1, S, S + 1]) P[i].addScaledVector(e, i < H ? 0.5 : 1); }
    for (let i = 0; i < COUNT; i++) { const p = P[i], o = O[i], v = t.d.copy(p).sub(o).multiplyScalar(this.hit[i] ? drag * 0.985 : i >= K ? Math.max(drag, 0.965) : drag); v.clampLength(0, 0.24); max = Math.max(max, v.length()); o.copy(p); p.add(v); p.y -= i >= H || i >= S && i < S + 2 ? sagG : G * STEP * STEP; }
    // başın zemine bakan yanı: yanak ince, yüz ve kask önü kalın
    const u = t.a.set(0, 1, 0).applyQuaternion(t.q.copy(this.rawH).multiply(this.offH).invert()); this.headR = Math.hypot(u.x * 0.108, u.y * 0.14, u.z * (u.z > 0 ? 0.112 : 0.16));
    for (let n = 0; n < ITER; n++) { this._solve(); if (ground && (n === ITER - 1 || n === 4)) { for (let i = 0; i < COUNT; i++) this._collide(i, ground, n === ITER - 1); this._trunk(ground, n === ITER - 1); } }
    // sona doğru adımın kendisi küçülür: birbiriyle çekişen sınırların döndürdüğü beden de yumuşakça durur, donmaz
    this.rest = n > 1 ? 0.15 : this.rest - STEP; const stop = this.rest > 0 ? clamp((this.t - 1.65) / 0.65, 0, 0.94) : 0; if (stop) for (let i = 0; i < COUNT; i++) P[i].lerp(O[i], stop);
    const calm = this.t > 1.6 && n > 1 ? clamp((this.t - (this.down ? 1.5 : 1.9)) * 1.1, 0, 0.8) : 0; if (calm) for (let i = 0; i < COUNT; i++) { t.a.copy(P[i]).sub(O[i]); O[i].addScaledVector(t.a, i >= W && !this.hit[i] && (i < H || i >= K) ? calm * 0.15 : calm); } // havada kalan el ve ayak düşmeyi sürdürür
    this._reach();
    let bad = false; for (let i = 0; i < COUNT; i++) if (!Number.isFinite(P[i].x + P[i].y + P[i].z)) bad = true;
    for (let i = 0; i < COUNT; i++) if (bad) { P[i].copy(this.ok[i]); O[i].copy(this.ok[i]); } else this.ok[i].copy(P[i]);
    return max / STEP;
  }
  /** Çarpışma bir uzvu duvarın ya da basamağın öbür yanında tutarsa kol ve bacak lastik gibi uzamaz: uçtaki nokta gövdeye geri alınır, hız üretmez. */
  _reach() { const P = this.p, O = this.o, d = scratch.e; for (const [a, b, l] of CHAIN) for (let s = 0; s < 2; s++) { const n = d.copy(P[b + s]).sub(P[a + s]).length(); if (n > l * REACH) { d.multiplyScalar(l * REACH / n - 1); P[b + s].add(d); O[b + s].add(d); } } }
  _pair(i, j, l, k) { const a = this.p[i], b = this.p[j], d = scratch.e.copy(b).sub(a), n = d.length() || 1e-5, f = (n - l) / n * k / (INV[i] + INV[j]); a.addScaledVector(d, f * INV[i]); b.addScaledVector(d, -f * INV[j]); }
  /** _pair gibi, ama hız üretmez ve üstteki ucu (i: omuz ya da kalça) yükseltmez: gevşeme bedeni yerden itip kaldırmasın. */
  _ease(i, j, l, k) { const a = this.p[i], b = this.p[j], x = scratch.d.copy(a), y = scratch.c.copy(b); this._pair(i, j, l, k); a.y = Math.min(a.y, x.y); this.o[i].add(x.negate().add(a)); this.o[j].add(y.negate().add(b)); }
  _solve() {
    const P = this.p, t = scratch; for (let q = 0; q < this.links.length; q++) { const c = this.links[q]; this._pair(c[0], c[1], c[2], 0.95); }
    for (let q = 0; q < RANGE.length; q++) { const c = RANGE[q], n = P[c[0]].distanceTo(P[c[1]]); if (n < c[2]) this._pair(c[0], c[1], c[2], 0.35); else if (n > c[3]) this._pair(c[0], c[1], c[3], 0.6); }
    // sınır başlangıç açıklığından yavaşça daralır (uzuv sıçramaz) ve sonunda yavaşça bırakılır; çiftler birbirini çektiği için dönüşü bozmaz
    if (this.tone > 0) for (let q = 0; q < this.tuck.length; q++) { const c = this.tuck[q], l = lerp(c[2], c[3], smooth(0, 0.22, this.t) * this.fling) + (1 - this.tone / this.fling) * 0.5; if (P[c[0]].distanceTo(P[c[1]]) > l) this._pair(c[0], c[1], l, 0.35); }
    // yerde kasılı kalmaz: kalça ve diz yavaşça açılır, gövde yüzükoyun ya da yan uzanır
    const open = this.hit[H] && this.hit[H + 1] ? 0 : clamp((this.t - 0.6) / 0.6, 0, 1) * clamp((this.grip || 0) / 4, 0, 1) * clamp((2.6 - this.t) / 0.4, 0, 1);
    if (open) for (let s = 0; s < 2; s++) { const m = S + s, k = K + s, h = H + s, a = A + s; if (P[m].distanceTo(P[k]) < OPEN_HIP) this._ease(m, k, OPEN_HIP, KO * open); if (P[h].distanceTo(P[a]) < OPEN_KNEE) this._ease(h, a, OPEN_KNEE, KO * open); }
    // Yön sınırları: diz yalnızca öne bükülür, uyluk fazla geriye gitmez, baş arkaya kırılmaz. Yana açılma sınırı diz-diz aralığındadır (RANGE): yön itmesiyle yapılınca beden kendini yerden kaldırıyordu
    this._frames(); const up = t.x.set(0, 1, 0).applyQuaternion(this.rawP), fr = t.y.set(0, 0, 1).applyQuaternion(this.rawP);
    // temastan sonra bu düzeltmeler hız üretmez (önceki konum da kayar), yoksa her adımda bedene enerji pompalar
    const still = this.touched ? SOFT : 0, add = (i, v, f) => { P[i].addScaledVector(v, f); if (still) this.o[i].addScaledVector(v, f * still); };
    for (let s = 0; s < 2; s++) {
      const h = P[H + s], k = P[K + s], a = P[A + s], th = t.a.copy(k).sub(h), back = th.dot(fr) + 0.14; if (back < 0) { add(K + s, fr, -back * 0.3); add(H + s, fr, back * 0.3 * MK); }
      // dizin önü kalça-bilek çizgisine diktir (uyluğa değil): yoksa çok bükülü diz "yana kaçmış" sayılır ve düzeltme bedeni havada iter
      this._front(t.n, th.normalize(), up, fr); const ha = t.b.copy(a).sub(h), l2 = ha.lengthSq() || 1; t.n.addScaledVector(ha, -t.n.dot(ha) / l2).normalize(); const e = t.c.copy(k).sub(h).addScaledVector(ha, -t.c.dot(ha) / l2), bent = e.dot(t.n);
      if (bent < 0.012) { const f = (0.012 - bent) * 0.4; add(K + s, t.n, f); add(H + s, t.n, -f * 0.3); add(A + s, t.n, -f * 0.7); }
      const side = t.d.copy(e).addScaledVector(t.n, -bent), sl = side.length(); if (sl > 0.03 + Math.max(0, bent) * 1.1) { const f = (sl - 0.03 - Math.max(0, bent) * 1.1) / sl * 0.3; add(K + s, side, -f); add(A + s, side, f * 0.7); add(H + s, side, f * 0.27); }
    }
    for (let s = 0; s < 2; s++) this._shoulder(s, add);
    const hd = t.a.copy(P[HEAD]).sub(P[NECK]).dot(t.b.set(0, 0, 1).applyQuaternion(this.rawC)); if (hd < -0.08) { P[HEAD].addScaledVector(t.b, (-0.08 - hd) * 0.5); P[NECK].addScaledVector(t.b, (0.08 + hd) * 0.2); }
  }
  /** Omuz sınırı: dirsek sırtın arkasına ve başın üstüne fazla gidemez, önkol üst kolun doğal bükülme yönünden fazla sapamaz (kol gömleğin içinde burulmaz). */
  _shoulder(s, add) {
    const P = this.p, t = scratch, e = t.a.copy(P[E + s]).sub(P[S + s]), l = e.length() || 1, push = (x, y, z, f) => { t.b.set(x, y, z).applyQuaternion(this.rawC); add(E + s, t.b, f * l * 0.3); add(S + s, t.b, -f * l * 0.3 * MS); }; e.multiplyScalar(1 / l);
    const q = t.q.copy(this.rawC).invert(), v = t.c.copy(e).applyQuaternion(q), x = s ? -v.x : v.x, y = v.y, z = v.z, back = -0.6 + 0.45 * smooth(-0.6, 0.3, y); if (y > 0.8) push(0, 1, 0, 0.8 - y); if (z < back) push(0, 0, 1, back - z); if (x < -0.45) push(s ? -1 : 1, 0, 0, -0.45 - x);
    const f = t.d.copy(P[W + s]).sub(P[E + s]); f.addScaledVector(e, -f.dot(e)); const n = f.length(); if (n < 0.03) return; const a = this.tw[s] + wrap(this._twist(s, e, f) - this.tw[s]), b = clamp(a, TWIST[0], TWIST[1]); if (a === b) return;
    this._flex(s, e, b, t.b).multiplyScalar(n).sub(f).clampLength(0, 0.03); add(W + s, t.b, 0.5); add(E + s, t.b, -0.3); add(S + s, t.b, -0.1);
  }
  /** Üst kolun burulması dirseği izler; sınırın iki ucu arasında atlamaz, göğse göre saniyede en çok 14 radyan döner. Dönüş: bükülme yönü (dünya). */
  _bend(s) {
    const P = this.p, t = scratch, d = t.n.copy(P[E + s]).sub(P[S + s]).normalize(), a = clamp(this.tw[s] + wrap(this._twist(s, d, t.a.copy(this.armPole[s]).negate()) - this.tw[s]), TWIST[0], TWIST[1]), g = this._flex(s, d, a, t.c), o = this.bend[s].applyQuaternion(this.rawC); this.tw[s] = a;
    o.addScaledVector(d, -o.dot(d)); if (!this.dt || o.lengthSq() < 1e-4) o.copy(g); else { o.normalize(); const w = Math.atan2(t.a.crossVectors(o, g).dot(d), o.dot(g)), k = 14 * this.dt; if (Math.abs(w) <= k) o.copy(g); else o.applyAxisAngle(d, Math.sign(w) * k); }
    const out = t.b.copy(o); o.applyQuaternion(t.q3.copy(this.rawC).invert()); return out;
  }
  /** Üst kol d yönündeyken (dünya, birim) a kadar burulmuş kolun bükülme yönü. */
  _flex(s, d, a, out) { const t = scratch, [b, f] = this.arm0[s]; t.e.copy(d).applyQuaternion(t.q3.copy(this.rawC).invert()); t.q3.setFromUnitVectors(b, t.e).premultiply(this.rawC); return out.copy(f).applyQuaternion(t.q3).applyAxisAngle(d, s ? -a : a); }
  _twist(s, d, f) { const o = this._flex(s, d, 0, scratch.z), a = Math.atan2(scratch.x.crossVectors(o, f).dot(d), o.dot(f)); return s ? -a : a; }
  /** Uyluk yönüne göre dizin ön tarafı: leğen önünü "aşağı -> uyluk" dönüşüyle taşı. */
  _front(out, thigh, up, fr) { const t = scratch; t.q3.setFromUnitVectors(t.e.copy(up).negate(), thigh); return out.copy(fr).applyQuaternion(t.q3); }
  _collide(i, ground, last) {
    const p = this.p[i], o = this.o[i]; if (i >= A && this.t < this.vault) { p.y += 0.01; o.y += 0.01; if (last) this.hit[i] = 0; return; } // alçak engele takılan: ayaklar kenardan sıyrılır, beden engelin üstünden aşar
    const r = i === HEAD ? this.headR : RADIUS[i], t = scratch, ref = Math.max(p.y, o.y) + 0.1; let hit = false;
    ground.collide(p.x, p.z, r, ref, ref + r, this.c); if (this.c.hit) { const c = this.c, dx = c.x - p.x, dz = c.z - p.z; if (Math.hypot(dx, dz) < 0.6) { p.x = c.x; p.z = c.z; this._respond(p, o, t.n.set(c.nx, 0, c.nz), last, true); hit = true; this.wallN.copy(t.n); this.wall = 0.25; } }
    const h = ground.height(p.x, p.z, ref + r * 0.5, this.g); if (p.y - r < h) { ground.normal(p.x, p.z, ref + r * 0.5, t.n, 0.16); if (!(t.n.y > 0.2)) t.n.set(0, 1, 0); const d = Math.min(0.5, h - p.y + r); p.addScaledVector(t.n, d * t.n.y); if (h - p.y + r > 0.02) p.y = h + r - 0.02; this._respond(p, o, t.n, last, LIMB[i]); hit = true; }
    if (last) this.hit[i] = hit ? 1 : 0;
  }
  /** Gövde, omuz ve kalça noktalarından kalındır: yüzükoyun göğüs ve karın, sırtüstü sırt zemine oturur. */
  _trunk(ground, last) {
    const P = this.p, O = this.o, t = scratch; this._frames();
    for (let q = 0; q < TRUNK.length; q++) {
      const [u, front, back] = TRUNK[q], c = t.a.copy(P[S]).add(P[S + 1]).multiplyScalar((1 - u) / 2).addScaledVector(P[H], u / 2).addScaledVector(P[H + 1], u / 2), h = ground.height(c.x, c.z, c.y + 0.25, this.g); if (c.y - 0.3 > h) continue;
      ground.normal(c.x, c.z, c.y + 0.25, t.n, 0.16); if (!(t.n.y > 0.2)) t.n.set(0, 1, 0); const f = t.b.set(0, 0, 1).applyQuaternion(this.rawC).dot(t.n), x = Math.abs(t.b.set(1, 0, 0).applyQuaternion(this.rawC).dot(t.n)), d = Math.min(0.05, h - c.y + Math.abs(f) * (f < 0 ? front : back) + x * WIDE); if (d <= 0) continue;
      const k = d * t.n.y / ((1 - u) * (1 - u) + u * u); for (let s = 0; s < 2; s++) { if (u < 1) { P[S + s].addScaledVector(t.n, k * (1 - u)); this._respond(P[S + s], O[S + s], t.n, last); } if (u > 0.5) { P[H + s].addScaledVector(t.n, k * u); this._respond(P[H + s], O[H + s], t.n, last); } if (last) this.hit[(u < 0.5 ? S : H) + s] = 1; }
    }
  }
  /** Temas: normal hızın küçük bir kısmı geri döner, teğet hız Coulomb sürtünmesiyle azalır. */
  _respond(p, o, n, last, limb) {
    const v = scratch.d.copy(p).sub(o), vn = v.dot(n); if (vn < 0) this.impact = Math.max(this.impact, -vn / STEP); v.addScaledVector(n, -vn); const vt = v.length(), mu = last ? (limb ? 0.62 - 0.44 * (this.lay || 0) : 0.62) : 0.2, f = vt > 1e-9 ? Math.max(0, 1 - (mu * (Math.max(0, -vn) + G * STEP * STEP * 1.2) + 0.00004) / vt) : 0;
    v.multiplyScalar(f).addScaledVector(n, vn < 0 ? -vn * 0.12 : Math.min(vn, 0.004)); o.copy(p).sub(v);
  }

  /** Noktalardan kemiklere. */
  write() {
    const P = this.p, rig = this.rig, J = rig.J, t = scratch; this._frames(); const qP = t.q.copy(this.rawP).multiply(this.offP), qC = t.q2.copy(this.rawC).multiply(this.offC);
    const pel = this.pelvis; this._mid(pel).sub(t.a.copy(HIP_MID).applyQuaternion(qP)); rig.set(B.pelvis, pel, qP); const ch = t.b.copy(P[S]).add(P[S + 1]).multiplyScalar(0.5).sub(t.a.copy(SH_MID).applyQuaternion(qC)); rig.set(B.chest, ch, qC);
    rig.carry(t.c, B.pelvis, BIND.spine); rig.carry(t.d, B.chest, BIND.spine); rig.set(B.spine, t.c.lerp(t.d, 0.45), t.q3.copy(qP).slerp(qC, 0.5)); const qH = t.q.copy(this.rawH).multiply(this.offH);
    rig.carry(t.c, B.chest, BIND.neck); rig.set(B.neck, t.c, t.q3.copy(qC).slerp(qH, 0.45)); t.d.copy(SKULL).applyQuaternion(qH).negate().add(P[HEAD]); rig.carry(t.c, B.neck, BIND.head); rig.set(B.head, t.d.lerp(t.c, 0.6), qH); rig.carry(t.c, B.head, rig.bindPos[B.lids]); rig.set(B.lids, t.c, t.q3.setFromAxisAngle(t.a.set(1, 0, 0), 0.75).premultiply(qH));
    const up = t.x.set(0, 1, 0).applyQuaternion(this.rawP), fr = t.y.set(0, 0, 1).applyQuaternion(this.rawP);
    for (let s = 0; s < 2; s++) {
      J.S[s].copy(P[S + s]); J.E[s].copy(P[E + s]); J.W[s].copy(P[W + s]); J.H[s].copy(P[H + s]); J.K[s].copy(P[K + s]); J.A[s].copy(P[A + s]);
      this._pole(this.armPole[s], P[S + s], P[E + s], P[W + s], null); J.armPole[s].copy(this.armPole[s]); frameYZ(t.q, t.a.copy(P[W + s]).sub(P[E + s]), t.b.copy(this.armPole[s]).negate()); t.q.multiply(this.offHand[s]); this.hq = (this.hq || new Quaternion()).copy(t.q); const pal = this._palm(s, this.hq); if (this.up) this.hq.copy(this.handQ[s].rotateTowards(this.hq, 11 * this.dt)); else this.handQ[s].copy(this.hq); for (let k = 0; k < 4; k++) FIST[k] = lerp(CURL[k], 0.1 + k * 0.02, pal); rig.armJoints(s, this.hq, this._bend(s)); rig.hand(s, FIST, lerp(0.3, -0.6, pal), 0.2);
      this._front(t.n, t.a.copy(P[K + s]).sub(P[H + s]).normalize(), up, fr); this._pole(this.legPole[s], P[H + s], P[K + s], P[A + s], t.n); J.legPole[s].copy(this.legPole[s]); frameYZ(t.q, t.a.copy(P[T + s]).sub(P[A + s]), t.b.copy(P[K + s]).sub(P[A + s])); this.hq.copy(t.q).multiply(FOOT0); if (this.up) this.hq.copy(this.footQ[s].rotateTowards(this.hq, 11 * this.dt)); else this.footQ[s].copy(this.hq); // doğrulurken el ve ayak birden dönmez
       rig.legJoints(s, this.hq, 0.1);
    }
  }
  /** Yere yakın el yere yatar: en yakın düz yüzüne döner, parmak uçları zeminin üstünde kalacak kadar kalkar. q yerinde düzelir; dönüş: avucun yere bakma payı. */
  _palm(s, q) {
    const g = this.floor, p = this.p[W + s], t = scratch; if (!g) return 0; const h = p.y - g.height(p.x, p.z, p.y + 0.15, this.g), near = 1 - smooth(0.06, 0.22, h); if (near <= 0) { this.flat[s] *= Math.exp(-6 * this.dt); if (Math.abs(this.flat[s]) > 0.01) q.multiply(t.q2.setFromAxisAngle(t.a.set(0, 1, 0), this.flat[s])); return 0; }
    g.normal(p.x, p.z, p.y + 0.15, t.n, 0.12); if (!(t.n.y > 0.2)) t.n.set(0, 1, 0); const x = t.a.set(1, 0, 0).applyQuaternion(q).dot(t.n), z = t.a.set(0, 0, 1).applyQuaternion(q).dot(t.n); if (!this.palm[s] || Math.abs(z) > 0.35) this.palm[s] = z < 0 ? -1 : 1;
    this.flat[s] += (near * Math.atan2(x * this.palm[s], z * this.palm[s]) - this.flat[s]) * (1 - Math.exp(-9 * this.dt)); q.multiply(t.q2.setFromAxisAngle(t.a.set(0, 1, 0), this.flat[s])); const down = near * smooth(0.1, 0.7, t.a.set(0, 0, 1).applyQuaternion(q).dot(t.n));
    const y = t.a.set(0, 1, 0).applyQuaternion(q), a = Math.asin(clamp(y.dot(t.n), -1, 1)), lo = Math.asin(clamp((0.024 + 0.012 * down - h) / 0.165, -1, 0.7)); if (a < lo) { t.b.crossVectors(y, t.n); if (t.b.lengthSq() > 1e-6) q.premultiply(t.q2.setFromAxisAngle(t.b.normalize(), lo - a)); } return down;
  }
  /** Bükülme yönü; uzuv düzken eski yönü (ya da ipucunu) korur, böylece kemik ani dönmez. */
  _pole(out, a, m, b, hint) {
    const t = scratch, d = t.c.copy(b).sub(a), l = d.lengthSq() || 1, e = t.d.copy(m).sub(a); e.addScaledVector(d, -e.dot(d) / l); const n = e.length(), k = clamp((n - 0.015) / 0.06, 0, 1); if (hint) out.lerp(hint, 0.25); if (n > 1e-5) out.lerp(e.multiplyScalar(1 / n), k);
    out.addScaledVector(d, -out.dot(d) / l); if (out.lengthSq() < 1e-6) out.set(0, 0, 1).addScaledVector(d, -d.z / l); return out.normalize();
  }
}
