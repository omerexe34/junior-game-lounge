/** Beceriler (data/skills.js, game/beceri.js): basamağın hissi insan eliyle ölçülür; fiyatı, sürerek öğrenmesi, kaydı ve yarıştaki eşitliği. Fiyatın dengesi missions-economy.test.mjs'tedir. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js'; import { Ground } from '../src/core/ground.js'; import { RULES, createPhysics } from '../src/game/physics.js'; import { createBeceri } from '../src/game/beceri.js'; import { createStore, repairSave } from '../src/game/store.js'; import { packSave, readSave } from '../src/game/savecode.js';
import { DEFAULT_LOADOUT, ITEMS, byId, deriveStats } from '../src/data/catalog.js'; import { EVEN, PRICE, SKILLS, TOP, gain, priceAt, skillOf } from '../src/data/skills.js'; import { LEVELS as TEKER, createWheelie, levelAt } from '../src/game/wheelie.js'; import { LEVELS as STOPPIE, levelAt as stoppieAt } from '../src/game/stoppie.js';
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

/** Yalnız denge (wheelie.js), düz asfalt, 26 km/sa: üç el ve altı basamak tam fizikle bir dakikadan çok sürer; ikisi aynı süreyi verir. */
function balance(level, skill, el, seed) {
  let end = null; const w = createWheelie({ bus: { emit: (n, e) => { if (n === 'wheelie' && e.phase === 'end') end ||= { ...e }; } } }), W = w.W, T = el(W, seed), c = { hold: false, gas: false, brake: 0, speed: 7.2, mat: 'asphalt', stair: 0, agile: 0.5, level, skill }; W.a = 0; let t = 0;
  for (; t < 240 && !end; t += 1 / 60) { const i = T(t); c.hold = i.manual; c.gas = i.pedal; w.step(1 / 60, 0, 0, c); } return { t, how: end?.how || '' };
}
/** Kenarı drop kadar alçalan düz yol. all: hepsine aynı basamak. */
function ledge(drop, bike, level, skill) {
  const g = new Ground(), nx = 21, nz = 401, data = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) data.fill(-100 + j * 0.5 < 0 ? 50 : 50 - drop, j * nx, j * nx + nx); g.setHeightmap({ x0: -5, z0: -100, cell: 0.5, nx, nz, data }, () => 'asphalt');
  const ph = createPhysics({ ground: g, bus: createBus(), stats: () => deriveStats({ ...DEFAULT_LOADOUT, bike }), geo: () => byId[bike].geo }); Object.assign(ph.player.rules, RULES[level]); ph.player.rules.skill = skill; return { ph, p: ph.player };
}
const every = k => Object.fromEntries(SKILLS.map(s => [s.id, k])), BEST = ITEMS.filter(i => i.slot === 'bike').sort((a, b) => b.price - a.price)[0].id, ladder = (Q, up, what) => { for (let k = 1; k < Q.length; k++) assert.ok(Q[k] >= Q[k - 1] * up, `${what}, ${k}. basamak: ${Q.map(q => +q.toFixed(3))}`); };

