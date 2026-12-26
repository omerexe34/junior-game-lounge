import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CALLS, courseOf } from '../src/net/codec.js';
import { Ground } from '../src/core/ground.js';
import { apart } from '../src/game/apart.js';
import { createTogether } from '../src/game/birlikte.js';
import { createMissions } from '../src/game/missions.js';
import { game, pair } from './online-oyuncu.mjs';
import { online, until } from './online-yardim.mjs';

/** Odadaki yarış uçtan uca: iki oyun (görevler, birlikte.js, ağ katmanı), gerçek sunucu, düz bir hat. */
const flat = () => { const g = new Ground(); g.setHeightmap({ x0: -500, z0: -500, cell: 10, nx: 101, nz: 101, data: new Float32Array(101 * 101) }, () => 'stone'); return g; };
const WORLD = () => ({ places: {}, races: [{ id: 'hat', name: 'Hat', desc: '', points: [0, 1, 2, 3].map(i => ({ x: 100, y: 0, z: i * 20, yaw: 0, w: 5 })), times: { gold: 6, silver: 9, bronze: 20 } }], transfers: [], scoreZones: [], deliveries: [], simit: [], shuttleStops: [], zones: [] });
async function rider(port, name) {
  const g = await game(port, { races: WORLD().races }), ground = flat(), put = (q, then) => { Object.assign(g.P.pos, { x: q.x, y: q.y, z: q.z }); g.P.yaw = q.yaw; g.P.vel.x = 0; g.P.vel.z = q.v || 0; g.bus.emit('respawn', { travel: true }); then?.(); return true; };
  g.log = []; for (const k of ['countdown', 'checkpoint', 'gap', 'mission']) g.bus.on(k, e => g.log.push([k, e])); g.missions = createMissions({ world: WORLD(), ground, store: g.store, bus: g.bus });
  g.together = createTogether({ net: g.net, missions: g.missions, ground, player: g.P, bus: g.bus, teleport: put, enter: put }); g.bus.on('table', L => { g.table = L; }); g.frame = dt => { g.P.speed = Math.hypot(g.P.vel.x, g.P.vel.z); g.missions.update(dt, g.P); }; g.name = name; return g;
}
const saw = (g, k, f = () => true) => g.log.some(([n, e]) => n === k && f(e)), WAIT = 15000;

test('yan yana yerler: herkes ayrı yerde, duvarın içine ve boşluğa kimse konmaz', () => {
  const g = flat(), q = { x: 0, y: 0, z: 0, yaw: 0.7 }, L = Array.from({ length: 16 }, (_, k) => apart(g, q, k)); assert.equal(L[0], q); for (let i = 0; i < 16; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(L[i].x - L[j].x, L[i].z - L[j].z) > 1.2, `${i} ile ${j} iç içe`);
  const cliff = { height: x => (x > 0.8 ? -6 : 0), inside: () => false, collide: (x, z, r, a, b, o) => { o.hit = x < -0.6; return o; } }; for (let k = 0; k < 16; k++) { const s = apart(cliff, { x: 0, y: 0, z: 0, yaw: 0 }, k); assert.ok(Math.abs(s.x) < 0.6, 'dar yolda herkes arka arkaya'); }
});

