import { Vector3, Quaternion } from 'three';
import { clamp, damp, lerp, wrap } from '../core/math.js';

/**
 * Takip kamerasının üstüne binen çekimler: başlıktan sürüşe süzülüş ve finalin yan planı. Takip kamerası her karede kendi yerini
 * hesaplamayı sürdürür, çekim onunla karıştırılır: bittiğinde sıçrama olmaz.
 */
const HEAD = 1.02, ease = k => k * k * (3 - 2 * k), polar = (v, c) => [Math.atan2(v.x - c.x, v.z - c.z), Math.hypot(v.x - c.x, v.z - c.z), v.y - c.y];
export function createShots({ camera }) {
  const at = new Vector3(), from = new Vector3(), eye = new Vector3(), look = new Vector3(), aim = new Vector3(), chase = new Vector3(), qc = new Quaternion(), q = new Quaternion();
  let t = 0, dur = 0, a0 = 0, r0 = 0, h0 = 0, fov0 = 0, ox = 0, oy = 0, k = 0, rate = 0, fov = 0; // k: yan planın payı
  /** Kamera sürücünün çevresinde dönerek arkasına geçer; sürücü hep karededir. Yola çıkışta kamera durur, sürücü uzaklaşır; sonra peşine takılır. */
  function orbit(dt, P) {
    const s = ease(clamp((t += dt) / dur, 0, 1)), c = at.lerpVectors(from, P.pos, s), [a1, r1, h1] = polar(chase, P.pos), a = a0 + wrap(a1 - a0) * s, r = lerp(r0, r1, s); camera.position.set(c.x + Math.sin(a) * r, c.y + lerp(h0, h1, s), c.z + Math.cos(a) * r);
    look.set(P.pos.x, P.pos.y + HEAD, P.pos.z); camera.lookAt(look); q.copy(camera.quaternion); camera.quaternion.slerpQuaternions(q, qc, s); camera.fov = lerp(fov0, camera.fov, s);
    if (ox || oy) { if (t < dur) camera.setViewOffset(innerWidth, innerHeight, ox * (1 - s), oy * (1 - s), innerWidth, innerHeight); else camera.clearViewOffset(); } if (t >= dur) dur = 0;
  }
  /** Kamera kenarda durur, uçanı izler. Oraya giderken takip kamerasının baktığı noktadan sürücüye kayarak bakar: sürücü geçişte de karededir. */
  function stand(dt, P) {
    const first = !k, f = camera.fov; k = Math.min(1, k + dt * rate); aim.set(P.pos.x, Math.max(0.5, P.pos.y + 0.9), P.pos.z); if (first) look.copy(aim); else look.lerp(aim, 1 - Math.exp(-10 * dt));
    const want = clamp(2 * Math.atan(3.1 / eye.distanceTo(aim)) * 57.3, 34, 62), s = ease(k); fov = first ? want : damp(fov, want, 4, dt);
    camera.position.lerpVectors(chase, eye, s); from.set(0, 0, -1).applyQuaternion(qc).multiplyScalar(chase.distanceTo(aim)).add(chase).lerp(look, Math.min(1, s * 2)); camera.lookAt(from); q.copy(camera.quaternion);
    camera.quaternion.slerpQuaternions(qc, q, Math.min(1, s * 4)); camera.fov = lerp(f, fov, s);
  }
  return {
    get busy() { return dur > 0 || rate > 0; },
    /** Kamera şu an durduğu yerden (ve kadrajdan) takip yerine sn saniyede geçer. */
    glide(sec, P) { const v = camera.view; from.copy(P.pos); [a0, r0, h0] = polar(camera.position, P.pos); fov0 = camera.fov; ox = v?.enabled ? v.offsetX : 0; oy = v?.enabled ? v.offsetY : 0; t = rate = k = 0; dur = sec; },
    /** Yan plan: kamera sn saniyede (x, y, z) noktasına geçer ve orada durur. */
    side(x, y, z, sec) { eye.set(x, y, z); rate = 1 / sec; k = dur = 0; }, /** Yan planı bırakır. */ drop() { rate = k = 0; },
    /** Takip kamerasından sonra. dt gerçek zaman: ağır çekimde kamera ağırlaşmaz. */
    update(dt, P) { if (!dur && !rate) return; chase.copy(camera.position); qc.copy(camera.quaternion); if (dur > 0) orbit(dt, P); else stand(dt, P); camera.updateProjectionMatrix(); },
  };
}
