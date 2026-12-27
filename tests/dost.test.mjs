import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { RULES, SESLI, createDost, createSoluk } from '../src/audio/dost.js';
import { createKonus, openVoices } from '../src/audio/konus.js';
import { SESLENDIRME } from '../src/audio/sesler.js';
import tr from '../assets/anlatici/tr.ses';
import en from '../assets/anlatici/en.ses';
import soluk from '../assets/anlatici/soluk.ses';
const KAYITLAR = { PACKS: { tr, en }, SOLUK: soluk };
import { SOLUK, SOZLER } from '../tools/sozler.js';

/** Sessiz sahne: her söz 1,5 sn. */
function stage(more = {}) {
  const hear = {}, bus = { on: (n, f) => (hear[n] ||= []).push(f), emit: (n, e) => hear[n]?.forEach(f => f(e)) }, said = [], S = { t: 0, mode: 'acik', talk: false, lesson: null, cuts: 0, P: { mode: 'ride', speed: 6 } };
  const D = createDost({ bus, say: (k, i) => { said.push([k, i, +S.t.toFixed(2)]); return k.startsWith('say') ? 0.5 : 1.5; }, stock: k => SOZLER[k]?.tr.length || 0, cut: () => S.cuts++, mode: () => S.mode, quiet: () => S.talk, rand: () => 0.3, seen: { has: () => true, add() {} }, ...more });
  const run = (sec, s = {}) => { for (let i = 0; i < sec * 30; i++) { S.t += 1 / 30; D.update(1 / 30, { on: true, player: S.P, lesson: S.lesson, wet: 0, hour: 17, ...s }); } };
  return { bus, said, S, D, run, calm() { run(40); said.length = 0; } };
}
const big = { quality: 'clean', airTime: 1.6, drop: 3, score: 0, tricks: [] }, neat = { quality: 'perfect', airTime: 0.9, drop: 1, score: 0, tricks: [] };

