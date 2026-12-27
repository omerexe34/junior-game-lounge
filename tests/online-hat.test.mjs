import assert from 'node:assert/strict'; import { describe, test } from 'node:test'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { WebSocketServer } from 'ws';
import { CALLS, PROTOCOL } from '../src/net/codec.js';
import { FREE } from '../server/src/passes.js';
import { loadoutOf } from '../src/net/wear.js';
import { sentence } from '../src/net/words.js';
import { game, inside, other, pair, sees, wire } from './online-oyuncu.mjs';
import { BULUT, COURSE, online, sleep, start, until } from './online-yardim.mjs';

/** Oyunun ağ yanı gerçek sunucuya karşı: src/net/index.js'ten yukarısı oyunun kendi kodudur. */
const lots = { timeout: 40000 }, close = (...all) => all.forEach(x => x.stop());

describe('hat', { concurrency: 5 }, async () => { // çoğu bekler: yan yana koşunca on saniye sürer
online('iki telefon: girince birbirini görür, giysisi gelir, 150 ms dolayında geriden akar, çıkınca kaybolur', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    a.store.data.loadout.bike = 'ida'; assert.equal(a.store.data.net, undefined, 'kimlik oyuncu istemeden alındı'); const code = await pair(a, b); assert.match(code, /^[A-Z]{5}$/); assert.ok(a.store.data.net.token); assert.equal(a.net.account.me.guest, true); assert.equal(loadoutOf(other(b).wear).bike, 'ida'); assert.equal(other(b).name, a.net.account.me.name);
    a.P.vel.z = 9; const gaps = []; b.frame = () => { const v = other(b)?.track.view; if (v && !v.hidden && v.speed > 5) gaps.push(a.P.pos.z - v.z); }; await sleep(2000); const late = gaps.slice(60).map(g => g / 9 * 1000).sort((x, y) => x - y), mid = late[late.length >> 1]; assert.ok(mid > 60 && mid < 260, 'gecikme ' + mid?.toFixed(0) + ' ms');
    a.store.gift('kartal'); a.store.equip('kartal'); await until(() => loadoutOf(other(b).wear).bike === 'kartal', 'yeni bisiklet karşıya gitmedi'); a.net.call(1); await until(() => other(b).call === 1); assert.ok(b.said.some(e => e.what === 'call' && e.k === 1));
    b.net.hide(other(b).id, true); a.net.call(0); await sleep(150); assert.equal(b.said.filter(e => e.what === 'call').length, 1, 'gizlenen oyuncunun sözü geldi'); const spot = other(b).track.behind(5); assert.ok(spot && a.P.pos.z - spot.z >= 4, 'arkasındaki yer bulunamadı');
    a.net.leave(); await until(() => b.net.riders.size === 0); assert.equal(a.net.phase, 'off'); assert.deepEqual([...a.no(), ...b.no()], []);
  } finally { close(a, b); }
});

online('çabuk katılma: ikinci oyuncu birincinin odasına düşer, "başka oda" deyince ayrılır', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    a.net.enter({ t: 'quick' }); await inside(a); b.net.enter({ t: 'quick' }); await inside(b); assert.equal(b.net.room.code, a.net.room.code); assert.ok(b.net.room.open); const { code } = b.net.room; b.net.enter({ t: 'quick', not: code }); await until(() => b.net.phase === 'in' && b.net.room.code !== code, 'başka odaya geçmedi'); await until(() => a.net.riders.size === 0);
    b.net.enter({ t: 'join', code: 'ZZZZZ' }); await until(() => b.no().length); assert.deepEqual(b.no(), ['no_room']); assert.equal(b.net.phase, 'in', 'girilemeyen oda eldekinden etti');
  } finally { close(a, b); }
});

