// Testlerin ortak kurulumu: gerçek Ground + gerçek mountain.build ve gerçek kit (çizim aşaması çağrılmaz). Tarayıcısız çalışır.
import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { Batch } from '../src/world/batch.js';
import { BOUNDS, baseHeight } from '../src/world/layout.js'; import * as town from '../src/world/town.js'; import * as mountain from '../src/world/mountain.js'; import { mountainField } from '../src/world/mountain-field.js'; import { createKit } from '../src/world/kit.js'; import { createPhysics } from '../src/game/physics.js'; import { wrap, clamp } from '../src/core/math.js';
const CELL = 2, inB = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
export function makeWorld(mats = {}) {
  const ground = new Ground(), plan = mountain.plan(), plans = [plan, town.plan()], nx = (BOUNDS.x1 - BOUNDS.x0) / CELL + 1, nz = (BOUNDS.z1 - BOUNDS.z0) / CELL + 1, data = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = BOUNDS.x0 + i * CELL, z = BOUNDS.z0 + j * CELL; let y = baseHeight(x, z); for (const p of plans) for (const m of p.mods) if (inB(m.bounds, x, z)) y = m.fn(x, z, y); data[j * nx + i] = y; }
  ground.setHeightmap({ x0: BOUNDS.x0, z0: BOUNDS.z0, cell: CELL, nx, nz, data }, (x, z) => { for (const s of plan.surfaces) if (inB(s.bounds, x, z)) { const m = s.fn(x, z); if (m) return m; } return 'grass'; });
  const batch = new Batch(), scene = { add() {} }, quality = { level: 'high', foliage: 1, shadows: false }, kit = createKit({ scene, batch, ground, quality, mats });
  const world = mountain.build({ scene, batch, ground, quality, mats, kit, plans }); return { ground, plan, batch, world, field: mountainField() };
}
export const STATS = { speed: 62, accel: 60, jump: 58, air: 55, susp: 55, agility: 64, brake: 65, grip: 55, guard: 30 }, GEO = { wheelR: 0.35, wheelbase: 1.2, travelF: 0.16, travelR: 0.15 };
/** Hattı gerçek fizikle süren basit sürücü: ileriye bakar, viraj ve atlayış hızına göre frenler. */
export function rideTrail(ground, T, { s0 = 1, v0 = 3, s1 = T.length - 3, stats = STATS, maxT = 260, factor = 1, log = null } = {}) {
  const bus = createBus(), ev = []; let seen = null; for (const k of ['crash', 'takeoff', 'respawn']) bus.on(k, d => ev.push({ k, s, ...d })); let s = s0; const ph = createPhysics({ ground, bus, stats: () => stats, geo: () => GEO }), P = ph.player, a = T.point(s0), near = {}, o = {}; ph.place(a.x, a.y + 0.1, a.z, a.yaw, v0);
  const inp = { pedal: false, brake: 0, steer: 0, pitch: 0, jump: false, press: false, manual: false, trick: null }; let t = 0; const v = [];
  for (; t < maxT && s < s1; t += 1 / 60) {
    const q = T.index.nearest(P.pos.x, P.pos.z, near); if (!q) { ev.push({ k: 'lost', s }); break; } if (Math.abs(q.s - s) < 30 || !T.path.closed) s = q.s;
    const sp = Math.max(2, Math.hypot(P.vel.x, P.vel.z)), look = clamp(sp * 0.42, 2.5, 6.5); T.path.at(s + look, o); const k = T.curv(s + look * 0.6);
    // berm: hızlıyken dışa doğru kay
    const out = -Math.sign(k) * clamp(Math.abs(k) * 11, 0, 1) * T.half(s) * 0.35, tx = o.x + o.tz * out, tz = o.z - o.tx * out;
    const err = wrap(Math.atan2(tx - P.pos.x, tz - P.pos.z) - P.yaw); inp.steer = P.grounded ? clamp(err * 3.2, -1, 1) : 0;
    const hold = Math.min(12.6, (P.hold || 9) * 0.96), slow = Math.min(5, (P.stop || 5) * 0.9); // köşeye bisikletin tutabildiği hızla, durabildiği yerden frenleyerek girer
    let vt = 16; for (let d = 0; d < 16; d += 1.5) { const c = Math.abs(T.curv(s + d)); if (c > 0.02) vt = Math.min(vt, Math.sqrt(hold / c + 2 * slow * d)); }
    for (const j of T.jumps) if (s < j.sL && j.sL - s < 45) vt = Math.min(vt, Math.sqrt((j.v * factor) ** 2 + 2 * 12 * Math.max(-1, j.lipY - T.y(s)) * 0.9 + 2 * 0.7 * (j.sL - s)));
    inp.brake = P.grounded && P.speed > vt ? clamp((P.speed - vt) * 0.8, 0, 1) : 0; inp.pedal = P.speed < vt - 0.4; v.push([s, P.speed]);
    ph.step(1 / 60, inp); if (P.landInfo && P.landInfo !== seen) { seen = P.landInfo; ev.push({ ...seen, k: 'land', s: T.index.nearest(P.pos.x, P.pos.z, near)?.s ?? s }); } log?.(s, P, vt); if (P.mode === 'crash') break;
  }
  return { s, t, ev, v, P, done: s >= s1 };
}
