import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { createServer } from 'node:http'; import test from 'node:test';
import { POINTER, readPointer, readServer, typedServer } from '../src/net/config.js';
import { inviteLink, readInvite } from '../src/net/invite.js';
import { openNet } from '../src/net/index.js';
import { sentence } from '../src/net/words.js';
import { createBus } from '../src/core/events.js';
import { createStore } from '../src/game/store.js';
import { BULUT, PASS, until, start } from './online-yardim.mjs';
import { wire } from './online-oyuncu.mjs';

/** Herkese açık dosyanın yerine geçen küçük sunucu. body: verdiği yazı; null: bağlantı kapanır. */
async function file(body = '{"server":""}') {
  const f = { body, asked: 0, status: 200, late: 0 }, s = createServer(async (req, res) => { f.asked++; if (f.body === null) return req.destroy(); if (f.late) await new Promise(ok => setTimeout(ok, f.late)); res.writeHead(f.status, { 'access-control-allow-origin': '*' }).end(f.body); }); await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  f.url = `http://127.0.0.1:${s.address().port}/online.json`; f.close = () => { s.closeAllConnections(); return new Promise(ok => s.close(ok)); }; f.point = to => { f.body = JSON.stringify({ server: to }); }; return f;
}
/** Oyunun yalnız ağ yanı. */
async function game({ pointer, built = '', data = {}, socket = u => new WebSocket(u), ...more }) {
  const bus = createBus(), store = createStore(bus, { storage: null }), said = [], reached = []; Object.assign(store.data, data); bus.on('net', e => said.push(e)); const net = await openNet({ store, bus, world: { env: null, races: [] }, player: null, ground: null, socket, pointer, address: built, reach: l => reached.push(l), ...more, fetch: (u, o) => { if (!reached.at(-1)?.includes(new URL(u).origin)) assert.fail('kabuk izin vermezdi: ' + u); return fetch(u, o); } });
  const g = { bus, store, net, said, reached, box: () => store.data.net || {}, no: () => said.filter(e => e.what === 'no').map(e => e.why), stop: () => net.leave() }; return g;
}
const ws = s => `ws://127.0.0.1:${s.port}`, inside = g => until(() => g.net.phase === 'in', () => `odaya girilemedi: ${g.net.phase} ${g.net.why} ${g.no()}`, 9000);
/** Birkaç sunucu ve dosyayla koşar, hepsini kapatır. */
const run = (name, n, f) => test(name, { timeout: 60000 }, async () => { const s = [], games = [], p = await file(); try { for (let i = 0; i < n; i++) s.push(await start()); await f({ s, p, open: async o => { const g = await game({ pointer: p.url, ...o }); games.push(g); return g; } }); } finally { games.forEach(g => g.stop()); await p.close(); for (const x of s) await x.stop().catch(() => {}); } });

test('yazılan adres: telefonda yazılan ve yapıştırılan her hâli anlaşılır', () => {
  for (const [text, want] of [
    ['203.0.113.7', 'wss://203.0.113.7'], [' 203.0.113.7 ', 'wss://203.0.113.7'], ['203. 0.113 .7', 'wss://203.0.113.7'], ['203 0 113 7', 'wss://203.0.113.7'], ['203,0,113,7', 'wss://203.0.113.7'], ['203.0.113.07', 'wss://203.0.113.7'], ['203.0.113.7:8443', 'wss://203.0.113.7:8443'], ['203.0.113.7:443', 'wss://203.0.113.7'],
    ['Ride.Example.COM', 'wss://ride.example.com'], ['ride.example.com.', 'wss://ride.example.com'], ['RİDE.example.com', 'wss://ride.example.com'], ['https://ride.example.com', 'wss://ride.example.com'], ['HTTPS://ride.example.com/', 'wss://ride.example.com'], ['http://ride.example.com', 'wss://ride.example.com'], ['wss://ride.example.com/ride', 'wss://ride.example.com'], ['ws://203.0.113.7', 'wss://203.0.113.7'], ['https:/ride.example.com', 'wss://ride.example.com'],
    ['Ride with me. Room ABCDE\nhttps://ride.example.com/k/ABCDE', 'wss://ride.example.com'], ['bücher.example', 'wss://xn--bcher-kva.example'], ['127.0.0.1:8080', 'ws://127.0.0.1:8080'], ['localhost:8080', 'ws://localhost:8080'], ['https://localhost:8443', 'wss://localhost:8443'], ['\u200b203.0.113.7\u200b', 'wss://203.0.113.7'],
    ['', ''], [null, ''], ['   ', ''], ['ride', ''], ['1.2.3', ''], ['1.2.3.4.5', ''], ['256.1.1.1', ''], ['a@b.com', ''], ['https://user:pw@b.com', ''], ['ride.example.com:0', ''], ['ride.example.com:99999', ''], ['ftp://a.b', ''], ['javascript:alert(1)', ''], ['ride..example.com', ''], ['-a.example.com', ''], ['203.0.113.7.', 'wss://203.0.113.7'], ['Server address: 203.0.113.7', 'wss://203.0.113.7'], ['Adres 203.0.113.7:8443 oldu.', 'wss://203.0.113.7:8443'], ['v 1.2.3.4.5', ''],
  ]) { assert.equal(typedServer(text), want, JSON.stringify(text)); if (want) assert.equal(readServer(want), want); }
});

