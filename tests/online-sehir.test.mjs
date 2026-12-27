// Açık şehir: yüzlerce kişi tek haritada, her telefona yalnız çevresi; yarış hattın başındakilerle; eski oyun ve küçük sunucu eskisi gibi
import assert from 'node:assert/strict'; import test from 'node:test';
import { BESIDE, RATE, SEATS, eachDot } from '../src/net/codec.js';
import { createCity } from '../server/src/city.js';
import { COURSE, online, sleep, until } from './online-yardim.mjs';
import { game, inside } from './online-oyuncu.mjs';

const NEW = { can: { city: true, sky: true } };
/** Telefonun çevresi: gelen near iletilerinden yer -> kart. */
const around = p => { const m = new Map(); for (const g of p.got) { if (g.t === 'room') { m.clear(); for (const r of g.riders) if (r.s) m.set(r.s, r); } if (g.t === 'near') { for (const s of g.out) m.delete(s); for (const r of g.in) m.set(r.s, r); } } return m; }, ids = p => [...around(p).values()].map(r => r.id);
const crowd = async (s, n, at) => { const L = await Promise.all(Array.from({ length: n }, () => s.phone(NEW))); for (const [i, p] of L.entries()) { await p.quick(); await p.sync(); p.here = at(i); p.pose(p.here); } return L; };

online('kırk kişi aynı şehirde: herkes en yakın yirmi dördü tanır, gerisi haritada noktadır', async s => {
  const L = await crowd(s, 40, i => ({ x: i * 6, z: 0 })); assert.equal(new Set(L.map(p => p.room.code)).size, 1); assert.ok(L.every(p => p.room.seat === 0 && p.room.city === 300 && p.room.open && p.room.owner === -1)); let on = true; const ride = (async () => { while (on) { for (const p of L) p.pose(p.here); await sleep(1000 / RATE); } })(); try {
  const mid = L[20]; await until(() => { const near = ids(mid); return near.length === BESIDE && L.slice(12, 29).every(p => p === mid || near.includes(p.user.id)); }, () => 'yakındakiler: ' + ids(mid).length, 15000); await until(() => mid.dots?.length === 5 + 40 * 6, 'harita'); let far = 0; assert.equal(eachDot(mid.dots, (n, x) => { far = Math.max(far, x); }), 40); assert.equal(far, 39 * 6);
  mid.seats.clear(); mid.packets = mid.bytes = 0; const t = performance.now(); await sleep(2000); const secs = (performance.now() - t) / 1000; on = false; await ride; assert.equal(mid.seats.size, BESIDE); assert.ok(mid.packets / secs < RATE + 1.5); assert.ok(mid.bytes / secs < 6000, `saniyede ${mid.bytes / secs} bayt`);
  const near = around(mid), [slot, card] = [...near][0], one = L.find(p => p.user.id === card.id); assert.equal(mid.seats.get(slot).x, one.here.x, 'yer doğru sürücünün'); one.send({ t: 'wear', wear: { bike: 'yeni' } }); await until(() => around(mid).get(slot)?.wear.bike === 'yeni'); one.send({ t: 'leave' }); await until(() => !ids(mid).includes(card.id), 'giden silinmedi'); await until(() => mid.dots.length === 5 + 39 * 6, 'haritada kaldı', 8000);
  } finally { on = false; await ride; }
});
online('uzaklaşan bırakılır, yaklaşan gelir; kodlu odadan arkadaş uzakta da görünür', async s => {
  const pal = await s.phone(NEW), a = await s.phone({ can: { ...NEW.can, friends: [pal.user.id] } }), b = await s.phone(NEW); for (const p of [pal, a, b]) { await p.quick(); await p.sync(); } a.pose({ x: 0 }); b.pose({ x: 20 }); pal.pose({ x: 3000 }); await until(() => ids(a).length === 2, 'arkadaş uzakta'); assert.deepEqual(new Set(ids(a)), new Set([pal.user.id, b.user.id])); assert.deepEqual(ids(pal), []);
  b.pose({ x: 900 }); await until(() => ids(a).length === 1 && !ids(b).length); assert.deepEqual(ids(a), [pal.user.id]); b.pose({ x: 30 }); await until(() => ids(a).length === 2 && ids(b).includes(a.user.id)); b.drop(); await until(() => [...around(a).values()].find(r => r.id === b.user.id)?.lost); const back = await s.phone({ ...NEW, user: b.user, back: true }); await back.next('room'); assert.deepEqual(ids(back), [a.user.id]); await until(() => !around(a).get([...around(a)].find(([, r]) => r.id === b.user.id)[0]).lost);
});
online('eski oyun 16 kişilik odasına girer, şehrin koduyla gelirse sürümü eskidir', async s => { const a = await s.phone(NEW), old = await s.phone(), old2 = await s.phone(), city = await a.quick(), room = await old.quick(); assert.notEqual(city.code, room.code); assert.equal(room.city, undefined); assert.equal((await old2.quick()).code, room.code); old2.send({ t: 'join', code: city.code }); assert.equal((await old2.next('no')).why, 'map'); assert.equal((await a.join(room.code)).seat, 2, 'yeni oyun eski odaya kodla girer'); });
online('sunucu şehir vermiyorsa yeni oyun da 16 kişilik odadadır', async s => { const a = await s.phone(NEW), room = await a.quick(); assert.deepEqual([room.city, room.seat, room.riders.length], [undefined, 0, 1]); assert.equal((await s.api('GET', '/health')).city, 0); }, { city: 0 });
online('dolu şehir yenisini açar, dolmadan herkes bir aradadır', async s => { const L = await crowd(s, SEATS + 3, i => ({ x: i })); assert.equal(new Set(L.slice(0, SEATS + 2).map(p => p.room.code)).size, 1); assert.notEqual(L[SEATS + 2].room.code, L[0].room.code); L[SEATS + 2].send({ t: 'join', code: L[0].room.code }); assert.equal((await L[SEATS + 2].next('no')).why, 'full'); }, { city: SEATS + 2 });

