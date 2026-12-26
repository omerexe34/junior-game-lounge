import test from 'node:test'; import assert from 'node:assert/strict';
import { hourAt } from '../src/net/clock.js';
import { PROTOCOL, RATE, SEATS } from '../src/net/codec.js';
import { readWear } from '../server/src/rooms.js';
import { PASS, sleep, start, until } from './online-yardim.mjs';

test('hızlı oyun: herkes aynı odada buluşur, birbirini aynı saatte görür', async () => {
  const s = await start(), a = await s.phone(), b = await s.phone({ wear: { bike: 'x', paint: { main: '#ff8800' } } }), ra = await a.quick({ hour: 9.5 }), rb = await b.quick({ hour: 3 }); assert.equal(ra.code, rb.code); assert.match(ra.code, /^[ABCDEFGHJKMNPRSTWXYZ]{5}$/); assert.deepEqual([ra.seat, rb.seat, rb.hour, rb.at, ra.open], [0, 1, 9.5, ra.at, true]);
  assert.deepEqual(rb.riders.map(r => r.id), [a.user.id, b.user.id]); const seen = await a.next('in'); assert.deepEqual([seen.r.name, seen.r.wear], [b.user.name, { bike: 'x', paint: { main: '#ff8800' } }]);
  await a.sync(); await b.sync(); a.pose({ x: 12.34, y: 5, z: -7, vx: 8, stairs: true }); const q = await until(() => b.seats.get(0)); assert.deepEqual([q.x, q.y, q.z, q.vx, q.stairs], [12.34, 5, -7, 8, true]); assert.ok(Math.abs(q.t - a.clock.now()) < 1500 && q.t <= b.clock.now() + 30, 'durumun anı iki telefonda da aynı saattedir'); assert.equal(a.seats.size, 0, 'kendi durumu geri gelmez'); await s.stop();
});
test('özel oda: kodla girilir, hızlı oyun oraya düşmez, boşalınca kaybolur', async () => {
  const s = await start(), a = await s.phone(), b = await s.phone(), c = await s.phone(), room = await a.create(); assert.equal(room.open, false); assert.notEqual((await c.quick()).code, room.code); assert.equal((await b.join(room.code.toLowerCase())).code, room.code); b.send({ t: 'join', code: 'ZZZZZ' }); assert.equal((await b.next('no')).why, 'no_room'); for (const code of ['', null, 'ZZZZZZ', '__proto__', {}, 48]) { b.send({ t: 'join', code }); assert.equal((await b.next('no')).why, 'no_room'); }
  a.send({ t: 'leave' }); assert.deepEqual([(await b.next('out')).s, s.app.rooms.stats().rooms], [0, 2]); b.send({ t: 'leave' }); await until(() => s.app.rooms.stats().rooms === 1); a.send({ t: 'join', code: room.code }); assert.equal((await a.next('no')).why, 'no_room'); await s.stop();
});
test('hızlı oyun en kalabalık odayı doldurur, dolunca yenisini açar', async () => {
  const s = await start(), all = []; for (let i = 0; i < SEATS + 2; i++) all.push(await s.phone()); const lone = await all[0].quick(), other = await all[1].quick({ not: lone.code }); assert.notEqual(lone.code, other.code); assert.equal((await all[2].quick({ not: lone.code })).code, other.code);
  for (let i = 3; i < 3 + SEATS - 2; i++) assert.equal((await all[i].quick()).code, other.code, 'kalabalık olan'); assert.deepEqual([...new Set(all.slice(1, 1 + SEATS).map(p => p.room.seat))].length, SEATS); assert.equal((await all[SEATS + 1].quick()).code, lone.code); all[SEATS + 1].send({ t: 'join', code: other.code }); assert.equal((await all[SEATS + 1].next('no')).why, 'full'); await s.stop();
});
test('oyunun ayrı sürümleri aynı odaya girmez', async () => { const s = await start(), a = await s.phone({ map: 'm1' }), b = await s.phone({ map: 'm2' }), room = await a.quick(); assert.notEqual((await b.quick()).code, room.code); b.send({ t: 'join', code: room.code }); assert.equal((await b.next('no')).why, 'map'); await s.stop(); });

