import { Vector3 } from 'three';
import { clamp, damp, dampAngle, lerp, sat, wrap } from '../core/math.js';
/** Arkası kapalıyken denenecek [yana kayma, yükselme] çiftleri; ucuzdan pahalıya. */
const DODGE = []; for (const y of [0, 0.45, -0.45, 0.85, -0.85]) for (const l of [0, 0.2, 0.4, 0.6, 0.8, 1, 1.15]) if ((y || l) && !(y && l > 0.6)) DODGE.push([y, l]); DODGE.sort((a, b) => Math.abs(a[0]) * 0.6 + a[1] - Math.abs(b[0]) * 0.6 - b[1]);
export const CAM_MODES = ['takip', 'yakın', 'geniş', 'kask'];
/**
 * Takip kamerası: gidiş yönünü izler, duvara girmez, inişte sarsılır.
 * Uzayan uçuşta ve hareket yapılınca sürücünün yanına süzülür (yan = C.yaw'a KATILMAZ, yön duygusu şaşmaz), inişten önce toparlanır.
 * Arkası kapalıysa sırta yapışmak yerine yükselip tepeden bakar.
 */
export function createCamera({ camera, ground, input, reduced = false }) {
  const pos = new Vector3(), tgt = new Vector3(), want = new Vector3(), dir = new Vector3(), foc = new Vector3(); let yaw = 0, oy = 0, op = 0, idle = 9, dist = 4.4, shake = 0, fov = 62, mode = 0, t = 0, roll = 0, clear = 5, side = 0, sideDir = 0, lift = 0, swing = 0, near = false;
  /** Odaktan geriye, verilen yön ve eğimde engele kadar mesafe. dir'i de doldurur. */
  function probe(a, p, y, max) { dir.set(-Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)); return ground.ray(foc.x, y, foc.z, dir.x, dir.y, dir.z, max + 0.35, 0.16) - 0.3; }
  /** Havadaki yan kayma: uzun uçuş 25°, hareket/takla 36°; açık olan yanı seçer ve uçuş boyunca değiştirmez. */
  function aim(dt, P, a, pit, walk, left, snap) {
    let k = 0; if (P.airborne && P.mode === 'ride' && !walk) {
      const show = P.trick || Math.abs(P.flip) > 0.5 || Math.abs(P.spin) > 0.9, len = P.airTime + left; if (show ? P.airTime > 0.12 && left > 0.22 : P.airTime > 0.3 && len > 0.85 && left > 0.3) k = show ? 0.62 : 0.44;
      if (k && !sideDir) { const y = foc.y + 0.15, L = probe(a + 0.5, pit, y, 5), R = probe(a - 0.5, pit, y, 5); sideDir = Math.max(L, R) < 2.6 ? 0 : Math.abs(L - R) < 0.6 ? (P.steer > 0.1 ? -1 : 1) : L > R ? 1 : -1; }
    } else if (Math.abs(side) < 0.03) sideDir = 0;
    side = snap ? 0 : damp(side, k * sideDir, k ? 4.2 : 5.5, dt);
  }
  const C = {
    get yaw() { return yaw + oy; }, get mode() { return mode; }, set mode(m) { mode = ((m % CAM_MODES.length) + CAM_MODES.length) % CAM_MODES.length; },
    /** Kamera sürücünün içine girecek kadar yakın mı (main sürücüyü gizler). */
    get near() { return near; }, get side() { return side; }, get lift() { return lift; },
    kick(v) { if (!reduced) shake = Math.min(1, shake + v); },
    snap(P) { yaw = P.yaw; oy = op = 0; foc.copy(P.pos); foc.y += 1.1; roll = 0; clear = 12; side = lift = swing = sideDir = 0; dist = 4.4; C.update(1, P, null, true); },
    update(dt, P, head, snap = false) {
      t += dt; const walk = P.mode === 'walk', hs = Math.hypot(P.vel.x, P.vel.z);
      if (input.lookX || input.lookY) { oy -= input.lookX * 0.0042; op = clamp(op + input.lookY * 0.0032, -0.5, 1.05); idle = 0; input.lookX = input.lookY = 0; } else idle += dt;
      oy = wrap(oy); if (!walk && idle > 1.3 && hs > 2.5) { oy = dampAngle(oy, 0, 2.2, dt); op = damp(op, 0, 1.8, dt); }
      // havada takla/spin'i değil hareket yönünü izle
      let head0 = P.airborne || P.mode === 'crash' ? (hs > 1.5 ? Math.atan2(P.vel.x, P.vel.z) : yaw) : P.speed < -0.2 ? P.yaw : hs > 3 ? P.yaw + wrap(Math.atan2(P.vel.x, P.vel.z) - P.yaw) * 0.5 : P.yaw;
      if (walk) { if (idle > 1.5 && hs > 1) yaw = dampAngle(yaw, P.yaw - oy, 0.9, dt); } else yaw = snap ? head0 : dampAngle(yaw, head0, P.airborne ? 2.2 : lerp(3.2, 6.5, sat(hs / 8)), dt);
      const M = walk ? [3.6, 1.55, 0.16] : [[4.1, 1.25, 0.2], [2.9, 1.15, 0.15], [6.6, 1.6, 0.27], [0, 0, 0]][mode], a = yaw + oy;
      const fall = clamp(-P.vel.y * 0.025, -0.12, 0.28), pit = clamp(M[2] + op + (P.grounded && !walk ? clamp(-P.pitch, -0.35, 0.5) * 0.62 : fall), -0.4, 1.35);
      const focY = P.pos.y + (walk ? 1.35 : P.mode === 'crash' ? 0.5 : 1.02); foc.x = snap ? P.pos.x : damp(foc.x, P.pos.x, 30, dt); foc.z = snap ? P.pos.z : damp(foc.z, P.pos.z, 30, dt); foc.y = snap ? focY : damp(foc.y, focY, P.airborne ? 13 : 16, dt);
      if (mode === 3 && !walk && P.mode === 'ride' && head) { // kask kamerası
        pos.copy(head); pos.x += Math.sin(P.yaw) * 0.14; pos.z += Math.cos(P.yaw) * 0.14; camera.position.copy(pos); const p2 = clamp(P.pitch, -7, 7) * (P.airborne ? 0.9 : 0.6) - 0.16 - op; near = false; tgt.set(pos.x + Math.sin(P.yaw + oy) * Math.cos(p2), pos.y + Math.sin(p2), pos.z + Math.cos(P.yaw + oy) * Math.cos(p2)); camera.up.set(0, Math.cos(p2) >= 0 ? 1 : -1, 0); camera.lookAt(tgt); camera.up.set(0, 1, 0); fov = damp(fov, 84, 6, dt);
      } else {
        const z = input.zoom ?? 1, left = P.landing ? P.landing.t : 1.2; aim(dt, P, a, pit, walk, left, snap); const sk = Math.abs(side) / 0.62;
        const full = (M[0] + sat(hs / 18) * 1.1 + (P.airborne ? Math.min(1.1, P.airTime * 0.8) : 0) + sk * 0.7 + (P.mode === 'crash' ? 1 : 0)) * z; dist = snap ? full : damp(dist, full, 4, dt);
        const y0 = foc.y + 0.15; let want0 = 0, wantY = 0; // arkası kapalıysa yeterli mesafeyi veren en küçük kayma + yükselme
        if (P.mode !== 'crash' || clear < 1.6) { const need = Math.min(dist, 2.6) * 0.86; let best = probe(a + side, pit, y0, dist); if (best < need) for (const [dy, dl] of DODGE) { if (dy && (walk || hs > 5)) continue; const y = swing < -0.05 ? -dy : dy, e = Math.min(1.3, pit + dl); let d = probe(a + side + y, e, y0, dist); if (y) d = Math.min(d, probe(a + side + y * 0.72, e, y0, dist)); if (d > best + 0.12) { best = d; want0 = dl; wantY = y; } if (d >= need) break; } }
        lift = snap ? want0 : damp(lift, want0, want0 > lift ? 7 : 2.2, dt); swing = snap ? wantY : damp(swing, wantY, wantY ? 6 : 2.4, dt); const a2 = a + side + swing, pit2 = Math.min(1.38, pit + lift - sk * 0.13);
        const hit = probe(a2, pit2, y0, dist); clear = snap || hit < clear ? Math.max(0.7, hit) : damp(clear, hit, 3.5, dt); const d = clamp(Math.min(clear, dist), 0.7, 12); near = d < 1.05;
        want.copy(foc).addScaledVector(dir, d); want.y += 0.15; const g = ground.height(want.x, want.z, want.y + 0.3) + 0.26; if (want.y < g && g - want.y < 0.5) want.y = g; pos.copy(want);
        const up = Math.min(1, lift), ahead = (1.2 + up * (1 - up) * 1.6 - up * 0.3) * (1 - sk * 0.75); tgt.set(foc.x + Math.sin(a + swing * 0.4) * ahead, foc.y + (walk ? 0.05 : 0.22) - up * up * 0.3, foc.z + Math.cos(a + swing * 0.4) * ahead); if (P.landing && P.airborne && P.airTime > 0.3) { const k = sat(0.9 - left) * 0.12; tgt.y += (P.landing.y - tgt.y) * k; }
        shake = damp(shake, 0, 6, dt); const s = shake * shake * 0.16; camera.position.set(pos.x + Math.sin(t * 61) * s, pos.y + Math.sin(t * 73 + 1) * s, pos.z + Math.sin(t * 67 + 2) * s); camera.lookAt(tgt);
        roll = damp(roll, reduced ? 0 : -P.lean * 0.09 * sat(hs / 9), 5, dt); camera.rotateZ(roll); fov = damp(fov, (camera.aspect < 0.8 ? 74 : 60) + (reduced ? 0 : sat((hs - 5) / 15) * 16), 4, dt);
      }
      if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
  };
  return C;
}
