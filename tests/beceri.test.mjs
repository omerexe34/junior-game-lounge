/** Beceriler (data/skills.js, game/beceri.js): basamağın hissi insan eliyle ölçülür; fiyatı, sürerek öğrenmesi, kaydı ve yarıştaki eşitliği. Fiyatın dengesi missions-economy.test.mjs'tedir. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js'; import { Ground } from '../src/core/ground.js'; import { RULES, createPhysics } from '../src/game/physics.js'; import { createBeceri } from '../src/game/beceri.js'; import { createStore, repairSave } from '../src/game/store.js'; import { packSave, readSave } from '../src/game/savecode.js';
import { DEFAULT_LOADOUT, byId, deriveStats } from '../src/data/catalog.js'; import { EVEN, PRICE, SKILLS, TOP, gain, priceAt, skillOf } from '../src/data/skills.js'; import { LEVELS as TEKER, levelAt } from '../src/game/wheelie.js'; import { LEVELS as STOPPIE, levelAt as stoppieAt } from '../src/game/stoppie.js';
const IN = o => ({ steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, ...o }), ALL = [0, 1, 2, 3, 4, 5], mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const ground = new Ground(); ground.setHeightmap({ x0: -5000, z0: -5000, cell: 1000, nx: 11, nz: 11, data: new Float32Array(121).fill(10) }, () => 'asphalt');
/** Uçsuz düz asfaltta v ile giden bisiklet; kind bitince ya da sec dolunca durur. el(W, tohum) -> t => girdi. */
function ride(kind, level, skill, el, seed, { v = 7, sec = 60, bike = 'marti' } = {}) {
  const bus = createBus(), ph = createPhysics({ ground, bus, stats: () => deriveStats({ ...DEFAULT_LOADOUT, bike }), geo: () => byId[bike].geo }), p = ph.player; Object.assign(p.rules, RULES[level]); p.rules.skill = { [kind]: skill }; let end = null; bus.on(kind, e => { if (e.phase === 'end') end ||= { ...e }; });
  ph.place(0, 10, -4000, 0, v); if (kind === 'stoppie') for (let i = 0; i < 15; i++) ph.step(1 / 60, IN()); const T = el(p[kind], seed); let t = 0; for (; t < sec && !end && p.mode === 'ride'; t += 1 / 60) ph.step(1 / 60, IN(T(t))); return { t, m: end?.m ?? p[kind].m, how: end?.how || (p.mode === 'crash' ? 'crash' : ''), v: p.speed };
}
const dice = seed => { let q = seed * 7919; return () => (q = q * 16807 % 2147483647) / 2147483647; };
/** Acemi baş parmak (tekteker.test.mjs'teki insan elinin daha yavaşı ve özensizi): react sn eskiyi görür, elinin ayarı her 0,4 saniyede off kadar şaşar. */
const thumb = (react, off) => (W, seed) => { const past = [], rnd = dice(seed); let hold = true, wait = 0, err = 0, et = 0; return t => { past.push([W.e, W.v]); const [e, v] = past[Math.max(0, past.length - 1 - Math.round(react * 60))]; if ((et -= 1 / 60) <= 0) { et = 0.4; err = (rnd() - 0.5) * off; } if ((wait -= 1 / 60) <= 0) { const h = t < react + 0.3 || e + v * react * 0.7 + err < 0; if (h !== hold) { hold = h; wait = 0.12; } } return { manual: t < 0.12, pedal: hold }; }; };
/** Çubuğu orta derinlikte tutmaya çalışan acemi. */
const pull = (react, off) => (W, seed) => { const past = [], rnd = dice(seed), bias = (rnd() - 0.5) * off; let x = 0.62, wait = 0, aim = 0.62 + bias; return () => { past.push([W.e, W.v]); const [e, v] = past[Math.max(0, past.length - 1 - Math.round(react * 60))]; if ((wait -= 1 / 60) <= 0) { wait = 0.18 + rnd() * 0.2; aim = Math.min(1, Math.max(0.1, 0.66 + bias - (e + v * react) * 1.1 + (rnd() - 0.5) * off)); } x += (aim - x) * 0.25; return { nose: x }; }; };
const seeds = n => Array.from({ length: n }, (_, i) => i + 1);

