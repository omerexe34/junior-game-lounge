// Odanın sahibi: saati ve havayı yalnız o seçer; eski oyun da aynı göğü görür; yeni oyun eski sunucuda bozulmaz
import assert from 'node:assert/strict'; import test from 'node:test';
import { WebSocketServer } from 'ws';
import { hourAt } from '../src/net/clock.js';
import { createWeather } from '../src/game/weather.js';
import { online, sleep, until } from './online-yardim.mjs';
import { game, inside, other, pair } from './online-oyuncu.mjs';

const NEW = { can: { sky: true } }, sun = (h = 9) => { const e = { hour: h, flowing: true, set: [], setHour(v, hold = false) { e.flowing = !hold; if (v != null) { e.hour = v; e.set.push(v); } } }; return e; }, apart = (a, b) => Math.min(Math.abs(a - b), 24 - Math.abs(a - b));

online('odayı kuran sahibidir: seçtiği an herkese gider, başkasınınki geri çevrilir', async s => {
  const a = await s.phone(NEW), b = await s.phone(NEW), old = await s.phone(), room = await a.create({ hour: 10 }); assert.deepEqual([room.owner, room.hold, room.rain], [0, false, 'auto']); assert.equal((await b.join(room.code)).owner, 0); await old.join(room.code);
  for (const m of [{ rain: 'dry' }, { hour: 22 }, { run: true }]) { b.send({ t: 'sky', ...m }); assert.deepEqual((({ to, why }) => [to, why])(await b.next('no')), ['sky', 'not_owner']); }
  a.send({ t: 'sky', hour: 22 }); for (const p of [a, b]) { const m = await p.next('sky'); assert.deepEqual([m.hour, m.hold, m.rain], [22, true, 'auto']); assert.equal(hourAt(m.hour, 9e6 - m.at), 22, 'duran saat'); }
  const again = await old.next('room'); assert.equal(hourAt(again.hour, again.now + 36e5 - again.at), 22, 'eski oyunda da saat durur'); assert.deepEqual([again.seat, again.riders.length, again.back], [2, 3, true]);
  a.send({ t: 'sky', rain: 'rain' }); assert.deepEqual([(await b.next('sky')).rain, (await a.next('sky')).hour], ['rain', 22]); a.send({ t: 'sky', run: true }); const run = await b.next('sky'); assert.deepEqual([run.hold, run.rain, run.hour], [false, 'rain', 22]); assert.ok(hourAt(run.hour, 75e3) > 22.9, 'gece akar');
  for (const m of [{ hour: 24 }, { hour: '8' }, { hour: null }, { rain: 'kar' }, { rain: 1 }]) { a.send({ t: 'sky', ...m }); assert.equal((await a.next('no')).why, 'bad'); } for (let i = 0; i < 9; i++) a.send({ t: 'sky', rain: 'dry' }); assert.equal((await a.next('no')).why, 'slow');
});
online('açık odada kimse seçemez', async s => { const a = await s.phone(NEW); assert.deepEqual((({ owner, hold, rain }) => [owner, hold, rain])(await a.quick({ rain: 'rain', hold: true })), [-1, false, 'auto']); a.send({ t: 'sky', rain: 'dry' }); assert.equal((await a.next('no')).why, 'not_owner'); });
online('sahip temelli çıkınca odada en uzun duran sahip olur, kopan bekler', async s => {
  const [a, b, c] = [await s.phone(NEW), await s.phone(NEW), await s.phone(NEW)], { code } = await a.create(); await b.join(code); await c.join(code); a.drop(); await b.next('in', m => m.r.lost); assert.ok(!b.got.some(m => m.t === 'owner'), 'kopan sahibin yeri durur');
  const back = await s.phone({ ...NEW, user: a.user, back: true }); assert.equal((await back.next('room')).owner, 0); back.send({ t: 'leave' }); assert.equal((await b.next('owner')).s, 1); assert.equal((await c.next('owner')).s, 1); c.send({ t: 'sky', rain: 'dry' }); assert.equal((await c.next('no')).why, 'not_owner'); b.send({ t: 'sky', rain: 'dry' }); assert.equal((await c.next('sky')).rain, 'dry');
  assert.equal((await back.join(code)).owner, 1, 'geri gelen sahipliğini geri almaz');
});
online('yenilenen sunucuda oda aynı gökle kurulur, eski sahibi dönünce yine onundur', async s => {
  const a = await s.phone(NEW), b = await s.phone(NEW), room = await b.join('KARTE', { again: true, owner: a.user.id, hour: 8, hold: true, rain: 'dry' }); assert.deepEqual([room.owner, room.hour, room.hold, room.rain], [0, 8, true, 'dry']); assert.equal((await a.join('KARTE', { again: true })).owner, 1); assert.equal((await b.next('owner')).s, 1);
});

