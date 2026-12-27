/** Arkadaş odasının yeri: bedava 5 kişi, sahibinin otuz günlük geçişiyle 12, 30 ya da 100. Kararı yalnız sunucu verir. SUNUCU=bulut ile Cloudflare'in motorunda da koşar. Makbuzun doğrulanması tests/online-satis.test.mjs ve online-apple.test.mjs'te. */
import assert from 'node:assert/strict'; import test from 'node:test';
import { ROOMS, ROOM_FREE } from '../src/data/market.js'; import { BESIDE, RATE, SEATS } from '../src/net/codec.js'; import { sentence } from '../src/net/words.js';
import { FREE, PASSES, TERM, timeline } from '../server/src/passes.js';
import { game, inside } from './online-oyuncu.mjs'; import { COURSE, PASS, online, sleep, until } from './online-yardim.mjs';

const DAY = 86400, NEW = { can: { rooms: true, city: true, sky: true } }, unix = () => Math.floor(Date.now() / 1000); let nth = 0, home = 0;
const idOf = async (s, p) => (await s.app.accounts.who(p.user.token)).id;
/** Hesaba işlenmiş makbuz koyar; ago: kaç saniye önce yazılmış. Oda duyar. */
const give = async (s, p, item, ago = 0) => { const id = await idOf(s, p); await s.app.db.run('INSERT INTO receipt (hash, user, item, at) VALUES (?, ?, ?, ?)', 'gecis-' + ++nth, id, item, unix() - ago); await s.app.rooms.passed(id); return id; };
const phones = (s, n, o = NEW) => Promise.all(Array.from({ length: n }, () => s.phone({ ip: '10.0.' + (++home >> 8) + '.' + (home & 255), ...o }))); // her biri ayrı evden: kapının adres sınırına takılmasınlar
const refused = async (p, code) => { p.send({ t: 'join', code }); return p.next('no', m => m.to === 'join'); };
/** Odayı ağzına kadar doldurur, bir fazlası girmeyi dener. */
async function brim(s, owner, size) { const room = await owner.create(), L = await phones(s, size); for (let i = 0; i < size - 1; i++) { const r = await L[i].join(room.code); assert.deepEqual([r.size, r.count], [size, i + 2]); } const no = await refused(L[size - 1], room.code); assert.deepEqual([no.why, no.size, no.count], ['full', size, size]); return { code: room.code, L }; }

test('oyunun listesi ile sunucununki aynıdır', () => { assert.equal(FREE, ROOM_FREE); assert.deepEqual(Object.fromEntries(ROOMS.map(p => [p.id, p.seats])), PASSES); assert.ok(ROOMS.every(p => p.days * DAY === TERM)); assert.ok(Object.values(PASSES).every(n => n > FREE && n < 256)); });
test('süreler: aynısı üstüne eklenir, büyüğü hemen işler, küçüğün kalan günü arkasını bekler', () => {
  const T = 1e9, at = (size, day) => ({ size, at: T + day * DAY }), days = (list, now) => timeline(list, T + now * DAY).map(q => [q.size, (q.until - T) / DAY]);
  assert.deepEqual(days([], 0), []); assert.deepEqual(days([at(12, 0)], 29.5), [[12, 30]]); assert.deepEqual(days([at(12, 0)], 30), []); assert.deepEqual(days([at(12, 0), at(12, 10)], 10), [[12, 60]]); assert.deepEqual(days([at(12, 0), at(12, 40)], 40), [[12, 70]], 'arada boş geçen gün sayılmaz');
  const mix = [at(12, 0), at(100, 10)]; assert.deepEqual(days(mix, 10), [[100, 40], [12, 60]]); assert.deepEqual(days(mix, 39), [[100, 40], [12, 60]]); assert.deepEqual(days(mix, 45), [[12, 60]]); assert.deepEqual(days(mix, 60), []);
  assert.deepEqual(days([at(100, 0), at(12, 5)], 5), [[100, 30], [12, 60]], 'büyüğü işlerken alınan küçük boşa akmaz'); assert.deepEqual(days([at(12, 0), at(30, 5), at(100, 10), at(30, 12)], 12), [[100, 40], [30, 95], [12, 120]]);
});

