import { Matrix4, Quaternion, Vector3 } from 'three';
import { smooth } from '../core/math.js';

/**
 * Bisikletin tabletop'taki biçimi. Yatan bisiklet göbeğinin değil sürücünün ellerinin ve kalçasının çevresinde döner: tekerler yana, yukarı savrulur, gidon gövdenin önünde kalır.
 * t: fiziğin yatış sayısı (0..1,25; ağda da bu gider). Oyuncunun ve ötekilerin bisikleti aynı işlevi kullanır (models/bike.js, game/avatar.js, game/other-pose.js).
 */
export const FULL = 1.25;
export const LAY = { roll: 1.46, yaw: -0.16, pitch: 0.1, y: 0.94, z: 0.1, up: 0.13, out: 0.0, back: -0.06, bar: 0.95 };
const q = new Quaternion(), r = new Quaternion(), v = new Vector3(), one = new Vector3(1, 1, 1), m = new Matrix4(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/** Yatışın 0..1 payı: yumuşak kalkar, yumuşak oturur. */
export const layK = t => smooth(0, 1, t / FULL);
/** Gidonun yatışla dönüşü (rad): ön teker göğe bakar, üstteki elcik kalçaya gelir, alttaki kol uzanır. */
export const layBar = t => (t > 0 ? LAY.bar * smooth(0.25, 1, t / FULL) : 0);
/** Şasiye çarpılacak matris: önce sürücünün sağından kalkar (yuvarlanma), sonra burun döner ve bisiklet gövdeye çekilir. */
export function lay(t) {
  const k = layK(t), p = LAY; q.setFromAxisAngle(Y, p.yaw * k).multiply(r.setFromAxisAngle(X, -p.pitch * k)).multiply(r.setFromAxisAngle(Z, p.roll * k));
  v.set(0, p.y, p.z).applyQuaternion(q).negate(); v.x += p.out * k; v.y += p.y + p.up * k; v.z += p.z + p.back * k; return m.compose(v, q, one);
}