test('dost: seyrek konuşur, aynı sözü beş dakikada bir daha söylemez', () => {
  const q = stage(); q.calm(); for (let i = 0; i < 60; i++) { q.bus.emit('land', { ...big }); q.run(3); }
  assert.ok(q.said.length >= 3 && q.said.length <= 8, 'üç dakikada ' + q.said.length); for (let i = 1; i < q.said.length; i++) { assert.ok(q.said[i][2] - q.said[i - 1][2] >= 13.4); assert.notEqual(q.said[i][1], q.said[i - 1][1]); }
  assert.equal(new Set(q.said.slice(0, 5).map(s => s[1])).size, Math.min(5, q.said.length));
});
test('dost: büyük an küçüğü yener, geciken söz düşer', () => {
  const q = stage(); q.calm(); q.bus.emit('land', { ...neat }); q.bus.emit('transfer', {}); q.run(1); assert.deepEqual(q.said.map(s => s[0]), ['transfer']);
  q.run(2); q.bus.emit('land', { ...big }); q.run(30); assert.equal(q.said.length, 1, 'arası dolmadan gelen an sonradan söylenmez');
});
test('dost: ders bir kez, ekrandayken; sayım saatinde ve sözü keserek', () => {
  const q = stage(); q.calm(); q.S.lesson = 'hop'; q.run(1); q.S.lesson = null; q.bus.emit('lesson', { id: 'hop', done: true }); q.run(3); q.S.lesson = 'hop'; q.run(3); q.S.lesson = null; assert.deepEqual(q.said.map(s => s[0]), ['hop', 'oldu']);
  q.run(20); q.said.length = 0; q.bus.emit('transfer', {}); q.run(0.5); const t = q.S.t; for (const n of [3, 2, 1, 0]) { q.bus.emit('countdown', { n }); q.run(1); }
  assert.deepEqual(q.said.map(s => s[0]), ['transfer', 'say3', 'say2', 'say1', 'git']); assert.equal(q.S.cuts, 1); q.said.slice(1).forEach((s, i) => assert.ok(Math.abs(s[2] - t - i) < 0.08, 'sayım saatinde'));
});
test('dost: ilk karşılama dersi bekler, bir kez söylenir; zıpla dersi başka sözü keser, onu kesmez', () => {
  const kept = new Set(), seen = { has: k => kept.has(k), add: k => kept.add(k) }, q = stage({ seen }); q.S.lesson = 'pedal'; q.run(3); q.S.lesson = null; q.run(6); assert.deepEqual(q.said.map(s => s[0]), ['pedal', 'acilis']); assert.ok(kept.has('acilis')); q.run(60); assert.equal(q.said.length, 2);
  kept.clear(); const w = stage({ seen, say: k => { w.said.push([k]); return 4; } }); w.run(1.5); w.S.lesson = 'hop'; w.run(1); assert.deepEqual(w.said.map(s => s[0]), ['acilis']); assert.equal(w.S.cuts, 0); w.S.lesson = null; w.run(40); w.bus.emit('transfer', {}); w.run(1); w.S.lesson = 'trick'; w.run(1); assert.deepEqual(w.said.map(s => s[0]), ['acilis', 'transfer', 'trick']); assert.equal(w.S.cuts, 1);
  const again = stage({ seen }); again.run(5); assert.deepEqual(again.said.map(s => s[0]), ['basla']);
});
test('dost: yarışın sonucu', () => {
  const end = (win, result) => { const q = stage(); q.calm(); q.bus.emit('mission', { state: 'start', kind: 'race' }); q.run(20); q.bus.emit('mission', { state: 'win', kind: 'race', ...win }); q.run(1); q.bus.emit('result', result); q.run(3, { on: false }); return q.said.map(s => s[0]).join(); };
  assert.equal(end({ medal: 'gold', time: 40, before: null }, { time: 40, medal: 'gold', aim: null }), 'altin'); assert.equal(end({ medal: 'silver', time: 40, before: 44 }, { time: 40, medal: 'silver', aim: { at: 30 } }), 'rekor');
  assert.equal(end({ medal: 'silver', time: 40, before: null }, { time: 40, medal: 'silver', aim: { at: 39 } }), 'kilpayi'); assert.equal(end({ medal: 'bronze', time: 40, before: 38 }, { time: 40, medal: 'bronze', aim: { at: 30 } }), 'bronz');
});
test('dost: kendi rekorunu geçince rekor, aynı hattın altını bir kez', () => {
  const q = stage(); q.calm(); const win = (e, s = 130) => { q.said.length = 0; q.bus.emit('mission', { state: 'win', ...e }); q.run(s); return q.said.map(s => s[0]).join(); };
  assert.equal(win({ id: 'a', kind: 'race', medal: 'gold', time: 40, before: null }), 'altin'); assert.equal(win({ id: 'a', kind: 'race', medal: 'gold', time: 39, before: 40 }), 'rekor'); assert.equal(win({ id: 'a', kind: 'race', medal: 'gold', time: 41, before: 39 }), '', 'geçilmeyen altın yeniden kutlanmaz');
  assert.equal(win({ id: 'b', kind: 'zone', medal: 'silver', score: 900, before: 700 }), 'rekor', 'puanda da');
});
test('dost: hareket yalnız havada bir şey yapınca, düşen rakip yalnız yakındaysa', () => {
  const q = stage(); q.calm(); const land = tricks => { q.said.length = 0; q.bus.emit('land', { quality: 'clean', airTime: 1.1, drop: 3, score: 400, tricks }); q.run(50); return q.said.map(s => s[0]).join(); };
  assert.equal(land([{ id: 'air', points: 100 }, { id: 'drop', points: 200 }, { id: 'seat1', points: 100 }]), ''); assert.equal(land([{ id: 'backflip1', points: 500 }]), 'hareket');
  q.S.P.pos = { x: 0, z: 0 }; q.said.length = 0; q.bus.emit('rival', { type: 'fall', pos: { x: 60, z: 0 } }); q.run(2); assert.equal(q.said.length, 0); q.bus.emit('rival', { type: 'fall', pos: { x: 9, z: 0 } }); q.run(2); assert.equal(q.said[0][0], 'rakip');
});
test('dost: yoğun sürüşte de dakikada üç sözü geçmez, odadaki arkadaş konuşunca bir süre susar', () => {
  const q = stage(); q.calm(); const kinds = [() => q.bus.emit('transfer', {}), () => q.bus.emit('land', { ...big }), () => q.bus.emit('land', { ...neat }), () => q.bus.emit('crash', {}), () => q.bus.emit('wheelie', { phase: 'mark', m: 25 }), () => q.bus.emit('stairs', { phase: 'end', n: 60 })]; for (let i = 0; i < 240; i++) { kinds[i % 6](); q.run(2.5); }
  assert.ok(q.said.length > 12 && q.said.length <= 31, 'on dakikada ' + q.said.length); for (const [k, i, t] of q.said) assert.ok(q.said.filter(s => s[2] >= t && s[2] < t + 60).length <= 3); for (let i = 1; i < q.said.length; i++) assert.notEqual(q.said[i][0] + q.said[i][1], q.said[i - 1][0] + q.said[i - 1][1]);
  q.calm(); q.run(120); q.S.talk = true; q.run(1); q.S.talk = false; q.run(3); q.bus.emit('transfer', {}); q.run(1); assert.equal(q.said.length, 0, 'iki cümlenin arasına girmez'); q.run(4); q.bus.emit('transfer', {}); q.run(1); assert.equal(q.said.length, 1);
});
test('konus: yalnız seçilen dil okunur, dil değişince öbürü bırakılır, çözülmüş ses azdır', async () => {
  let open = 0; const K = createKonus({ decodeAudioData: (b, ok) => { open++; ok({ duration: 1, b }); } }, 'tr', KAYITLAR); assert.equal(K.stock('soz', 'buyuk'), 0, 'istenmeden okunmaz'); await K.load(); assert.equal(K.stock('soz', 'buyuk'), SOZLER.buyuk.tr.length); const tr = K.ms('soz', 'acilis0');
  const get = n => new Promise(f => K.get('soz', n, f)); await get('buyuk0'); await get('buyuk0'); assert.equal(open, 1, 'aynı söz bir kez çözülür'); for (const k of ['buyuk1', 'buyuk2', 'buyuk3', 'buyuk4', 'dusme0', 'dusme1', 'dusme2', 'dusme3']) await get(k); await get('buyuk0'); assert.equal(open, 10, 'en eskisi bırakılmış');
  K.use('en'); await K.load(); assert.notEqual(K.ms('soz', 'acilis0'), tr); K.use('de'); await K.load(); assert.equal(K.stock('soz', 'buyuk'), 0, 'sesi olmayan dilde kimse konuşmaz'); assert.ok(K.stock('soluk', 'of') > 0);
});
test('dost: susması gereken yerde susar', () => {
  const q = stage(); q.calm(); q.S.talk = true; q.bus.emit('land', { ...big }); q.run(2); q.S.talk = false; q.S.mode = 'kapali'; q.bus.emit('transfer', {}); q.run(20); q.S.mode = 'ders'; q.bus.emit('transfer', {}); q.run(2); assert.equal(q.said.length, 0);
  q.S.mode = 'acik'; q.run(1, { on: false, title: true }); q.bus.emit('land', { ...big }); q.run(3, { on: false, title: true }); assert.equal(q.said.length, 0, 'başlık filminde konuşmaz');
});
test('dost: bekleyene takılır, yağmuru bir kez söyler', () => { const q = stage(); q.calm(); q.S.P.speed = 0; q.run(42); q.S.P.speed = 6; q.run(20); q.run(30, { wet: 0.5 }); assert.deepEqual(q.said.map(s => s[0]), ['bekliyor', 'yagmur']); });
test('soluk: uçuşta sevinç, düşüşte of, yalnız sürerken', () => {
  const hear = {}, out = [], s = createSoluk({ bus: { on: (n, f) => { hear[n] = f; } }, play: n => out.push(n), rand: () => 0 }); hear.crash({}); s.update(0.1, { mode: 'ride', airborne: true, airTime: 1, speed: 8 }, true); hear.crash({}); assert.deepEqual(out, ['sevinc', 'of']);
});
test('sözler: her durumun sözü ve sesi var, paketler ölçülü', () => {
  assert.deepEqual(readdirSync(new URL('../assets/anlatici', import.meta.url)).sort(), [...SESLI, 'soluk'].map(l => l + '.ses').sort()); for (const [k, v] of Object.entries(SOZLER)) assert.ok(RULES[k] && v.tr.length === v.en.length, k); for (const k in RULES) assert.ok(SOZLER[k], k); for (const l of ['tr', 'en']) assert.ok(!/dur dur/i.test(Object.values(SOZLER).flatMap(v => v[l]).join('|')));
  for (const [l, T] of [['tr', SOZLER], ['en', SOZLER], ['soluk', SOLUK]]) { const b = new Uint8Array(readFileSync(new URL(`../assets/anlatici/${l}.ses`, import.meta.url))), V = openVoices(b); assert.ok(b.length < 420e3, l); for (const k in T) assert.equal(V.stock(k), (T[k][l] || T[k]).length, `${l} ${k}: node tools/seslendir.mjs ${l}`); assert.ok(V.data(Object.keys(T)[0] + '0').byteLength > 2000); }
});
test('seslendirme kapalıyken paket okunmaz, kimse konuşmaz', { skip: SESLENDIRME }, async () => { const K = createKonus({ decodeAudioData() { throw new Error('ses çözülmemeli'); } }, 'tr'); await K.load(); assert.equal(K.stock('soz', 'acilis') + K.stock('soluk', 'of'), 0); });