online('geçişsiz oda beş kişiliktir; telefonun istediği büyüklük sayılmaz', async s => {
  const a = await s.phone(NEW), { code } = await brim(s, a, 5); a.send({ t: 'create', size: 100, room: 100, pass: { size: 100 } }); const room = await a.next('room'); assert.notEqual(room.code, code); assert.equal(room.size, 5); assert.deepEqual([a.me.pass.free, a.me.pass.size, a.me.pass.until, a.me.pass.list], [5, 5, 0, []]); assert.equal((await s.api('GET', '/health')).room, 5);
  const L = await phones(s, 5); for (const p of L.slice(0, 4)) await p.join(room.code); a.send({ t: 'size', size: 12 }); assert.equal((await a.next('no')).why, 'bad'); assert.equal((await refused(L[4], room.code)).why, 'full');
  L[4].send({ t: 'join', code: 'KARTE', again: true, open: false, size: 100, owner: a.user.id }); assert.equal((await L[4].next('room')).size, 5, 'yenilenen sunucuya "eskiden büyüktü" demek de yetmez');
});
online('altıncı kişi giremeyince yalnız sahibi duyar, art arda denense de yarım dakikada bir', async s => {
  const a = await s.phone(NEW), { code, L } = await brim(s, a, 5); await a.next('knock'); assert.equal((await refused(L[4], code)).why, 'full'); await sleep(50); assert.equal(a.got.filter(m => m.t === 'knock').length, 1); assert.ok(L.every(p => !p.got.some(m => m.t === 'knock')));
  const old = await s.phone(), r = await old.create(); for (const p of L.slice(0, 4)) await p.join(r.code); assert.equal((await refused(L[4], r.code)).why, 'full'); await sleep(50); assert.ok(!old.got.some(m => m.t === 'knock'), 'eski oyun bilmediği iletiyi almaz');
});
online('geçişle oda 12 kişiliktir', async s => { const a = await s.phone(NEW); await give(s, a, 'room_m'); assert.equal((await a.next('pass')).pass.size, 12); await brim(s, a, 12); });
online('geçişle oda 30 kişiliktir', async s => { const a = await s.phone(NEW); await give(s, a, 'room_l'); await brim(s, a, 30); });
online('geçişle oda 100 kişiliktir: herkese yakını sık, uzağı seyrek gider; yarış on altı kişiyle kalkar', async s => {
  const a = await s.phone(NEW); await give(s, a, 'room_xl'); const { L } = await brim(s, a, 100), all = [a, ...L.slice(0, 99)]; await a.sync(); all.forEach((p, i) => { p.at = { x: i * 2, z: 0 }; }); let on = true; const ride = (async () => { while (on) { for (const p of all) p.pose(p.at); await sleep(1000 / RATE); } })();
  try { await until(() => a.seats.size === 99, () => 'görülen: ' + a.seats.size, 15000); await sleep(1500); const n = new Map(), set = a.seats.set.bind(a.seats); a.seats.set = (k, v) => { n.set(k, (n.get(k) || 0) + 1); return set(k, v); }; a.packets = a.bytes = 0; const t = performance.now(); await sleep(3000); const secs = (performance.now() - t) / 1000, beats = a.packets / secs; assert.equal(n.size, 99, 'uzaktaki de gelir'); assert.ok(beats < RATE + 1.5); assert.ok(a.bytes / secs < 9000, `saniyede ${a.bytes / secs} bayt`); const near = n.get(all[1].room.seat), far = n.get(all[90].room.seat); assert.ok(near > far * 3, `yakın ${near}, uzak ${far}`); } finally { on = false; await ride; }
  a.send({ t: 'race', course: COURSE, all: true }); const { race } = await a.next('race'); assert.deepEqual([race.phase, race.riders.length], ['count', SEATS]); assert.deepEqual(race.riders.map(q => q.s).sort((x, y) => x - y), Array.from({ length: SEATS }, (_, i) => i), 'önerenin yanındakiler');
});
online('son yere iki kişi aynı anda basar: biri girer, öteki dolu yanıtını alır', async s => {
  const a = await s.phone(NEW), { code } = await a.create(), L = await phones(s, 5); for (const p of L.slice(0, 3)) await p.join(code); const two = L.slice(3); for (const p of two) p.send({ t: 'join', code }); const got = await until(() => { const r = two.map(p => p.got.find(m => m.t === 'room' || m.t === 'no')); return r.every(Boolean) && r; }); assert.deepEqual(got.map(m => m.t).sort(), ['no', 'room']); assert.equal(got.find(m => m.t === 'no').why, 'full'); assert.equal(got.find(m => m.t === 'room').count, 5);
});
online('oda açıkken alınan geçiş hemen işler; bitince kimse atılmaz, yenisi de giremez, sonraki oda beş kişiliktir', async s => {
  const a = await s.phone(NEW), { code, L } = await brim(s, a, 5), user = await give(s, a, 'room_m'); assert.equal((await L[0].next('size')).size, 12); for (const p of await phones(s, 3)) await p.join(code); assert.equal((await L[4].join(code)).count, 9);
  await s.app.db.run('UPDATE receipt SET at = ? WHERE user = ?', unix() - TERM + 2, user); await s.app.rooms.passed(user); assert.equal((await L[0].next('size')).size, 5, 'süre dolunca odadakiler duyar'); assert.equal((await s.app.rooms.live()), 9); const late = await s.phone(NEW), no = await refused(late, code); assert.deepEqual([no.why, no.size, no.count], ['full', 5, 9]);
  L[1].drop(); await L[0].next('in', m => m.r.lost); assert.equal((await refused(late, code)).why, 'full', 'kopanın yeri de verilmez: oda hâlâ beşten kalabalık'); const back = await s.phone({ ...NEW, user: L[1].user, back: true }); assert.equal((await back.next('room')).code, code, 'kopan kendi yerine döner'); assert.equal((await a.create()).size, 5); assert.deepEqual((await s.api('GET', '/api/purchases', undefined, a.user.token)).pass.list, []);
});
online('üst üste alınan ve büyüğüne geçilen süreler hesapta görünür', async s => {
  const a = await s.phone(NEW), now = unix(); await give(s, a, 'room_m', 10 * DAY); await give(s, a, 'room_m'); let { pass } = await s.api('GET', '/api/purchases', undefined, a.user.token); assert.equal(pass.size, 12); assert.ok(Math.abs(pass.until - now - 50 * DAY) < 5); await give(s, a, 'room_xl'); ({ pass } = await s.api('GET', '/api/purchases', undefined, a.user.token)); assert.deepEqual(pass.list.map(q => [q.size, Math.round((q.until - now) / DAY)]), [[100, 30], [12, 80]]); assert.equal((await a.create()).size, 100);
});
online('geçiş yalnız sahibinin odasında işler: gelenin geçişi odayı büyütmez, sahip kendi isteğiyle gidince on dakika durur', async s => {
  const a = await s.phone(NEW), b = await s.phone(NEW), c = await s.phone(NEW), { code } = await a.create(); await give(s, b, 'room_l'); assert.equal((await b.join(code)).size, 5); const big = await b.create(); assert.equal(big.size, 30); await a.join(big.code); await c.join(big.code); b.send({ t: 'leave' }); assert.equal((await a.next('owner')).s, a.room.seat); await sleep(50); assert.ok(!a.got.some(m => m.t === 'size'), 'geçiş sahibini bekler');
  const back = await b.join(big.code); assert.deepEqual([back.size, back.owner], [30, back.seat], 'dönünce oda yine onundur'); b.send({ t: 'leave' }); await b.create(); assert.equal((await a.next('size')).size, 5, 'yeni oda açınca eskisi beşe iner');
});
online('bir geçiş tek odayı büyütür: içindeyken yenisini kuranın bıraktığı oda hemen beşe iner', async s => {
  const a = await s.phone(NEW), L = await phones(s, 7); await give(s, a, 'room_l'); const { code } = await a.create(); for (const p of L.slice(0, 6)) await p.join(code); a.send({ t: 'create' }); const next = await a.next('room'); assert.equal(next.size, 30); assert.notEqual(next.code, code); assert.equal((await L[0].next('size')).size, 5); assert.equal((await refused(L[6], code)).why, 'full');
  a.send({ t: 'join', code: 'KARTE', again: true, open: false }); assert.equal((await a.next('room')).size, 30); assert.equal((await s.app.rooms.stats()).rooms, 2, 'boş kalan oda kapanır');
});
online('kopan geçiş sahibinin yeri dolu odada da durur', async s => {
  const a = await s.phone(NEW); await give(s, a, 'room_m'); const { code, L } = await brim(s, a, 12); a.drop(); await L[0].next('in', m => m.r.lost); assert.equal((await refused(L[11], code)).why, 'full'); const again = await s.phone({ ...NEW, user: a.user }); await L[0].next('owner'); assert.equal((await refused(L[11], code)).why, 'full', 'oyunu kapanıp açılanın yeri boş tutulur'); const r = await again.join(code); assert.deepEqual([r.size, r.count, r.owner], [12, 12, r.seat]);
});
online('misafirin aldığı geçiş kayıtta kalır, girdiği hesaba geçer; hesap silinince biter', async s => {
  const a = await s.phone(NEW), pass = async token => (await s.api('GET', '/api/purchases', undefined, token)).pass?.size; await give(s, a, 'room_m'); await s.api('POST', '/api/register', { name: 'Kurucu', password: PASS }, a.user.token); assert.equal(await pass(a.user.token), 12);
  const g = await s.phone(NEW), mates = await phones(s, 8); await give(s, g, 'room_l'); const { code } = await g.create(); for (const p of mates.slice(0, 7)) await p.join(code); const { token } = await s.api('POST', '/api/login', { name: 'Kurucu', password: PASS }, g.user.token); assert.equal((await g.next('bye')).why, 'account'); assert.equal(await pass(token), 30, 'iki geçiş bir hesaptadır');
  await a.next('bye').catch(() => {}); const me = await s.phone({ ...NEW, user: { token } }), r = await me.join(code, { again: true }); assert.deepEqual([r.size, r.owner], [30, r.seat], 'açık odası onu beklemiştir'); await mates[7].join(code);
  await s.api('POST', '/api/delete', { password: PASS }, token); assert.equal((await mates[0].next('size')).size, 5); assert.equal((await s.api('GET', '/api/purchases', undefined, token)).status, 401); assert.ok(await s.app.db.get('SELECT 1 FROM receipt WHERE user IS NULL'), 'makbuz kullanılmış kalır');
});
online('sunucu yenilenince geçişli oda, sahibi dönmeden de eski yeriyle kurulur', async s => {
  const a = await s.phone(NEW); await give(s, a, 'room_m'); const { code, L } = await brim(s, a, 12); await s.app.rooms.close('restart'); await until(() => L[0].closed && a.closed); const back = await Promise.all(L.slice(0, 11).map(p => s.phone({ ...NEW, user: p.user }))); for (const p of back) assert.equal((await p.join(code, { again: true, open: false, owner: p.user.id })).size, 12);
  const no = await refused(await s.phone(NEW), code); assert.equal(no.why, 'full', 'sahibinin yeri boş durur'); const own = await s.phone({ ...NEW, user: a.user }), r = await own.join(code, { again: true }); assert.deepEqual([r.count, r.owner], [12, r.seat]); for (const p of [own, ...back]) p.send({ t: 'leave' }); await until(async () => !(await s.app.rooms.stats()).rooms); const x = await s.phone(NEW); assert.equal((await x.join(code, { again: true })).size, 5, 'boşalan oda unutulur');
});
online('eski oyun: beş ve on iki kişilik odaya girer, dolusunda "full" duyar; kalabalık odada sürümü eskidir', async s => {
  const old = await s.phone(), a = await s.phone(NEW), { code } = await brim(s, a, 5); assert.equal((await refused(old, code)).why, 'full'); await give(s, a, 'room_m'); assert.equal((await old.join(code)).size, 12); await give(s, a, 'room_l'); await sleep(50); assert.equal((await s.app.rooms.live()), 7); const more = await phones(s, SEATS - 6); for (const p of more) await p.join(code); assert.equal((await refused(await s.phone(NEW), code)).size, SEATS, 'eski oyun içerideyken on altıyı geçmez'); old.send({ t: 'leave' }); assert.equal((await more[0].next('size')).size, 30); assert.equal((await refused(old, code)).why, 'map');
});
online('deneme sunucusunda geçişsiz oda da büyüktür', async s => { const a = await s.phone(NEW), r = await a.create(); assert.deepEqual([r.size, a.me.pass.free, a.me.pass.size], [30, 30, 30]); for (const p of await phones(s, 7)) await p.join(r.code); const old = await s.phone(); assert.equal((await old.create()).size, SEATS); await give(s, a, 'room_m'); assert.equal((await a.next('pass')).pass.size, 30); assert.equal((await s.api('GET', '/health')).room, 30); }, { room: 30 });
online('bilinmeyen deneme ayarı sayılmaz', async s => { assert.equal((await (await s.phone(NEW)).create()).size, 5); }, { room: 7 });

