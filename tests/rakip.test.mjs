// Yarışın rakipleri: kayıtlar güncel mi, sıra ile madalya hep aynı şeyi mi söylüyor, kimse kimsenin içinden geçiyor mu
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import { lineMark } from '../dev/rakip.mjs';
import { CAST, field } from '../src/game/rivals-cast.js';
import { rides } from '../src/game/rivals-data.js';
import { ITEMS } from '../src/data/catalog.js';
import { DEFAULT_LOADOUT, DT, PRO_LOADOUT, clamp, createGame, rng, wrap } from './feel-bots.mjs';
import { createStore, repairSave } from '../src/game/store.js';
import { nextMark } from './feel-lab.mjs';
import { makeWorld } from './feel-world.mjs';

const W = makeWorld(), PLACE = { gold: 1, silver: 2, bronze: 3 };
const mono = a => a.every((v, i) => !i || v > a[i - 1]);

/** Robot bir yarışı rakiplerle iner. cap: hız sınırı (m/s), sway: direksiyonu savrulur, stop: [kaçıncı kapıdan sonra, kaç sn] durur. */
function race(id, { level = 'kolay', cap = 99, sway = 0, how = 'fly', lo = PRO_LOADOUT, off = false, stop = null } = {}) {
  const g = createGame(W, { level, auto: true, guide: true, stay: true, lo }), { P } = g, M = g.guide.marks, R = rng(5); while (!g.guide.net.ready) g.guide.net.build(9999);
  g.store.data.done['in:' + id] = 1; g.store.data.settings.rivals = !off; let res = null; g.bus.on('mission', e => { if (e.state !== 'start') res = e; }); const { pace } = g.missions; g.missions.pace = p => Math.min(cap, pace(p)); const it = g.missions.list.find(i => i.id === id), Q = g.missions.rivals, out = { gaps: [], frames: 0, inside: 0, near: 0, front: 0, seen: 0, ms: 0, rate: 0, most: 0 };
  g.bus.on('checkpoint', e => out.gaps.push(e.rival)); const up = Q.update; let from = {}; Q.update = (...a) => { const t = performance.now(); up(...a); out.ms += performance.now() - t; };
  if (how === 'grid') { g.ph.place(it.at.x, it.at.y, it.at.z, it.at.yaw); g.missions.start(id); } else g.lift(id); let nt = 0, to = 0, noise = 0, rest = 0;
  while (g.t < 300 && !res) {
    if ((nt -= DT) < 0) { nt = R.range(0.4, 1); to = R.range(-0.25, 0.25) * sway; } noise += (to - noise) * DT * 6; const i = nextMark(M, { x: P.pos.x, z: P.pos.z }, 4 + P.speed * 0.35), t = i >= 0 ? { x: M.x[i], z: M.z[i] } : g.missions.hud(), e = (t?.x != null ? wrap(Math.atan2(t.x - P.pos.x, t.z - P.pos.z) - P.yaw) : 0) + noise; const halt = stop && Q.racing && Q.u > stop[0] && (rest += DT) < stop[1]; g.frame({ steer: P.airborne ? 0 : clamp(e * 2.5, -1, 1), brake: halt && P.speed > 0.5 ? 1 : 0, ...(halt && { auto: false }) });
    if (Q.phase === 'grid') out.grid = Q.field.filter(q => !q.view.hidden).map(q => [q.view.x, q.view.z]); if (Q.phase !== 'run') continue; out.frames++; let near = false;
    for (const q of Q.field) { const v = q.view; if (v.hidden || q.out) continue; if (q.d < 0.55 && v.mode === 'ride') { out.inside++; if (process.env.BAK) console.log('#ic', id, g.t.toFixed(2), q.c.id, q.d.toFixed(2), 'u', q.u.toFixed(2), Q.u.toFixed(2), 'side', q.side.toFixed(2), 'lane', q.lane.toFixed(2), 'hava', +v.air, +P.airborne, 'hız', v.speed.toFixed(1), P.speed.toFixed(1), 'rate', q.rate.toFixed(2)); } if (q.d < 26) near = true; const f = from[q.c.id]; if (f && !v.fresh && v.mode === 'ride') out.most = Math.max(out.most, Math.hypot(v.x - f[0], v.y - f[1], v.z - f[2])); if (process.env.BAK && f && !v.fresh && Math.hypot(v.x - f[0], v.y - f[1], v.z - f[2]) > 0.5) console.log('#sic', id, g.t.toFixed(2), q.c.id, Math.hypot(v.x - f[0], v.y - f[1], v.z - f[2]).toFixed(2), 'd', q.d.toFixed(0), 'side', q.side.toFixed(2), 'hava', +v.air, 'rate', q.rate.toFixed(2), 'hız', v.speed.toFixed(1), 'dy', (v.y - f[1]).toFixed(2)); from[q.c.id] = [v.x, v.y, v.z]; } if (near) out.near++; if (Q.field.some(q => !q.view.hidden && q.d < 40 && q.u >= Q.u)) out.front++; out.seen = 1 + Q.field.filter(q => q.time !== null || q.u > Q.u).length;
  }
  return Object.assign(out, res, { rivals: Q });
}
const agree = (r, what) => { const at = r.table.findIndex(o => o.you) + 1; assert.ok(PLACE[r.medal] ? at === PLACE[r.medal] : at > 3, `${what}: ${r.time.toFixed(1)} sn, ${r.medal} ama ${at}. sırada`); assert.ok(r.table.every((o, i) => !i || o.time >= r.table[i - 1].time), 'liste süresine göre'); };

