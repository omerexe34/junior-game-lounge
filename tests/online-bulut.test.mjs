import assert from 'node:assert/strict'; import test from 'node:test';
import { repairSave } from '../src/game/store.js';
import { game } from './online-oyuncu.mjs';
import { PASS, online } from './online-yardim.mjs';

/** Hesap ve bulut kaydı: iki telefon, bir hesap, gerçek sunucu. */
const calm = g => g.net.cloud.update(0, true), asks = g => g.said.filter(e => e.what === 'conflict'), bus = { on() {}, emit() {} };

online('ilerleme öbür telefona geçer; ikisinde birden ilerlenince bir kez sorulur, seçilen kalır', async s => {
  const a = await game(s.port), b = await game(s.port); a.net.update = b.net.update = () => {}; const ca = a.net.cloud, cb = b.net.cloud; try {
    await a.net.account.guest(); await ca.sync(); assert.equal((await s.app.db.get('SELECT COUNT(*) AS n FROM save')).n, 0, 'misafirin kaydı buluta yazıldı'); assert.equal((await a.net.account.register('Deniz48', 'kisa')).error, 'pass_short'); const r = await a.net.account.register('Deniz48', PASS); assert.ok(r.ok && r.code); a.store.money(700); a.store.stat('time', 900); await ca.sync(); assert.equal(a.store.data.net.rev, 1);
    assert.equal((await b.net.account.login('deniz48', 'yanlis parola')).error, 'wrong'); assert.ok((await b.net.account.login('deniz48', PASS)).ok); await cb.sync(); assert.ok(cb.waiting); assert.equal(b.store.data.money, 500, 'sürerken kayıt değişti'); calm(b); assert.equal(b.store.data.money, 1200); assert.equal(b.store.data.net.name, 'Deniz48'); const { body } = await s.app.db.get('SELECT body FROM save'); assert.ok(!body.includes('token') && !body.includes('settings'));
    b.store.money(100); await cb.sync(); assert.equal(b.store.data.net.rev, 2); a.store.money(50); await ca.sync(); await ca.sync(); assert.equal(asks(a).length, 1); assert.equal(asks(a)[0].cloud.money, 1300); assert.equal(asks(a)[0].phone.money, 1250); assert.ok(await ca.choose('phone')); assert.equal(a.store.data.net.rev, 3); await cb.sync(); calm(b); assert.equal(b.store.data.money, 1250); assert.equal(asks(b).length, 0);
    a.store.money(5); await ca.sync(); b.store.money(9); await cb.sync(); assert.equal(asks(b).length, 1); assert.ok(await cb.choose('cloud')); calm(b); assert.equal(b.store.data.money, 1255);
  } finally { a.stop(); b.stop(); }
});

online('kazançsız kısa sürüş uğruna soru sorulmaz; kayıt beklerken kazanılan para sessizce silinmez', async s => {
  const a = await game(s.port), b = await game(s.port); a.net.update = b.net.update = () => {}; const ca = a.net.cloud, cb = b.net.cloud; try {
    await a.net.account.guest(); await a.net.account.register('Deniz48', PASS); a.store.stat('time', 900); await ca.sync(); await b.net.account.login('Deniz48', PASS); await cb.sync(); calm(b);
    a.store.money(300); await ca.sync(); b.store.stat('time', 20); await cb.sync(); assert.equal(asks(b).length, 0); assert.ok(cb.waiting); calm(b); assert.equal(b.store.data.money, 800);
    a.store.money(10); await ca.sync(); await cb.sync(); assert.ok(cb.waiting); b.store.money(40); calm(b); assert.equal(b.store.data.money, 840, 'kazanılan para gitti'); assert.equal(asks(b).length, 1); assert.ok(await cb.choose('phone')); assert.equal((await s.app.db.get('SELECT money FROM save')).money, 840);
  } finally { a.stop(); b.stop(); }
});

online('başka telefonda değişen parola oturumu düşürür; yeniden girince soru sorulmadan sürer; hesap silinince geriye bir şey kalmaz', async s => {
  const a = await game(s.port), b = await game(s.port); a.net.update = b.net.update = () => {}; const cb = b.net.cloud; try {
    await a.net.account.guest(); const r = await a.net.account.register('Deniz48', PASS); await b.net.account.login('Deniz48', PASS); b.store.stat('time', 900); await cb.sync(); assert.equal(b.store.data.net.rev, 1); const again = await a.net.account.recover('Deniz48', r.code, PASS + '!'); assert.ok(again.ok && again.code !== r.code);
    b.store.money(60); await cb.sync(); assert.ok(b.net.account.me.out); assert.equal(b.net.account.me.name, 'Deniz48'); assert.equal(b.store.data.money, 560); assert.ok((await b.net.account.login('Deniz48', PASS + '!')).ok); await cb.sync(); assert.equal(asks(b).length, 0); assert.equal(b.store.data.net.rev, 2);
    assert.ok((await a.net.account.logout()).ok); assert.equal(a.store.data.net.token, undefined); assert.equal((await b.net.account.remove('yanlis')).error, 'wrong'); assert.ok((await b.net.account.remove(PASS + '!')).ok); assert.equal(b.store.data.net.id, undefined); assert.equal(b.store.data.money, 560); assert.equal((await s.app.db.get('SELECT (SELECT COUNT(*) FROM save) + (SELECT COUNT(*) FROM user WHERE pass IS NOT NULL) AS n')).n, 0);
  } finally { a.stop(); b.stop(); }
});

