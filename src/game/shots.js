import { Vector3, Quaternion } from 'three';
import { clamp, damp, lerp } from '../core/math.js';

/**
 * Takip kamerasının üstüne binen çekim: finalin yan planı. Takip kamerası her karede kendi yerini
 * hesaplamayı sürdürür, çekim onunla karıştırılır: bittiğinde sıçrama olmaz.
 */
const ease = k => k * k * (3 - 2 * k);
export function createShots({ camera }) {
  const from = new Vector3(), eye = new Vector3(), look = new Vector3(), aim = new Vector3(), chase = new Vector3(), qc = new Quaternion(), q = new Quaternion();
  let k = 0, rate = 0, fov = 0; // k: yan planın payı
  /** Kamera kenarda durur, uçanı izler. Oraya giderken takip kamerasının baktığı noktadan sürücüye kayarak bakar: sürücü geçişte de karededir. */
  function stand(dt, P) {
    const first = !k, f = camera.fov; k = Math.min(1, k + dt * rate); aim.set(P.pos.x, Math.max(0.5, P.pos.y + 0.9), P.pos.z); if (first) look.copy(aim); else look.lerp(aim, 1 - Math.exp(-10 * dt));
    const want = clamp(2 * Math.atan(3.1 / eye.distanceTo(aim)) * 57.3, 34, 62), s = ease(k); fov = first ? want : damp(fov, want, 4, dt);
    camera.position.lerpVectors(chase, eye, s); from.set(0, 0, -1).applyQuaternion(qc).multiplyScalar(chase.distanceTo(aim)).add(chase).lerp(look, Math.min(1, s * 2)); camera.lookAt(from); q.copy(camera.quaternion);
    camera.quaternion.slerpQuaternions(qc, q, Math.min(1, s * 4)); camera.fov = lerp(f, fov, s);
  }
  return {
    get busy() { return rate > 0; },
    /** Yan plan: kamera sn saniyede (x, y, z) noktasına geçer ve orada durur. */
    side(x, y, z, sec) { eye.set(x, y, z); rate = 1 / sec; k = 0; }, /** Yan planı bırakır. */ drop() { rate = k = 0; },
    /** Takip kamerasından sonra. dt gerçek zaman: ağır çekimde kamera ağırlaşmaz. */
    update(dt, P) { if (!rate) return; chase.copy(camera.position); qc.copy(camera.quaternion); stand(dt, P); camera.updateProjectionMatrix(); },
  };
}