online('oyunun kendisi: geçiş, odanın yeri ve dolu odanın sözü; kalabalıkta en yakınlar çizilir, ötekiler haritada nokta', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    a.net.enter({ t: 'create' }); await inside(a); const { code } = a.net.room; assert.deepEqual([a.net.room.size, a.net.account.pass.size], [5, 5]); const map = [...(await s.people())][0].map, crew = await phones(s, 33, { ...NEW, map }); for (const p of crew.slice(0, 4)) await p.join(code);
    b.net.enter({ t: 'join', code }); await until(() => b.no().length); assert.deepEqual([b.no(), b.net.phase], [['full'], 'off']); const { why, more } = b.said.find(e => e.what === 'no'); assert.equal(sentence(why, more), 'The room is full. It holds 5 riders.'); await until(() => a.net.room.knock === true, 'sahibi duydu'); assert.ok(a.said.some(e => e.what === 'knock'));
    await give(s, { user: { token: a.net.account.me.token } }, 'room_xl'); await until(() => a.net.room.size === 100 && a.net.account.pass.size === 100); assert.ok(a.said.some(e => e.what === 'size') && a.said.some(e => e.what === 'pass')); assert.equal(a.net.room.knock, false); assert.ok(a.net.account.pass.until > unix() + 29 * DAY); for (const p of crew.slice(4)) await p.join(code); await until(() => a.net.riders.size === 33); assert.equal(a.net.count, 34);
    await Promise.all(crew.map(p => p.sync())); const ride = setInterval(() => crew.forEach((p, i) => p.pose({ x: (i + 1) * 5 })), 100); try { await until(() => a.net.near.size === BESIDE && Math.max(...[...a.net.near.values()].map(r => (r.track.n ? r.track.at(0).x : 999))) <= (BESIDE + 1) * 5, 'en yakınlar', 9000); await until(() => a.net.dots?.length === 33 - BESIDE, () => 'nokta: ' + a.net.dots?.length); assert.ok(a.net.dots.every(q => q.x > BESIDE * 4)); } finally { clearInterval(ride); }
  } finally { a.stop(); b.stop(); }
});

