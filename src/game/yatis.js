/**
 * Devrilen bisikletin yere oturması: oyuncununki de (avatar.js) odadaki arkadaşınki de (other-pose.js) basamağın içine girmez. Yalnız görüntüdür, fizik bilmez.
 * Bisiklet yere değen parçalarıyla durur: önü ve arkası ayrı ayrı yerin üstüne kalkar. Havada burnunun üstüne dönen önce burnunun ucuna basar, sonra yatar (propY).
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, sat } from '../core/math.js';
import { BONE } from '../models/bike-spec.js';

const TIRE = 0.028, ONE = new Vector3(1, 1, 1), WHOLE = { front: false, rear: false, head: false };

/** ground: { height, normal, cover }. */
export function createLying(ground) {
  const n = new Vector3(), ax = new Vector3(), pt = new Vector3(), m4 = new Matrix4(), tilt = new Quaternion(); let propF = 0.0001, propR = 0.0001, propY = 0.0001, bike = null, off = WHOLE, px = 0.5, py = 0.5, pz = 0.5;
  const top = (x, z, y) => { const h = ground.height(x, z, y); return h + ground.cover(x, z, h); }; // kaplamanın üstü
  /** pt'nin altındaki yüzeye göre yüksekliği. Yüzey bisikletin durduğu yerin eğiminden aranır: burnu basamağın yarım metre altında kalan da üstündeki basamağı bulsun. */
  const clear = () => pt.y - top(pt.x, pt.z, Math.max(pt.y, py + clamp(-(n.x * (pt.x - px) + n.z * (pt.z - pz)) / n.y, -0.8, 0.8)) + 0.5);
  /** Bisiklet uzayındaki noktanın yerden yüksekliği (m4: araç çerçevesi). */
  const over = (x, y, z) => { pt.set(x, y, z).applyMatrix4(m4); return clear(); };
  /** Tekerin yere en yakın noktasının yüksekliği. c: dingil, M: tekeri taşıyan kemik, r: yarıçap, side: cips gibi yamulan jantın yana taşması, yarısı toprağa girmesin. */
  function rim(c, M, r, side) {
    ax.setFromMatrixColumn(M, 0).transformDirection(m4); pt.copy(c).applyMatrix4(m4); const k = n.dot(ax), l = (r - TIRE) / Math.sqrt(Math.max(1e-6, 1 - k * k)); // jantın en alt noktası, sonra lastiğin yuvarlağı
    pt.addScaledVector(n, -l - TIRE).addScaledVector(ax, l * k); return clear() - side * Math.abs(k) * 0.8;
  }
  const bulge = (wheel, tyre) => Math.max(Math.abs(wheel), Math.abs(tyre) * 0.7); // katlanan jant ve sarkan lastik ne kadar taşar
  /** Yere değebilen uçların en alçağı. front: teker, gidon uçları; rear: teker, pedallar, sele. Kopan parça bisikleti yerden kaldırmaz. */
  function front() {
    const o = bike.spec, q = bike.points, w = q.barDir, e = 0.07, g = 0.017; if (off.head) return over(q.head.x, q.head.y - 0.06, q.head.z);
    return Math.min(off.front ? over(q.axleF.x, q.axleF.y, q.axleF.z) : rim(q.axleF, bike.bones[BONE.steer], o.R, bulge(bike.hurt.wheelF, bike.hurt.tyreF)), over(q.gripL.x - w.x * e, q.gripL.y - w.y * e, q.gripL.z - w.z * e) - g, over(q.gripR.x + w.x * e, q.gripR.y + w.y * e, q.gripR.z + w.z * e) - g);
  }
  function rear() {
    const o = bike.spec, q = bike.points; return Math.min(off.rear ? over(q.axleR.x, q.axleR.y - 0.03, q.axleR.z) : rim(q.axleR, bike.bones[BONE.frame], o.Rr, bulge(bike.hurt.wheelR, bike.hurt.tyreR)), over(q.pedalL.x + 0.05, q.pedalL.y - 0.02, q.pedalL.z), over(q.pedalR.x - 0.05, q.pedalR.y - 0.02, q.pedalR.z), over(q.seat.x + 0.07, q.seat.y, q.seat.z), over(q.seat.x - 0.07, q.seat.y, q.seat.z));
  }
  return {
    reset() { propF = propR = propY = 0; },
    /** o3: çizilen bisikletin { position, quaternion }'u, burada kaldırılır. x, y, z: fiziğin ya da ağın verdiği yer. broken: kirik.js cismi ya da yok. */
    rest(dt, o3, bikeNow, broken, x, y, z, yaw, lean) {
      if (!bikeNow.spec || Math.abs(lean) < 0.3) return void (propF = propR = propY = 0); bike = bikeNow; off = broken || WHOLE; px = x; py = y; pz = z; const q = bike.points; m4.compose(o3.position, o3.quaternion, ONE); ground.normal(x, z, y + 0.5, n);
      const sink = -0.45 * sat(1 - (y - top(x, z, y + 0.5)) / 0.3); // tekeri giden uç yere kadar iner, havada asılı kalmaz
      propF = damp(propF, clamp(-front(), off.front || off.head ? sink : 0, 0.4), 25, dt); propR = damp(propR, clamp(-rear(), off.rear ? sink : 0, 0.4), 25, dt); // basamak kenarına gelince birden zıplamaz
      const k = (propF - propR) / (q.axleF.z - q.axleR.z); o3.position.y += propR - k * q.axleR.z; o3.quaternion.premultiply(tilt.setFromAxisAngle(ax.set(-Math.cos(yaw), 0, Math.sin(yaw)), Math.atan(k)));
      m4.compose(o3.position, o3.quaternion, ONE); const low = Math.max(0, -Math.min(front(), rear()) - 0.05); propY = damp(propY, low, low > propY ? 60 : 14, dt); o3.position.y += propY;
    },
  };
}