test('herkese açık dosya telefonda elle düzeltilir: kıvrık tırnak, eksik tırnak, fazla virgül bağışlanır', () => {
  for (const x of ['{ "server": "203.0.113.7" }', '{ “server”: “203.0.113.7” }', '{"server": "https://203.0.113.7/",}', '{ "server": 203.0.113.7 }', "\ufeff{'server' : 'wss://203.0.113.7'}\n"]) assert.equal(readPointer(x), 'wss://203.0.113.7', x);
  for (const x of ['{"server":""}', '{ "server": " " }', '{“server”:“”}']) assert.equal(readPointer(x), '', x); for (const x of ['', null, '[]', '{}', '{"server":42}', '{"server":null}', '<html>{"server":"a.example"}', '404: Not Found', '{"server":"no such thing"}']) assert.equal(readPointer(x), null, String(x));
});

test('herkese açık dosya depoda, yeri yazan adreste ve geçerli', () => {
  const m = JSON.parse(readFileSync(new URL('../online.json', import.meta.url), 'utf8')); assert.deepEqual(Object.keys(m), ['server']); if (m.server) assert.equal(typedServer(m.server).startsWith('wss://'), true, 'adres anlaşılmıyor'); const u = new URL(POINTER); assert.equal(u.protocol, 'https:'); assert.match(u.pathname, /\/online\.json$/);
});

