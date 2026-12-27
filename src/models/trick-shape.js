import { Matrix4, Quaternion, Vector3 } from 'three';
import { smooth, wrap } from '../core/math.js';

/**
 * Bisikletin tabletop'taki biçimi. t: fiziğin yatış sayısı (0..1,25; ağda da bu gider). Oyuncunun ve ötekilerin bisikleti aynı işlevi kullanır (models/bike.js, game/avatar.js, game/other-pose.js).
 * Hedef bir uçuş fotoğrafından ölçüldü: burun 45° yukarıda ve tekerlerin savrulduğu yana (sürücünün soluna) dönük, alt taraf dışarı bakar, arka teker en altta. Gidon kadroya göre 45°
 * dönünce ön teker uçuş yönüne dik durur: sağ elcik tam ileri, sol elcik karna gelir.
 * roll, yaw, pitch, bar: tam açıktaki açılar (rad); x, y, z: göbeğin (pivot P) sürüşteki yerinden kayması (m).
 */
export const FULL = 1.25;
export const LAY = { roll: 1.31, yaw: 0.54, pitch: 0.79, bar: 0.78, crank: 1.9, x: 0.43, y: 0.19, z: -0.12, ease: { roll: [0, 0.99], yaw: [0.01, 0.86], pitch: [0.04, 1], bar: [0, 0.86], crank: [0, 0.87], x: [0.05, 0.93], y: [0.22, 0.95], z: [0.25, 0.9] } };
/** Tam açıkta sürücü: kalçanın elciklerin ortasına göre yeri (gidonun çatkısında), leğen, göğüs ve başın açıları, dirsek ve dizlerin baktığı yön [sol, sağ]; rider-pose.js okur. */
export const TOP = { hx: 0.72, hy: 0.16, hz: 0.1, pp: -0.11, py: 0.61, pr: 0.51, cp: 0.47, cy: 1.12, cr: 0.24, np: 0.7, ny: 0, nr: 0, e0: [0.15, -0.83, 0.54], e1: [0.16, -0.7, 0.7], k0: [-0.55, 0.66, 0.5], k1: [-0.25, -0.43, 0.87], fw0: -0.2, mid: { hx: 0.25, hy: 0.12, hz: -0.04, pp: -0.49, py: -0.04, pr: -0.24, cp: -0.47, cy: 0.43, cr: 0.19 }, ease: { x: [0.06, 1], y: [0.12, 0.95], z: [0.28, 1], p: [0.23, 0.69], c: [0.19, 1], q: [0.31, 0.88] } };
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
