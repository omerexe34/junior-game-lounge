import { rng, clamp, damp, dampAngle, wrap, TAU } from '../core/math.js';
import { poseDove, poseGull } from './life-animals.js';
import { hide } from './life-rig.js';
/**
 * Güvercin sürüsü: meydanda yem arar, bisiklet hızla gelince hep birden havalanır, başka bir meydana konar.
 * Tek sürü bütün kasabaya yeter: oyuncudan uzakta kalınca gözden ırak bir yere, tercihen gidiş yönünde ilerideki bir meydana taşınır.
 */
const HIGH = 10, FAST = 9.5, FOOT = 0.0945, BONES = 7; // uçuş yüksekliği (m), hızı (m/s), gövdenin ayak tabanından yüksekliği (boyla çarpılır)

/** Kuşların konacağı açık, düz yerler: yürüyüş yolunun 1,6-4,5 m yanı, çevresi boş. */
export function openSpots(ground, paths, n, r) {
  const out = [], col = {}, info = {}; if (!paths.length) return out;
  const lone = (x, z, y) => { for (const p of paths) for (let i = 1; i < p.length; i++) { const a = p[i - 1], dx = p[i].x - a.x, dz = p[i].z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.abs(a.y - y) < 4 && Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < 1.6) return false; } return true; };
  for (let k = 0; k < 1400 && out.length < n; k++) {
    const p = r.pick(paths), i = r.int(0, p.length - 2), t = r(), a = p[i], b = p[i + 1], ang = r() * TAU, d = r.range(1.6, 4.5), x = a.x + (b.x - a.x) * t + Math.sin(ang) * d, z = a.z + (b.z - a.z) * t + Math.cos(ang) * d, y0 = a.y + (b.y - a.y) * t, y = ground.height(x, z, y0 + 0.8, info);
    if (y < 1 || Math.abs(y - y0) > 0.6 || !/stone|cobble|concrete|tile/.test(info.mat) || out.some(q => Math.hypot(q.x - x, q.z - z) < 14)) continue; ground.collide(x, z, 2.5, y + 0.2, y + 1.4, col); if (col.hit) continue; // sürünün en dıştaki kuşu 2,2 m açıkta durur
    let flat = true; for (let e = 0; e < 8 && flat; e++) flat = Math.abs(ground.height(x + Math.sin(e * 0.785) * 1.5, z + Math.cos(e * 0.785) * 1.5, y + 0.6) - y) < 0.14; if (flat && lone(x, z, y)) out.push({ x, y, z });
  } return out;
}