test('tek teker: her basamakta acemi el daha uzun gider, son basamakta dört katından çok; erken düşüşler azalır', () => {
  for (const level of ['kolay', 'normal', 'pro']) {
    const R = ALL.map(k => seeds(24).map(s => ride('wheelie', level, k, thumb(0.55, 0.5), s))), T = R.map(r => mean(r.map(q => q.t))), M = R.map(r => mean(r.map(q => q.m))), F = R.map(r => r.filter(q => q.t < 20).length / 24);
    console.log(`# tek teker ${level}: ${T.map((t, k) => `${k}: ${t.toFixed(0)} sn ${M[k].toFixed(0)} m, yirmi saniyeden önce %${Math.round(F[k] * 100)}`).join(' | ')}`);
    for (let k = 1; k <= TOP; k++) assert.ok(T[k] > T[k - 1] * 1.1, `${level} ${k}: ${T.map(t => t.toFixed(1))}`); assert.ok(T[TOP] > T[0] * 4, `${level} ${T[0].toFixed(1)} -> ${T[TOP].toFixed(1)}`); assert.ok(F[TOP] < 0.25 && F[0] > 0.75, `${level} ${F}`);
  }
});
test('tek teker: hiç düzeltmeyen usta da sonunda düşer, ama her basamakta daha geç', () => {
  for (const level of ['kolay', 'normal', 'pro']) { const T = ALL.map(k => ride('wheelie', level, k, () => t => ({ manual: t < 0.12, pedal: true }), 1)), S = T.map(q => q.t); for (let k = 1; k <= TOP; k++) assert.ok(S[k] > S[k - 1] + 0.1, `${level} ${S.map(t => t.toFixed(1))}`); assert.ok(S[TOP] < 40, 'kendi kendine sürmez'); assert.equal(T[TOP].how, level === 'kolay' ? 'down' : 'off'); }
});
test('tek teker: usta bırakınca da iner', () => { for (const level of ['kolay', 'normal', 'pro']) { const r = ride('wheelie', level, TOP, () => t => ({ manual: t < 0.12, pedal: t < 3 }), 1); assert.equal(r.how, 'down'); assert.ok(r.t < 4.1, `${level} ${(r.t - 3).toFixed(2)} sn`); } });
test('stoppie: her basamak daha uzağa gider, garajda yazdığı kadar; gidonun üstünden uçan el azalır, son basamakta uçmaz', () => {
  const far = ALL.map(k => ride('stoppie', 'kolay', k, () => () => ({ nose: 0.62 }), 1, { v: 8 }).m); for (const k of ALL) assert.ok(Math.abs(far[k] / far[0] - 1 - gain('stoppie', k)) < 0.05, `${k}: ${(far[k] / far[0] - 1).toFixed(2)} yazan ${gain('stoppie', k)}`);
  for (const [level, bad] of [['normal', q => q.v > 1.5], ['pro', q => q.how === 'crash']]) {
    const R = ALL.map(k => seeds(40).map(s => ride('stoppie', level, k, pull(0.45, 0.7), s, { v: 8 }))), M = R.map(r => mean(r.map(q => q.m))), F = R.map(r => r.filter(bad).length / 40); console.log(`# stoppie ${level}: ${M.map((m, k) => `${k}: ${m.toFixed(1)} m, düşen %${Math.round(F[k] * 100)}`).join(' | ')}`);
    for (let k = 1; k <= TOP; k++) assert.ok(M[k] > M[k - 1] * 1.08 && F[k] <= F[k - 1], `${level} ${k} ${M} ${F}`); assert.ok(F[0] > 0.5 && F[2] > 0.1 && F[TOP] < 0.03, String(F));
  }
});
test('0. basamak bugünkü oyundur; bölge garajda yazdığı kadar genişler', () => {
  for (const l of ['kolay', 'normal', 'pro']) { for (const k of ['zone', 'fall', 'back', 'wob', 'grow', 'calm', 'rest']) assert.equal(levelAt(l, 0)[k], TEKER[l][k], k); for (const k of ['zone', 'top', 'fall', 'back', 'wob']) assert.equal(stoppieAt(l, 0)[k], STOPPIE[l][k], k); for (const k of ALL) assert.ok(Math.abs(levelAt(l, k).zone / TEKER[l].zone - 1 - gain('wheelie', k)) < 1e-9); }
  assert.equal(levelAt('yok', undefined), levelAt('pro', 0)); for (const { id } of SKILLS) { assert.equal(gain(id, undefined), 0); for (let k = 1; k <= TOP; k++) assert.ok(gain(id, k) > gain(id, k - 1), id); }
});

