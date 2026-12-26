import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { openDepo } from '../server/bulut/src/depo.js';
import { createCore } from '../server/src/core.js';
import { PROTOCOL } from '../src/net/codec.js';
import { sentence } from '../src/net/words.js';
import { game, pair } from './online-oyuncu.mjs';
import { BULUT, COURSE, PASS, sleep, start, until } from './online-yardim.mjs';

/** Sunucunun evi: süreç yeniden başlar, Cloudflare nesneyi taşır ya da uyutur, günün bedava hakkı biter. */
const slow = { timeout: 60000 };

test('yeniden başlayan sunucuda hesap, kayıt, derece, basamak ve süren iniş yerindedir; şema ikinci açılışta yeniden kurulmaz', slow, async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'jf-')), 'j.db'); let s = await start({ file }); try {
    const { token, id } = await s.api('POST', '/api/guest'), save = { v: 7, money: 1234, stats: { time: 900 }, note: 'ş€𝄞'.repeat(9000) }, ok = r => { assert.equal(r.status, 200, r.error); return r; }; ok(await s.api('POST', '/api/register', { name: 'Deniz48', password: PASS }, token)); ok(await s.api('PUT', '/api/save', { base: 0, save }, token));
    const best = ok(await s.api('POST', '/api/ride', { course: COURSE }, token)); await sleep(2900); ok(await s.api('POST', '/api/ride/end', { ride: best.ride, ms: 2900, fine: 0 }, token)); ok(await s.api('POST', '/api/steps', { total: 5000, time: 900 }, token));
    const late = ok(await s.api('POST', '/api/ride', { course: { ...COURSE, id: 'uzun' } }, token)); await sleep(1500); await s.stop(); s = null; s = await start({ file });
    const me = ok(await s.api('GET', '/api/me', undefined, token)); assert.deepEqual([me.id, me.name, me.guest, me.steps, me.save.rev], [id, 'Deniz48', false, 5000, 1]); const back = ok(await s.api('GET', '/api/save', undefined, token)); assert.deepEqual(back.save, save); assert.equal(ok(await s.api('POST', '/api/board', { course: COURSE }, token)).me.v, 2900);
    await sleep(1500); assert.equal(ok(await s.api('POST', '/api/ride/end', { ride: late.ride, ms: 2950, fine: 0 }, token)).ms, 2950, 'süren iniş'); ok(await s.api('POST', '/api/login', { name: 'deniz48', password: PASS }));
  } finally { await s?.stop(); }
});

test('yarış sürerken sunucu yeniden başlar: oyuncular aynı odada buluşur, yarış temiz biter, yenisi açılır', slow, async () => {
  const times = { wait: 30e3, lead: 300, after: 45e3, show: 60e3, lost: 10e3 }, file = join(mkdtempSync(join(tmpdir(), 'jf-')), 'j.db'); let s = await start({ file, times }); const { port } = s, a = await game(port), b = await game(port); try {
    const code = await pair(a, b); a.net.send({ t: 'race', course: COURSE }); await until(() => b.net.race?.phase === 'open'); b.net.send({ t: 'race-in' }); await until(() => [a, b].every(g => g.net.race?.phase === 'run'), 'başlamadı', 9000); await s.stop(); s = null; s = await start({ file, times, port });
    await until(() => [a, b].every(g => g.net.phase === 'in' && g.net.riders.size === 1), 'buluşamadılar', 15000); assert.equal(a.net.room.code, code); assert.equal(b.net.room.code, code); assert.deepEqual([a.net.race, b.net.race, a.net.finish()], [null, null, 0]); assert.deepEqual([...a.no(), ...b.no()], []);
    b.net.send({ t: 'race', course: COURSE }); await until(() => a.net.race?.phase === 'open', 'yeni yarış açılmadı');
  } finally { a.stop(); b.stop(); await s?.stop(); }
});

test('günün bedava hakkı bitince: oyun bir kez, saatini söyleyerek haber verir ve yalnız sürmeye devam eder', { ...slow, skip: !BULUT && 'yalnız bulutta olur' }, async () => {
  const s = await start({ full: true }), g = await game(s.port); try {
    const r = await s.api('GET', '/health'); assert.deepEqual([r.status, r.ok, r.error, r.until % 86400], [503, false, 'day', 0]); assert.ok(r.until * 1000 > Date.now()); g.net.enter({ t: 'quick' }); await until(() => g.no().length); await sleep(1500); assert.deepEqual(g.no(), ['day']); assert.equal(g.net.phase, 'off');
    assert.match(sentence('day', g.said.find(e => e.what === 'no').more), /^Online is full for today\. It opens again at \d/);
    // sürerken biterse: açılan soket nedenini söyleyip kapanır, oyun yeniden denemez
    const bye = await new Promise(ok => { const w = new WebSocket(`ws://127.0.0.1:${s.port}/ride`); w.onmessage = e => ok(JSON.parse(e.data)); }); assert.deepEqual([bye.t, bye.why, bye.until], ['bye', 'day', r.until]);
  } finally { g.stop(); await s.stop(); }
});