online('art arda iki istek: ilki tutup ikincisi geri çevrilince oyun sunucunun koyduğu odadadır', async s => {
  const a = await game(s.port), b = await game(s.port), mine = async () => (await s.people()).find(r => r.id === a.net.account.me.id)?.code; try {
    a.net.enter({ t: 'create' }); await inside(a); const old = a.net.room.code; a.net.enter({ t: 'create' }); a.net.enter({ t: 'join', code: 'ZZZZZ' }); await until(() => a.no().length); await until(() => a.net.phase === 'in'); assert.notEqual(a.net.room.code, old); assert.equal(a.net.room.code, await mine()); assert.equal(a.said.filter(e => e.what === 'room').length, 2);
    b.net.enter({ t: 'join', code: a.net.room.code }); await inside(b); await until(() => a.net.riders.size === 1); a.net.enter({ t: 'create' }); a.net.enter({ t: 'join', code: b.net.room.code }); await until(() => a.net.phase === 'in' && a.net.room.code === b.net.room.code); await sleep(100); assert.equal(a.net.room.code, await mine()); assert.equal(a.net.riders.size, 1); assert.equal(b.net.riders.size, 1);
  } finally { close(a, b); }
});

online('duran bisiklet susar: saniyede 12 yerine iki saniyede bir yazar, karşıda kaybolmaz, kalkınca hemen akar', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    await pair(a, b); a.P.vel.z = 6; await until(() => sees(b)); let from = a.sent; await sleep(1500); const riding = (a.sent - from) / 1.5; assert.ok(riding > (BULUT ? 5 : 8) && riding < (BULUT ? 7 : 13), 'sürerken saniyede ' + riding.toFixed(1)); a.P.vel.z = 0; await sleep(300); from = a.sent; await sleep(4300); assert.ok(a.sent - from <= 3, 'dururken 4,3 saniyede ' + (a.sent - from)); assert.ok(sees(b), 'duran sürücü kayboldu'); const at = other(b).track.view.z; a.P.vel.z = 6; await until(() => other(b).track.view.z > at + 0.5, 'kalkışı görülmedi', 700);
  } finally { close(a, b); }
});

online('ağ 5 saniye susunca: oyun sürer, sürücü kaybolur, ağ gelince yeri, odası ve hareketi yerindedir', async s => {
  const w = await wire(s.port), a = await game(w.port), b = await game(s.port); try {
    await pair(a, b); a.P.vel.z = b.P.vel.z = 7; await until(() => sees(a) && sees(b)); const { seat } = a.net.room; w.hold(true); await until(() => a.net.weak, 'tıkanan hat fark edilmedi', 5500); await until(() => !sees(a) && !sees(b), 'susan sürücü kaybolmadı', 5500); await sleep(1000); w.hold(false);
    await until(() => a.net.phase === 'in' && !a.net.weak && sees(a) && sees(b), 'ağ gelince toparlanmadı', 4000); await sleep(600); const v = other(b).track.view; assert.ok(a.P.pos.z - v.z < 7 * 0.6, 'eski yerinde kaldı: ' + (a.P.pos.z - v.z).toFixed(1)); assert.equal(a.net.room.seat, seat); assert.deepEqual([...a.no(), ...b.no()], []);
  } finally { close(a, b); await w.close(); }
});

online('bağlantı 5 saniye kopunca: aralıkla dener, dönünce aynı yerine girer; karşıdaki kopuk görünür ama listeden düşmez', async s => {
  const w = await wire(s.port), a = await game(w.port), b = await game(s.port); try {
    await pair(a, b); a.P.vel.z = 7; await until(() => sees(b)); const { seat, code } = a.net.room, { id } = other(b); w.cut(); await until(() => a.net.phase === 'back' && other(b).lost); await sleep(5000); assert.equal(b.net.riders.size, 1); assert.ok(a.net.room, 'oda bırakıldı'); w.open();
    await until(() => a.net.phase === 'in' && sees(b) && !other(b).lost, 'dönemedi', 7000); assert.equal(a.net.room.seat, seat); assert.equal(a.net.room.code, code); assert.equal(other(b).id, id); assert.deepEqual([...a.no(), ...b.no()], []); assert.equal(b.said.filter(e => e.what === 'in' || e.what === 'out').length, 0, 'kopan sürücü gidip gelmiş gibi söylendi');
  } finally { close(a, b); await w.close(); }
});

