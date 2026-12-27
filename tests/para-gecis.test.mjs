// Para biriminin değişmesi: 1 Coin 1 dolar oldu, eski yüz Coin yeni bir Coin eder. Hiçbir kopya iki kez çevrilmez: telefon, yedek, kayıt kodu, bulut, sunucunun veritabanı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { createBus } from '../src/core/events.js';
import { SAVE_KEY, SAVE_VERSION, START_MONEY, createStore, newCoins, repairSave } from '../src/game/store.js';
import { packSave, readSave } from '../src/game/savecode.js';
import { game } from './online-oyuncu.mjs'; import { PASS, online } from './online-yardim.mjs';

const mem = (init = {}) => { const m = { ...init }; return { m, getItem: k => (k in m ? m[k] : null), setItem(k, v) { m[k] = String(v); }, removeItem(k) { delete m[k]; } }; }, copy = o => JSON.parse(JSON.stringify(o));
const open = (storage, o = {}) => createStore(createBus(), { storage, ...o }), old = (v, more = {}) => ({ v, money: 123450, xp: 30000, owned: ['kartal', 'he_ff', 'p_mat'], loadout: { bike: 'kartal', helmet: 'he_ff', paint: 'p_mat' }, builds: { kartal: { paint: 'p_mat' } }, done: { 'transfer:imam': 1 }, best: { teslimat: 1850, slalom: 18.2 }, found: [1, 5], stats: { dist: 9000, combo: 8450, earned: 456789, spent: 333339, deliveries: 4 }, market: { step: 3, got: 20000, bought: 1, starter: true, seen: ['fis-1'] }, ...more });

test('birinci, ikinci ve üçüncü sürümün kaydı: para yüze bölünür, alınanlar, dereceler ve deneyim kalır; ikinci okuyuş değiştirmez', () => {
  assert.equal(SAVE_VERSION, 6); for (const v of [1, 2, 3]) {
    const raw = old(v), d = repairSave(raw); assert.deepEqual([d.v, d.money, d.xp, d.stats.earned, d.stats.spent, d.best.teslimat], [6, 1235, 30000, 4568, 3334, 19], 'sürüm ' + v); assert.equal(raw.money, 123450, 'gelen nesneye dokunulmaz');
    assert.deepEqual([d.stats.dist, d.stats.combo, d.stats.deliveries, d.best.slalom, d.found, d.done['transfer:imam']], [9000, 8450, 4, 18.2, [1, 5], 1], 'para olmayan sayı çevrilmez'); for (const id of raw.owned) assert.ok(d.owned.includes(id), id); assert.deepEqual([d.loadout.bike, d.loadout.helmet, d.loadout.paint], ['kartal', 'he_ff', 'p_mat']);
    assert.deepEqual(repairSave(copy(d)), d); assert.deepEqual([d.market.starter, d.market.bought, d.market.seen], [true, 1, ['fis-1']]);
  }
});
test('1 eski Coin 1 olur, 0 sıfır kalır, bozuk para başlangıç parasına döner', () => {
  assert.deepEqual([0, 1, 99, 100, 101, 400000].map(newCoins), [0, 1, 1, 1, 2, 4000]); for (const v of [1, 2, 3]) { assert.equal(repairSave({ v, money: 0 }).money, 0); assert.equal(repairSave({ v, money: 1 }).money, 1); assert.equal(repairSave({ v, money: 'çok' }).money, START_MONEY); } assert.equal(repairSave({ v: 4, money: 1 }).money, 1);
});
test('oyun kaydetmeden kapanırsa sonraki açılış eskiyi bir kez daha çevirir, sonuç aynıdır; kaydettikten sonra çevrilmez', () => {
  const st = mem({ [SAVE_KEY]: JSON.stringify(old(3)) }), a = open(st); assert.equal(a.data.money, 1235); assert.equal(JSON.parse(st.m[SAVE_KEY]).v, 3, 'okumak yazmaz'); const b = open(st); assert.equal(b.data.money, 1235); b.save(); assert.equal(JSON.parse(st.m[SAVE_KEY]).v, SAVE_VERSION); for (let i = 0; i < 3; i++) { const c = open(st); assert.equal(c.data.money, 1235); c.save(); }
});
test('yeni kaydın üstüne gelen eski kayıt ve eski kayıt kodu kendi sürümüyle çevrilir', () => {
  const st = mem(), s = open(st); s.money(700); s.adopt(old(3)); assert.equal(s.data.money, 1235); s.save(); assert.equal(open(st).data.money, 1235); s.adopt(copy(s.data)); assert.equal(s.data.money, 1235, 'yeni kayıt olduğu gibi alınır');
  const code = packSave(old(3)), d = readSave(code); assert.equal(d.money, 1235); assert.equal(readSave(packSave(d)).money, 1235);
});
test('fiş defteri çevrimden geçer: işlenmiş alım yeniden ödenmez, yenisi yeni miktarla ödenir', () => {
  const s = open(mem({ [SAVE_KEY]: JSON.stringify(old(3)) })); assert.equal(s.grant('coins_s', 'fis-1'), 0); assert.equal(s.data.money, 1235); assert.equal(s.grant('coins_s', 'fis-2'), 400); assert.equal(s.data.money, 1635);
});