test('kayıtlı inişler bugünkü hatlarındır', () => {
  assert.equal(rides().mark, lineMark(W), 'hatlar değişmiş: node --import ./tools/node-assets.mjs dev/rakip.mjs'); assert.ok(statSync(new URL('../assets/yaris.bin', import.meta.url)).size < 200e3);
  for (const r of W.world.races) { const L = rides().of[r.id]; assert.ok(L.length >= 6, r.id); assert.ok(L[0].time <= r.times.gold * 1.06 && L.at(-1).time >= r.times.bronze, `${r.id}: ${L.map(q => q.time.toFixed(0))} altın ${r.times.gold}`); for (const q of L) { assert.equal(q.gate.length, r.points.length); assert.ok(mono(q.gate), r.id); } }
});

test('beş rakip: katalogdaki donanım, her yarışta aynı yüzler', () => {
  for (const c of Object.values(CAST)) for (const id of Object.values(c.wear)) assert.ok(ITEMS.some(i => i.id === id), `${c.id}: ${id}`); assert.equal(new Set(Object.values(CAST).map(c => c.wear.bike)).size, 5); for (const r of W.world.races) assert.equal(new Set(field(r.id).map(c => c.id)).size, 5);
});

for (const [id, runs] of Object.entries({ tepedenLimana: [{}, { cap: 6.5, sway: 1, lo: DEFAULT_LOADOUT }, { level: 'normal', cap: 5 }, { level: 'pro', cap: 4 }], batiHatti: [{ cap: 8.5, sway: 1 }], dag_kaz: [{}, { level: 'normal', cap: 5 }], dag_slalom: [{ level: 'pro', cap: 6.5, sway: 2 }] })) test(`${id}: sıra madalyayla aynı, yan yana ama iç içe değil`, () => {
  for (const o of runs) { const r = race(id, o), what = `${id} ${JSON.stringify(o)}`; assert.equal(r.state, 'win', what); agree(r, what); assert.equal(r.table.length, 6); assert.ok(r.inside / r.frames < 0.02, `${what}: oyuncunun içinde ${(r.inside / r.frames * 100).toFixed(1)}%`); assert.ok(r.near / r.frames > 0.4, `${what}: yanında biri ${(r.near / r.frames * 100).toFixed(0)}%`); assert.ok(r.most < 0.6, `${what}: bir karede ${r.most.toFixed(2)} m`); assert.ok(r.gaps.some(q => q?.s > 0) || r.medal === 'gold', what); assert.ok(r.ms / r.frames < 0.5); }
});

test('çizginin önünde duran ya da yolda düşüp kalkan: bitişte gözle görülen sıra listededir', () => {
  for (const [id, stop] of [['batiHatti', [12.5, 5]], ['gecitler', [4, 10]], ['dag_kaz', [6, 8]]]) { const r = race(id, { stop, cap: 9 }), at = r.table.findIndex(o => o.you) + 1; assert.equal(r.state, 'win', id); assert.ok(Math.abs(at - r.seen) <= 1, `${id}: listede ${at}, gözle ${r.seen}`); }
});

test('iyi inen de ilk yarıda önünde birini kovalar', () => { for (const id of ['batiHatti', 'dag_slalom', 'gecitler', 'tepedenLimana']) { const r = race(id, { cap: 9 }); assert.ok(r.front / r.frames > 0.35, `${id}: önünde biri ${(r.front / r.frames * 100).toFixed(0)}%`); } });

test('ışıkla başlangıç: oyuncunun iki yanında, birbirine değmeden dizilirler', () => {
  for (const { id } of W.world.races) { const r = race(id, { how: 'grid', cap: id.startsWith('dag') ? 99 : 8 }); assert.equal(r.state, 'win', id); agree(r, id); assert.ok(r.grid.length >= 3, `${id}: çizgide ${r.grid.length}`); r.grid.forEach((a, i) => r.grid.slice(i + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.9, id))); }
});

test('ayar kapalıyken yarış yalnız saatledir', () => { const r = race('dag_slalom', { off: true }); assert.equal(r.state, 'win'); assert.equal(r.table, null); assert.ok(!r.rivals.on); });

test('rakipler yeni kurulumda kapalı, eski kayıtta olduğu gibi', () => {
  assert.equal(createStore({ on() {}, emit() {} }, { storage: null }).data.settings.rivals, false);
  assert.equal(repairSave({ v: 4, settings: {} }).settings.rivals, true); assert.equal(repairSave({ v: 4, settings: { rivals: true } }).settings.rivals, true); assert.equal(repairSave({ v: 4, settings: { rivals: false } }).settings.rivals, false);
});