const setup = (o = {}) => { const bus = createBus(), store = createStore(bus, { storage: null, ...o }), player = { rules: {}, speed: 6 }, toasts = []; let t = 0; bus.on('toast', e => toasts.push(e)); const b = createBeceri({ store, bus, player, now: () => (t += 2) }); return { bus, store, player, toasts, b, S: player.rules.skill }; };
test('öğrenmek: parayla bir basamak, dolu çubuk ucuzlatır, tamamı bedava verir; en üstte satış yoktur', () => {
  const { store: s, S, toasts, bus } = setup(); assert.equal(s.learn('wheelie'), false, 'para yok'); s.money(500); const was = s.data.money; assert.ok(s.learn('wheelie')); assert.equal(s.data.money, was - PRICE[0]); assert.equal(s.data.stats.spent, PRICE[0]); assert.deepEqual([skillOf(s, 'wheelie'), S.wheelie, S.hop], [1, 1, 0]);
  const full = s.lesson('wheelie').cost; s.practise('wheelie', s.lesson('wheelie').need / 2); assert.equal(s.lesson('wheelie').cost, priceAt(1, 0.5)); assert.ok(s.lesson('wheelie').cost < full); s.data.practice.wheelie = s.lesson('wheelie').need - 10; const m = s.data.money; bus.emit('wheelie', { phase: 'end', how: 'down', m: 60 }); assert.deepEqual([S.wheelie, s.data.money, toasts.length], [2, m, 1]); assert.equal(s.data.practice.wheelie, 50, 'artan sonrakine geçer');
  s.data.skills.hop = TOP; assert.equal(s.lesson('hop').top, true); assert.equal(s.learn('hop'), false); assert.equal(s.practise('hop', 1e9), false);
  const r = setup({ bol: true }), k = r.store.data.money; for (const { id } of SKILLS) for (let i = 0; i < TOP; i++) assert.ok(r.store.learn(id)); assert.equal(r.store.data.money, k, 'sınırsız parada kasa eksilmez'); assert.deepEqual(Object.values(r.S), Array(6).fill(TOP));
});
test('çubuğu doldurmayanlar: kaza, geriden düşme, yerinde zıplama, yardımın zıplattığı, alçağa iniş', () => {
  const { bus, store: s, player } = setup(), P = s.data.practice, land = (o = {}) => bus.emit('land', { quality: 'clean', drop: 0.5, tricks: [], ...o });
  bus.emit('wheelie', { phase: 'end', how: 'off', m: 40 }); bus.emit('wheelie', { phase: 'end', how: 'crash', m: 40 }); bus.emit('stoppie', { phase: 'end', how: 'crash', m: 9 }); bus.emit('jump', { auto: true }); land(); player.speed = 1; bus.emit('jump', { auto: false }); land(); player.speed = 6; bus.emit('jump', { auto: false }); bus.emit('crash', {}); land({ quality: 'crash', tricks: [1], drop: 3 }); assert.deepEqual(Object.values(P), [0, 0, 0, 0, 0, 0]);
  bus.emit('wheelie', { phase: 'end', how: 'down', m: 40 }); bus.emit('stoppie', { phase: 'end', how: 'down', m: 9 }); bus.emit('jump', { auto: false }); land({ tricks: [1, 2], drop: 2, quality: 'perfect' }); bus.emit('transfer', {}); assert.deepEqual(P, { wheelie: 40, stoppie: 9, hop: 1, transfer: 1, tricks: 1, landing: 1 });
});
test('arkadaşlarla yarışta herkes aynı beceriyle sürer, biter bitmez kendininki döner', () => {
  const { bus, store: s, S } = setup({ bol: true }); s.learn('wheelie'); bus.emit('mission', { state: 'start', kind: 'race' }); assert.equal(S.wheelie, 1, 'tek başına yarışta kendi becerisi');
  for (const state of ['win', 'fail', 'cancel']) { bus.emit('mission', { state: 'start', kind: 'race', friends: true }); assert.deepEqual(Object.values(S), Array(6).fill(EVEN)); s.learn('hop'); assert.equal(S.hop, EVEN, 'yarışta öğrenen de eşit kalır'); bus.emit('mission', { state, kind: 'race' }); assert.equal(S.wheelie, 1); assert.equal(S.landing, 0); }
});
test('kayıt: eski kayıt sıfırdan başlar, bozuk olan onarılır, kod ve sıfırlama doğru taşır', () => {
  const zero = { wheelie: 0, stoppie: 0, hop: 0, transfer: 0, tricks: 0, landing: 0 }; for (const v of [1, 2, 3, 4]) { const d = repairSave({ v, money: 900 }); assert.deepEqual(d.skills, zero); assert.deepEqual(d.practice, zero); }
  const d = repairSave({ v: 4, skills: { wheelie: 99, stoppie: -3, hop: '2', transfer: NaN, tricks: 2.7, kotu: 5 }, practice: { wheelie: 50, stoppie: 1e9, hop: 12.5, tricks: 'x' } }); assert.deepEqual(d.skills, { ...zero, wheelie: 5, hop: 2, tricks: 2 }); assert.deepEqual(d.practice, { ...zero, hop: 12.5 }); for (const skills of [null, 5, 'a', []]) assert.deepEqual(repairSave({ v: 4, skills, practice: skills }).skills, zero);
  const { store: s, S } = setup({ bol: true }); s.learn('landing'); s.learn('landing'); s.practise('hop', 7); const code = packSave(s.data); s.reset(); assert.deepEqual([S.landing, s.data.practice.hop], [0, 0]); s.adopt(readSave(code)); assert.deepEqual([S.landing, s.data.practice.hop], [2, 7]);
});
