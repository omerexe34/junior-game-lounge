import { Matrix4, Quaternion, Vector3 } from 'three';
import { smooth, wrap } from '../core/math.js';

/**
 * Bisikletin tabletop'taki biçimi. t: fiziğin yatış sayısı (0..1,25; ağda da bu gider). Oyuncunun ve ötekilerin bisikleti aynı işlevi kullanır (models/bike.js, game/avatar.js, game/other-pose.js).
 * Hedef bir uçuş fotoğrafından ölçüldü: burun 45° yukarıda ve tekerlerin savrulduğu yana (sürücünün soluna) dönük, alt taraf dışarı bakar, arka teker en altta. Gidon kadroya göre 45°
 * dönünce ön teker uçuş yönüne dik durur: sağ elcik tam ileri, sol elcik karna gelir.
 * roll, yaw, pitch, bar: tam açıktaki açılar (rad); x, y, z: göbeğin (pivot P) sürüşteki yerinden kayması (m).
 */
export const FULL = 1.25;
export const LAY = { roll: 1.31, yaw: 0.54, pitch: 0.79, bar: 0.78, crank: 1.86, x: 0.43, y: 0.19, z: -0.12, ease: { roll: [0, 0.98], yaw: [0, 1], pitch: [0.04, 1], bar: [0, 0.86], crank: [0.02, 0.9], x: [0, 0.86], y: [0.2, 0.99], z: [0.25, 0.99] } };
/** Tam açıkta sürücü: kalçanın elciklerin ortasına göre yeri (gidonun çatkısında), leğen, göğüs ve başın açıları, dirsek ve dizlerin baktığı yön [sol, sağ]; rider-pose.js okur. */
export const TOP = { hx: 0.77, hy: 0.14, hz: 0.03, pp: 0.28, py: 1.19, pr: 0.47, cp: 0.2, cy: 0.76, cr: 0.16, np: 0.6, ny: 0, nr: 0, e0: [0.82, 0.3, -0.49], e1: [-0.04, -0.84, 0.54], k0: [0.5, 0.14, 0.85], k1: [0.37, 0.31, 0.88], fw0: -0.02, mid: { hx: 0, hy: 0.01, hz: 0.11, pp: -0.17, py: -0.02, pr: -0.05, cp: -0.55, cy: 0.02, cr: 0.23 }, ease: { x: [0.01, 0.92], y: [0.02, 0.84], z: [0.31, 1], p: [0.49, 1], c: [0.02, 0.77], q: [0.14, 0.61] } };
const P = [0.34, -0.18], q = new Quaternion(), r = new Quaternion(), v = new Vector3(), one = new Vector3(1, 1, 1), m = new Matrix4(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/** Yatışın payları (ease: başladığı ve bittiği an, 0..1): önce burun kalkar, bisiklet gövdeye çekilir; arkası savrulup yatarken gidon döner; hepsi birlikte varır. Kapanırken ters sırayla: yere varmadan ön teker düz, bisiklet sürücünün altındadır. */
const part = (n, t) => { const e = LAY.ease[n]; return smooth(e[0], e[1], t / FULL); };
/** Gidonun yatışla dönüşü (rad). */
export const layBar = t => (t > 0 ? LAY.bar * part('bar', t) : 0);
/** Krankın yatışla dönüşü (rad): yere paralel duran kollar kadroya dik gelir; sağ ayak gövdeye çekilir, sol ayak dışarı iter. a: o anki krank açısı; hangi ayak önde olursa olsun kısa yoldan aynı yere varır. */
export const layCrank = (t, a) => part('crank', t) * wrap(LAY.crank - a);
/** Şasiye çarpılacak matris: göbeğin çevresinde burun yana döner, kalkar, bisiklet kendi ekseninde yatar. */
export function lay(t) {
  const p = LAY; q.setFromAxisAngle(Y, p.yaw * part('yaw', t)).multiply(r.setFromAxisAngle(X, -p.pitch * part('pitch', t))).multiply(r.setFromAxisAngle(Z, p.roll * part('roll', t)));
  v.set(0, P[0], P[1]).applyQuaternion(q).negate(); v.x += p.x * part('x', t); v.y += P[0] + p.y * part('y', t); v.z += P[1] + p.z * part('z', t); return m.compose(v, q, one);
}
