import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, createDost, createSoluk } from '../src/audio/dost.js';
import { openVoices } from '../src/audio/konus.js';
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
test('dost: yarışın sonucu', () => {
  const end = (win, result) => { const q = stage(); q.calm(); q.bus.emit('mission', { state: 'start', kind: 'race' }); q.run(20); q.bus.emit('mission', { state: 'win', kind: 'race', ...win }); q.run(1); q.bus.emit('result', result); q.run(3, { on: false }); return q.said.map(s => s[0]).join(); };
  assert.equal(end({ medal: 'gold', time: 40, before: null }, { time: 40, medal: 'gold', aim: null }), 'altin'); assert.equal(end({ medal: 'silver', time: 40, before: 44 }, { time: 40, medal: 'silver', aim: { at: 30 } }), 'rekor');
  assert.equal(end({ medal: 'silver', time: 40, before: null }, { time: 40, medal: 'silver', aim: { at: 39 } }), 'kilpayi'); assert.equal(end({ medal: 'bronze', time: 40, before: 38 }, { time: 40, medal: 'bronze', aim: { at: 30 } }), 'bronz');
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
  for (const [k, v] of Object.entries(SOZLER)) assert.ok(RULES[k] && v.tr.length === v.en.length, k); for (const k in RULES) assert.ok(SOZLER[k], k); for (const l of ['tr', 'en']) assert.ok(!/dur dur/i.test(Object.values(SOZLER).flatMap(v => v[l]).join('|')));
  for (const [l, T] of [['tr', SOZLER], ['en', SOZLER], ['soluk', SOLUK]]) { const b = new Uint8Array(readFileSync(new URL(`../assets/anlatici/${l}.ses`, import.meta.url))), V = openVoices(b); assert.ok(b.length < 420e3, l); for (const k in T) assert.equal(V.stock(k), (T[k][l] || T[k]).length, `${l} ${k}: node tools/seslendir.mjs ${l}`); assert.ok(V.data(Object.keys(T)[0] + '0').byteLength > 2000); }
});