test('yalnız deponun günlük hakkı bitince (nesne ayakta) istek de kapı da "day" der; başka hata "day" sayılmaz', async () => {
  const raw = new DatabaseSync(':memory:'); let why = ''; const sql = { databaseSize: 0, exec(q, ...a) { if (why && /^(INSERT|UPDATE|DELETE)/.test(q)) throw new Error(why); if (!a.length && /;/.test(q)) { raw.exec(q); return { toArray: () => [], rowsWritten: 0 }; } const s = raw.prepare(q); return /^SELECT|RETURNING/.test(q) ? { toArray: () => s.all(...a) } : { rowsWritten: Number(s.run(...a).changes), toArray: () => [] }; } };
  const errors = [], core = createCore({ db: openDepo({ sql, transactionSync: f => f() }), version: 'x', logN: 10, copies: 30, log: { error: (...a) => errors.push(a) } }), ask = async (method, url) => { const r = await core.api.handle({ method, url, address: 'a', head: () => '', body: async () => '' }); return { ...r, body: r.head['content-type'].includes('json') && JSON.parse(r.text) }; };
  const { token } = (await ask('POST', '/api/guest')).body; assert.ok(token); why = 'Exceeded allowed rows written in Durable Objects free tier.'; raw.exec('UPDATE token SET seen = 0'); const r = await ask('POST', '/api/guest'); assert.deepEqual([r.status, r.body.error, r.body.until % 86400], [503, 'day', 0]); // seen = 0: o gün ilk kez gelen, görüldüğü yazılır
  const said = [], line = core.play.serve({ open: true, piled: 0, ping: null, send: d => said.push(JSON.parse(d)), close() {}, kill() {} }); line.message(JSON.stringify({ t: 'hello', v: PROTOCOL, map: 'm', token })); assert.deepEqual([said[0].t, said[0].why, said[0].until], ['bye', 'day', r.body.until]); assert.deepEqual(errors, []);
  why = 'disk I/O error'; assert.deepEqual([(await ask('POST', '/api/guest')).body.error, errors.length], ['server', 1]); assert.match((await ask('GET', '/privacy')).text, /within 30 days[^]*yedeklerden de 30 gün/);
});

test('odadan düşen oyuncu nedenini duyar; kendi çıkışı sessizdir', slow, async () => {
  const s = await start(), a = await game(s.port), b = await game(s.port), heard = g => g.said.filter(e => e.what === 'no').map(e => [e.to, e.why]); try {
    await pair(a, b); const id = async g => (await s.people()).find(p => p.id === g.net.account.me.id).user;
    await s.app.rooms.gone(await id(a), 'day'); await s.app.rooms.gone(await id(b), 'logout'); await until(() => [a, b].every(g => g.net.phase === 'off')); assert.deepEqual([heard(a), heard(b)], [[['join', 'day']], [['', 'logout']]]);
  } finally { a.stop(); b.stop(); await s.stop(); }
});

/** Bulutta gelen her ileti günün hakkından düşer. docs/ONLINE.md "Bulut" tablosu bu dört hızdan çıkar: birine dokunan tabloyu da yeniler. */
test('ileti ekonomisi: yakında 6, uzakta 3, dururken 1, odada yalnızken saniyede yarımdan az', slow, async () => {
  const s = await start({ pack: 2 }), a = await game(s.port), b = await game(s.port), rate = async (ms = 3000) => { const from = a.mails; await sleep(ms); return (a.mails - from) / ms * 1000; }, seen = {}; try {
    a.net.enter({ t: 'create' }); await until(() => a.net.phase === 'in'); a.P.vel.z = 8; await sleep(700); seen.alone = await rate(6000); b.net.enter({ t: 'join', code: a.net.room.code }); await until(() => b.net.phase === 'in'); a.P.pos.z = 0; await sleep(700); seen.near = await rate();
    b.P.pos.x = 400; await sleep(700); seen.far = await rate(); assert.ok([...b.net.riders.values()][0].track.live, 'uzaktaki kayboldu'); b.P.pos.x = 0; a.P.pos.z = 0; a.P.vel.z = 0; await sleep(700); seen.still = await rate(6000);
    assert.ok(seen.alone < 0.5 && seen.near > 5 && seen.near < 6.8 && seen.far < 3.7 && seen.still < 1, JSON.stringify(seen)); if (process.env.OLC) console.log(seen);
  } finally { a.stop(); b.stop(); await s.stop(); }
});

test('ön sayfa: sunucunun adresini yazar, telefonda oyunu bu adresle açar, oyun yokken söyler; dili tarayıcınınkidir', slow, async () => {
  const s = await start(), at = async (path, agent, tongue = '') => (await s.api('GET', path, undefined, '', { 'user-agent': agent, 'accept-language': tongue })).text, android = 'Mozilla/5.0 (Linux; Android 14; K) Chrome/131.0.0.0 Mobile', host = '127.0.0.1:' + s.port; try {
    const tr = await at('/', android, 'tr-TR,tr;q=0.9'), en = await at('/', android, 'de'); assert.match(tr, /<html lang="tr">[^]*Sunucu çalışıyor[^]*Oyunu aç/); assert.ok(tr.includes(`<p class="adres">${host}</p>`)); assert.match(en, /The server is running[^]*Open the game/); assert.match(await at('/?yok', android, 'tr'), /Oyun bu telefonda yok/); assert.doesNotMatch(await at('/', 'Mozilla/5.0 (Windows NT 10.0)'), /intent:|juniorfreeride:/);
    assert.ok(tr.includes(`href="intent://k/?s=${encodeURIComponent(host)}&#35;Intent`) || tr.includes(`href="intent://k/?s=${encodeURIComponent(host)}#Intent`));
  } finally { await s.stop(); }
});
