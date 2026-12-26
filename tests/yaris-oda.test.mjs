// Arkadaşlarla yarış: iki oyun, sunucunun yarış kuralları; yan yana dizilme, aynı anda ışık, sıra, kapı farkı, sonuç listesi
import assert from 'node:assert/strict';
import test from 'node:test';
import { readCourse } from '../server/src/scores.js';
import { createRace } from '../server/src/race.js';
import { createRoomRace } from '../src/game/race-room.js';
import { DT, PRO_LOADOUT, clamp, createGame, wrap } from './feel-bots.mjs';
import { nextMark } from './feel-lab.mjs';
import { makeWorld } from './feel-world.mjs';

const W = makeWorld();
function room(caps, all = false, id = 'dag_slalom') { // all: arkadaş odası, sorulmaz
  let now = 5e5, race = null; const G = caps.map((cap, s) => {
    const g = createGame(W, { level: 'kolay', auto: true, guide: true, stay: true, lo: PRO_LOADOUT }); while (!g.guide.net.ready) g.guide.net.build(9999); g.store.data.done['in:' + id] = 1; const { pace } = g.missions; g.missions.pace = p => Math.min(cap, pace(p));
    const me = { seat: s, user: s, id: 'k' + s, name: 'Ali Bea Cem'.split(' ')[s], x: 0, z: 0, heard: 0 }, riders = new Map(), say = m => { if (!race && m.t !== 'race') return; ({ race: () => { const c = readCourse(m.course); race = createRace({ room: { tell, present: () => G.map(q => q.me) }, course: c, by: me, all: all && m.all, now, record: () => ({}) }); }, 'race-in': () => race.join(me, now), 'race-pass': () => race.pass(me, now), 'race-go': () => race.go(me, now), 'race-out': () => race.quit(me, now) })[m.t](); };
    const net = { room: { seat: s }, race: null, riders, clock: { now: () => now }, send: say, gate(i, fine) { if (net.race) race.gate(me, i, Math.round(now - net.race.at) + fine, fine, now); }, finish(fine) { if (net.race) race.end(me, Math.round(now - net.race.at) + fine, fine, now); } };
    const o = { g, me, net, lights: [], places: new Set(), gaps: [], res: null, table: null }; o.R = createRoomRace({ net, missions: g.missions, ground: g.ground, bus: g.bus, enter(at, then) { o.at = at; g.ph.place(at.x, at.y, at.z, at.yaw); g.bus.emit('respawn', { travel: true }); then(); } });
    g.bus.on('countdown', e => o.lights.push([e.n, now])); g.bus.on('checkpoint', e => { if (e.rival) o.gaps.push(e.rival); }); g.bus.on('mission', e => { if (e.state !== 'start') o.res = e; }); g.bus.on('table', L => { o.table = L; }); return o;
  });
  for (const a of G) for (const b of G) if (a !== b) a.net.riders.set(b.me.seat, { s: b.me.seat, name: b.me.name, wear: { bike: 'kartal' }, track: { n: 1, view: { get x() { return b.g.P.pos.x; }, get z() { return b.g.P.pos.z; }, get vx() { return b.g.P.vel.x; }, get vz() { return b.g.P.vel.z; } } } });
  function tell(m) { for (const o of G) { if (m.t === 'race') { o.net.race = m.race && structuredClone(m.race); o.g.bus.emit('net', { what: 'race', race: o.net.race }); } else { const q = o.net.race?.riders.find(r => r.s === m.s); if (q) { q.g = m.i; q.ms = m.ms; } o.g.bus.emit('net', { what: 'gate', ...m }); } } }
  /** Yarış bitene dek; each(o, an): her oyuncu için her kare. */
  function run(secs, each) {
    for (let k = 0; k < secs / DT; k++) {
      now += DT * 1000; race?.step(now); for (const o of G) { const { P, guide: { marks: M } } = o.g; Object.assign(o.me, { x: P.pos.x, z: P.pos.z, heard: now }); each?.(o, now); const i = nextMark(M, { x: P.pos.x, z: P.pos.z }, 4 + P.speed * 0.35), t = i >= 0 ? { x: M.x[i], z: M.z[i] } : o.g.missions.hud(), e = t?.x != null ? wrap(Math.atan2(t.x - P.pos.x, t.z - P.pos.z) - P.yaw) : 0; o.g.frame({ steer: P.airborne ? 0 : clamp(e * 2.5, -1, 1) }); if (o.R.racing) o.places.add(o.R.place); } if (race?.phase === 'done' && G.every(o => o.res)) return true;
    } return false;
  }
  return { G, run, get race() { return race; }, get now() { return now; } };
}

