import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';
import { clamp, smooth } from '../core/math.js';

/**
 * Sürücünün iskeleti. Kemikler sahne düğümü değildir: her kare konum + yönelim yazılır, matrisler doğrudan
 * iskelet dizisine gider (SkinnedMesh "detached" kipinde, yani hepsi sürücü grubunun yerel uzayında).
 * Bağlama duruşu: ayakta, kollar yatayın 40° altında, bacaklar hafif açık. +x sürücünün solu, +z önü.
 */
const CORE = ['pelvis', 'spine', 'chest', 'neck', 'head', 'lids'];
const SIDE = ['clav', 'shoulder', 'arm', 'elbow', 'fore', 'twist', 'hand', 'hip', 'thigh', 'knee', 'shin', 'foot', 'toe',
  'f0a', 'f0b', 'f0c', 'f1a', 'f1b', 'f1c', 'f2a', 'f2b', 'f2c', 'f3a', 'f3b', 'f3c', 'ta', 'tb', 'tc'];
export const BONE_COUNT = CORE.length + SIDE.length * 2;
/** İskeletin dışındaki iki deri matrisi: kask kamerasında ekranın kenarında duran siperlik ve gözlük çerçevesi (rider-own.js). */
export const VISOR = BONE_COUNT, RIM = BONE_COUNT + 1, SKIN_COUNT = BONE_COUNT + 2;
/** Kemik adı -> sıra. Yan kemikler: B.arm (sol) ve B.arm + SIDE_N (sağ). */
export const B = Object.fromEntries([...CORE, ...SIDE].map((n, i) => [n, i]));
export const SIDE_N = SIDE.length;
export const FINGERS = 4;

export const L = { upper: 0.285, fore: 0.255, thigh: 0.425, shin: 0.415, ankle: 0.088 };
const v = (x, y, z) => new Vector3(x, y, z);
const along = (a, d, l) => a.clone().addScaledVector(d, l);
const armDir = v(0.766, -0.643, 0.03).normalize(), foreDir = v(0.75, -0.64, 0.17).normalize();
const thighDir = v(0.115, -0.993, 0.01).normalize(), shinDir = v(0.07, -0.997, -0.045).normalize();

/** Sol yanın bağlama noktaları (sağ yan x ekseninde aynalanır). */
export const BIND = (() => {
  const b = { pelvis: v(0, 0.95, 0), spine: v(0, 1.06, -0.012), chest: v(0, 1.2, -0.018), neck: v(0, 1.478, -0.026), head: v(0, 1.55, -0.008), skull: v(0, 1.649, 0.018) };
  b.clav = v(0.035, 1.432, -0.01); b.shoulder = v(0.187, 1.418, -0.02);
  b.elbow = along(b.shoulder, armDir, L.upper); b.wrist = along(b.elbow, foreDir, L.fore);
  b.hip = v(0.092, 0.925, 0); b.knee = along(b.hip, thighDir, L.thigh); b.ankle = along(b.knee, shinDir, L.shin);
  b.armDir = armDir; b.foreDir = foreDir; b.thighDir = thighDir; b.shinDir = shinDir;
  return b;
})();
/** Parmak kökleri el yerelinde (sol): Y parmak yönü, Z el sırtı, X başparmak tarafı. */
export const FINGER = [
  { p: [0.0261, 0.1037, -0.0051], len: [0.0275, 0.0236, 0.0245], r: 0.0092, yaw: -0.07 },
  { p: [0, 0.1031, 0], len: [0.0343, 0.0274, 0.0250], r: 0.0092, yaw: 0.02 },
  { p: [-0.0195, 0.0971, 0.0004], len: [0.0302, 0.0250, 0.0245], r: 0.0088, yaw: 0.09 },
  { p: [-0.0370, 0.0875, -0.0051], len: [0.0225, 0.0170, 0.0195], r: 0.0080, yaw: 0.17 },
];
export const THUMB = { p: [0.0246, 0.0379, -0.0033], dir: [0.60, 0.56, -0.57], len: [0.0312, 0.0350, 0.0270], r: 0.0105 };

