// Tek teker yolu (game/mile.js) gerçek şehirde: çizgide havada olan ön teker koşuyu başlatır, yere değen bitirir; metre yerdeki çizgilerindir. Baş parmaklar geç kalır (0,3-0,5 sn) ve yanılır
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld } from './feel-world.mjs'; import { createGame } from './feel-bots.mjs'; import { MILE_AIM } from '../src/game/mile.js'; import { rng } from '../src/core/math.js';
const W = makeWorld(), MILES = W.world.miles;

/** Yolun başına bırakılmış oyuncu: pedallar, çizgiye before metre kala diske basar; sonra geciken baş parmakla dengeler. hold: elini hiç düzeltmeyen çocuk. */
function ride(id, { level = 'kolay', before = 3, react = 0.4, slip = 0.32, seed = 1, hold = false, sec = 60, g = createGame(W, { level }) } = {}) {
  const it = g.missions.list.find(m => m.id === id), at = it.at, L = it.lane, T = g.P.wheelie, r = rng(seed * 77 + 5), past = []; g.ph.place(at.x, at.y, at.z, at.yaw, 0); g.bus.emit('respawn', { travel: true });
  let out = null, push = true, up = 0, wait = 0, err = 0, errT = 0, side = 0, lat = 0, slow = 0; const off = g.log.length;
  for (let t = 0; t < sec; t += 1 / 60) {
    const h = L.find(g.P.pos.x, g.P.pos.z), run = g.missions.active?.run, d = h.d; side = Math.max(side, Math.abs(h.u)); const want = Math.atan2(Math.sin(h.yaw - g.P.yaw), Math.cos(h.yaw - g.P.yaw)) - h.u * 0.12; let inp = { pedal: true, steer: Math.max(-1, Math.min(1, want * 1.5)) }; // çizginin üstünde kal
    if (d > -before) { // tekteker.test.mjs'teki insan eli: diske dokunup kaldırır, sonra yalnız çubukla dengeler
      up ||= t; if ((errT -= 1 / 60) <= 0) { errT = 0.4; err = (r() - 0.5) * slip; } past.push([T.e, T.v]); const [e, v] = past[Math.max(0, past.length - 1 - Math.round(react * 60))];
      if ((wait -= 1 / 60) <= 0) { const w = t - up < react + 0.3 || e + v * react * 0.7 + err < 0; if (w !== push) { push = w; wait = 0.12; } } inp.manual = hold || t - up < 0.12; if (!hold) inp.pedal = push;
    }
    if (run) { if (run.far !== null) lat = run.far; } g.frame(inp); if (T.on) slow = Math.max(slow, g.P.speed); if (lat && !g.missions.active) { out = { best: g.store.data.best[id] ?? null, far: lat, t }; break; }
  }
  return { ...out, g, side, slow, log: g.log.slice(off).map(l => l.k), L };
}