test('iki arkadaş yan yana, aynı ışıkla kalkar; sıra, kapı farkı ve sonuç iki telefonda aynıdır', () => {
  const r = room([7, 5.5], true), [a, b] = r.G; assert.ok(a.R.offer('dag_slalom')); assert.ok(a.at && b.at); assert.ok(Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) > 1.2, 'yan yana'); assert.ok(r.run(150), 'yarış bitmedi');
  for (const o of r.G) { assert.deepEqual(o.lights.map(l => l[0]), [3, 2, 1, 0]); assert.ok(Math.abs(o.lights[3][1] - a.net.race.at) < 40, 'yeşil sunucunun anında'); assert.equal(o.res.state, 'win'); assert.equal(o.res.table.length, 2); }
  assert.ok(a.places.has(1) && b.places.has(2)); assert.ok(b.gaps.some(q => q.name === 'Ali' && q.s > 0)); assert.ok(a.gaps.every(q => q.name === 'Bea'));
  assert.equal(a.res.table, a.table, 'kart açılmadan gelen arkadaş da karttaki listededir'); assert.deepEqual(a.table.map(q => [q.you, q.name]), [[true, 'Ali'], [false, 'Bea']]); assert.ok(a.table[1].time > a.table[0].time && Math.abs(a.table[1].time - b.res.time) < 0.15, 'arkadaşın süresi listeye sonradan gelir'); assert.deepEqual(b.table.map(q => q.name), ['Ali', 'Bea']); assert.equal(a.table[1].bike, 'kartal');
});

test('bırakan ötekini bekletmez, listede en sonda durur; aynı hat yeniden önerilebilir', () => {
  const r = room([7, 5.5, 6]), [a, b, c] = r.G; a.R.offer('dag_slalom'); b.R.join(); c.R.join(); assert.ok(r.run(150, (o, t) => { if (o === c && o.R.racing && t - o.net.race.at > 6000) o.g.missions.abort(); })); assert.equal(c.res.state, 'cancel'); assert.ok(!c.R.on); assert.equal(a.table.length, 3); assert.equal(a.table[2].name, 'Cem'); assert.ok(a.table[2].out); assert.equal(b.table.findIndex(q => q.you), 1);
  for (const o of r.G) o.res = null; b.R.offer('dag_slalom'); a.R.join(); c.R.pass(); assert.equal(r.race.phase, 'count'); assert.equal(a.g.missions.active?.id, 'dag_slalom'); assert.ok(!c.g.missions.active || c.g.missions.active.free);
});

test('bağlantısı kopan yarışı kendi saatiyle bitirir, listesi kalır', () => {
  const r = room([7, 5.5], true), [a, b] = r.G; a.R.offer('dag_slalom'); let cut = 0; r.run(60, (o, t) => { if (o === b && b.net.race && t - b.net.race.at > 5000) { cut = t; b.net.race = null; b.net.room = null; b.g.bus.emit('net', { what: 'race', race: null }); } if (cut) b.net.race = null; if (b.res) return; });
  assert.ok(cut); assert.equal(b.res?.state, 'win', b.res?.reason); assert.ok(b.res.time > 15 && b.res.time < 60, String(b.res.time)); assert.deepEqual(b.res.table.filter(q => q.you).length, 1); assert.equal(b.res.table.length, 2);
});