/** Kuşun yemden uzaklığı: çoğu yemin başında toplanır, birkaçı açıkta dolaşır. */
const ring = i => (i < 4 ? 0.22 + i * 0.08 : 0.75 + (i - 4) * 0.42);
export function createFlock({ ground, spots, D, mesh, sound, sight }) {
  const r = rng(57), B = D.map((d, i) => ({ d, id: i, ox: Math.sin(i * 2.4) * ring(i), oz: Math.cos(i * 2.4) * ring(i), x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, yaw: r() * TAU, bank: 0, nod: 0.5, lean: 0.2, look: 0, flap: r() * 6, t: r() * 20, wait: 0, air: false, lod: 1 }));
  const flock = { birds: B, limit: B.length, up: false, spots }; let at = spots[0] || null, t = 0, ask = 0;
  const land = b => { b.x = at.x + b.ox; b.z = at.z + b.oz; b.y = ground.height(b.x, b.z, at.y + 0.5); b.air = false; b.bank = b.vx = b.vy = b.vz = 0; };
  /** Sıradaki meydan: oyuncuya 30-95 m, gidiş yönünde olan yeğlenir. hidden: göz önünde olmayan. */
  function pick(P, hidden) {
    let best = null, top = -1; const vx = P.vel?.x || 0, vz = P.vel?.z || 0, sp = Math.sqrt(vx * vx + vz * vz) || 1;
    for (let k = 0; k < 7; k++) { const q = spots[r.int(0, spots.length - 1)], dx = q.x - P.pos.x, dz = q.z - P.pos.z, d = Math.sqrt(dx * dx + dz * dz); if (q === at || d < 30 || d > 95 || (hidden && sight.sees(q.x, q.y + 0.5, q.z, 2.5))) continue; const g = 1 + (dx * vx + dz * vz) / (d * sp) + r() * 0.6; if (g > top) { top = g; best = q; } }
    return best;
  }
  /** Bisiklet geldi: kuşlar ona en yakından başlayarak ileri, yana ve yukarı saçılır; önünde yükseldikleri için uzun süre görünürler. */
  function burst(P, sp) {
    const to = pick(P, false); if (!to) return; at = to; t = 0; flock.up = true; const vx = (P.vel?.x || 0) / (sp || 1), vz = (P.vel?.z || 0) / (sp || 1); let cx = 0, cz = 0, cy = 0;
    for (const b of B) {
      const dx = b.x - P.pos.x, dz = b.z - P.pos.z, d = Math.sqrt(dx * dx + dz * dz) || 1, side = (dx * vz - dz * vx >= 0 ? 1 : -1) * (r.chance(0.75) ? 1 : -1) * r.range(1.4, 3.8), k = Math.min(sp * 0.75, 8) + r.range(1.5, 3.2);
      b.wait = clamp((d - 3) * 0.035, 0, 0.2) + r() * 0.07; b.air = true; b.t = 0; b.vx = vx * k + vz * side; b.vz = vz * k - vx * side; b.vy = r.range(3.2, 5); cx += b.x; cy += b.y; cz += b.z;
    }
    sound('suru', cx / B.length, cy / B.length + 1, cz / B.length, 1);
  }
  /** Uçuş: önce fırladığı yönde tırmanır, sonra yeni yerine yüksekten gelip süzülerek iner. */
  function fly(b, dt) {
    b.t += dt; const x = at.x + b.ox, z = at.z + b.oz, dx = x - b.x, dz = z - b.z, d = Math.sqrt(dx * dx + dz * dz) || 1e-3, go = clamp((b.t - 0.7) / 1.2, 0, 1), slow = clamp(d / 6, 0.25, 1), high = at.y + Math.min(HIGH, d * 0.8), bow = Math.sin(b.t * 0.9 + b.id) * 3 * clamp(d / 30, 0, 1), v = FAST * slow;
    if (go > 0) { const k = 1 - Math.exp(-2.4 * go * dt); b.vx += ((dx / d) * v + (dz / d) * bow - b.vx) * k; b.vz += ((dz / d) * v - (dx / d) * bow - b.vz) * k; b.vy += (clamp((high - b.y) * 1.4, -3.4, 4.2) - b.vy) * (1 - Math.exp(-3 * dt)); }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (d < 0.5 && b.y < at.y + 0.6 || b.y < at.y && go === 1) return land(b);
    const yaw = Math.atan2(b.vx, b.vz), old = b.yaw; b.yaw = dampAngle(b.yaw, yaw, b.t < 0.4 ? 14 : 6, dt); b.bank = damp(b.bank, clamp(-wrap(b.yaw - old) / Math.max(dt, 1e-3) * 0.35, -0.8, 0.8), 5, dt); b.flap += dt * (b.vy > 0.8 || b.t < 1.6 ? 36 : d < 7 ? 28 : 19);
    poseGull(mesh.boneData, b.d, b, 0, clamp(-b.vy * 0.09, -0.5, 0.35), 0);
  }
  /** Yerde: yemi gagalar, arada başını sallayarak birkaç adım atar, durup çevresine bakar. */
  function feed(b, dt) {
    b.t += dt; const s = Math.sin(b.t * 0.55 + b.id * 1.7), walk = s > 0.55, eat = !walk && Math.sin(b.t * 0.9 + b.id * 2.3) > -0.35, dip = eat ? Math.max(0, Math.sin(b.t * 7.5 + b.id)) : 0, step = b.t * 13 + b.id;
    if (walk) { const near = b.id < 4 ? 0.3 : 2.2, far = (b.x - at.x) ** 2 + (b.z - at.z) ** 2 > near; if (far) b.yaw = dampAngle(b.yaw, Math.atan2(at.x - b.x, at.z - b.z), 5, dt); b.x += Math.sin(b.yaw) * 0.26 * dt; b.z += Math.cos(b.yaw) * 0.26 * dt; }
    b.nod = damp(b.nod, walk ? 0.22 * Math.sin(step) : eat ? 0.75 + 0.75 * dip : 0, walk ? 30 : 18, dt); b.lean = damp(b.lean, walk ? 0.03 : eat ? 0.34 + 0.2 * dip : -0.12, 9, dt); b.look = damp(b.look, walk || eat ? 0 : Math.sin(b.t * 1.7 + b.id) > 0 ? 0.8 : -0.8, 12, dt);
    poseDove(mesh.boneData, b.d, b, FOOT * b.d.scale + (walk ? Math.abs(Math.sin(step / 2)) * 0.004 : 0), b.lean, b.nod, b.look);
  }
  const show = (b, k) => { if (b.lod !== k) { b.lod = k; mesh.show(b.d.id, k); if (!k) { hide(mesh.boneData, b.d.base * 16, BONES); mesh.touch(); } } };
  if (at) B.forEach(land);
  /** Yakına inen bisiklet de ürkütür. */
  flock.startle = P => { if (at && !flock.up && Math.hypot(at.x - P.pos.x, at.z - P.pos.z) < 10 && Math.abs(at.y - P.pos.y) < 4) burst(P, Math.hypot(P.vel?.x || 0, P.vel?.z || 0)); };
  flock.update = (dt, P, cam) => {
    if (!at) return; const vx = P.vel?.x || 0, vz = P.vel?.z || 0, sp = Math.sqrt(vx * vx + vz * vz), dx = at.x - P.pos.x, dz = at.z - P.pos.z, d = Math.sqrt(dx * dx + dz * dz); t += dt; ask -= dt;
    if (!flock.up) {
      if (d < 3 + sp * 0.5 && Math.abs(at.y - P.pos.y) < 4 && (sp > 3 ? (dx * vx + dz * vz) / (d * sp || 1) > 0.1 || d < 2.5 : d < 1.8)) burst(P, sp);
      else if (ask < 0 && (d > 95 || d > 40 && dx * vx + dz * vz < 0)) { ask = 0.7; if (d > 60 || !sight.sees(at.x, at.y + 0.5, at.z, 2.5)) { const q = pick(P, true); if (q) { at = q; B.forEach(land); } } }
    }
    let flying = false;
    for (const b of B) {
      const cx = b.x - cam.x, cz = b.z - cam.z, dc = Math.sqrt(cx * cx + cz * cz), seen = b.id < flock.limit && dc < 70 && sight.sees(b.x, b.y, b.z, 0.6); if (!seen && b.air && t > 2.5 && !sight.sees(at.x, at.y + 0.5, at.z, 2.5)) land(b); flying ||= b.air;
      show(b, seen ? (dc < 14 ? 1 : 2) : 0); if (b.air && (b.wait -= dt) > 0) { if (b.lod) { feed(b, 0); mesh.touch(); } continue; }
      if (b.air) fly(b, dt); else if (b.lod) feed(b, dt); if (b.lod) mesh.touch();
    } flock.up = flying;
  };
  return flock;
}
