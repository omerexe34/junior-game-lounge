/** Gerçek fizik + hareketler + görevler bir arada: bisiklet kendi sürer. */
import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { clamp, wrap } from '../src/core/math.js';
import { createPhysics } from '../src/game/physics.js'; import { createTricks } from '../src/game/tricks.js'; import { START_MONEY, createStore } from '../src/game/store.js'; import { createMissions } from '../src/game/missions.js'; import { SIMIT_PAY, transferBase } from '../src/game/missions-econ.js';
import { deriveStats, byId } from '../src/data/catalog.js';

function rig() {
  const ground = new Ground(), N = 201; ground.setHeightmap({ x0: -200, z0: -200, cell: 2, nx: N, nz: N, data: new Float32Array(N * N) }, () => 'asphalt');
  // 3 m'lik teras, 3.5 m boşluk, 1.5 m'lik ikinci teras
  ground.addBox({ x: 0, z: -20, w: 8, d: 40, y0: -1, y1: 3 }); ground.addBox({ x: 0, z: 13.5, w: 8, d: 20, y0: -1, y1: 1.5 });
  const world = { spawn: { x: 0, y: 3, z: -30, yaw: 0 }, places: { shop: { x: 60, y: 0, z: 0 }, cafe: { x: 80, y: 0, z: 0, yaw: 0 } }, transfers: [{ id: 'gap', name: 'Boşluk', difficulty: 2, from: { x: 0, y: 3, z: -0.5, yaw: 0, w: 6, d: 2 }, to: { x: 0, y: 1.5, z: 8, yaw: 0, w: 6, d: 9 } }],
    races: [{ id: 'tur', name: 'Tur', points: Array.from({ length: 6 }, (_, i) => ({ x: 100 + Math.sin(i * 0.5) * 8, y: 0, z: -100 + i * 20, yaw: Math.atan2(Math.cos(i * 0.5) * 4, 20), w: 5 })), times: { gold: 15, silver: 18, bronze: 25 } }], simit: [{ x: 0, y: 3, z: -15 }], deliveries: [{ id: 'a', x: 80, y: 0, z: 60 }, { id: 'b', x: 80, y: 0, z: -60 }] };
  const bus = createBus(), log = [], store = createStore(bus, { storage: null }); for (const t of ['transfer', 'mission', 'land', 'crash', 'simit', 'combo', 'checkpoint']) bus.on(t, d => log.push([t, d]));
  const ph = createPhysics({ ground, bus, stats: () => deriveStats(store.data.loadout), geo: () => byId[store.data.loadout.bike].geo }), tr = createTricks({ bus, player: ph.player }), mi = createMissions({ scene: new THREE.Scene(), world, ground, store, bus });
  const P = ph.player, inp = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false };
  const run = (sec, f) => { for (let t = 0; t < sec; t += 1 / 60) { Object.assign(inp, { steer: 0, pedal: false, brake: 0, jump: false, trick: null }); f?.(inp, P, t); ph.step(1 / 60, inp, P.yaw); tr.update(1 / 60); mi.update(1 / 60, P); mi.hud(); mi.blips(); mi.prompt(P); } };
  const get = t => log.filter(l => l[0] === t).map(l => l[1]); return { ph, P, mi, store, bus, run, get, world };
}
const steerTo = (P, x, z) => clamp(wrap(Math.atan2(x - P.pos.x, z - P.pos.z) - P.yaw) * 3, -1, 1);

test('gerçek fizikle transfer algılanır, simit toplanır, kombo bankalanır', () => {
  const r = rig(); r.ph.place(0, 3, -30, 0, 7); r.run(7, i => { i.pedal = r.P.pos.z < 0; i.brake = r.P.pos.z > 12 ? 1 : 0; });
  assert.equal(r.get('crash').length, 0); assert.equal(r.get('simit').length, 1); assert.equal(r.get('transfer').length, 1, JSON.stringify(r.get('land').map(l => [l.from, l.pos, l.airTime]))); assert.equal(r.get('transfer')[0].reward, transferBase({ difficulty: 2 }));
  const bank = r.get('combo').filter(c => c.state === 'bank'); assert.equal(bank.length, 1); assert.ok(bank[0].total >= 400); assert.ok(r.store.data.money >= START_MONEY + transferBase({ difficulty: 2 }) + SIMIT_PAY.each);
});
test('gerçek fizikle yarış: geri sayım, kapılar, madalya ve hayalet', () => {
  const r = rig(), at = r.mi.startPoint('tur'); r.mi.start('tur'); r.ph.place(at.x, at.y, at.z, at.yaw); r.bus.emit('respawn', { travel: true }); r.run(3.2); assert.equal(r.mi.active.phase, 'run');
  const drive = i => { const a = r.mi.active; if (!a) return; const g = r.world.races[0].points[Math.min(5, a.run.gate)]; i.pedal = true; i.steer = steerTo(r.P, g.x + Math.sin(g.yaw) * 3, g.z + Math.cos(g.yaw) * 3); }; r.run(30, drive);
  const m = r.get('mission').at(-1); assert.equal(m.state, 'win', JSON.stringify(m)); assert.ok(m.time > 10 && m.time < 25, String(m.time)); assert.ok(m.medal); assert.equal(r.get('checkpoint').length, 5);
  r.mi.start('tur'); r.ph.place(at.x, at.y, at.z, at.yaw); r.bus.emit('respawn', { travel: true }); r.run(4); const g = r.mi.active && r.mi.active.phase; assert.equal(g, 'run');
});