online('yanıtı yolda kalan kayıt: telefon kendi yolladığını başkasınınki sanıp soru sormaz', async s => {
  let lose = false; const b = await game(s.port), a = await game(s.port, { fetch: async (u, o) => { const r = await fetch(u, o); if (lose && o.method === 'PUT') throw new TypeError('koptu'); return r; } }); a.net.update = b.net.update = () => {}; const ca = a.net.cloud, cb = b.net.cloud, head = async () => (await s.app.db.get('SELECT rev, money FROM save')); try {
    await a.net.account.guest(); await a.net.account.register('Deniz48', PASS); a.store.stat('time', 900); await ca.sync(); a.store.money(70); lose = true; await ca.sync(); assert.equal((await head()).rev, 2); assert.equal(a.store.data.net.rev, 1); lose = false;
    a.store.money(30); a.store.data.net = JSON.parse(JSON.stringify(a.store.data.net)); await ca.sync(); assert.equal(asks(a).length, 0, 'kendi kaydıyla çakıştı'); assert.deepEqual({ ...await head() }, { rev: 3, money: 600 }); assert.equal(a.store.data.net.rev, 3);
    lose = true; a.store.money(5); await ca.sync(); lose = false; await b.net.account.login('Deniz48', PASS); await cb.sync(); calm(b); b.store.money(200); await cb.sync(); assert.equal((await head()).rev, 5); a.store.money(1); await ca.sync(); assert.equal(asks(a).length, 1, 'öbür telefonun kaydı ezildi'); assert.equal((await head()).money, 805);
  } finally { a.stop(); b.stop(); }
});

online('buluttan kayıt yerine başka bir şey ya da yeni sürümün kaydı gelirse telefondaki durur, buluttaki ezilmez', async s => {
  let reply = null, gets = 0; const a = await game(s.port, { fetch: async (u, o) => { if (o.method === 'GET' && u.endsWith('/save')) { gets++; if (reply) return new Response(JSON.stringify(reply)); } return fetch(u, o); } }); a.net.update = () => {}; const c = a.net.cloud; try {
    await a.net.account.guest(); await a.net.account.register('Deniz48', PASS); a.store.money(700); a.store.stat('time', 900); await c.sync(); let rev = 6;
    for (const save of [undefined, 'x', [], {}, { v: a.store.data.v + 1, money: 9 }]) { await s.app.db.run('UPDATE save SET rev = ' + ++rev); reply = { rev, at: 1, money: 1, time: 1, save }; await c.sync(); calm(a); assert.equal(a.store.data.money, 1200, JSON.stringify(save)); assert.ok(!c.waiting); }
    assert.equal((await s.app.db.get('SELECT rev FROM save')).rev, rev); const n = gets; for (let i = 0; i < 100; i++) c.update(5, true); await c.sync(); assert.ok(gets === n, 'okuyamadığı kaydı indirip durdu: ' + (gets - n));
  } finally { a.stop(); }
});

online('belirteç başka sunucuya yollanmaz', async s => {
  const a = await game(s.port); await a.net.account.guest(); const b = await game(s.port, { data: { net: { at: 'wss://baska.ornek', token: 'gizli', id: 'Q', guest: false, hide: ['Z'] } } }); try { assert.equal(b.net.account.me.token, ''); assert.deepEqual(b.store.data.net.hide, ['Z']); } finally { a.stop(); b.stop(); }
});

test('kaydın yazısı telefon kapanıp açılınca aynı kalır: yoksa her açılış ilerleme sanılırdı', async () => {
  const { createStore } = await import('../src/game/store.js'), store = createStore(bus, { storage: null }), own = ({ settings, net, level, ...x }) => JSON.stringify(x); store.gift('kartal'); store.equip('kartal'); store.gift('br_pro'); store.equip('br_pro'); store.stat('time', 12.5); store.data.done.a = 1; assert.equal(own(repairSave(JSON.parse(JSON.stringify(store.data)))), own(store.data));
});

online('sunucu eski bir yedekten kuruldu: telefondaki daha yeni ilerleme eskisiyle ezilmez, sessizce geri yazılır', async s => {
  const a = await game(s.port); a.net.update = () => {}; const c = a.net.cloud; try {
    await a.net.account.guest(); await a.net.account.register('Deniz48', PASS); a.store.money(700); a.store.stat('time', 900); await c.sync(); const old = (await s.app.db.get('SELECT rev, money, body FROM save')); a.store.money(100); await c.sync(); assert.equal(a.store.data.net.rev, 2);
    (await s.app.db.run('UPDATE save SET rev = ?, money = ?, body = ?', old.rev, old.money, old.body)); a.bus.emit('net', { what: 'sign' }); await c.sync(); calm(a); assert.equal(a.store.data.money, 1300); assert.equal(asks(a).length, 0); assert.equal((await s.app.db.get('SELECT money FROM save')).money, 1300);
  } finally { a.stop(); }
});
