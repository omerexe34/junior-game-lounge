// Kaydı yazıyla taşımak: src/game/savecode.js ve store.adopt
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { SAVE_VERSION, createStore } from '../src/game/store.js';
import { packSave, readSave } from '../src/game/savecode.js';

const rich = () => {
  const s = createStore(createBus(), { storage: null }); s.money(10000); s.xp(9000); for (const id of ['yoruk', 'el_kor', 'poyraz', 'he_dh', 'ma_okapi', 'p_nar']) { assert.ok(s.buy(id).ok, id); s.equip(id); }
  Object.assign(s.data, { found: [1, 5, 7], best: { 'race:kasaba': 58.433333 }, done: { 'transfer:imam': 1 }, ghosts: { kasaba: { o: [1], d: 'x'.repeat(9000) } } }); s.setting('quality', 'low'); return s;
};
const same = ['money', 'xp', 'level', 'owned', 'loadout', 'builds', 'done', 'best', 'found', 'stats'];

test('kayıt kodu: ilerleme eksiksiz gider gelir, ayar ve hayalet girmez', () => {
  const a = rich(), code = packSave(a.data); assert.match(code, /^JF2\.[A-Za-z0-9+/=]+\.[0-9a-z]+$/); assert.ok(code.length < 6000, String(code.length));
  const b = readSave(code); for (const k of same) assert.deepEqual(b[k], a.data[k], k); assert.deepEqual(b.builds, { yoruk: { grips: 'el_kor' }, poyraz: { fork: 'ma_okapi', paint: 'p_nar' } });
  assert.deepEqual(b.ghosts, {}); assert.equal(b.settings.quality, 'auto');
});

test('kayıt kodu: eski sürümde kopyalanmış kod da açılır ve yeni sürüme taşınır', () => {
  const a = rich(); Object.assign(a.data, { v: 1, done: { tutorial: 5, dam: 1 }, best: { tepedenLimana: 40, gecitler: 61 } }); const b = readSave(packSave(a.data)); assert.equal(b.v, SAVE_VERSION); assert.ok(a.data.money > 100); assert.equal(b.money, Math.ceil(a.data.money / 100), 'eski kodun parası bir kez çevrilir'); assert.equal(readSave(packSave(b)).money, b.money, 'yeni kod çevrilmez'); assert.deepEqual(b.owned, a.data.owned); assert.deepEqual(b.done, { dam: 1, 'md:tepedenLimana': 3, 'md:gecitler': 2 }); assert.deepEqual(b.best, {});
});
test('kayıt kodu: geri yüklemek günün hediyesini, görevi ve satın alınmış paketi ikinci kez vermez', () => {
  const s = createStore(createBus(), { storage: null, now: () => new Date(2027, 0, 5, 12).getTime() }); assert.ok(s.takeDaily() > 0); assert.equal(s.grant('coins_xl', 'fis'), 15000); s.adopt(readSave(packSave(s.data))); const m = s.data.money;
  assert.equal(s.takeDaily(), 0); assert.equal(s.grant('coins_xl', 'fis'), 0); assert.equal(s.data.money, m); assert.equal(s.grant('coins_s', 'yeni'), 400, 'ilk alımın iki katı da bir kezdir');
});
test('kayıt kodu: eski para biriminin kodu (JF1) okunur, eski oyun yeni kodu tanımaz', () => {
  const code = packSave({ v: 3, money: 123450, owned: ['kartal'] }), [, body, sum] = code.split('.'), b = readSave(`JF1.${body}.${sum}`); assert.equal(b.money, 1235); assert.ok(b.owned.includes('kartal')); assert.ok(!/JF1\./.test(packSave(b)));
});
test('kayıt kodu: mesajdan geçerken araya giren boşluk, satır sonu ve çevresindeki yazı bozmaz', () => {
  const a = rich(), code = packSave(a.data), cut = code.match(/.{1,60}/g).join('\n ');
  for (const t of [` ${cut} \n`, `Kaydım:\n${code}\nbunu yapıştır`, `>${code}`, code.replace(/(.{30})/g, '$1\u200b')]) assert.equal(readSave(t)?.money, a.data.money, t.slice(0, 40));
});

test('kayıt kodu: eksik, oynanmış ya da alakasız yazı kabul edilmez', () => {
  const code = packSave(rich().data);
  for (const t of ['', null, undefined, 'merhaba', code.slice(0, -40), code.slice(10), code.replace(/A/, 'B'), 'JF1.e30=.zzz']) assert.equal(readSave(t), null, String(t).slice(0, 30));
});

test('kaydı almak: ilerleme değişir, ayarlar kalır, modeller yeni donanımı öğrenir', () => {
  const code = packSave(rich().data), bus = createBus(), s = createStore(bus, { storage: null }), worn = []; let resets = 0; bus.on('equip', e => worn.push(e.id)); bus.on('reset', () => resets++);
  s.setting('hand', 'sol'); s.adopt(readSave(code));
  assert.equal(s.data.loadout.bike, 'poyraz'); assert.equal(s.data.settings.hand, 'sol'); assert.equal(s.data.settings.quality, 'auto'); assert.equal(resets, 1); assert.ok(worn.includes('poyraz') && worn.includes('he_dh'), worn.join());
});