online('bulutta eski kayıt: yeni sürüm bir kez çevirir, soruda çevrilmiş para görünür', async s => {
  const b = await game(s.port); b.net.update = () => {}; const c = b.net.cloud, asks = () => b.said.filter(e => e.what === 'conflict'); try {
    await b.net.account.guest(); await b.net.account.register('Deniz48', PASS); b.store.money(700); b.store.stat('time', 900); await c.sync(); assert.deepEqual({ ...await s.app.db.get('SELECT rev, money, v FROM save') }, { rev: 1, money: 705, v: SAVE_VERSION });
    const body = JSON.stringify(old(3, { stats: { time: 2000 } })); await s.app.db.run('UPDATE save SET rev = 2, money = 123450, time = 2000, v = 3, body = ?', body); b.store.money(10); b.bus.emit('net', { what: 'sign' }); await c.sync();
    assert.equal(asks().length, 1); assert.deepEqual([asks()[0].cloud.money, asks()[0].phone.money], [1235, 715]); assert.ok(await c.choose('cloud')); c.update(0, true); assert.equal(b.store.data.money, 1235); b.store.money(5); await c.sync(); assert.deepEqual({ ...await s.app.db.get('SELECT rev, money, v FROM save') }, { rev: 3, money: 1240, v: SAVE_VERSION });
  } finally { b.stop(); }
});
online('eski sürüm yolladı, yanıtını alamadan güncellendi: telefon kendi kaydını başkasınınki sanmaz', async s => {
  const a = await game(s.port); a.net.update = () => {}; const c = a.net.cloud, asks = () => a.said.filter(e => e.what === 'conflict'); try {
    await a.net.account.guest(); await a.net.account.register('Deniz48', PASS); a.store.money(700); a.store.stat('time', 900); await c.sync(); const { money, xp, owned, stats } = a.store.data;
    await s.app.db.run('UPDATE save SET rev = 2, money = ?, time = ?, v = 3', money * 100, Math.round(stats.time)); a.store.data.net.sent = { rev: 2, mark: 'eski', then: [money * 100, xp, owned.length, Math.round(stats.time)] }; a.store.money(3); a.bus.emit('net', { what: 'sign' }); await c.sync();
    assert.equal(asks().length, 0); assert.equal(a.store.data.money, 708); assert.deepEqual({ ...await s.app.db.get('SELECT rev, money, v FROM save') }, { rev: 3, money: 708, v: SAVE_VERSION });
  } finally { a.stop(); }
});
test('sunucunun eski veritabanı açılınca kayıtlar üçüncü sürüm sayılır, para ve gövde değişmez', { skip: !process.getBuiltinModule('node:sqlite') }, async () => {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite'), { STEPS } = await import('../server/src/schema.js'), { openDb } = await import('../server/src/db.js'), dir = mkdtempSync(join(tmpdir(), 'para-')), file = join(dir, 'x.db'); try {
    const k = STEPS.findIndex(q => q.includes('ALTER TABLE save ADD COLUMN v')); assert.ok(k > 0); const d = new DatabaseSync(file); for (let i = 0; i < k; i++) d.exec(STEPS[i]); d.exec(`PRAGMA user_version = ${k}; PRAGMA foreign_keys = OFF; INSERT INTO save (user, rev, at, money, time, body) VALUES (1, 4, 9, 123450, 60, '{"v":3,"money":123450}')`); d.close();
    const db = openDb(file), row = db.get('SELECT rev, money, v, body FROM save'); assert.deepEqual({ ...row }, { rev: 4, money: 123450, v: 3, body: '{"v":3,"money":123450}' }); assert.equal(repairSave(JSON.parse(row.body)).money, 1235); db.close?.();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