online('yarış: hattın başındakiler çağrılır, uzaktaki rahatsız edilmez, sonuç herkesin kendi yerleriyledir', async s => {
  const [a, b, c, d] = await crowd(s, 4, i => [{ x: 0, z: 0 }, { x: 10, z: 5 }, { x: 30, z: 0 }, { x: 900, z: 900 }][i]); await until(() => ids(a).length === 2); d.send({ t: 'race', course: { ...COURSE, pts: COURSE.pts.map(([x, z]) => [x + 2000, z]) } }); assert.equal((await d.next('no')).why, 'nobody');
  a.send({ t: 'race', course: COURSE }); const q = await b.next('race'); assert.deepEqual([q.race.phase, q.race.riders.length, around(b).get(q.race.by).id], ['open', 1, a.user.id]); await c.next('race'); c.send({ t: 'race-pass' }); assert.equal((await c.next('race')).race, null); b.send({ t: 'race-in' }); const start = await a.next('race', m => m.race?.phase === 'count'); assert.deepEqual(start.race.riders.map(r => [r.id, r.s === 0]), [[a.user.id, true], [b.user.id, false]]); assert.equal((await b.next('race', m => m.race?.phase === 'count')).race.riders[1].s, 0);
  d.send({ t: 'race', course: { ...COURSE, id: 'baska', pts: COURSE.pts.map(([x, z]) => [x + 900, z + 900]) } }); assert.equal((await d.next('no')).why, 'nobody', 'yarıştakiler çağrılmaz'); await a.next('race', m => m.race?.phase === 'run'); await sleep(2900); for (const p of [a, b]) { p.pose({ x: 0, z: -60 }); p.send({ t: 'gate', i: 1, ms: 1000 }); } const g = await a.next('gate'); assert.ok(g.s === 0 || around(a).get(g.s)?.id === b.user.id); a.send({ t: 'end', ms: 2800 }); b.send({ t: 'end', ms: 2900 });
  const done = (await b.next('race', m => m.race?.phase === 'done')).race; assert.deepEqual(done.riders.map(r => [r.id, r.end, r.s === 0]), [[a.user.id, true, false], [b.user.id, true, true]]); assert.ok(!d.got.some(m => m.t === 'race') && !c.got.some(m => m.t === 'race' && m.race?.phase === 'done'));
}, { times: { wait: 5000, lead: 300, after: 3000, show: 1000, lost: 1000 } });

online('oyunda: kalabalığın sayısı ve noktaları bilinir, kodlu odada tanışan arkadaş olur', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    a.net.enter({ t: 'create' }); await inside(a); b.net.enter({ t: 'join', code: a.net.room.code }); await inside(b); await until(() => a.net.account.friends.length && b.net.account.friends.length, 'arkadaş olmadılar', 15000); const at = a.said.length; a.net.enter({ t: 'quick' }); await until(() => a.net.room?.city === 300); b.net.enter({ t: 'quick' }); await until(() => b.net.room?.city); b.P.pos.x = 40; const { map } = (await s.people())[0], ghosts = await Promise.all([1, 2, 3].map(() => s.phone({ ...NEW, map }))); for (const [i, p] of ghosts.entries()) { await p.quick(); await p.sync(); p.pose({ x: 1000 + i }); }
    await until(() => a.net.riders.size === 1 && [...a.net.riders.values()][0].track.live, 'yanındaki görünmüyor'); await until(() => a.net.count === 5 && a.net.dots.length === 3, () => `${a.net.count} kişi, ${a.net.dots?.length} nokta`, 9000); assert.ok(a.net.dots.every(q => q.x >= 1000)); assert.ok(!a.said.slice(at).some(e => e.what === 'in' && e.rider.id !== b.net.account.me.id), 'gelip geçen yabancı duyurulmaz'); assert.deepEqual([...a.no(), ...b.no()], []);
  } finally { a.stop(); b.stop(); }
});

test('iş sürücü sayısıyla düz artar: bin kişi tek meydanda, kişi başına bakılan sayılı', () => {
  const cost = n => {
    let reads = 0, t = 0, sent = 0; const L = [], city = createCity({ size: n, now: () => t, say() {}, scores: null, times: null });
    for (let i = 0; i < n; i++) { let x = i % 40, z = Math.floor(i / 40); const r = { id: 'k' + i, name: 'K', wear: {}, friends: new Set(), link: { open: true, text() {}, bytes(b) { sent += b.length; } }, away: false, beat: 0, many: 1, states: [new Uint8Array(26)], fresh: true, heard: 0, get x() { reads++; return x; }, get z() { reads++; return z; } }; city.join(r); L.push(r); }
    const run = k => { for (const r of L) { r.beat = k; city.moved(r); } city.beat(k, t += 83); }; for (let k = 1; k <= 24; k++) run(k); reads = sent = 0; for (let k = 25; k <= 48; k++) run(k); for (const r of L) assert.ok(r.slots.size === BESIDE && [...r.slots].every(([q, s]) => r.view[s] === q && q.fans.get(r) === s)); return { reads: reads / n / 24, down: sent / n / 2 };
  }, a = cost(100), b = cost(1000); assert.ok(b.reads < a.reads * 1.6 && b.reads < 120, `kişi başına bakılan: ${a.reads.toFixed(0)}, ${b.reads.toFixed(0)}`); assert.ok(b.down < 8000, `telefon başına ${b.down} bayt/sn`);
});
