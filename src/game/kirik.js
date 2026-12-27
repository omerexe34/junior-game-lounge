/**
 * Bisikletin kırılması. Bisiklet tek ağdır, her parçası bir kemik (models/bike-spec.js BONE): kopan parça ayrı çizilmez, kemiğini burada yuvarlanan katı cisim sürer. Ek çizim, ek program, ek doku yoktur.
 * Hangi kazada ne kırıldığı kirik-derece.js'te bellidir. grade 1: parça yerinde bozulur (bike.hurt: köşe gölgelendiricisi büker). grade 2: parçalar ayrılır; gövde fiziğin devrilen bisikletidir (physics.js tumble), kırılma ne süreyi ne yeri değiştirir.
 * Cisimler: merkez, dönüş, hız, açısal momentum; değme noktaları gerçek basamağa oturur. Teker daire olarak değer: yuvarlanır, kenardan döner, para gibi döne döne yatar. Hepsi baştan ayrılır, kazada ve karede bellek istenmez.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, sat, smooth } from '../core/math.js';
import { BONE } from '../models/bike-spec.js';
import { PART } from './kirik-derece.js';

const G = 12, STEP = 1 / 120 /* en uzun adım; kare bölünür, artan süre beklemez: 144 Hz'de ve ağırlaşan zamanda teker takılmadan yuvarlanır */, MU = 0.7, SIDES = [1, -1], RUBBER = 0.028, RING = [0, 0.42, -0.42, 0.9, -0.9, 2.1, -2.1], POINTS = 8; // RING: tekerin yere bakan noktasından açılar (rad)
const ONE = new Vector3(1, 1, 1), _m = new Matrix4(), _i = new Matrix4(), _q = new Quaternion(), _v = new Vector3(), _a = new Vector3(), _b = new Vector3(), _n = new Vector3(), hit = {}, col = {};
/** Tohumdan -1..1 arası sabit sayı: aynı kaza her telefonda aynı kırılır. */
const dice = (seed, k) => { const s = Math.sin(seed * 12.9898 + k * 78.233 + 1.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

/** Serbest parça. kemikleri: bones; com: durağan bisiklette merkezi; pts: değme noktaları (merkeze göre). */
class Piece {
  constructor(name, bones, mass, disc = false) {
    this.name = name; this.bones = bones; this.mass = mass; this.disc = disc; this.on = this.still = false; this.com = new Vector3(); this.pts = Array.from({ length: POINTS }, () => new Vector3()); this.n = 0; this.R = 0.35; this.I = new Vector3(1, 1, 1);
    this.pos = new Vector3(); this.q = new Quaternion(); this.v = new Vector3(); this.L = new Vector3(); this.w = new Vector3(); this.up = new Vector3(0, 1, 0); this.rel = bones.map(() => new Matrix4()); this.m = new Matrix4(); this.rest = 0.001; this.quiet = 0.001; this.hits = 0; this.hard = 0.001; this.age = 0.001; this.mat = 'stone';
  }
  /** Açısal hız = dünyadaki eylemsizliğin tersi x momentum. */
  spin(L, out) { _q.copy(this.q).conjugate(); out.copy(L).applyQuaternion(_q); out.set(out.x / this.I.x, out.y / this.I.y, out.z / this.I.z).applyQuaternion(this.q); return out; }
  /** p noktasına (merkeze göre r) j itişi. */
  push(r, j) { this.v.addScaledVector(j, 1 / this.mass); this.L.add(_b.crossVectors(r, j)); this.spin(this.L, this.w); }
}
const r3 = new Vector3(), vp = new Vector3(), tan = new Vector3(), imp = new Vector3(), axle = new Vector3(), low = new Vector3(), side = new Vector3(), kr = new Vector3();

/**
 * ground: { height, normal, collide, cover }. fx: { sparks, shards } ya da yok. sound(ad, güç, x, y, z): parça vurdukça. few: düşük ayar, en çok üç parça ayrılır.
 * start(vf, vel, { grade, part, seed }) kazada bir kez; update(dt, vf) bisiklet duruşunu alıp yere oturduktan sonra her karede; end() bisiklet bütünlenir. vf: araç çerçevesinin dünya matrisi.
 */
export function createBreakage({ bike: first = null, ground, fx = null, sound = null, few = false }) {
  const front = new Piece('front', [BONE.steer, BONE.leverL, BONE.leverR, BONE.lowers], 4.2), fork = new Piece('fork', [BONE.lowers], 1.7), wheelF = new Piece('wheelF', [BONE.wheelF], 2.1, true), wheelR = new Piece('wheelR', [BONE.wheelR], 2.7, true), seat = new Piece('seat', [BONE.seat], 0.5), pedalL = new Piece('pedalL', [BONE.pedalL], 0.4), pedalR = new Piece('pedalR', [BONE.pedalR], 0.4);
  const all = [wheelF, front, fork, wheelR, seat, pedalL, pedalR], star = new Vector3(), was = new Matrix4(), inv = new Matrix4(), anchor = new Vector3(), vel = new Vector3(), fwd = new Vector3(), left = new Vector3(); let bike = first, t = 0.001, grade = 0, tie = null, lead = null;

  const at = (P, x, y, z) => { P.pts[P.n++].set(x, y, z).sub(P.com); };
  /** Parçaların ölçüsü bisikletinkidir: donanım değişince de tutsun diye kazada okunur. */
  function measure(P) {
    const o = bike.spec, F = o.fwd, U = o.up; P.n = 0; const along = (out, h, z) => out.set(0, o.S0[0] + U[0] * h + F[0] * z, o.S0[1] + U[1] * h + F[1] * z);
    if (P.disc) { const f = P === wheelF, a = f ? o.axleF : o.axleR, w = (f ? o.fork.hub : o.hub) + 0.004; P.R = f ? o.R : o.Rr; P.com.set(0, a[0], a[1]); at(P, w, a[0], a[1]); at(P, -w, a[0], a[1]); const k = P.mass * P.R * P.R; P.I.set(k * 0.78, k * 0.42, k * 0.42); return; }
    if (P === front) { along(P.com, o.a2c + o.head * 0.5, 0.03); const c = bike.rest; for (const e of SIDES) { at(P, e * (c.gripL.x + 0.06), c.gripL.y, c.gripL.z); along(_a, 0, o.rake); at(P, e * o.legX, _a.y, _a.z); } along(_a, o.a2c + o.head + 0.07, o.geo.stem + 0.03); at(P, 0, _a.y, _a.z); along(_a, o.a2c, -0.03); at(P, 0, _a.y, _a.z); P.I.set(0.42, 0.34, 0.30); return; }
    if (P === fork) { along(P.com, o.a2c * 0.42, o.rake * 0.6); for (const e of SIDES) { along(_a, 0.0, o.rake); at(P, e * o.legX, _a.y, _a.z - 0.02); along(_a, o.a2c * 0.72, o.legZ); at(P, e * o.legX, _a.y, _a.z); } along(_a, o.a2c * 0.8, o.legZ + 0.06); at(P, 0, _a.y, _a.z); P.I.set(0.05, 0.02, 0.05); return; }
    if (P === seat) { const [y, z] = o.seat; P.com.set(0, y - 0.03, z); at(P, 0.07, y - 0.01, z - 0.09); at(P, -0.07, y - 0.01, z - 0.09); at(P, 0, y - 0.01, z + 0.13); at(P, 0, y - 0.06, z); at(P, 0, y + 0.015, z - 0.05); P.I.set(0.004, 0.005, 0.003); return; }
    const e = P === pedalL ? 1 : -1; P.com.set(e * 0.14, o.bb[0], o.bb[1] + e * o.crank); for (const a of SIDES) for (const b of SIDES) at(P, P.com.x + a * 0.045, P.com.y + 0.01 * a * b, P.com.z + b * 0.045); P.I.set(0.0012, 0.0016, 0.0012);
  }

  /** Parça bisikletten ayrılır: o anki yeri, bisikletin hızı. */
  function free(P, vf, vx, vy, vz) {
    measure(P); P.on = true; P.still = false; P.quiet = P.rest = 0; P.hits = 0; P.age = 0; was.multiplyMatrices(vf, bike.bones[P.bones[0]]); was.decompose(P.pos, P.q, _v); P.pos.copy(P.com).applyMatrix4(was); P.m.compose(P.pos, P.q, ONE); inv.copy(P.m).invert();
    for (let i = 0; i < P.bones.length; i++) P.rel[i].multiplyMatrices(inv, _m.multiplyMatrices(vf, bike.bones[P.bones[i]])); P.v.set(vx, vy, vz); P.L.set(0, 0, 0); P.w.set(0, 0, 0);
  }
  /** Açısal hız verir (dünya). */
  function turn(P, x, y, z) { _q.copy(P.q).conjugate(); _v.set(x, y, z).applyQuaternion(_q); P.L.set(_v.x * P.I.x, _v.y * P.I.y, _v.z * P.I.z).applyQuaternion(P.q); P.w.set(x, y, z); }

  /** (x, z)'deki gerçek yüzey: merdivende basamağın üstü (ground.height orada teker merkezinin izini verir), kaplama dahil. hit.stair: basamaktayız. */
  function surface(x, z, y) {
    const h = ground.height(x, z, y, hit), q = hit.solid; hit.stair = !!q && q.kind === 2; if (hit.stair) { const u = (x - q.x) * q.s + (z - q.z) * q.c + q.hd; return q.yLow + (clamp(Math.floor(u / q.run), 0, q.steps - 1) + 1) * q.rise; } return h + (ground.cover ? ground.cover(x, z, h) : 0);
  }
  /** Bir değme noktası: r3 merkeze göre yeri, _n yüzeyin dikmesi, d gömülme (m). bounce: seker, grip: tutar. */
  function touch(P, d, bounce, grip) {
    vp.crossVectors(P.w, r3).add(P.v); const vn = vp.dot(_n); P.pos.addScaledVector(_n, Math.min(d * 0.35, 0.02)); if (vn >= 0) return;
    kr.crossVectors(r3, _n); P.spin(kr, _a); const k = 1 / P.mass + _v.crossVectors(_a, r3).dot(_n), j = -(1 + (vn < -0.7 ? bounce : 0)) * vn / k; tan.copy(vp).addScaledVector(_n, -vn); const s = tan.length(); imp.copy(_n).multiplyScalar(j);
    if (s > 1e-4) { tan.divideScalar(s); kr.crossVectors(r3, tan); P.spin(kr, _a); const kt = 1 / P.mass + _v.crossVectors(_a, r3).dot(tan); imp.addScaledVector(tan, -Math.min(s / kt, grip * j)); } P.push(r3, imp); if (-vn > P.hard) P.hard = -vn;
  }
  function step(P, h) {
    P.v.y -= G * h; P.pos.addScaledVector(P.v, h); P.spin(P.L, P.w); const s = P.w.length(); if (s > 1e-5) { _q.setFromAxisAngle(_a.copy(P.w).divideScalar(s), s * h); P.q.premultiply(_q).normalize(); }
    if (P.disc) {
      axle.set(1, 0, 0).applyQuaternion(P.q); const flat = Math.abs(axle.y); low.set(0, -1, 0).addScaledVector(axle, axle.y); if (low.lengthSq() < 1e-4) low.set(1, 0, 0).addScaledVector(axle, -axle.x); low.normalize(); side.crossVectors(axle, low); const r = P.R - RUBBER;
      for (let i = 0; i < RING.length; i++) {
        const c = Math.cos(RING[i]) * r, n = Math.sin(RING[i]) * r; r3.set(low.x * c + side.x * n, low.y * c + side.y * n, low.z * c + side.z * n); if (r3.y > 0.05) continue; const x = P.pos.x + r3.x, y = P.pos.y + r3.y, z = P.pos.z + r3.z, d = surface(x, z, y + 0.16) + RUBBER - y; if (d <= 0 || d > 0.3) continue;
        // Kenarın üstünden geçen teker kendi merkezine doğru itilir (yuvarlanıp iner); yere yatmışsa yüzeyin dikmesine
        if (hit.stair) _n.set(0, 1, 0); else _n.copy(P.up); if (i && flat < 0.7) { _n.multiplyScalar(flat + 0.2).addScaledVector(r3, -1 / r).normalize(); } r3.addScaledVector(_n, -RUBBER); touch(P, d * _n.y, 0.42, MU);
      }
    }
    for (let i = 0; i < P.n; i++) { r3.copy(P.pts[i]).applyQuaternion(P.q); const y = P.pos.y + r3.y, d = surface(P.pos.x + r3.x, P.pos.z + r3.z, y + 0.16) + 0.012 - y; if (d <= 0 || d > 0.3) continue; if (hit.stair) _n.set(0, 1, 0); else _n.copy(P.up); touch(P, d, P.disc ? 0.2 : 0.3, 0.55); }
  }
  /** Karede bir: yüzeyin eğimi, duvarlar, kabloların çektiği ip, durma. */
  function around(P, dt, vf) {
    ground.normal(P.pos.x, P.pos.z, P.pos.y + 0.3, P.up, 0.08); if (P.up.y < 0.6) P.up.set(0, 1, 0); const r = P.disc ? 0.2 : 0.12; ground.collide(P.pos.x, P.pos.z, r, P.pos.y - 0.02, P.pos.y + 0.12, col);
    if (col.hit) { const n = P.v.x * col.nx + P.v.z * col.nz; P.pos.x = col.x; P.pos.z = col.z; if (n < 0) { P.v.x -= col.nx * n * 1.45; P.v.z -= col.nz * n * 1.45; if (-n > P.hard) P.hard = -n; } }
    if (P === tie) { anchor.set(0, bike.spec.head1[0], bike.spec.head1[1]).applyMatrix4(vf); _v.subVectors(P.pos, anchor); const d = _v.length(), most = P === fork ? 0.85 : 0.62; if (d > most) { _v.divideScalar(d); P.pos.addScaledVector(_v, (most - d) * sat(dt * 14)); const out = P.v.dot(_v); if (out > 0) P.v.addScaledVector(_v, -out); } }
    const k = Math.exp(-(P.disc ? 0.12 : 0.5) * dt); P.v.x *= k; P.v.z *= k; P.L.multiplyScalar(Math.exp(-(P.disc ? 0.25 : 1.4) * dt)); const slow = P.v.lengthSq() < 0.05 && P.w.lengthSq() < 0.6; P.quiet = slow ? P.quiet + dt : 0; if (P.quiet > 0.35 && P !== tie) P.still = true;
    if (P.hard > 0.8 && P.age > 0.05) { if (P.rest <= 0) { P.rest = 0.07; P.hits++; const g = sat(P.hard / 6); sound?.(P.disc ? 'wheel' : P === seat ? 'soft' : 'metal', g, P.pos.x, P.pos.y, P.pos.z, P); if (fx && P.hard > 2.6 && !P.disc && P !== seat) fx.sparks?.(P.pos.x, P.pos.y - 0.05, P.pos.z, 0, 0, P.v.x, 1, P.v.z, 4, P.mat); } } P.hard = 0; P.rest -= dt; P.age += dt;
    if (P.pos.y < -1.5) P.still = true; // denize düştü
  }

  const A = {
    /** Olan biten: ön ve arka teker, furş yerinde mi (avatar.js bisikleti ona göre yere oturtur); star: kameranın gözünün takılacağı parça; grade. */
    front: false, rear: false, head: false, star, pieces: all, get grade() { return grade; }, get t() { return t; }, get lead() { return lead; },
    use(b) { if (b === bike) return; A.end(); bike = b; },
    start(vf, v, H) {
      A.end(); if (!bike?.spec || !H.grade) return; grade = H.grade; t = 0; const o = bike.spec, s = H.seed, W = bike.hurt, e = dice(s, 1) > 0 ? 1 : -1;
      if (grade === 1) { // oyuncunun kamerasından, beş metreden okunan tek bir hasar: ya ortasından katlanmış teker ya janttan sarkan lastik; darbe nereden geldiyse o yanda
        const k = (s * 7 + H.part * 3) % 4, rear = H.part === PART.tail || H.part === PART.flat && k & 1, tyre = H.part !== PART.side && k > 1;
        if (tyre) { W[rear ? 'tyreR' : 'tyreF'] = 0.085 * e; W[rear ? 'turnR' : 'turnF'] = rear ? -2.6 : -0.5; } // sarkan yanı çatalın ve arka kolların karşısında
        else { W[rear ? 'wheelR' : 'wheelF'] = (0.15 + 0.025 * Math.abs(dice(s, 2))) * e; W[rear ? 'turnR' : 'turnF'] = rear ? 0.4 : Math.atan2(o.up[1], o.up[0]) - Math.PI / 4; } // kat yeri çatalın içinden geçmez: teker katlandığı yerde sıkışıp durur
        if (H.part === PART.side) W.yaw = 1.1 * e; if (rear) bike.chainOff(1); W[e > 0 ? 'leverL' : 'leverR'] = 0.5 + 0.5 * Math.abs(dice(s, 4)); return;
      }
      // Dağıldı. Hız: bisikletin kazadan önceki hızı; duvara çarpıp duran bisikletin tekeri yokuş aşağı gider
      fwd.setFromMatrixColumn(bike.bones[BONE.steer], 2).transformDirection(vf); fwd.y = 0; fwd.normalize(); left.set(fwd.z, 0, -fwd.x); const hs = Math.hypot(v.x, v.z), vy = Math.max(v.y, -2) * 0.3, tail = H.part === PART.tail, snap = !tail && !o.fork.usd && dice(s, 5) > -0.1, head = !tail && !snap, L = tail ? wheelR : wheelF; lead = L;
      vel.set(v.x, 0, v.z); const along = Math.max(3.2, hs * 0.92), way = v.x * fwd.x + v.z * fwd.z < -0.6 ? -1 : 1, out = 0.5 + 0.5 * Math.abs(dice(s, 6)), x = fwd.x * along * way + left.x * e * out, z = fwd.z * along * way + left.z * e * out;
      free(L, vf, x, vy + 2.3 + 0.7 * dice(s, 7), z); axle.set(1, 0, 0).applyQuaternion(L.q); { const lean = -axle.y * 0.9; turn(L, axle.x * way * along / L.R + fwd.x * lean * 3, axle.y * way * along / L.R - e * 0.25, axle.z * way * along / L.R + fwd.z * lean * 3); } // kalkarken dikine döner: yuvarlanıp gitsin
      if (tail) { A.rear = true; bike.chainOff(2); W.wheelF = 0.03 * e; } else { A.front = true; if (dice(s, 8) > 0.2) bike.chainOff(1); W.bar = snap ? 0.9 * e : 0; }
      if (snap) { free(fork, vf, v.x * 0.7 + left.x * e * 0.8, vy + 1.9, v.z * 0.7 + left.z * e * 0.8); turn(fork, left.x * 5 + fwd.x * e * 3, e * 4, left.z * 5 + fwd.z * e * 3); W.loose = 0; tie = fork; } // ön frenin hortumu alt bacakları bırakmaz (yoksa metrelerce uzayan bir çizgi olur)
      if (head) { A.head = true; W.loose = 1; free(front, vf, v.x * 0.7 + fwd.x * 0.9 + left.x * e * 0.7, vy + 1.5, v.z * 0.7 + fwd.z * 0.9 + left.z * e * 0.7); turn(front, left.x * -1.2 + fwd.x * e * 3.2, -e * 2.4, left.z * -1.2 + fwd.z * e * 3.2); tie = front; }
      if (!few || tail) { free(seat, vf, v.x * 0.6 - left.x * e * 1.1, vy + 3.1, v.z * 0.6 - left.z * e * 1.1); turn(seat, left.x * -9, e * 6, left.z * -9); }
      if (!few) { const p = e > 0 ? pedalL : pedalR; free(p, vf, v.x * 0.8 + left.x * e * 1.6, vy + 2.4, v.z * 0.8 + left.z * e * 1.6); turn(p, 9 * dice(s, 9), 7, 9 * dice(s, 10)); }
      bike.scattered(true); star.copy(L.pos); if (fx) { anchor.set(0, o.head1[0], o.head1[1]).applyMatrix4(vf); fx.shards?.(anchor.x, anchor.y, anchor.z, v.x * 0.5, v.z * 0.5, few ? 5 : 11); fx.sparks?.(anchor.x, anchor.y - 0.35, anchor.z, 0, 0, v.x * 0.6, 1.5, v.z * 0.6, few ? 5 : 10, 'stone'); }
    },
    /** vf: bisikletin bu karedeki yeri (yere oturmuş). */
    update(dt, vf) {
      if (!grade) return; t += dt; const W = bike.hurt; if (W.slap || t < 0.7) W.slap = 0.35 * Math.sin(t * 34) * Math.exp(-t * 5) * (t < 0.7 ? 1 : 0); // zincir ve makara kolu çarpar
      if (grade < 2) return; const n = dt > 0 ? Math.ceil(Math.min(dt, 0.1) / STEP - 0.01) : 0, h = n ? Math.min(dt, 0.1) / n : 0; inv.copy(vf).invert();
      for (const P of all) {
        if (!P.on) continue; if (!P.still && dt > 0) { for (let i = 0; i < n; i++) step(P, h); around(P, dt, vf); }
        P.m.compose(P.pos, P.q, ONE); _i.multiplyMatrices(inv, P.m); for (let i = 0; i < P.bones.length; i++) if (!(P === front && P.bones[i] === BONE.lowers && fork.on)) bike.bones[P.bones[i]].multiplyMatrices(_i, P.rel[i]);
      }
      if (lead) star.copy(lead.pos); bike.flush();
    },
    /** Bütünler: kemikleri bir sonraki duruş zaten yerine yazar. */
    end() { if (!grade) return; grade = 0; lead = tie = null; A.front = A.rear = A.head = false; for (const P of all) P.on = false; bike?.heal(); },
  };
  return A;
}
/**
 * Dağılırken zaman bir an ağırlaşır. begin(açık mı) kazada; step(gerçek süre, oyun süresi) o karede yürüyecek süreyi verir.
 * lost: bu kazada ağırlaşmaya giden süre (sn): kalkış onu beklemez, avatar.js sürücüyü o kadar çabuk doğrultur; assist.js gösterinin görülen süresini kırılmanın kendi saatinden okur (createBreakage t).
 */
export const HEAVY = 0.6;
export function createHeavy() {
  let left = 0.0001; const H = { lost: 0.0001, begin(on) { left = on ? HEAVY : 0; H.lost = 0; }, step(real, dt) { if (!(left > 0)) return dt; left -= real; const k = 0.68 * smooth(0, 0.12, left) * smooth(HEAVY, HEAVY - 0.06, left); H.lost += dt * k; return dt * (1 - k); }, stop() { left = 0; } }; return H;
}
/** Kamera ne kadar parçaya bakar (0..1): kopuştan hemen sonra, kısa bir süre. */
export const glance = t => smooth(0.05, 0.3, t) * (1 - smooth(0.9, 1.5, t));
