import { Matrix4, Quaternion, Vector3 } from 'three';
import { smooth, wrap } from '../core/math.js';

/**
 * Bisikletin tabletop'taki biçimi. t: fiziğin yatış sayısı (0..1,25; ağda da bu gider). Oyuncunun ve ötekilerin bisikleti aynı işlevi kullanır (models/bike.js, game/avatar.js, game/other-pose.js).
 * Hedef bir uçuş fotoğrafından ölçüldü: burun 45° yukarıda ve tekerlerin savrulduğu yana (sürücünün soluna) dönük, alt taraf dışarı bakar, arka teker en altta. Gidon kadroya göre 45°
 * dönünce ön teker uçuş yönüne dik durur: sağ elcik tam ileri, sol elcik karna gelir.
 * roll, yaw, pitch, bar: tam açıktaki açılar (rad); x, y, z: göbeğin (pivot P) sürüşteki yerinden kayması (m).
 */
export const FULL = 1.25;
export const LAY = { roll: 1.31, yaw: 0.54, pitch: 0.79, bar: 0.78, crank: 1.9, x: 0.25, y: 0.19, z: -0.15, ease: { roll: [0.1, 1], yaw: [0.1, 1], pitch: [0, 0.9], bar: [0.14, 1], crank: [0.05, 0.9], x: [0.05, 0.9], y: [0, 0.9], z: [0.05, 0.95] } };
/** Tam açıkta sürücü: kalçanın elciklerin ortasına göre yeri (gidonun çatkısında), leğen, göğüs ve başın açıları, dirsek ve dizlerin baktığı yön [sol, sağ]; rider-pose.js okur. */
export const TOP = { hx: 0.55, hy: -0.27, hz: 0.02, pp: 0.68, py: 0.78, pr: 0.32, cp: 0.15, cy: 1.13, cr: 0.68, np: 0.58, ny: 0, nr: 0, e0: [-1.56, -1.68, -1.29], e1: [1.34, -0.06, -1.19], k0: [1.69, -0.89, 1.16], k1: [0.7, 0.42, 0.51], mid: { hx: 0, hy: 0, hz: 0, pp: 0, py: 0, pr: 0, cp: 0, cy: 0, cr: 0 }, ease: { x: [0.25, 0.85], y: [0.4, 1], z: [0.35, 1], p: [0.05, 0.95], c: [0.05, 0.9], q: [0.05, 0.95] } };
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
