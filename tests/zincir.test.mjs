/** Merdivenden merdivene zincir: kural (src/game/zincir.js), ödülü ve gerçek şehirde ne kadar uzadığı. Uzun ölçüm: dev/harita/halka.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { createMissions } from '../src/game/missions.js';
import { stairPay } from '../src/game/missions-econ.js';
import { createStore } from '../src/game/store.js';
import { LIFE, REACH, stairAt } from '../src/game/zincir.js';
import { STAIRS } from '../src/world/town-plan.js';
import { TRANSFERS } from '../src/world/town-data.js';
import { makeWorld } from './feel-world.mjs';
import { CHAINS, createLab } from './feel-lab.mjs';
import { createGame, follower, novice, DT } from './feel-bots.mjs';

/** Merdivenin başından d metre aşağısı, tam basamağın üstünde. */
const on = (id, d) => { const s = STAIRS.find(q => q.id === id), p = s._parts[0]; return { x: s.x, y: p.yTop - (p.yTop - p.yBot) * d / p.len, z: s.z + d, clone() { return this; } }; };
function setup(keep = 0) {
  const bus = createBus(), store = createStore(bus, { storage: null }), ground = { height: () => 0 }, mi = createMissions({ world: {}, ground, store, bus }), log = [], P = { mode: 'ride', pos: on('c10', 5), vel: { x: 0, y: 0, z: 0 }, speed: 8, yaw: 0, grounded: true, airborne: false, rules: { keep } };
  bus.on('chain', e => log.push(e)); const g = { bus, store, mi, P, log, get n() { return mi.chain; }, step(s, at) { if (at) P.pos = at; for (let t = 0; t < s; t += 0.05) mi.update(0.05, P); },
    fly(from, to, o = {}) { bus.emit('land', { pos: to, from, airTime: 1, dist: 9, drop: 2, impact: 4, quality: 'clean', tricks: [], score: 0, ...o }); P.pos = to; } }; g.step(0.1); return g;
}
const STREET = { x: 60, y: 2.6, z: 172 };