test('tek teker: çabuk, olağan ve yavaş elde, üç düzeyde her basamak en az yüzde on beş uzun sürer; son basamakta dört katı', () => {
  for (const [hand, react, off] of [['çabuk', 0.25, 0.25], ['olağan', 0.4, 0.32], ['yavaş', 0.55, 0.5]]) for (const level of ['kolay', 'normal', 'pro']) {
    const T = ALL.map(k => mean(seeds(40).map(s => balance(level, k, thumb(react, off), s).t))); console.log(`# tek teker ${hand} el, ${level}: ${T.map(t => t.toFixed(0)).join('/')} sn`); ladder(T, 1.15, `${hand} ${level}`); assert.ok(T[TOP] > T[0] * 4, `${hand} ${level} ${T}`);
  }
});
test('tek teker: tam fizikte de öyle; hiç düzeltmeyen usta da düşer ama her basamakta daha geç', () => {
  const M = [0, 2, 4].map(k => mean(seeds(6).map(s => ride('wheelie', 'kolay', k, thumb(0.4, 0.32), s, { sec: 100 }).t))); assert.ok(M[1] > M[0] * 1.3 && M[2] > M[1] * 1.3, String(M));
  for (const level of ['kolay', 'normal', 'pro']) { const T = ALL.map(k => ride('wheelie', level, k, () => t => ({ manual: t < 0.12, pedal: true }), 1)), S = T.map(q => q.t); for (let k = 1; k <= TOP; k++) assert.ok(S[k] > S[k - 1] + 0.1, `${level} ${S.map(t => t.toFixed(1))}`); assert.ok(S[TOP] < 40, 'kendi kendine sürmez'); assert.equal(T[TOP].how, level === 'kolay' ? 'down' : 'off'); }
});
test('tek teker: usta bırakınca da iner', () => { for (const level of ['kolay', 'normal', 'pro']) { const r = ride('wheelie', level, TOP, () => t => ({ manual: t < 0.12, pedal: t < 3 }), 1); assert.equal(r.how, 'down'); assert.ok(r.t < 4.1, `${level} ${(r.t - 3).toFixed(2)} sn`); } });
test('stoppie: her basamak daha uzağa gider, garajda yazdığı kadar; çubuğu dibine çekende de; gidonun üstünden uçan azalır', () => {
  const far = ALL.map(k => ride('stoppie', 'kolay', k, () => () => ({ nose: 0.62 }), 1, { v: 8 }).m); for (const k of ALL) assert.ok(Math.abs(far[k] / far[0] - 1 - gain('stoppie', k)) < 0.05, `${k}: ${(far[k] / far[0] - 1).toFixed(2)} yazan ${gain('stoppie', k)}`);
  for (const level of ['normal', 'pro']) {
    for (const v of [8, 11]) { const Q = ALL.map(k => ride('stoppie', level, k, () => () => ({ nose: 1 }), 1, { v })); console.log(`# stoppie dibine, ${level} ${v} m/sn: ${Q.map(q => q.m.toFixed(1) + (q.how === 'crash' ? '!' : '')).join(' ')} m`); ladder(Q.map(q => q.m), 1.05, `dibine ${level} ${v}`); if (level === 'pro' && v === 8) assert.ok(Q[TOP - 1].how === 'crash', 'dibine çeken usta da korunmaz'); }
    const R = ALL.map(k => seeds(40).map(s => ride('stoppie', level, k, pull(0.45, 0.7), s, { v: 8 }))), M = R.map(r => mean(r.map(q => q.m))), F = R.map(r => r.filter(q => (level === 'pro' ? q.how === 'crash' : q.v > 1.5)).length / 40); console.log(`# stoppie ${level}: ${M.map((m, k) => `${k}: ${m.toFixed(1)} m, düşen %${Math.round(F[k] * 100)}`).join(' | ')}`);
    ladder(M, 1.05, level); for (let k = 1; k <= TOP; k++) assert.ok(F[k] <= F[k - 1], `${level} ${F}`); assert.ok(F[0] > 0.5 && F[TOP] < 0.03, String(F));
  }
});
test('zıplama: her basamak dört santim, her bisiklette; hızlı kenarda bile bütün beceriler birlikte 0,9 m tavanını aşmaz', () => {
  const top = (bike, skill, v, drop, at) => { const { ph, p } = ledge(drop, bike, 'normal', skill); ph.place(0, 50, at - 22, 0, v); let y = -1; for (let i = 0; i < 500 && p.pos.z < at + 10; i++) { const z = p.pos.z, on = z > at - v * 0.35 && z < at; ph.step(1 / 60, IN({ jump: on, press: on && z < at - v * 0.3 })); if (p.airborne) y = Math.max(y, p.pos.y - 50); } return y; };
  for (const bike of ['marti', BEST]) { const H = ALL.map(k => top(bike, { hop: k }, 6, 0, 0)); console.log(`# zıplama ${bike}: ${H.map(h => h.toFixed(2)).join(' ')} m`); for (let k = 1; k <= TOP; k++) assert.ok(H[k] - H[k - 1] > 0.025, `${bike} ${H}`); assert.ok(H[TOP] - H[0] > 0.17, `${bike} ${H}`); for (const v of [9, 11, 13, 15]) assert.ok(top(bike, every(TOP), v, 2, -0.7) < 0.92, `${bike} ${v} m/sn`); assert.ok(Math.abs(top(bike, { transfer: TOP }, 13, 2, -0.7) - top(bike, {}, 13, 2, -0.7)) < 0.02, 'transfer ustası daha yükseğe uçmaz'); }
});
test('hareketler: on hareketin onu da her basamakta hızlanır ya da büyür, ilk bisiklette de en iyisinde de', () => {
  for (const bike of ['marti', BEST]) for (const id of ['barspin', 'tailwhip', 'whip', 'tabletop', 'superman', 'nohander', 'cancan', 'nofoot', 'xup', 'onehand']) {
    const Q = ALL.map(k => { const { ph, p } = ledge(0, bike, 'normal', { tricks: k }), a = { barspin: 'barspin', tailwhip: 'whip' }[id]; ph.place(0, 50, -60, 0, 7); p.pos.y += 6; let t0 = 0; for (let i = 1; i < 480; i++) { ph.step(1 / 240, IN({ trick: id })); const T = p.trick; if (T) { t0 ||= i; if (a ? p[a] > 1e-9 && p[a] >= Math.PI * 1.9 || T.turns : T.k >= 0.9 * T.size) return { speed: 240 / (i - t0), size: T.size }; } } return { speed: 0, size: 0 }; });
    for (let k = 1; k <= TOP; k++) assert.ok(Q[k].speed * Q[k].size > Q[k - 1].speed * Q[k - 1].size * 1.03, `${bike} ${id}, ${k}. basamak: ${Q.map(q => `${(1000 / q.speed).toFixed(0)} ms x${q.size.toFixed(2)}`)}`); assert.ok(Q[TOP].speed > Q[0].speed * 1.22, `${bike} ${id}`);
  }
});
test('iniş: özensiz inenin kusursuzu her basamakta çoğalır, hızı da daha çok kalır; kolayda da', () => {
  const R = ALL.map(k => seeds(60).map(s => { const rnd = dice(s), { ph, p } = ledge(1.2 + rnd() * 1.6, 'marti', 'kolay', { landing: k }), v = 6 + rnd() * 5, steer = (rnd() - 0.5) * 0.9, pitch = (rnd() - 0.5) * 1.6; ph.place(0, 50, -8, 0, v); let L = null, hs = 1, after = 0; for (let i = 0; i < 240 && after < 30; i++) { const air = p.airborne && p.airTime > 0.15; if (air) hs = Math.hypot(p.vel.x, p.vel.z); ph.step(1 / 60, IN(air ? { steer, pitch } : {})); L ||= p.landInfo; if (L) after++; } return { fine: L?.quality === 'perfect', keep: p.speed / hs }; }));
  const P = R.map(r => r.filter(q => q.fine).length / 60), V = R.map(r => mean(r.map(q => q.keep))); console.log(`# iniş kolay: kusursuz %${P.map(q => Math.round(q * 100)).join('/')}, kalan hız ${V.map(q => q.toFixed(2)).join('/')}`); for (let k = 1; k <= TOP; k++) assert.ok(P[k] >= P[k - 1] + 0.05 && V[k] > V[k - 1], `${P} ${V}`);
});
test('0. basamak bugünkü oyundur; kollar garajda yazdığı kadar dayanır', () => {
  for (const l of ['kolay', 'normal', 'pro']) { for (const k of ['zone', 'fall', 'back', 'wob', 'grow', 'calm', 'rest', 'stay']) assert.equal(levelAt(l, 0)[k], TEKER[l][k], k); for (const k of ['zone', 'top', 'fall', 'back', 'wob']) assert.equal(stoppieAt(l, 0)[k], STOPPIE[l][k], k); for (const k of ALL) assert.ok(Math.abs(levelAt(l, k).stay / TEKER[l].stay - 1 - gain('wheelie', k)) < 1e-9); }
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