run('sunucu daha yok: sakin bir yanıt, sonra dosya değişince yeni sürüm kurmadan bulunur', 1, async ({ s: [a], p, open }) => {
  const g = await open(); assert.equal(p.asked, 0, 'oyuncu istemeden soruldu'); let r = await g.net.server.find(); assert.deepEqual([r.ok, r.state, r.why], [false, 'none', '']); assert.equal(await g.net.enter({ t: 'quick' }), false); assert.deepEqual(g.no(), ['closed']); assert.equal(g.store.data.net, undefined, 'kayda boşuna yazıldı');
  p.point(ws(a)); r = await g.net.server.find(true); assert.equal(r.ok, true); assert.deepEqual([g.net.server.from, g.net.address, g.net.server.name], ['public', ws(a), ws(a).slice(5)]); assert.equal(g.box().public, ws(a)); await g.net.enter({ t: 'quick' }); await inside(g);
  assert.ok(g.reached.every(l => l.every(o => o === new URL(p.url).origin || o === `http://127.0.0.1:${a.port}`)), 'kabuktan fazlası istendi');
});
run('dosya ölü, bozuk ya da giriş sayfası: bilinen adres kalır, bilinmiyorsa neden söylenir', 1, async ({ s: [a], p, open }) => {
  for (const [body, status] of [['<html>Sign in</html>', 200], ['{"server":42}', 200], ['{"server":"no such thing"}', 200], ['Not Found', 404], ['[]', 200], [null, 200]]) {
    Object.assign(p, { body, status }); const g = await open({ data: { net: { public: ws(a) } } }), r = await g.net.server.find(); assert.equal(r.ok, true); assert.equal(g.net.server.from, 'public'); assert.equal(g.box().public, ws(a), String(body)); const h = await open(); assert.deepEqual((r => [r.state, r.why])(await h.net.server.find()), ['none', body === null ? 'net' : ''], String(body));
  }
  const off = await open({ data: { net: { public: 'ws://127.0.0.1:9' } } }); assert.deepEqual((r => [r.state, r.why])(await off.net.server.find()), ['down', 'net']); assert.equal(off.net.server.name, '127.0.0.1:9');
});
run('yazılan adres: önce o, tutmayan hiçbir şeyi değiştirmez, silinince öbürüne dönülür', 2, async ({ s: [a, b], p, open }) => {
  p.point(ws(a)); const g = await open(), S = g.net.server; await S.find(); const { id } = await (async () => { await g.net.enter({ t: 'quick' }); await inside(g); return g.net.account.me; })();
  assert.equal((await S.set('ride')).why, 'typo'); assert.equal((await S.set('127.0.0.1:9')).why, 'silent'); assert.equal(g.net.phase, 'in', 'tutmayan adres odadan çıkardı'); assert.equal(S.address, ws(a));
  const other = createServer((q, r) => r.end('hello')); await new Promise(ok => other.listen(0, '127.0.0.1', ok)); assert.equal((await S.set('127.0.0.1:' + other.address().port)).why, 'other'); other.close(); other.closeAllConnections();
  const door = createServer((q, r) => r.writeHead(502, { 'access-control-allow-origin': '*' }).end()); await new Promise(ok => door.listen(0, '127.0.0.1', ok)); assert.equal((await S.set('127.0.0.1:' + door.address().port)).why, 'restart'); door.close(); door.closeAllConnections();
  const r = await S.set(' 127.0.0.1:' + b.port + ' '); assert.equal(r.ok, true); assert.equal(S.from, 'typed'); assert.equal(g.net.phase, 'off', 'eski sunucunun odasında kaldı'); assert.equal(g.net.account.me.id, '', 'eski kimlik yeni sunucuya geçti'); await g.net.enter({ t: 'quick' }); await inside(g); assert.equal((await b.people()).length, 1); const other2 = g.net.account.me.id; assert.notEqual(other2, id);
  g.net.leave(); await S.clear(); assert.equal(S.address, ws(a)); assert.equal(g.net.account.me.id, id, 'eski sunucudaki kimlik geri gelmedi'); await S.set(ws(b)); assert.equal(g.net.account.me.id, other2);
});
run('yazılan sunucu susarsa herkese açık olan kullanılır, yazılan unutulmaz', 1, async ({ s: [a], p, open }) => {
  p.point(ws(a)); const g = await open({ data: { net: { server: 'ws://127.0.0.1:9' } } }); assert.equal((await g.net.server.find()).ok, true); assert.equal(g.net.server.from, 'public'); assert.equal(g.net.server.typed, '127.0.0.1:9');
});
run('sahibi başka sunucuya geçti: dosya değişince odadakiler aynı kodla orada buluşur, kimlikleri kalır', 2, async ({ s: [a, b], p, open }) => {
  const line = await wire(a.port); try { // eski makine bir anda kaybolur
    p.point('ws://127.0.0.1:' + line.port); const g = await open(), h = await open(); await g.net.enter({ t: 'create' }); await inside(g); const { code } = g.net.room; await h.net.enter({ t: 'join', code }); await inside(h);
    const { id, token } = g.net.account.me, row = a.app.db.get('SELECT * FROM user WHERE pub = ?', id); assert.ok(row && token); p.point(ws(b)); line.cut();
    await until(() => g.net.address === ws(b) && h.net.address === ws(b) && g.net.phase === 'in' && h.net.phase === 'in', () => `taşınamadı: ${g.net.phase} ${g.net.address} ${h.net.phase}`, 30000); assert.equal(g.net.room.code, code); assert.equal(h.net.room.code, code); await until(() => g.net.riders.size === 1 && h.net.riders.size === 1);
    assert.deepEqual([...g.no(), ...h.no()], []); assert.equal(g.box().public, ws(b));
  } finally { await line.close(); }
});
test('bedava sunucudan 300 kişilik kiralık sunucuya: yeni sürüm kurmadan, dosyadaki adres değişince; hesap, kimlik ve şehrin yeni boyu gelir', { timeout: 60000, skip: BULUT && 'iki Node sunucusu ister' }, async () => {
  const { openDb } = await import('../server/src/db.js'), { lock, unlock } = await import('../server/src/kilit.js'), dir = mkdtempSync(join(tmpdir(), 'tasinma-')), p = await file(), old = await start({ file: join(dir, 'eski.db'), city: 64 }); let fresh = null, g = null; try {
    p.point(ws(old)); g = await game({ pointer: p.url }); g.net.enter({ t: 'quick' }); await inside(g); assert.equal(g.net.room.city, 64); await g.net.account.register('Tasinan', PASS); const { id } = g.net.account.me; assert.equal(g.box().public, ws(old));
    { const db = openDb(join(dir, 'eski.db')); db.exec(`VACUUM INTO '${join(dir, 'yedek.db')}'`); db.close?.(); } writeFileSync(join(dir, 'yeni.db'), unlock(lock(readFileSync(join(dir, 'yedek.db')), PASS), PASS)); fresh = await start({ file: join(dir, 'yeni.db'), city: 300 }); p.point(ws(fresh)); await old.stop();
    await until(() => g.net.phase === 'in' && g.net.server.address === ws(fresh), () => `taşınmadı: ${g.net.phase} ${g.net.server.address}`, 40000); assert.deepEqual([g.net.room.city, g.net.account.me.id, g.net.account.me.name, g.net.account.me.guest], [300, id, 'Tasinan', false]);
  } finally { g?.stop(); await p.close(); await old.stop().catch(() => {}); await fresh?.stop(); rmSync(dir, { recursive: true, force: true }); }
});
run('sahibi adresi hem yazdı hem dosyaya koydu: yazılan yerini dosyaya bırakır, taşınınca o telefon da ötekilerle aynı kimlikle gider', 2, async ({ s: [a, b], p, open }) => {
  const line = await wire(a.port), first = 'ws://127.0.0.1:' + line.port; try {
    p.point(first); const g = await open({ data: { net: { server: first } } }); await g.net.enter({ t: 'create' }); await inside(g); await until(() => g.net.server.from === 'public'); assert.equal(g.net.server.typed, ''); assert.equal(g.box().public, first); assert.equal(g.net.phase, 'in'); const { code } = g.net.room, { token } = g.net.account.me;
    p.point(ws(b)); line.cut(); await until(() => g.net.address === ws(b), () => 'taşınamadı: ' + g.net.address, 30000); await until(() => g.net.phase === 'in', () => g.net.phase + g.no(), 15000); assert.equal(g.net.room.code, code); assert.equal(g.box().at, ws(b)); assert.equal(g.box().was[first].token, token);
  } finally { await line.close(); }
});
run('davetle başka sunucuda sürerken hat kısa süre koparsa oyuncu arkadaşının odasından alınmaz', 2, async ({ s: [a, b], p, open }) => {
  const line = await wire(a.port); try {
    p.point(ws(b)); const g = await open({ data: { net: { public: ws(b) } } }); await g.net.server.visit('ws://127.0.0.1:' + line.port); await g.net.enter({ t: 'create' }); await inside(g); const { code } = g.net.room; line.cut(); await until(() => g.said.filter(e => e.what === 'phase').length && g.net.phase === 'back'); await new Promise(ok => setTimeout(ok, 8000));
    assert.equal(g.net.room?.code, code, 'odadan alındı'); line.open(); await until(() => g.net.phase === 'in', () => g.net.phase, 12000); assert.equal(g.net.room.code, code); assert.deepEqual(g.no(), []);
  } finally { await line.close(); }
});
run('davet bağlantısına art arda basılır: hata söylenmez, odaya girilir', 2, async ({ s: [a, b], p, open }) => {
  const g = await open(); await g.net.server.set(ws(a)); await g.net.enter({ t: 'create' }); await inside(g); const { link } = g.net.invitation(), h = await open(); h.net.invited(link); h.net.invited(link); h.net.invited(link); await inside(h); assert.equal(h.net.room.code, g.net.room.code); assert.deepEqual(h.no(), []);
});
run('dosya yavaşken yazılan adres tutmadı: süren sorunun yanıtı beklenir; dosyanın sunucusu aksıyorsa "daha açılmadı" denmez', 1, async ({ s: [a], p, open }) => {
  p.point(ws(a)); p.late = 900; const g = await open(); g.net.server.find(); await new Promise(ok => setTimeout(ok, 100)); assert.equal((await g.net.server.set('127.0.0.1:9')).ok, false); await until(() => ['on', 'none', 'down'].includes(g.net.server.state)); assert.equal(g.net.server.state, 'on', g.net.server.why); assert.equal(p.asked, 1);
  Object.assign(p, { late: 0, status: 429 }); const h = await open(), r = await h.net.server.find(); assert.deepEqual([r.state, r.why], ['none', 'net']); p.status = 200; const seen = h.said.length; assert.equal((await h.net.server.find(true, true)).ok, true); assert.ok(h.said.length > seen);
});
run('dosyada adres boşaltıldı: sunucu kapanmıştır, bilinen adres unutulur', 1, async ({ s: [a], p, open }) => {
  const g = await open({ data: { net: { public: ws(a) } } }); await g.net.server.find(); await until(() => g.net.server.state === 'none'); assert.equal(g.net.address, ''); assert.equal(g.box().public, undefined);
});
run('sürüm tutmuyorsa söylenir', 0, async ({ p, open }) => {
  const s = createServer((q, r) => { r.setHeader('access-control-allow-origin', '*'); r.end(JSON.stringify({ ok: true, game: 'junior-freeride', protocol: 99, riders: 0, rooms: 0 })); }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); try { p.point('ws://127.0.0.1:' + s.address().port); const g = await open(), r = await g.net.server.find(); assert.equal(r.why, 'version'); assert.equal(sentence(r.why, r), 'Update the game'); await g.net.enter({ t: 'quick' }); assert.deepEqual(g.no(), ['version']); } finally { s.closeAllConnections(); s.close(); }
});
run('derlenen adres: dosya boşken kullanılır, dosyadaki öne geçer', 2, async ({ s: [a, b], p, open }) => {
  const g = await open({ built: ws(a) }); assert.equal(g.net.address, ws(a)); assert.equal((await g.net.server.find()).ok, true); assert.equal(g.net.server.from, 'built'); p.point(ws(b)); await g.net.server.find(true); assert.equal(g.net.address, ws(b)); assert.equal(g.net.server.from, 'public');
  p.point(''); const h = await open({ built: ws(a) }); assert.equal((await h.net.server.set(ws(a))).ok, true); await until(() => h.net.server.from === 'built'); assert.equal(h.net.server.typed, ''); p.point(ws(b)); await h.net.server.find(true); assert.equal(h.net.address, ws(b), 'derlenen adresi elle yazan geride kaldı');
});

