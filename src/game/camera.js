import { Vector3 } from 'three';
import { clamp, damp, dampAngle, lerp, sat, wrap } from '../core/math.js';
export const CAM_MODES = ['takip', 'yakın', 'geniş', 'kask'];
/** Takip kamerası: gidiş yönünü izler, duvara girmez, havada açılır, inişte sarsılır. */
export function createCamera({ camera, ground, input, reduced = false }) {
  const pos = new Vector3(), tgt = new Vector3(), want = new Vector3(), dir = new Vector3(), foc = new Vector3(); let yaw = 0, oy = 0, op = 0, idle = 9, dist = 4.4, shake = 0, fov = 62, mode = 0, t = 0, roll = 0, clear = 5;
  const C = {
    get yaw() { return yaw + oy; }, get mode() { return mode; }, set mode(m) { mode = ((m % CAM_MODES.length) + CAM_MODES.length) % CAM_MODES.length; },
    kick(v) { if (!reduced) shake = Math.min(1, shake + v); },
    snap(P) { yaw = P.yaw; oy = op = 0; foc.copy(P.pos); foc.y += 1.1; roll = 0; clear = 5; C.update(1, P, null, true); },
    update(dt, P, head, snap = false) {
      t += dt; const walk = P.mode === 'walk', hs = Math.hypot(P.vel.x, P.vel.z);
      if (input.lookX || input.lookY) { oy -= input.lookX * 0.0042; op = clamp(op + input.lookY * 0.0032, -0.5, 1.05); idle = 0; input.lookX = input.lookY = 0; } else idle += dt;
      oy = wrap(oy); if (!walk && idle > 1.3 && hs > 2.5) { oy = dampAngle(oy, 0, 2.2, dt); op = damp(op, 0, 1.8, dt); }
      // havada takla/spin'i değil hareket yönünü izle
      let head0 = P.airborne || P.mode === 'crash' ? (hs > 1.5 ? Math.atan2(P.vel.x, P.vel.z) : yaw) : P.speed < -0.2 ? P.yaw : hs > 3 ? P.yaw + wrap(Math.atan2(P.vel.x, P.vel.z) - P.yaw) * 0.5 : P.yaw;
      if (walk) { if (idle > 1.5 && hs > 1) yaw = dampAngle(yaw, P.yaw - oy, 0.9, dt); } else yaw = snap ? head0 : dampAngle(yaw, head0, P.airborne ? 2.2 : lerp(3.2, 6.5, sat(hs / 8)), dt);
      const M = walk ? [3.6, 1.55, 0.16] : [[4.1, 1.25, 0.2], [2.9, 1.15, 0.15], [6.6, 1.6, 0.27], [0, 0, 0]][mode], a = yaw + oy;
      const fall = clamp(-P.vel.y * 0.025, -0.12, 0.28), pit = clamp(M[2] + op + (P.grounded && !walk ? clamp(-P.pitch, -0.35, 0.5) * 0.62 : fall), -0.4, 1.35);
      const focY = P.pos.y + (walk ? 1.35 : 1.02); foc.x = snap ? P.pos.x : damp(foc.x, P.pos.x, 30, dt); foc.z = snap ? P.pos.z : damp(foc.z, P.pos.z, 30, dt); foc.y = snap ? focY : damp(foc.y, focY, P.airborne ? 13 : 16, dt);
      if (mode === 3 && !walk && P.mode === 'ride' && head) { // kask kamerası
        pos.copy(head); pos.x += Math.sin(P.yaw) * 0.14; pos.z += Math.cos(P.yaw) * 0.14; camera.position.copy(pos); const p2 = clamp(P.pitch, -7, 7) * (P.airborne ? 0.9 : 0.6) - 0.16 - op; tgt.set(pos.x + Math.sin(P.yaw + oy) * Math.cos(p2), pos.y + Math.sin(p2), pos.z + Math.cos(P.yaw + oy) * Math.cos(p2)); camera.up.set(0, Math.cos(p2) >= 0 ? 1 : -1, 0); camera.lookAt(tgt); camera.up.set(0, 1, 0); fov = damp(fov, 84, 6, dt);
      } else {
        const z = input.zoom ?? 1; dist = damp(dist, (M[0] + sat(hs / 18) * 1.1 + (P.airborne ? Math.min(1.3, P.airTime * 0.9) : 0) + (P.mode === 'crash' ? 1 : 0)) * z, 4, dt);
        dir.set(-Math.sin(a) * Math.cos(pit), Math.sin(pit), -Math.cos(a) * Math.cos(pit)); const hit = ground.ray(foc.x, foc.y + 0.15, foc.z, dir.x, dir.y, dir.z, dist + 0.35, 0.16) - 0.3; clear = hit < clear ? Math.max(0.7, hit) : damp(clear, hit, 3.5, dt);
        want.copy(foc).addScaledVector(dir, clamp(Math.min(clear, dist), 0.7, 12)); want.y += 0.15; const g = ground.terrainY(want.x, want.z) + 0.3; if (want.y < g) want.y = g; pos.copy(want);
        tgt.set(foc.x + Math.sin(a) * 1.2, foc.y + (walk ? 0.05 : 0.22), foc.z + Math.cos(a) * 1.2); if (P.landing && P.airborne && P.airTime > 0.3) { const k = sat(0.9 - P.landing.t) * 0.12; tgt.y += (P.landing.y - tgt.y) * k; }
        shake = damp(shake, 0, 6, dt); const s = shake * shake * 0.16; camera.position.set(pos.x + Math.sin(t * 61) * s, pos.y + Math.sin(t * 73 + 1) * s, pos.z + Math.sin(t * 67 + 2) * s); camera.lookAt(tgt);
        roll = damp(roll, reduced ? 0 : -P.lean * 0.09 * sat(hs / 9), 5, dt); camera.rotateZ(roll); fov = damp(fov, (camera.aspect < 0.8 ? 74 : 60) + (reduced ? 0 : sat((hs - 5) / 15) * 16), 4, dt);
      }
      if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
  };
  return C;
}