test('iki yolun da dünyası: düz ve açık, çizgileri zeminde, başında hız payı, sonunda durma yeri var', () => {
  assert.deepEqual(MILES.map(m => m.id).sort(), ['mil_liman', 'mil_tepe']); const o = {};
  for (const m of MILES) {
    const g = createGame(W, {}), L = g.missions.list.find(q => q.id === m.id).lane; assert.ok(L.len >= 140 && L.len <= 166, `${m.id} ${L.len}`);
    for (let d = -12; d <= L.len + 4; d += 1) for (const u of [-1.2, 0, 1.2]) { const p = L.at(d, u), y = W.ground.height(p.x, p.z, p.y + 1, o); assert.ok(Math.abs(y - p.y) < 0.3, `${m.id} ${d} ${u}: ${(y - p.y).toFixed(2)}`); assert.ok(!W.ground.inside(p.x, y + 0.6, p.z) && !W.ground.inside(p.x, y + 1.5, p.z), `${m.id} ${d} dolu`); }
    const a = L.at(0), b = L.at(L.len); if (m.id === 'mil_tepe') assert.ok(a.y - b.y > 2.5, `iniş ${a.y - b.y}`); else assert.ok(Math.abs(a.y - b.y) < 0.1);
  }
});
const mid = (id, o) => [1, 2, 3, 4, 5].map(seed => ride(id, { ...o, seed }).best ?? 0).sort((x, y) => x - y), CLUMSY = { react: 0.5, slip: 0.5 }; // acemi el: yarım saniye geç, ayarı daha çok şaşar
test('ilk deneme: elini hiç düzeltmeyen çocuk kolayda bronzu alır, düşmez, altını almaz; acemi el her düzeyde bir yol gider', () => {
  for (const { id } of MILES) {
    const a = ride(id, { hold: true }); assert.ok(a.best >= MILE_AIM.kolay.bronze, `${id} çocuk ${a.best}`); assert.ok(!a.log.includes('crash')); assert.ok(a.best < MILE_AIM.kolay.gold, `${id} çocuk altın ${a.best}`);
    for (const level of ['kolay', 'normal']) { const M = mid(id, { level, ...CLUMSY }); assert.ok(M[2] >= MILE_AIM[level].bronze && M[2] < MILE_AIM[level].gold, `${id} ${level} acemi ${M}`); }
  }
});
test('alışmış el kolayda yolun sonunu geçer ve sayaç sürer; proda altın hâlâ uzaktır', () => {
  for (const { id } of MILES) { const a = mid(id, {}), b = mid(id, { level: 'pro' }); assert.ok(a[2] > 170, `${id} kolay ${a}`); assert.ok(b[2] >= 30 && b[2] < MILE_AIM.pro.gold, `${id} pro ${b}`); }
});
test('kural: çizgide havada olmayan başlatmaz, inen bitirir; kart yalnız yeni madalyada; tek dokunuş çizginin gerisine döndürür', () => {
  const g = createGame(W, { stay: true }), id = 'mil_liman', it = g.missions.list.find(m => m.id === id), L = it.lane, said = []; g.bus.on('toast', e => said.push([e.text, e.sub, e.kind])); let card = 0; g.bus.on('result', () => card++); const won = []; g.bus.on('mile', e => { if (e.phase === 'medal') won.push(e.k); });
  const put = d => { const p = L.at(d); g.ph.place(p.x, p.y, p.z, p.yaw, 7); g.bus.emit('respawn', { travel: true }); }, go = (sec, inp) => { for (let i = 0; i < sec * 60; i++) g.frame({ pedal: true, ...inp }); };
  put(12); go(1.5, { manual: true }); assert.ok(g.P.wheelie.on); assert.notEqual(g.missions.active?.id, id, 'çizgiden sonra kaldıran koşuda değildir'); go(1.2, { pedal: false, brake: 1 });
  put(-4); go(0.3, { manual: true }); go(0.9, {}); assert.equal(g.missions.active?.id, id); assert.ok(g.missions.active.run.far > 3); go(1, { pedal: false, brake: 1 }); assert.ok(!g.missions.active || g.missions.active.id !== id); const first = g.store.data.best[id]; assert.ok(first > 3 && first < MILE_AIM.kolay.bronze, `ilk ${first}`); assert.equal(card, 0); assert.match(said.at(-1)[0], /20 m/);
  const p = L.at(24); g.ph.place(p.x, p.y, p.z, p.yaw, 0); const o = g.missions.prompt(g.P); assert.equal(o?.text, 'Start again'); o.run(); assert.equal(g.missions.active?.id, id); assert.equal(g.missions.active.phase, 'goto'); assert.ok(Math.abs(L.find(g.P.pos.x, g.P.pos.z).d + 12) < 1);
  go(1.3, {}); go(4, { manual: true }); go(2.5, { pedal: false, brake: 1 }); assert.ok(g.store.data.best[id] >= 20); assert.equal(it.medal, 1); assert.deepEqual(won, [1], 'levhayı geçtiği an söylenir'); assert.equal(card, 1); assert.equal(g.store.data.done['md:' + id], 1); const money = g.store.data.money;
  go(1, {}); put(-4); go(3, { manual: true }); go(2, { pedal: false, brake: 1 }); assert.equal(card, 1, 'madalyasız denemede kart çıkmaz'); assert.ok(g.store.data.money - money < 200);
});