test('durum: vuruşta bir ileti, yakındaki hep, uzaktaki seyrek, değişmeyen hiç gelmez', async () => {
  const s = await start(), a = await s.phone(), near = await s.phone(), far = await s.phone(); await a.quick(); await near.quick(); await far.quick(); a.pose(); await sleep(100); let on = true; const feed = (async () => { while (on) { near.pose({ x: 5 }); far.pose({ x: 400 }); await sleep(30); } })(); await until(() => a.seats.size === 2);
  let n = 0, f = 0; const count = a.seats.set.bind(a.seats); a.seats.set = (k, v) => { if (k === 1) n++; else f++; return count(k, v); }; a.packets = 0; const t = performance.now(); await sleep(1500); const secs = (performance.now() - t) / 1000; on = false; await feed; assert.ok(a.packets / secs <= RATE + 1.5, `saniyede ${a.packets / secs} ileti`); assert.ok(n / secs > RATE * 0.6 && f / secs < RATE / 2 && f > 1, `yakın ${n}, uzak ${f}`);
  await sleep(500); a.packets = 0; await sleep(400); assert.equal(a.packets, 0, 'kimse kımıldamıyorsa ileti yok'); await s.stop();
});
test('sonradan giren, duranları da hemen görür', async () => { const s = await start(), a = await s.phone(), b = await s.phone(); await a.quick(); a.pose({ x: 300, z: 9, still: true }); await sleep(250); await b.quick(); const q = await until(() => b.seats.get(0)); assert.deepEqual([q.x, q.z, q.still], [300, 9, true]); await s.stop(); });
test('saati şaşmış telefonun durumu bugüne çekilir, haritanın dışı yok sayılır', async () => {
  const s = await start(), a = await s.phone(), b = await s.phone(); await a.quick(); await b.quick(); await b.sync(); a.pose({ t: b.clock.now() - 20000, x: 1 }); let q = await until(() => b.seats.get(0)); assert.ok(Math.abs(q.t - b.clock.now()) < 1500); a.pose({ x: 70000 }); await sleep(200); assert.equal(b.seats.get(0).x, 1); await s.stop();
});

test('kopan sürücünün yeri durur; dönünce aynı odada aynı yerdedir', async () => {
  const s = await start(), a = await s.phone(), b = await s.phone(), { code } = await a.create(); await b.join(code); a.pose({ x: 3 }); await until(() => b.seats.get(0)); a.drop(); assert.equal((await b.next('in', m => m.r.s === 0)).r.lost, true); const again = await s.phone({ user: a.user, back: true }); const room = await again.next('room'); assert.deepEqual([room.code, room.seat, room.back], [code, 0, true]); assert.equal((await b.next('in', m => m.r.s === 0)).r.lost, false);
  b.pose({ x: 8 }); assert.equal((await until(() => again.seats.get(1))).x, 8); again.drop(); await b.next('in', m => m.r.lost); const fresh = await s.phone({ user: a.user }); assert.equal((await b.next('out')).s, 0, 'yeni açılan oyun eski yerinden kalkar'); await sleep(50); assert.ok(!fresh.got.some(m => m.t === 'room')); await s.stop();
});
test('dolu odada yeri tutulan kopmuş oyuncu yeni gelene yer verir', async () => { const s = await start(), all = []; for (let i = 0; i < SEATS + 1; i++) all.push(await s.phone()); const { code } = await all[0].create(); for (let i = 1; i < SEATS; i++) await all[i].join(code); all[5].drop(); await all[0].next('in', m => m.r.lost); assert.equal((await all[SEATS].join(code)).seat, 5); assert.equal((await all[0].next('out')).why, 'lost'); await s.stop(); });
test('aynı hesap ikinci telefonda açılınca birincisi kapanır', async () => { const s = await start(), a = await s.phone(), { code } = await a.create(), b = await s.phone({ user: a.user, back: true }); assert.equal((await a.next('bye')).why, 'elsewhere'); await until(() => a.closed); assert.equal(a.closed[1], 'elsewhere'); assert.equal((await b.next('room')).code, code); assert.equal(s.app.rooms.live(), 1); await s.stop(); });
test('sunucu yeniden başlayınca oda aynı kodla yeniden kurulur', async () => {
  const s = await start(), a = await s.phone(), b = await s.phone(); a.send({ t: 'join', code: 'KARTE', again: true, open: true, hour: 12 }); const room = await a.next('room'); assert.deepEqual([room.code, room.open, room.hour], ['KARTE', true, 12]); assert.equal((await b.join('KARTE', { again: true })).seat, 1); b.send({ t: 'join', code: 'FFAGS', again: true }); await b.next('room'); b.send({ t: 'join', code: 'PENES1', again: true }); assert.equal((await b.next('no')).why, 'no_room'); await s.stop();
});
test('arka plana giden telefona durum gitmez, dönünce hemen gider', async () => { const s = await start(), a = await s.phone(), b = await s.phone(); await a.quick(); await b.quick(); a.send({ t: 'away', on: true }); assert.equal((await b.next('in', m => m.r.away)).r.s, 0); b.pose({ x: 4 }); await sleep(250); assert.equal(a.packets, 0); a.send({ t: 'away', on: false }); assert.equal((await until(() => a.seats.get(1))).x, 4); assert.equal((await b.next('in')).r.away, false); await s.stop(); });