/** Uzunluk ekseni y, ön ipucu z olan dik çatkı. */
const _x = v(), _y = v(), _z = v(), _m = new Matrix4();
export function frameYZ(out, y, z) {
  _y.copy(y).normalize(); _z.copy(z).addScaledVector(_y, -z.dot(_y));
  if (_z.lengthSq() < 1e-8) { _z.set(0, 0, 1).addScaledVector(_y, -_y.z); if (_z.lengthSq() < 1e-6) _z.set(1, 0, 0); }
  _z.normalize(); _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

/** Çizim tarafı: three her karede update() çağırır, matrisler zaten yazılmıştır. */
class DirectSkeleton extends Skeleton {
  constructor() { const bones = Array.from({ length: SKIN_COUNT }, () => new Bone()); super(bones, bones.map(() => new Matrix4())); }
  update() { if (this.boneTexture !== null) this.boneTexture.needsUpdate = true; }
}

const FRONT = v(0, 0, 1), YAX = v(0, 1, 0), HALF = new Quaternion();
export class Rig {
  constructor({ fingers = true } = {}) {
    this.fingers = fingers; this.skeleton = new DirectSkeleton();
    this.pos = Array.from({ length: BONE_COUNT }, () => v()); this.quat = Array.from({ length: BONE_COUNT }, () => new Quaternion());
    this.bindPos = this.pos.map(p => p.clone()); this.bindQ = this.quat.map(q => q.clone()); this.bindInv = this.quat.map(q => q.clone());
    /** Son çözülen eklemler: ragdoll ve testler okur. [sol, sağ] */
    this.J = { S: [v(), v()], E: [v(), v()], W: [v(), v()], H: [v(), v()], K: [v(), v()], A: [v(), v()], armPole: [v(0, 0, -1), v(0, 0, -1)], legPole: [v(0, 0, 1), v(0, 0, 1)] };
    this._bind(); this._t = { a: v(), b: v(), c: v(), d: v(), e: v(), q: new Quaternion(), q2: new Quaternion(), q3: new Quaternion() };
    this.toe = [0, 0]; this.reach = [0, 0, 0, 0];
    for (let i = 0; i < BONE_COUNT; i++) this.set(i, this.bindPos[i], this.bindQ[i]);
  }

  _bind() {
    const P = this.bindPos, Q = this.bindQ, b = BIND;
    P[B.pelvis].copy(b.pelvis); P[B.spine].copy(b.spine); P[B.chest].copy(b.chest); P[B.neck].copy(b.neck); P[B.head].copy(b.head); P[B.lids].copy(b.skull).add(v(0, -0.002, 0.0735));
    const hand = new Quaternion(), arm = new Quaternion(), fore = new Quaternion(), th = new Quaternion(), sh = new Quaternion();
    frameYZ(arm, b.armDir, FRONT); frameYZ(fore, b.foreDir, FRONT); frameYZ(hand, b.foreDir, v(0.64, 0.76, 0)); frameYZ(th, b.thighDir, FRONT); frameYZ(sh, b.shinDir, FRONT);
    const put = (n, p, q) => { P[B[n]].copy(p); if (q) Q[B[n]].copy(q); };
    put('clav', b.clav); put('shoulder', b.shoulder); put('arm', b.shoulder, arm); put('elbow', b.elbow, arm.clone().slerp(fore, 0.5)); put('fore', b.elbow, fore); put('twist', along(b.elbow, b.foreDir, L.fore * 0.5), fore); put('hand', b.wrist, hand);
    put('hip', b.hip); put('thigh', b.hip, th); put('knee', b.knee, th.clone().slerp(sh, 0.5)); put('shin', b.knee, sh); put('foot', b.ankle); put('toe', b.ankle.clone().add(v(0, -0.055, 0.125)));
    const local = (p) => v(...p).applyQuaternion(hand).add(b.wrist);
    FINGER.forEach((f, k) => {
      const q = hand.clone().multiply(new Quaternion().setFromAxisAngle(v(0, 0, 1), f.yaw)), d = v(0, 1, 0).applyQuaternion(q), p = local(f.p);
      for (const [i, s] of ['a', 'b', 'c'].entries()) { put(`f${k}${s}`, p, q); p.addScaledVector(d, f.len[i]); }
    });
    const td = v(...THUMB.dir).normalize(), tq = hand.clone().multiply(frameYZ(new Quaternion(), td, v(0.75, -0.45, 0.35))), tp = local(THUMB.p), tw = td.clone().applyQuaternion(hand);
    for (const [i, s] of ['ta', 'tb', 'tc'].entries()) { put(s, tp, tq); tp.addScaledVector(tw, THUMB.len[i]); }
    for (let i = CORE.length; i < CORE.length + SIDE_N; i++) { // sağ: x aynası
      P[i + SIDE_N].copy(P[i]); P[i + SIDE_N].x *= -1; const q = Q[i], r = Q[i + SIDE_N];
      const y = v(0, 1, 0).applyQuaternion(q), z = v(0, 0, 1).applyQuaternion(q); y.x *= -1; z.x *= -1; frameYZ(r, y, z);
    }
    for (let i = 0; i < BONE_COUNT; i++) this.bindInv[i].copy(Q[i]).invert();
    // Parmakların el çatkısına göre sabit yönelim ve konumları
    this.fLocal = [];
    for (let s = 0; s < 2; s++) { const o = s * SIDE_N, hi = this.bindInv[B.hand + o]; this.fLocal[s] = []; for (let i = B.f0a; i <= B.tc; i++) this.fLocal[s].push({ q: hi.clone().multiply(Q[i + o]), p: P[i + o].clone().sub(P[B.hand + o]).applyQuaternion(hi) }); }
  }

  /** Kemiği yaz: deri matrisi = T(p) R(q) · bağlama^-1 */
  set(i, p, q) {
    this.pos[i].copy(p); this.quat[i].copy(q); const s = HALF.copy(q).multiply(this.bindInv[i]), b = this.bindPos[i];
    const x = s.x, y = s.y, z = s.z, w = s.w, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    const m = this.skeleton.boneMatrices, o = i * 16;
    m[o] = 1 - yy - zz; m[o + 1] = xy + wz; m[o + 2] = xz - wy; m[o + 3] = 0;
    m[o + 4] = xy - wz; m[o + 5] = 1 - xx - zz; m[o + 6] = yz + wx; m[o + 7] = 0;
    m[o + 8] = xz + wy; m[o + 9] = yz - wx; m[o + 10] = 1 - xx - yy; m[o + 11] = 0;
    m[o + 12] = p.x - (m[o] * b.x + m[o + 4] * b.y + m[o + 8] * b.z); m[o + 13] = p.y - (m[o + 1] * b.x + m[o + 5] * b.y + m[o + 9] * b.z); m[o + 14] = p.z - (m[o + 2] * b.x + m[o + 6] * b.y + m[o + 10] * b.z); m[o + 15] = 1;
  }
  /** Bağlama uzayındaki noktayı kemikle taşı. */
  carry(out, bone, bindPoint) { const t = this._t; t.q3.copy(this.quat[bone]).multiply(this.bindInv[bone]); return out.copy(bindPoint).sub(this.bindPos[bone]).applyQuaternion(t.q3).add(this.pos[bone]); }

  /** Gövde: leğen ve göğüs yönelimi verilir, bel ve boyun arasını doldurur. Kalça/omuz eklemlerini J'ye yazar. */
  torso(pelvisPos, qPelvis, qChest, qHead, blink = 0) {
    const t = this._t, p = t.a;
    this.set(B.pelvis, pelvisPos, qPelvis); this.carry(p, B.pelvis, BIND.spine); this.set(B.spine, p, t.q.copy(qPelvis).slerp(qChest, 0.5));
    this.carry(p, B.spine, BIND.chest); this.set(B.chest, p, qChest); this.carry(p, B.chest, BIND.neck); this.set(B.neck, p, t.q.copy(qChest).slerp(qHead, 0.45));
    this.carry(p, B.neck, BIND.head); this.set(B.head, p, qHead); this.carry(p, B.head, this.bindPos[B.lids]);
    this.set(B.lids, p, t.q2.setFromAxisAngle(t.b.set(1, 0, 0), blink * 0.95).premultiply(qHead));
    for (let s = 0; s < 2; s++) { const x = s ? -1 : 1; this.carry(this.J.S[s], B.chest, t.b.copy(BIND.shoulder).setX(BIND.shoulder.x * x)); this.carry(this.J.H[s], B.pelvis, t.b.copy(BIND.hip).setX(BIND.hip.x * x)); }
  }

  /** İki kemikli IK. a kök, c hedef, pole dirseğin/dizin bakacağı yön. Orta eklemi mid'e yazar, gerekirse hedefi kısaltır. */
  solve(a, c, pole, l1, l2, mid, stretch = 1.03) {
    const d = this._t.d.copy(c).sub(a); let len = d.length(); if (len < 1e-5) { d.set(0, -1, 0); len = 1e-5; } else d.multiplyScalar(1 / len);
    const min = Math.abs(l1 - l2) + 0.06; let max = (l1 + l2) * 0.997;
    if (len > max) { const k = Math.min(stretch, len / max); l1 *= k; l2 *= k; max *= k; }
    const r = clamp(len, min, max); if (r !== len) c.copy(a).addScaledVector(d, r);
    const x = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(1e-6, l1 * l1 - x * x)), e = this._t.e.copy(pole).addScaledVector(d, -pole.dot(d));
    if (e.lengthSq() < 1e-6) e.set(0, 0, 1).addScaledVector(d, -d.z); e.normalize();
    pole.copy(e); return mid.copy(a).addScaledVector(d, x).addScaledVector(e, h);
  }

  /** Kol: omuz J.S'de. W bilek hedefi, pole dirsek yönü. Ardından el yönelimiyle armJoints çağrılır. */
  armIK(s, W, pole) {
    const J = this.J, S = J.S[s], t = this._t, sx = s ? -1 : 1;
    // Köprücük: omuz hedefe doğru birkaç santim gider
    const d = t.a.copy(W).sub(S), len = d.length() || 1; d.multiplyScalar(1 / len); t.q.copy(this.quat[B.chest]);
    const rest = t.b.set(0.55 * sx, -0.8, 0.12).applyQuaternion(t.q), far = clamp((len - 0.3) / 0.25, 0, 1);
    S.addScaledVector(d, 0.022 + 0.016 * far).addScaledVector(rest, -0.022);
    this.solve(S, J.W[s].copy(W), J.armPole[s].copy(pole), L.upper, L.fore, J.E[s]);
  }
  /** Kol kemiklerini J'deki eklemlerden yazar. bend: üst kolun bükülme yönü (verilmezse dirseğin gerçek yönü). */
  armJoints(s, qHand, bend = null) {
    const J = this.J, t = this._t, o = s * SIDE_N, S = J.S[s], E = J.E[s], W = J.W[s], flex = t.c.copy(J.armPole[s]).negate();
    const qc = this.quat[B.chest];
    // köprücük kemiği: göğse göre omuzun kaymasını dönüşe çevir
    const rel = t.a.copy(S).sub(this.carry(t.b, B.chest, this.bindPos[B.clav + o])).normalize(), rst = t.b.copy(this.bindPos[B.shoulder + o]).sub(this.bindPos[B.clav + o]).applyQuaternion(qc).normalize();
    t.q.setFromUnitVectors(rst, rel).multiply(qc); this.set(B.clav + o, this.carry(t.b, B.chest, this.bindPos[B.clav + o]), t.q); const qClav = t.q3.copy(t.q);
    const qa = frameYZ(t.q, t.a.copy(E).sub(S), bend || flex); this.set(B.arm + o, S, qa);
    t.q2.copy(qa).multiply(this.bindInv[B.arm + o]); t.q2.slerp(qClav, 0.5); this.set(B.shoulder + o, S, t.q2);
    const qf = frameYZ(t.q2, t.b.copy(W).sub(E), flex); this.set(B.fore + o, E, qf);
    this.set(B.elbow + o, E, qa.slerp(qf, 0.5));
    // önkol burulması: elin Y ekseni çevresindeki dönüşünün yarısı bileğe yakın bölgeye
    t.q.copy(qf).invert().multiply(qHand).multiply(t.q3.copy(this.bindInv[B.hand + o]).multiply(this.bindQ[B.fore + o])); // bağlamaya göre fark
    const tw = 2 * Math.atan2(t.q.y, t.q.w), a = Math.atan2(Math.sin(tw), Math.cos(tw)) * 0.5;
    this.set(B.twist + o, t.a.copy(E).lerp(W, 0.5), t.q.setFromAxisAngle(YAX, a).premultiply(qf)); this.set(B.hand + o, W, qHand);
  }
  /** Bacak: kalça J.H'de. A bilek hedefi, pole diz yönü, qFoot ayak yönelimi, toe parmak bükülmesi. */
  leg(s, A, pole, qFoot, toe = 0) {
    const J = this.J; this.solve(J.H[s], J.A[s].copy(A), J.legPole[s].copy(pole), L.thigh, L.shin, J.K[s]); this.legJoints(s, qFoot, toe);
  }
  legJoints(s, qFoot, toe = 0) {
    const J = this.J, t = this._t, o = s * SIDE_N, H = J.H[s], K = J.K[s], A = J.A[s], f = t.c.copy(J.legPole[s]);
    const qt = frameYZ(t.q, t.a.copy(K).sub(H), f); this.set(B.thigh + o, H, qt);
    t.q2.copy(qt).multiply(this.bindInv[B.thigh + o]).slerp(this.quat[B.pelvis], 0.5); this.set(B.hip + o, H, t.q2);
    const qs = frameYZ(t.q2, t.b.copy(A).sub(K), f); this.set(B.shin + o, K, qs); this.set(B.knee + o, K, qt.slerp(qs, 0.5));
    this.set(B.foot + o, A, qFoot); this.carry(t.a, B.foot + o, this.bindPos[B.toe + o]);
    this.set(B.toe + o, t.a, t.q.setFromAxisAngle(t.b.set(1, 0, 0), -toe).premultiply(qFoot));
  }

  /**
   * İşaret parmağının fren kolundaki eklem açıları (hand'e verilir). a, b: kolun parmak hizasındaki üst ve alt ön kenarı (grup uzayı); pull 0..1 çekiş; w pay.
   * Her boğum, avuç yüzü kenarlara değecek kadar kapanır: bırakılmışken parmak kolun üstünden aşar, çekerken kökü kalkar ve kola kanca gibi geçer.
   */
  onLever(s, a, b, pull, w) {
    if (!this.fingers) return null; const t = this._t, o = s * SIDE_N, f = this.fLocal[s][0], qh = this.quat[B.hand + o], q = t.q.copy(qh).multiply(f.q).invert(), p = t.a.copy(f.p).applyQuaternion(qh).add(this.pos[B.hand + o]), A = t.b.copy(a).sub(p).applyQuaternion(q), C = t.c.copy(b).sub(p).applyQuaternion(q), R = this.reach, l = FINGER[0].len;
    const up = Math.atan2(A.z, A.y), k = smooth(-1.5, -1.1, up) * smooth(0.7, 0.35, up) * smooth(0.1, 0.085, Math.hypot(A.y, A.z)); R[3] = w * k; if (!R[3]) return null; // kol parmağın önünde değil (gidon ters): öteki parmaklar gibi tutamacı kavrar
    const d0 = Math.min(over(0, 0, A, 0.0135) + 0.03 + 0.36 * pull, 0.14), y1 = l[0] * Math.cos(d0), z1 = l[0] * Math.sin(d0), d1 = clamp(over(y1, z1, A, 0.0135), d0 - 1.75, d0), y2 = y1 + l[1] * Math.cos(d1), z2 = z1 + l[1] * Math.sin(d1), d2 = clamp(Math.max(over(y2, z2, A, 0.01), over(y2, z2, C, 0.01)), d1 - 1.05, d1);
    R[0] = -d0; R[1] = d0 - d1; R[2] = d1 - d2; return R;
  }

  /**
   * Parmaklar. curl[k] 0 açık .. 1 tutamacı kavramış; thumb aynı; spread açık elde yelpaze; lever: işaret parmağı frende (onLever).
   * El yerelinde X çevresinde -açı, avuca doğru büker.
   */
  hand(s, curl, thumb, spread = 0, lever = null) {
    if (!this.fingers) return; const t = this._t, o = s * SIDE_N, qh = this.quat[B.hand + o], loc = this.fLocal[s], ph = this.pos[B.hand + o], sx = s ? -1 : 1, p = t.a;
    for (let k = 0; k < FINGERS; k++) {
      const c = curl[k], base = B.f0a - B.f0a + k * 3, f0 = loc[base]; p.copy(f0.p).applyQuaternion(qh).add(ph);
      const q = t.q.copy(qh).multiply(f0.q).multiply(t.q2.setFromAxisAngle(t.b.set(0, 0, 1), sx * spread * (k - 1.4) * 0.16)), A = GRIP;
      for (let j = 0; j < 3; j++) { let e = 0.1 + c * A[j]; if (lever && !k) e += (lever[j] - e) * lever[3]; q.multiply(t.q2.setFromAxisAngle(t.b.set(1, 0, 0), -e)); this.set(B.f0a + o + k * 3 + j, p, q); p.addScaledVector(t.b.set(0, 1, 0).applyQuaternion(q), FINGER[k].len[j]); }
    }
    const t0 = loc[12]; p.copy(t0.p).applyQuaternion(qh).add(ph);
    const q = t.q.copy(qh).multiply(t.q2.setFromAxisAngle(t.b.set(0, sx, 0), thumb * 0.9)).multiply(t0.q);
    for (let j = 0; j < 3; j++) { q.multiply(t.q2.setFromAxisAngle(t.b.set(0, 0, 1), sx * thumb * [0.12, 0.35, 0.5][j])); this.set(B.ta + o + j, p, q); p.addScaledVector(t.b.set(0, 1, 0).applyQuaternion(q), THUMB.len[j]); }
  }
}
const GRIP = [1.05, 1.5, 1.0];
/** Parmak düzleminde (y, z) noktasından e kenarının r kadar üstünden geçen doğrultu. Kenar arkadaysa engel değildir. */
const over = (y, z, e, r) => { const a = Math.atan2(e.z - z, e.y - y); return a > 1.6 ? -9 : a + Math.asin(Math.min(1, r / Math.max(1e-6, Math.hypot(e.y - y, e.z - z)))); };