online('oyunda: odadaki herkes aynı göğü görür, çıkınca kendi saati geri gelir', async s => {
  const ea = sun(9), eb = sun(16), a = await game(s.port, { env: ea }), b = await game(s.port, { env: eb }); try {
    await pair(a, b); await until(() => a.net.sky && b.net.sky && apart(eb.hour, 9) < 0.1, 'odanın saati gelmedi'); assert.deepEqual([a.net.sky.mine, b.net.sky.mine], [true, false]); b.net.setSky({ rain: 'rain' }); await until(() => b.said.some(e => e.what === 'no' && e.to === 'sky' && e.why === 'not_owner'));
    a.net.setSky({ hour: 22 }); await until(() => [ea, eb].every(e => e.hour === 22 && !e.flowing), 'gece ikisine de gelmedi'); a.net.setSky({ rain: 'rain' }); await until(() => [a, b].every(g => g.net.sky.rain === 'rain'));
    const sky = g => { const w = createWeather({ mode: () => 'sunny', shared: () => g.net.sky?.rain, clock: () => g.net.clock.now() }); for (let i = 0; i < 900; i++) w.update(1 / 30); return [w.cloud, w.rain, w.wet].map(v => +v.toFixed(3)); }; assert.deepEqual(sky(a), sky(b)); assert.deepEqual(sky(a), [1, 0.9, 1], 'kendi ayarı odada geçmez');
    a.net.setSky({ run: true }); await until(() => ea.flowing && eb.flowing); b.net.leave(); assert.ok(apart(eb.hour, 16) < 0.1, `kendi saati: ${eb.hour}`); assert.ok(eb.flowing); assert.equal(b.net.sky, null); await until(() => a.net.riders.size === 0);
    b.net.enter({ t: 'join', code: a.net.room.code }); await inside(b); a.net.leave(); await until(() => b.net.sky?.mine, 'sahiplik geçmedi'); assert.ok(b.said.some(e => e.what === 'owner' && e.mine));
  } finally { a.stop(); b.stop(); }
});

test('yeni oyun, bunu bilmeyen eski sunucuda: kimse seçemez, saat eskisi gibi akar', async () => {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' }); await new Promise(ok => wss.once('listening', ok)); const got = []; // 2.12'nin yanıtları: owner, hold, rain yok
  wss.on('connection', ws => ws.on('message', (d, bin) => { if (bin) { if (d[0] !== 3) return; const b = Buffer.alloc(13); d.copy(b, 0, 0, 5); b[0] = 4; b.writeDoubleLE(performance.now(), 5); return ws.send(b); } const m = JSON.parse(d); got.push(m); const say = o => ws.send(JSON.stringify(o)); if (m.t === 'hello') say({ t: 'hello', me: { id: 'ben', name: 'Ben', guest: true }, now: 0, online: 1 }); else if (m.t === 'create') say({ t: 'room', code: 'KARTE', open: false, seat: 0, hour: 12, at: Math.round(performance.now()), now: Math.round(performance.now()), tick: { every: 83, at: 0, pack: 1 }, riders: [{ s: 0, id: 'ben', name: 'Ben', wear: {}, away: false, lost: false }], race: null, back: false }); }));
  const { port } = wss.address(), env = sun(9), g = await game(port, { env, fetch: async u => new Response(JSON.stringify(String(u).includes('/health') ? { ok: true, game: 'junior-freeride', protocol: 1, version: '1', riders: 0, rooms: 0 } : { token: 'x'.repeat(43), id: 'ben', name: 'Ben', guest: true }), { headers: { 'content-type': 'application/json' } }) });
  try { g.net.enter({ t: 'create' }); await inside(g); await until(() => g.net.sky && apart(env.hour, 12) < 0.1); assert.deepEqual([g.net.sky.mine, g.net.sky.rain, g.net.sky.hold, env.flowing], [false, 'auto', false, true]); await sleep(50); } finally { g.stop(); wss.close(); for (const c of wss.clients) c.terminate(); }
});