test('sunucu gerçekten kapanıp açılınca: oyuncular aynı kimlikle, aynı kodlu odada buluşur; günün saati ve görüntü sürer', lots, async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'jf-')), 'j.db'); let s = await start({ file }); const { port } = s, a = await game(port), b = await game(port); try {
    const code = await pair(a, b), ids = [a, b].map(g => g.net.account.me.id); a.P.vel.z = 5; await until(() => sees(b)); await s.stop(); await until(() => a.net.phase === 'back' && b.net.phase === 'back'); await until(() => !sees(b)); s = null; s = await start({ file, port });
    await until(() => [a, b].every(g => g.net.phase === 'in' && g.net.riders.size === 1), 'buluşamadılar', 15000); assert.equal(a.net.room.code, code); assert.equal(b.net.room.code, code); assert.ok(!a.net.room.open); assert.deepEqual([a, b].map(g => g.net.account.me.id), ids); await until(() => sees(b), 'yeni saatle görünmedi'); assert.deepEqual([...a.no(), ...b.no()], []);
  } finally { close(a, b); await s?.stop(); }
});

test('sunucu hiç yokken: kısa sürede vazgeçer, bir kez söyler, kayda kimlik yazmaz, sonra susar', lots, async () => {
  const g = await game(9); try { g.net.enter({ t: 'quick' }); await until(() => g.net.phase === 'off' && g.net.why === 'net', 'vazgeçmedi'); assert.deepEqual(g.no(), ['net']); assert.ok(!g.store.data.net?.token); assert.equal((await g.net.look()).ok, false); assert.equal(g.net.state, 'off'); } finally { close(g); }
});

online('kapıda: dolu oda ve başka harita nedeniyle söylenir', async s => {
  const a = await game(s.port), b = await game(s.port, { map: 'b' }), c = await game(s.port); try {
    a.net.enter({ t: 'create' }); await inside(a); const { code } = a.net.room; b.net.enter({ t: 'join', code }); await until(() => b.no().length); assert.deepEqual(b.no(), ['map']); assert.equal(b.net.state, 'off', 'odasız kalan hat açık bırakıldı');
    const map = (await s.people())[0].map; await Promise.all(Array.from({ length: FREE - 1 }, async () => (await s.phone({ map })).join(code))); await until(() => a.net.riders.size === FREE - 1); c.net.enter({ t: 'join', code }); await until(() => c.no().length); assert.deepEqual(c.no(), ['full']); assert.equal(c.net.phase, 'off');
  } finally { close(a, b, c); }
});

online('eski sürüm: sunucu kendi sürümünü söyler, oyun bir kez sorar ve yalnız sürmeye devam eder', async s => {
  const a = await game(s.port, { v: PROTOCOL - 1 }); try { a.net.enter({ t: 'quick' }); await until(() => a.no().length); await sleep(900); assert.deepEqual(a.no(), ['version']); assert.equal(a.said.find(e => e.what === 'no').more.v, PROTOCOL); assert.equal(sentence('version', a.said.find(e => e.what === 'no').more), 'The server is being updated'); assert.equal(sentence('version', { v: PROTOCOL + 1 }), 'Update the game'); assert.equal(a.net.state, 'off'); assert.equal((await s.people()).length, 0); } finally { close(a); }
});

online('hükümsüz belirteç: misafir sessizce yenilenir; hesabın oturumu düşmüşse yerine misafir açılmaz, girmesi istenir', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    await a.net.account.guest(); const { id } = a.net.account.me; a.store.data.net.token = 'A'.repeat(43); a.net.enter({ t: 'create' }); await inside(a); assert.notEqual(a.net.account.me.id, id); assert.deepEqual(a.no(), []);
    await b.net.account.guest(); await b.net.account.register('Deniz48', 'mavi bisiklet 48'); b.store.data.net.token = "x' OR 1=1 --"; b.net.enter({ t: 'create' }); await until(() => b.no().length); assert.deepEqual(b.no(), ['auth']); assert.ok(b.net.account.me.out); assert.equal(b.net.account.me.name, 'Deniz48'); b.net.enter({ t: 'create' }); await until(() => b.no().length === 2); assert.equal(b.net.account.me.id !== '', true);
    assert.ok((await b.net.account.login('Deniz48', 'mavi bisiklet 48')).ok); b.net.enter({ t: 'create' }); await inside(b);
  } finally { close(a, b); }
});