test('davet bağlantısı okunur, saçma olan atılır', () => {
  assert.equal(inviteLink('wss://ride.example.com', 'ABCDE'), 'https://ride.example.com/k/ABCDE'); const at = server => ({ code: 'ABCDE', server });
  assert.deepEqual(readInvite('juniorfreeride://k/ABCDE?s=203.0.113.7'), at('wss://203.0.113.7')); assert.deepEqual(readInvite('juniorfreeride://k/abcde/?s=ride.example.com%3A8443'), at('wss://ride.example.com:8443')); assert.deepEqual(readInvite('Come!\nhttps://ride.example.com/k/ABCDE'), at('wss://ride.example.com'));
  for (const x of ['', null, 'juniorfreeride://k/ABCDE', 'juniorfreeride://k/ABCDEF?s=a.b', 'juniorfreeride://k/ABC?s=a.bc', 'juniorfreeride://k/ABCDE?s=%', 'https://a.bc/x/ABCDE', 'https://a.bc/k/ABCDEFG', 'juniorfreeride://k/ABCDE?s=javascript:1']) assert.equal(readInvite(x), null, String(x));
});
run('davet: oyunu yeni kuran arkadaş doğru sunucuda doğru odaya düşer', 2, async ({ s: [a, b], p, open }) => {
  const g = await open({ data: { net: { public: ws(a) } } }); p.point(ws(a)); assert.equal(g.net.invitation(), null); await g.net.enter({ t: 'create' }); await inside(g); const { code, link, text } = g.net.invitation(); assert.equal(code, g.net.room.code); assert.ok(text.includes(code) && text.endsWith(link));
  const page = await (await fetch(link, { headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36' } })).text(), intent = /href="(intent:[^"]+)"/.exec(page)[1].replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)); assert.match(intent, /scheme=juniorfreeride;package=com\.juniorfreeride\.game;/); assert.match(page, /http-equiv="refresh"/);
  p.body = null; const h = await open(); assert.equal(h.net.invited('başka bir şey'), false); assert.equal(h.net.invited(intent.replace(/^intent:/, 'juniorfreeride:').replace(/#.*/, '')), true); await inside(h); assert.equal(h.net.room.code, code); assert.equal(h.net.server.from, 'invite'); assert.equal(h.box().friend, ws(a)); await until(() => g.net.riders.size === 1); assert.equal((await h.net.server.find(true)).ok, true); assert.equal(h.net.phase, 'in');
  const k = await open({ data: { net: { server: ws(b) } } }); k.net.invited(link); await until(() => k.net.invite); assert.deepEqual(k.net.invite, { code, name: ws(a).slice(5) }); assert.equal(k.net.address, ws(b)); assert.equal(await k.net.accept(), true); await inside(k); assert.equal(k.net.room.code, code); assert.equal(k.net.invite, null); assert.equal(k.box().server, ws(b), 'yazılan adres silindi');
  p.body = null; const n = await open(); assert.equal(n.net.invited('juniorfreeride://k/?s=' + encodeURIComponent(ws(a).slice(5))), true); await until(() => n.net.server.state === 'on', 'ön sayfanın düğmesi sunucuyu getirmedi'); assert.deepEqual([n.net.address, n.net.phase, n.net.invite, n.no()], [ws(a), 'off', null, []]);
});
run('davet sunucusu yoklanırken Online ekranı da arar: davet kazanır, herkese açık olana geri dönülmez; sunucusu ölü davet sakince söylenir', 2, async ({ s: [a, b], p, open }) => {
  p.point(ws(b)); const g = await open(); await g.net.enter({ t: 'create' }); await inside(g); const link = `http://127.0.0.1:${a.port}/k/`, k = await open(); await k.net.server.set(ws(a)); await k.net.enter({ t: 'create' }); await inside(k);
  const h = await open(); h.net.invited(link + k.net.room.code); h.net.server.find(); h.net.server.find(true); await inside(h); assert.equal(h.net.address, ws(a)); assert.equal(h.net.room.code, k.net.room.code); await h.net.server.find(true); assert.equal(h.net.phase, 'in'); assert.equal(h.net.address, ws(a));
  const d = await open(); d.net.invited('http://127.0.0.1:9/k/ABCDE'); d.net.server.find(); await until(() => d.no().length); assert.deepEqual(d.no(), ['net']); await until(() => d.net.server.state === 'on'); assert.equal(d.net.address, ws(b));
});
run('davet sayfası: her yerde kodu gösterir, uygulama içi pencerede ve oyun yokken kendiliğinden açmayı denemez, uydurma adrese yanıt vermez', 1, async ({ s: [a] }) => {
  const at = async (path, agent = '', host) => { const r = await a.api('GET', path, undefined, '', { 'user-agent': agent, ...(host && { host }) }); return r; }, chrome = 'Mozilla/5.0 (Linux; Android 14; K) Chrome/131.0.0.0 Mobile';
  assert.match((await at('/k/abcde', chrome)).text, /ABCDE<[^]*http-equiv|http-equiv[^]*ABCDE</); assert.doesNotMatch((await at('/k/ABCDE?yok', chrome)).text, /http-equiv="refresh"/); assert.match((await at('/k/ABCDE?yok', chrome)).text, /not on this phone/); assert.doesNotMatch((await at('/k/ABCDE', chrome + '; wv)')).text, /http-equiv="refresh"/); assert.doesNotMatch((await at('/k/ABCDE', 'Mozilla/5.0 (Windows NT 10.0)')).text, /intent:|juniorfreeride:/); assert.match((await at('/k/ABCDE', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).text, /href="juniorfreeride:\/\/k\/ABCDE\?s=/);
  for (const path of ['/k/', '/k/ABCDEF', '/k/<b>ab', '/k/ABCDE/x', '/k/AB%0AE']) assert.equal((await at(path, chrome)).status, 404, path); const h = await at('/health'); assert.equal(h.game, 'junior-freeride'); assert.ok(Number.isInteger(h.protocol));
});