test('halka: uçarak başka bir merdivene inmek; kısa sıçrayış, aynı merdiven, sokak ve uzun yürüyüş sayılmaz', () => {
  assert.equal(stairAt(on('c9', 4)), 'c9'); assert.equal(stairAt(STREET), ''); const g = setup();
  g.fly(on('c10', 3), on('c10', 9)); assert.equal(g.n, 0); g.fly(on('c10', 9), on('c9', 4), { airTime: 0.2 }); assert.equal(g.n, 0); g.step(0.1, on('c10', 9)); g.fly(on('c10', 9), on('c9', 4)); assert.equal(g.n, 1);
  g.step(0.5); g.step(REACH + 0.3, STREET); g.fly(STREET, on('c8', 4)); assert.equal(g.n, 1, 'sokakta uzun gezen merdivenden gelmiş değildir'); g.step(0.2); g.fly(on('c8', 6), on('c7', 5)); assert.equal(g.n, 2);
  g.step(0.2); g.fly(on('c7', 5), on('c6', 5), { quality: 'crash' }); assert.equal(g.n, 2); assert.equal(g.store.data.stats.stairRun, 2);
});
test('zincir yuvarlandıkça yaşar: LIFE saniye halkasız kalmak ve durmak bitirir, parası bir kez ödenir', () => {
  const g = setup(); for (const id of ['c9', 'c8', 'c7', 'c6']) { g.fly(g.P.pos, on(id, 5)); g.step(2); } assert.equal(g.n, 4); const was = g.store.data.money; g.step(LIFE - 1.5); assert.equal(g.n, 0);
  assert.deepEqual(g.log.at(-1), { phase: 'end', n: 4, money: stairPay(4), fell: false }); assert.equal(g.store.data.money - was, stairPay(4)); g.step(9); assert.equal(g.log.filter(e => e.phase === 'end').length, 1);
  g.fly(g.P.pos, on('c5', 5)); g.step(0.2); g.fly(g.P.pos, on('c4', 5)); assert.equal(g.n, 2); g.P.speed = 0; g.step(1); assert.equal(g.n, 0);
});
test('kaza zinciri bitirir, yardımın bıraktığı pay ödenir; başka yere konan sürücü yeniden başlar', () => {
  for (const keep of [0, 0.5]) { const g = setup(keep); for (const id of ['c9', 'c8', 'c7']) { g.fly(g.P.pos, on(id, 5)); g.step(0.2); } const was = g.store.data.money; g.bus.emit('crash', { impact: 5 }); assert.equal(g.n, 0); assert.equal(g.store.data.money - was, Math.round(stairPay(3) * keep)); assert.equal(g.log.at(-1).fell, true); }
  const g = setup(); g.fly(g.P.pos, on('c9', 5)); g.bus.emit('respawn', { travel: true }); assert.equal(g.n, 0); g.fly(on('c9', 9), on('c8', 5)); assert.equal(g.n, 0);
});
test('ödül: tek halka ödenmez, uzadıkça hızlanır, bir hattın tekrarını geçmez', () => {
  assert.equal(stairPay(1), 0); for (let n = 2; n < 9; n++) assert.ok(stairPay(n + 1) - stairPay(n) > stairPay(n) - stairPay(n - 1)); assert.equal(stairPay(40), 300);
});
test('üçüncü halkadan sonra inişte dünya kısacık ağırlaşır', () => {
  const g = setup(), slow = () => { let s = 0; for (let t = 0; t < 1; t += 1 / 60) s += (1 - g.mi.beat(1 / 60)) / 60; return s; }; g.fly(g.P.pos, on('c9', 5)); g.step(0.1); g.fly(g.P.pos, on('c8', 5)); assert.equal(slow(), 0); g.step(0.1); g.fly(g.P.pos, on('c7', 5)); const s = slow(); assert.ok(s > 0.07 && s < 0.15, `yitirilen süre ${s.toFixed(3)} sn`);
});

const W = makeWorld(), lab = createLab(W);
test('iyi sürücü: her zincir hattı baştan sona tek zincirdir', () => {
  const least = { 'A Cascade': 9, 'B Zipper': 9, 'C Overpass': 8, 'D Elbows': 3, 'High Road': 8, 'Garden Steps': 5 };
  for (const k in CHAINS) { const r = lab.master(CHAINS[k]); assert.equal(r.crash, '', k); assert.ok(Math.max(...r.runs) >= least[k], `${k}: ${r.runs}`); }
});
test('kasabanın her transferi halkadır; yalnız dama, mavnaya ve iskeleye inenler ve meydandan kalkan değildir', () => {
  const linked = new Set(), ride = (ids, level) => { for (const e of lab.master(ids, level).landed) if (e.link) linked.add(e.id); };
  for (const ids of [...Object.values(CHAINS), ['roof10', 'roof8', 'roof8b', 'r6', 'r5', 'roof4', 'roof2'], ['cat5', 'cat5b'], ['c2', 'c1b']]) ride(ids); ride(CHAINS['D Elbows'], 'normal'); for (const { id } of TRANSFERS) if (!linked.has(id)) ride([id]);
  assert.deepEqual(TRANSFERS.map(t => t.id).filter(id => !linked.has(id)), ['roof8', 'cat5', 'clock', 'iskele', 'mavna']);
});
test('acemi ilk inişte en az iki halka yapar', () => {
  const T = W.world.races[0].points.map(p => [p.x, p.z]), best = []; for (let k = 0; k < 6; k++) { const g = createGame(W); g.lift(W.world.races[0].id); const f = follower(T, 6), drive = novice(g, f, { seed: 500 + k * 17 }); for (let t = 0; t < 120 && !g.card; t += DT) g.frame(drive()); best.push(g.store.data.stats.stairRun); }
  assert.ok(best.every(n => n >= 2), best.join(' ')); assert.ok(best.reduce((a, b) => a + b) / 6 >= 4, best.join(' '));
});
