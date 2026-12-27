// Sürüş hissi testlerinin ortak kurulumu: kasaba + dağ, gerçek çarpışma, tarayıcısız. Sıra world/index.js ile aynıdır.
import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { Batch } from '../src/world/batch.js';
import { BOUNDS, baseHeight } from '../src/world/layout.js'; import * as town from '../src/world/town.js'; import * as mountain from '../src/world/mountain.js'; import * as macka from '../src/world/macka.js'; import { bushesNear, createKit } from '../src/world/kit.js';
import { createPhysics } from '../src/game/physics.js'; import { deriveStats, DEFAULT_LOADOUT, PRO_LOADOUT, byId } from '../src/data/catalog.js'; import { rng, wrap, clamp } from '../src/core/math.js';
import * as THREE from 'three';
export { DEFAULT_LOADOUT, PRO_LOADOUT, wrap, clamp, rng };
const CELL = 2, inB = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
export function makeWorld() {
  const ground = new Ground(), plans = [mountain.plan(), town.plan(), macka.plan()], nx = (BOUNDS.x1 - BOUNDS.x0) / CELL + 1, nz = (BOUNDS.z1 - BOUNDS.z0) / CELL + 1, data = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = BOUNDS.x0 + i * CELL, z = BOUNDS.z0 + j * CELL; let y = baseHeight(x, z); for (const p of plans) for (const m of p.mods) if (inB(m.bounds, x, z)) y = m.fn(x, z, y); data[j * nx + i] = y; }
  ground.setHeightmap({ x0: BOUNDS.x0, z0: BOUNDS.z0, cell: CELL, nx, nz, data }, (x, z) => { for (const p of plans) for (const s of p.surfaces) if (inB(s.bounds, x, z)) { const m = s.fn(x, z); if (m) return m; } return 'grass'; });
  const batch = new Batch(), scene = new THREE.Scene(), quality = { level: 'high', foliage: 1, shadows: false }, kit = createKit({ scene, batch, ground, quality, mats: {} }), ctx = { scene, batch, ground, quality, mats: {}, kit, plans };
  const a = town.build(ctx), m = macka.build(ctx), b = mountain.build(ctx), world = { spawn: a.spawn, places: { ...b.places, ...m.places, ...a.places } };
  for (const k of ['transfers', 'races', 'scoreZones', 'miles', 'deliveries', 'simit', 'zones', 'walkPaths', 'carPaths', 'shuttleStops', 'yards', 'bezler', 'seyirci']) world[k] = [...(a[k] || []), ...(b[k] || []), ...(m[k] || [])];
  world.oturaklar = kit.seats; world.calilar = bushesNear(kit.seats, kit.bushes); return { ground, world };
}
export const IN = o => ({ steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, ...o });
/** Oyuncu + olay kaydı. run(sn, girdi|fn(P,t)) 60 Hz adımlar; durdurma için fn false döndürür. */
export function rider(ground, lo = DEFAULT_LOADOUT) {
  const bus = createBus(), st = deriveStats(lo), ev = []; for (const k of ['takeoff', 'land', 'crash', 'bump', 'respawn', 'splash', 'jump']) bus.on(k, d => ev.push({ k, ...d }));
  const ph = createPhysics({ ground, bus, stats: () => st, geo: () => byId[lo.bike].geo }), p = ph.player;
  const step = inp => { ph.step(1 / 60, IN(inp)); if (p.landInfo) { ev.push({ k: 'land', ...p.landInfo }); p.landInfo = null; } p.done = null; };
  return { ph, p, ev, bus, step, run(sec, f) { let t = 0; for (; t < sec; t += 1 / 60) { const i = typeof f === 'function' ? f(p, t) : f; if (i === false) break; step(i); } return t; }, crash: () => ev.find(e => e.k === 'crash') };
}