test('yayındaki veritabanı (5. adım) yeni sunucuyla açılır: eski makbuzlar ve kayıtlar durur, geçiş yazılabilir', async () => {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite'), { mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path'), { STEPS } = await import('../server/src/schema.js'), { openDb } = await import('../server/src/db.js'), { createPasses } = await import('../server/src/passes.js'), dir = mkdtempSync(join(tmpdir(), 'gecis-')), file = join(dir, 'j.db'); try {
    assert.ok(STEPS[4].includes('ALTER TABLE save ADD COLUMN v') && STEPS.findIndex(q => q.includes('ADD COLUMN void')) > 4, 'yazılmış adımın sırası değişmez'); const d = new DatabaseSync(file); for (const q of STEPS.slice(0, 5)) d.exec(q);
    d.exec("PRAGMA user_version = 5; INSERT INTO user (id, pub, name, key, made, seen) VALUES (1, 'a', 'Milo', 'milo', 1, 1); INSERT INTO save (user, rev, at, money, time, body, v) VALUES (1, 3, 1, 77, 5, '{}', 4); INSERT INTO receipt (hash, user, item, at) VALUES ('eski', 1, 'coins_s', 1)"); d.close();
    const db = openDb(file); assert.deepEqual({ ...db.get('SELECT rev, money, v FROM save') }, { rev: 3, money: 77, v: 4 }); assert.deepEqual({ ...db.get('SELECT item, void FROM receipt') }, { item: 'coins_s', void: 0 }); const P = createPasses({ db }); assert.equal(P.of(1).size, 5); db.run('INSERT INTO receipt (hash, user, item, at) VALUES (?, 1, ?, ?)', 'yeni', 'room_l', unix()); assert.equal(P.of(1).size, 30); P.note(1, 'KARTE'); assert.equal(P.hostOf('KARTE'), 1); db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