online('aynı hesap iki telefonda: birincisi nedenini öğrenip çekilir, ikisi birbirini atıp durmaz', async s => {
  const a = await game(s.port), b = await game(s.port); try {
    await a.net.account.guest(); assert.ok((await a.net.account.register('Deniz48', 'mavi bisiklet 48')).ok); assert.ok((await b.net.account.login('deniz48', 'mavi bisiklet 48')).ok); a.net.enter({ t: 'create' }); await inside(a); b.net.enter({ t: 'quick' }); await inside(b); await until(() => a.net.phase === 'off'); assert.deepEqual(a.no(), ['elsewhere']); await sleep(1200); assert.equal(a.net.state, 'off'); assert.equal(b.net.phase, 'in'); assert.deepEqual(b.no(), []);
  } finally { close(a, b); }
});

online('odadayken hesaba girmek: oyuncu yeni adıyla aynı odada kalır', async s => {
  const a = await game(s.port), b = await game(s.port), c = await game(s.port); try {
    await c.net.account.guest(); await c.net.account.register('Deniz48', 'mavi bisiklet 48'); const code = await pair(a, b); assert.ok((await a.net.account.login('Deniz48', 'mavi bisiklet 48')).ok); await until(() => a.net.phase === 'in' && other(b)?.name === 'Deniz48', 'hesabıyla odaya dönemedi', 9000); assert.equal(a.net.room.code, code); assert.deepEqual(a.no(), []);
  } finally { close(a, b, c); }
});

online('yarış: kapılar ve bitiş gider; bitişte hat koparsa sonuç dönünce yerine ulaşır', async s => {
  const w = await wire(s.port), a = await game(w.port), b = await game(s.port); try {
    await pair(a, b); a.net.send({ t: 'race', course: COURSE }); await until(() => b.net.race?.phase === 'open'); b.net.send({ t: 'race-in' }); await until(() => a.net.race?.phase === 'run' && b.net.race?.phase === 'run', 'başlamadı', 9000); assert.equal(a.net.mine().id, a.net.account.me.id); await sleep(1000); assert.ok(a.net.gate(1) > 900); await until(() => b.net.race.riders.some(q => q.g === 1), 'kapı görünmedi');
    await sleep(2200); a.P.pos.z = b.P.pos.z = -60; await sleep(300); w.cut(); await until(() => a.net.phase === 'back'); assert.ok(a.net.finish() > 3000); assert.equal(a.net.finish(), 0, 'ikinci bitiş'); w.open(); await until(() => b.net.race?.riders.some(q => q.id === a.net.account.me.id && q.end), () => 'bitiş ulaşmadı ' + JSON.stringify(b.net.race), 8000);
    b.net.send({ t: 'race-out' }); await until(() => a.net.race?.phase === 'done'); assert.equal(a.net.race.riders[0].id, a.net.account.me.id);
  } finally { close(a, b); await w.close(); }
}, { times: { wait: 30e3, lead: 300, after: 45e3, show: 60e3, lost: 10e3 } });

test('sunucunun yerine saçmalayan biri: oyun düşmez, döngüye girmez, sonunda vazgeçer', lots, async () => {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' }); let doors = 0; const junk = ['null', '[]', '{', '{"t":5}', '{"t":"constructor"}', '{"t":"__proto__"}', '{"t":"in"}', '{"t":"room","riders":3}', '{"t":"race"}', '{"t":"gate","s":99}', '{"t":"no"}', new Uint8Array(0), new Uint8Array([2, 1, 2, 3, 4, 200, 9]), new Uint8Array([4, 1]), new Uint8Array(3000).fill(2)];
  wss.on('connection', c => { doors++; c.on('error', () => {}); c.on('message', (d, bin) => { if (bin) return; for (const j of junk) c.send(j); c.send('{"t":"hello","me":{"id":"X","name":"Y","guest":true}}'); for (const j of junk) c.send(j); }); }); await new Promise(ok => wss.once('listening', ok));
  const warn = console.warn; console.warn = () => {}; const g = await game(wss.address().port, { data: { net: { at: `ws://127.0.0.1:${wss.address().port}`, token: 'A'.repeat(43), id: 'X', guest: true } } }); try { g.net.enter({ t: 'create' }); await until(() => g.net.phase === 'off', () => 'vazgeçmedi ' + g.net.phase, 14000); assert.equal(g.no().length, 1); assert.ok(doors <= 6, doors + ' kez bağlandı'); assert.equal(CALLS.length, 6); } finally { console.warn = warn; close(g); for (const c of wss.clients) c.terminate(); await new Promise(ok => wss.close(ok)); }
});
});