test('hazır sözler, kılık ve ad odadakilere ulaşır; sık yollanan geri döner', async () => {
  const s = await start(), a = await s.phone(), b = await s.phone(); await a.quick(); await b.quick(); a.send({ t: 'call', k: 2 }); assert.deepEqual(await b.next('call'), { t: 'call', s: 0, k: 2 }); for (let i = 0; i < 6; i++) a.send({ t: 'call', k: 0 }); assert.equal((await a.next('no')).why, 'slow'); for (const k of [-1, 6, '0', null]) a.send({ t: 'call', k }); assert.equal((await a.next('no', m => m.why === 'bad')).to, 'call');
  a.send({ t: 'wear', wear: { bike: 'yeni', fork: 3 } }); assert.deepEqual((await b.next('in')).r.wear, { bike: 'yeni', fork: 3 }); assert.equal((await s.api('POST', '/api/name', { name: 'Jackal' }, a.user.token)).name, 'Jackal'); assert.equal((await b.next('in')).r.name, 'Jackal'); assert.equal((await a.next('name')).name, 'Jackal'); await s.stop();
});
test('kılık yazı taşımaz', () => { for (const w of ['x', [], null, { a: 'merhaba dünya' }, { a: 'x'.repeat(41) }, { a: { b: { c: { d: 1 } } } }, { ['a b']: 1 }, JSON.parse('{"__proto__":{"x":1}}'), { constructor: 1 }, Object.fromEntries(Array.from({ length: 70 }, (_, i) => ['k' + i, 1])), { a: Array(80).fill(1) }]) assert.throws(() => readWear(w), /bad/, JSON.stringify(w)); assert.deepEqual(readWear({ bike: 'dere', paint: ['#fff', '#1747a6'], k: 0.5, off: null }), { bike: 'dere', paint: ['#fff', '#1747a6'], k: 0.5, off: null }); assert.deepEqual(readWear(undefined), {}); });

test('tanıtma: eski sürüm, geçersiz oturum, yasak ve dolu sunucu nedenini söyleyip kapanır', async () => {
  const s = await start({ max: 1 }), why = async m => { const p = await s.phone({ hello: false }); p.send({ t: 'hello', v: PROTOCOL, map: 'm1', token: p.user.token, ...m(p) }); const bye = await p.next('bye'); await until(() => p.closed); return bye; };
  assert.deepEqual(await why(() => ({ v: PROTOCOL + 1 })), { t: 'bye', why: 'version', v: PROTOCOL }); assert.equal((await why(() => ({ token: 'x'.repeat(43) }))).why, 'auth'); assert.equal((await why(() => ({ map: '../..' }))).why, 'bad'); assert.equal((await why(() => ({ wear: { a: 'b c' } }))).why, 'bad'); const g = await s.phone(); assert.equal((await why(() => ({}))).why, 'busy'); assert.equal((await why(p => { s.app.accounts.ban(s.app.accounts.who(p.user.token).id, 1); return {}; })).why, 'banned');
  s.app.accounts.ban(s.app.accounts.who(g.user.token).id); s.app.minute(); assert.equal((await g.next('bye')).why, 'banned'); await s.stop();
});
test('çıkış ve hesap silme odadan da çıkarır', async () => { const s = await start(), a = await s.phone(), b = await s.phone(); await a.quick(); await b.quick(); assert.equal((await s.api('POST', '/api/register', { name: 'Silinen', password: PASS }, a.user.token)).status, 200); assert.equal((await b.next('in', m => m.r.name === 'Silinen')).r.s, 0); assert.equal((await s.api('POST', '/api/delete', { password: PASS }, a.user.token)).status, 200); assert.equal((await a.next('bye')).why, 'deleted'); assert.equal((await b.next('out')).s, 0); await s.stop(); });

test('odanın saati: gündüz 300 saniyede bir saat, gece dört kat hızlı, gün döner', () => {
  assert.equal(hourAt(12, 0), 12); assert.ok(Math.abs(hourAt(12, 600e3) - 14) < 1e-9); assert.ok(Math.abs(hourAt(22, 75e3) - 23) < 1e-9); assert.ok(Math.abs(hourAt(23.5, 75e3) - 0.5) < 1e-9); assert.ok(Math.abs(hourAt(17.2, 4900.5e3 * 7 + 300e3) - 18.2) < 1e-4);
  let h = 17.2, t = 0; for (let i = 0; i < 6000; i++) { h = (h + 1 / 300 * (h >= 20.09 || h < 6.31 ? 4 : 1)) % 24; t += 1000; assert.ok(Math.abs(hourAt(17.2, t) - h) < 0.03 || Math.abs(hourAt(17.2, t) - h) > 23.9, `${t}: ${hourAt(17.2, t)} ${h}`); }
});