online('birlikte yarış: öner, katıl, yan yana dizil, aynı anda kalk, sıra, fark, sonuç, tekrar', async s => {
  const a = await rider(s.port, 'a'), b = await rider(s.port, 'b'); try {
    await pair(a, b); assert.equal(a.together.points('x'), null); assert.ok(a.together.propose('hat')); assert.ok(!a.together.propose('yok')); await until(() => b.net.race?.phase === 'count' && b.net.race.riders.length === 2, 'arkadaş odasında sorulmaz'); assert.equal(b.together.item.name, 'Hat'); assert.ok(b.together.busy); b.net.send({ t: 'race-in' });
    await until(() => a.missions.active?.phase === 'count' && b.missions.active?.phase === 'count', 'başlangıca konmadılar', WAIT); const d = Math.hypot(a.P.pos.x - b.P.pos.x, a.P.pos.z - b.P.pos.z); assert.ok(d > 1.2 && d < 3, 'yan yana ' + d); assert.equal(a.missions.pace(a.P), 0, 'kalkışa dek tutulur');
    await until(() => a.missions.active?.phase === 'run' && b.missions.active?.phase === 'run', 'kalkmadılar', WAIT); assert.ok(saw(a, 'countdown', e => e.n === 3) && saw(a, 'countdown', e => e.n === 0)); assert.ok(Math.abs(a.missions.active.run.time - b.missions.active.run.time) < 0.15, 'aynı anda');
    a.P.vel.z = 16; b.P.vel.z = 11; a.P.vel.x = b.P.vel.x = 0; await until(() => saw(b, 'checkpoint', e => e.i === 1), 'kapı', WAIT); assert.ok(saw(b, 'checkpoint', e => e.i === 1 && e.rival?.s > 0.1), 'geçerken öndekiyle arasını görür'); assert.ok(saw(a, 'checkpoint', e => e.i === 1 && e.rival?.s < 0), 'öndeki de arkasındakini'); assert.deepEqual([a.missions.hud().place, b.missions.hud().place, b.missions.hud().of], [1, 2, 2]);
    await until(() => a.missions.due, 'a bitmedi', WAIT); const r = a.missions.result(); assert.ok(r.table.friends); a.P.vel.z = 0; await until(() => a.net.race.phase === 'done' && b.net.race.phase === 'done', 'yarış kapanmadı', WAIT); assert.ok(r.table.every(q => q.time > 0), 'kart açılmadan bitiren arkadaş da listededir');
    const t = b.missions.result().table; assert.deepEqual(t.map(q => q.you), [false, true]); assert.ok(t[0].time < t[1].time && Math.abs(t[0].time - r.time) < 0.0011, 'arkadaşının kartındaki süre kendi kartındakiyle aynıdır'); assert.equal(b.together.points(b.net.account.me.id), null, 'tek yarışta puan yazılmaz'); b.P.vel.z = 0;
    // Yeniden: biri yolda bırakır, öteki beklemez
    a.log.length = b.log.length = 0; assert.ok(b.net.send({ t: 'race', course: courseOf(WORLD().races[0]) })); await until(() => a.net.race?.phase === 'open'); a.net.send({ t: 'race-in' }); await until(() => a.missions.active?.phase === 'run' && b.missions.active?.phase === 'run', 'ikinci kalkış', WAIT); a.missions.abort(); b.P.vel.x = 0; b.P.vel.z = 14; await until(() => b.net.race.phase === 'done', 'bırakan bekletti', WAIT);
    assert.deepEqual([a.together.points(b.net.account.me.id), a.together.points(a.net.account.me.id)], [18, 10], 'puanlar iki telefonda aynı'); assert.equal(b.together.points(b.net.account.me.id), 18); b.missions.result();
    b.P.vel.z = 0; assert.ok(a.together.visit([...a.net.riders.values()][0])); assert.ok(Math.hypot(a.P.pos.x - b.P.pos.x, a.P.pos.z - b.P.pos.z) < 9, 'arkadaşının yanında');
    // Ben yokum: sayım sürerken sessizce çıkılır
    assert.ok(a.together.propose('hat')); await until(() => b.net.race?.phase === 'count' && b.missions.active, 'üçüncü'); b.together.quit(); assert.ok(!b.missions.active); a.together.quit(); await until(() => !a.together.busy && !b.together.busy, 'boş yarış kapanmadı', WAIT);
    // Listeler: odadaki yarış da tek başına iniş de yazılır, arkadaşlar yalnız odadakilerdir
    const w = await a.net.scores.board('hat'); assert.deepEqual([w.top.length, w.of, w.me.rank], [2, 2, 1]); b.net.leave(); const id = b.net.account.me.id; b.said.length = 0;
    const at = b.missions.startPoint('hat'); Object.assign(b.P.pos, { x: at.x, y: 0, z: at.z }); b.missions.start('hat'); await until(() => b.missions.active?.phase === 'run', 'tek başına kalkış', WAIT); b.P.vel.z = 20; await until(() => b.said.some(e => e.what === 'rank'), 'iniş listeye yazılmadı', WAIT); const n = await b.net.scores.board('hat'); assert.equal(n.top[0].id, id); assert.equal(n.me.rank, 1);
    assert.equal((await a.net.scores.board('hat', 'room')).top.length, 1); b.store.data.stats.stairs = 500; b.store.data.stats.time = 100; assert.deepEqual((await b.net.scores.board('steps')).top.map(q => q.v), [500]);
    b.said.length = 0; b.store.data.stats.wheelie = 64; b.bus.emit('wheelie', { phase: 'end', how: 'down', m: 64.4 }); await until(() => b.said.some(e => e.what === 'rank' && e.id === 'wheelie'), 'tek teker rekoru yazılmadı', WAIT); assert.deepEqual((await b.net.scores.board('wheelie')).top.map(q => q.v), [64]);
    // Başka odaya doğrudan geçince puan sıfırdan sayılır; misafir de sunucudaki her şeyini silebilir
    const { code } = a.net.room; assert.equal(typeof a.together.points(id), 'number'); await a.net.enter({ t: 'create' }); await until(() => a.net.room && a.net.room.code !== code, 'yeni oda'); assert.equal(a.together.points(id), null); assert.ok((await a.net.account.remove()).ok); assert.equal(a.net.account.me.token, ''); await until(() => a.net.phase === 'off', 'silinen odada kaldı'); assert.ok(!(await b.net.scores.board('steps')).top.some(q => q.name === a.name));
  } finally { a.stop(); b.stop(); }
});
test('hiç birlikte sürmemiş oyuncunun yarışından istek çıkmaz', async () => { let n = 0; const g = await game(9, { races: WORLD().races, fetch: async () => { n++; throw 0; } }); g.net.scores.begin('hat'); g.bus.emit('mission', { state: 'win', id: 'hat', time: 9 }); g.bus.emit('result', {}); await until(() => true); assert.equal(n, 0); g.stop(); });
test('hazır sözlerin yazısı sunucunun sırasıyla aynıdır', () => { const src = readFileSync(new URL('../src/ui/sozler.js', import.meta.url), 'utf8'); assert.deepEqual([...src.matchAll(/mark\('([^']+)'\)/g)].map(m => m[1]), CALLS); });
