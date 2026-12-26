import assert from 'node:assert/strict'; import test from 'node:test';
import { repairSave } from '../src/game/store.js';
import { game } from './online-oyuncu.mjs';
import { PASS, online } from './online-yardim.mjs';

/** Hesap ve bulut kaydı: iki telefon, bir hesap, gerçek sunucu. */
const calm = g => g.net.cloud.update(0, true), asks = g => g.said.filter(e => e.what === 'conflict'), bus = { on() {}, emit() {} };

online('ilerleme öbür telefona geçer; ikisinde birden ilerlenince bir kez sorulur, seçilen kalır', async s => {
  const a = await game(s.port), b = await game(s.port); a.net.update = b.net.update = () => {}; const ca = a.net.cloud, cb = b.net.cloud; try {
    await a.net.account.guest(); await ca.sync(); assert.equal(s.app.db.get('SELECT COUNT(*) AS n FROM save').n, 0, 'misafirin kaydı buluta yazıldı'); assert.equal((await a.net.account.register('Deniz48', 'kisa')).error, 'pass_short'); const r = await a.net.account.register('Deniz48', PASS); assert.ok(r.ok && r.code); a.store.money(700); a.store.stat('time', 900); await ca.sync(); assert.equal(a.store.data.net.rev, 1);
    assert.equal((await b.net.account.login('deniz48', 'yanlis parola')).error, 'wrong'); assert.ok((await b.net.account.login('deniz48', PASS)).ok); await cb.sync(); assert.ok(cb.waiting); assert.equal(b.store.data.money, 500, 'sürerken kayıt değişti'); calm(b); assert.equal(b.store.data.money, 1200); assert.equal(b.store.data.net.name, 'Deniz48'); const { body } = s.app.db.get('SELECT body FROM save'); assert.ok(!body.includes('token') && !body.includes('settings'));
    b.store.money(100); await cb.sync(); assert.equal(b.store.data.net.rev, 2); a.store.money(50); await ca.sync(); await ca.sync(); assert.equal(asks(a).length, 1); assert.equal(asks(a)[0].cloud.money, 1300); assert.equal(asks(a)[0].phone.money, 1250); assert.ok(await ca.choose('phone')); assert.equal(a.store.data.net.rev, 3); await cb.sync(); calm(b); assert.equal(b.store.data.money, 1250); assert.equal(asks(b).length, 0);
    a.store.money(5); await ca.sync(); b.store.money(9); await cb.sync(); assert.equal(asks(b).length, 1); assert.ok(await cb.choose('cloud')); calm(b); assert.equal(b.store.data.money, 1255);
  } finally { a.stop(); b.stop(); }
});

online('kazançsız kısa sürüş uğruna soru sorulmaz; kayıt beklerken kazanılan para sessizce silinmez', async s => {
  const a = await game(s.port), b = await game(s.port); a.net.update = b.net.update = () => {}; const ca = a.net.cloud, cb = b.net.cloud; try {
    await a.net.account.guest(); await a.net.account.register('Deniz48', PASS); a.store.stat('time', 900); await ca.sync(); await b.net.account.login('Deniz48', PASS); await cb.sync(); calm(b);
    a.store.money(300); await ca.sync(); b.store.stat('time', 20); await cb.sync(); assert.equal(asks(b).length, 0); assert.ok(cb.waiting); calm(b); assert.equal(b.store.data.money, 800);
    a.store.money(10); await ca.sync(); await cb.sync(); assert.ok(cb.waiting); b.store.money(40); calm(b); assert.equal(b.store.data.money, 840, 'kazanılan para gitti'); assert.equal(asks(b).length, 1); assert.ok(await cb.choose('phone')); assert.equal(s.app.db.get('SELECT money FROM save').money, 840);
  } finally { a.stop(); b.stop(); }
});

online('başka telefonda değişen parola oturumu düşürür; yeniden girince soru sorulmadan sürer; hesap silinince geriye bir şey kalmaz', async s => {
  const a = await game(s.port), b = await game(s.port); a.net.update = b.net.update = () => {}; const cb = b.net.cloud; try {
    await a.net.account.guest(); const r = await a.net.account.register('Deniz48', PASS); await b.net.account.login('Deniz48', PASS); b.store.stat('time', 900); await cb.sync(); assert.equal(b.store.data.net.rev, 1); const again = await a.net.account.recover('Deniz48', r.code, PASS + '!'); assert.ok(again.ok && again.code !== r.code);
    b.store.money(60); await cb.sync(); assert.ok(b.net.account.me.out); assert.equal(b.net.account.me.name, 'Deniz48'); assert.equal(b.store.data.money, 560); assert.ok((await b.net.account.login('Deniz48', PASS + '!')).ok); await cb.sync(); assert.equal(asks(b).length, 0); assert.equal(b.store.data.net.rev, 2);
    assert.ok((await a.net.account.logout()).ok); assert.equal(a.store.data.net.token, undefined); assert.equal((await b.net.account.remove('yanlis')).error, 'wrong'); assert.ok((await b.net.account.remove(PASS + '!')).ok); assert.equal(b.store.data.net.id, undefined); assert.equal(b.store.data.money, 560); assert.equal(s.app.db.get('SELECT (SELECT COUNT(*) FROM save) + (SELECT COUNT(*) FROM user WHERE pass IS NOT NULL) AS n').n, 0);
  } finally { a.stop(); b.stop(); }
});

online('belirteç başka sunucuya yollanmaz', async s => {
  const a = await game(s.port); await a.net.account.guest(); const b = await game(s.port, { data: { net: { at: 'wss://baska.ornek', token: 'gizli', id: 'Q', guest: false, hide: ['Z'] } } }); try { assert.equal(b.net.account.me.token, ''); assert.deepEqual(b.store.data.net.hide, ['Z']); } finally { a.stop(); b.stop(); }
});

test('kaydın yazısı telefon kapanıp açılınca aynı kalır: yoksa her açılış ilerleme sanılırdı', async () => {
  const { createStore } = await import('../src/game/store.js'), store = createStore(bus, { storage: null }), own = ({ settings, net, level, ...x }) => JSON.stringify(x); store.gift('kartal'); store.equip('kartal'); store.gift('br_pro'); store.equip('br_pro'); store.stat('time', 12.5); store.data.done.a = 1; assert.equal(own(repairSave(JSON.parse(JSON.stringify(store.data)))), own(store.data));
});
