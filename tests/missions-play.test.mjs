import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { Ground } from '../src/core/ground.js';
import { byId } from '../src/data/catalog.js';
import { createStore } from '../src/game/store.js';
import { GIFTS, SHOPPING, nextBike } from '../src/game/missions-data.js';
import { LINE_PAY, comboPay, transferAgain, transferBase } from '../src/game/missions-econ.js';
import { createLineBook } from '../src/game/missions-lines.js';
import { createMissions, inBox } from '../src/game/missions.js';
import { createRecorder, decodeGhost } from '../src/game/missions-ghost.js';
import { missionId, zoneBest } from '../src/ui/worldinfo.js';

/* ---- Sahte dünya: düz zemin, z ekseninde uzanan yarış, iki transfer, bölge, beş müşteri, 12 simit ---- */
const flat = () => { const g = new Ground(); g.setHeightmap({ x0: -500, z0: -500, cell: 10, nx: 101, nz: 101, data: new Float32Array(101 * 101) }, () => 'stone'); return g; };
const box = (x, z, yaw = 0) => ({ x, y: 0, z, yaw, w: 3, d: 2 });
const WORLD = () => ({
  spawn: { x: 0, y: 0, z: 0, yaw: 0 }, places: { shop: { x: 20, y: 0, z: 0, name: 'Dükkân' }, garage: { x: -20, y: 0, z: 0 }, cafe: { x: 0, y: 0, z: -40, yaw: 0 } },
  races: [{ id: 'yaris', name: 'Çarşı inişi', desc: '', points: [0, 1, 2, 3, 4].map(i => ({ x: 100, y: 0, z: i * 20, yaw: 0, w: 5 })), times: { gold: 10, silver: 14, bronze: 20 } }],
  transfers: [{ id: 'dam', name: 'Damdan dama', difficulty: 2, from: box(0, 100), to: box(0, 106) }, { id: 'kemer', name: 'Kemer üstü', difficulty: 3, from: box(0, 120, Math.PI / 2), to: box(6, 120, Math.PI / 2) }],
  scoreZones: [{ id: 'meydan', name: 'Meydan', x: -100, y: 0, z: 0, r: 15, target: { bronze: 1000, silver: 2500, gold: 5000 } }],
  deliveries: [[60, -40], [0, 40], [-60, -60], [40, 60], [-70, 30]].map(([x, z], i) => ({ id: 'm' + i, name: 'Müşteri ' + i, x, y: 0, z })),
  simit: Array.from({ length: 12 }, (_, i) => ({ x: 200 + i * 5, y: 1, z: 200 })), shuttleStops: [{ id: 's1', name: 'Tepe', x: 0, y: 0, z: 200, yaw: 0 }], zones: [],
});
const mem = (init = {}) => { const m = { ...init }; return { m, getItem: k => (k in m ? m[k] : null), setItem(k, v) { m[k] = String(v); }, removeItem(k) { delete m[k]; } }; };
// Ölçüler yardımsız kurallarladır; kolaydaki yumuşatma ayrı testte. rides: daha önce inilen hat sayısı (ilk üç inişin kapı cezası yoktur); inmişse hediyelerini de almıştır
function setup({ storage = null, rides = 3, assist = 'pro' } = {}) {
  const bus = createBus(), store = createStore(bus, { storage }), ground = flat(), log = []; store.data.settings.assist = assist; if (rides) { store.data.done['in:yaris'] ??= rides; store.data.done.hediye_gloves = store.data.done.hediye_helmet = 1; }
  for (const t of ['mission', 'transfer', 'toast', 'simit', 'checkpoint', 'money', 'ui-open', 'countdown', 'milestone', 'goto', 'result', 'level']) bus.on(t, d => log.push([t, d]));
  const mi = createMissions({ world: WORLD(), ground, store, bus });
  const p = { mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0, grounded: true, airborne: false, pedaling: false, brake: 0, onStairs: false };
  const step = (s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) mi.update(dt, p); };
  const tp = (x, z, y = 0) => { bus.emit('respawn', { travel: true }); Object.assign(p.pos, { x, y, z }); mi.update(1 / 60, p); };
  const ride = (x, z, v = 10, dt = 1 / 60) => { for (;;) { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < 1e-6 || !mi.active && d < 0) break; const k = Math.min(1, v * dt / d); p.pos.x += dx * k; p.pos.z += dz * k; p.speed = v; mi.update(dt, p); if (k === 1) break; } p.speed = 0; };
  const land = (from, to, o = {}) => bus.emit('land', { from, pos: to, airTime: 0.8, drop: 1, quality: 'clean', tricks: [], score: 0, ...o });
  const last = t => log.filter(l => l[0] === t).at(-1)?.[1], n = (t, f = () => true) => log.filter(l => l[0] === t && f(l[1])).length;
  return { bus, store, mi, p, step, tp, ride, land, last, n, log, ground };
}
const kombo = (g, total) => { g.bus.emit('combo', { items: [], total, mult: 1, state: 'add' }); g.bus.emit('combo', { items: [], total, mult: 1, state: 'bank' }); };
const DAM = transferBase({ difficulty: 2 }), A = { x: 0, y: 0, z: 100 }, A2 = { x: 0, y: 0, z: 106 }, B1 = { x: 0, y: 0, z: 120 }, B2 = { x: 6, y: 0, z: 120 };

test('dönük kutu testi', () => { const b = { x: 0, y: 0, z: 0, yaw: Math.PI / 2, w: 6, d: 2 }; assert.ok(inBox(b, { x: 0, y: 0, z: 3.5 })); assert.ok(!inBox(b, { x: 3.5, y: 0, z: 0 })); assert.ok(!inBox(b, { x: 0, y: 2, z: 0 })); });

/* ---- Transfer ---- */
test('transfer: ilk ödül tam, tekrarınki sürüşün kavanozuna azalarak damlar, yanlış iniş saymaz', () => {
  const g = setup(); g.step(0.1); g.land(A, { x: 0, y: 0, z: 112 }); g.land(A, { x: 0, y: 3, z: 106 }); g.land(A2, A); assert.equal(g.n('transfer'), 0);
  g.land(A, A2); assert.deepEqual([g.last('transfer').first, g.last('transfer').reward], [true, DAM]); assert.equal(g.store.data.done.dam, 1);
  const m0 = g.store.data.money, x0 = g.store.data.xp; let jar = 0; for (let i = 1; i <= 12; i++) { g.step(30, 0.05); g.land(A, A2); const t = g.last('transfer'); assert.deepEqual([t.first, t.reward], [false, 0]); jar += transferAgain(2, i); } g.step(1);
  assert.ok(jar > 1 && jar < 2.9, String(jar)); assert.ok(Math.abs(g.store.data.money - m0 - jar) < 1.01 && g.store.data.money > m0, `${g.store.data.money - m0} Coin, kavanoz ${jar}`); assert.ok(Number.isInteger(g.store.data.money)); assert.ok(g.store.data.xp - x0 < 12 * 12 + 15, 'tekrarın deneyimi iki kez verilmez'); g.p.speed = 0; g.step(2); const q = g.log.filter(l => l[0] === 'money'); assert.ok(q.length && q.every(l => l[1].amount > 0), '0 Coin söylenmez');
});
test('transfer: düşerek, yürürken ya da havada kalmadan sayılmaz', () => {
  const g = setup(); g.step(0.1); g.land(A, A2, { quality: 'crash' }); g.land(A, A2, { airTime: 0.1 }); g.p.mode = 'walk'; g.step(0.1); g.land(A, A2); assert.equal(g.n('transfer'), 0);
});
test('seçilmiş transfer hedefi yapılınca kendiliğinden kapanır', () => { const g = setup(); g.step(0.1); g.mi.start('dam'); assert.equal(g.mi.hud().title, 'Damdan dama'); g.land(A, A2); assert.equal(g.mi.active, null); });

/* ---- Yarış ---- */
const paid = r => Object.fromEntries(r.parts.map(p => [p.label, p.money]));
const race = (g, v) => { g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); assert.equal(g.mi.active.phase, 'run'); g.ride(100, 81, v); };
test('yarış: altın, kayıt, hayalet; ilk iniş büyük öder, tekrar küçük', () => {
  const g = setup({ rides: 0 }); race(g, 10); let m = g.last('mission'); assert.equal(m.state, 'win'); assert.equal(m.medal, 'gold'); assert.ok(m.time > 7.9 && m.time < 8.8, String(m.time)); assert.equal(m.before, null); assert.equal(m.reward, LINE_PAY.first + 3 * LINE_PAY.medal);
  assert.ok(g.store.data.ghosts.yaris.d.length > 40); assert.equal(g.store.data.ghosts.yaris.s.length, 5); assert.equal(g.store.data.best.yaris, +m.time.toFixed(2));
  const best = g.store.data.best.yaris; for (let i = 0; i < 3; i++) { race(g, 9); m = g.last('mission'); assert.equal(m.before, best); assert.ok(m.time > best); assert.equal(m.reward, LINE_PAY.again); } assert.equal(g.store.data.best.yaris, best);
  const cp = g.log.filter(l => l[0] === 'checkpoint').at(-1)[1]; assert.ok(cp.delta > 0);
});
test('yarış: madalya primi her basamak için bir kez ödenir, hangi sırayla alınırsa alınsın', () => {
  const g = setup(); let sum = 0; for (const v of [4.5, 7, 10, 10]) { race(g, v); sum += g.last('mission').reward - LINE_PAY.again; } assert.equal(g.last('mission').medal, 'gold'); assert.equal(sum, 3 * LINE_PAY.medal); const one = setup(); race(one, 10); assert.equal(one.last('mission').reward - LINE_PAY.again, sum);
});
test('yarış: erken çıkış geri sayımı yeniden başlatır', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(1); g.ride(100, 5); assert.equal(g.mi.active.phase, 'goto'); assert.match(g.last('toast').text, /Too early/); g.ride(100, -3); g.step(0.1); assert.equal(g.mi.active.phase, 'count'); g.step(3.1); assert.equal(g.mi.active.phase, 'run');
});
test('yarış: başlangıç yerinin tam sınırında milim oynayan bisiklet geri sayımı baştan almaz', () => {
  for (const [a, b] of [[-8.97, -9.04], [0.97, 1.04]]) {
    const g = setup(); g.tp(100, a); g.mi.start('yaris'); for (let k = 0; k < 20; k++) { g.p.pos.z = k & 1 ? b : a; g.step(0.16); }
    assert.equal(g.mi.active.phase, 'run', `${a}`); assert.equal(g.n('toast', e => /Erken/.test(e.text)), 0);
  }
});
test('yarış: kaçan kapı uyarır, sonrakinden geçince 5 sn ceza; kapılar sıradan', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(110, 10); g.ride(110, 25); assert.equal(g.last('toast').text, 'Gate missed'); assert.equal(g.mi.active.run.gate, 1); g.ride(100, 35); g.ride(100, 45); assert.equal(g.mi.active.run.gate, 3); assert.ok(g.mi.active.run.time > 9);
  g.ride(100, 81); const m = g.last('mission'); assert.equal(m.state, 'win'); assert.ok(Math.abs(m.time - 14.1) < 0.15, String(m.time)); assert.equal(m.medal, 'bronze'); // 91 m yol + 5 sn ceza
});
test('yarış: bitişi yandan geçen, yardım açıkken cezayla bitirir; proda kapıdan geçmesi gerekir', () => {
  const run = assist => { const g = setup({ assist }); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(100, 65); g.ride(112, 78); g.ride(112, 84); return g; };
  for (const [assist, fine] of [['kolay', 2], ['normal', 3]]) { const g = run(assist), m = g.last('mission'); assert.equal(m.state, 'win'); assert.ok(m.time > 8 + fine && m.time < 9.5 + fine, String(m.time)); assert.equal(m.fine, fine); assert.equal(g.mi.active, null); }
  const g = run('pro'); assert.equal(g.mi.active.run.gate, 4); g.ride(100, 84); g.ride(100, 76); assert.equal(g.last('mission').state, 'win');
});
test('yarış: düşüp 60 metreden uzağa dönmek yarışı bitirmez', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(100, 70); g.bus.emit('respawn', {}); g.p.pos.z = 2; g.step(0.1); assert.equal(g.mi.active.phase, 'run'); g.ride(100, 84); assert.equal(g.last('mission').state, 'win');
});
test('yarış: yoldan kopup uzaklaşan son geçtiği kapıya geri alınır; proda alınmaz', () => {
  for (const [assist, taken] of [['kolay', true], ['pro', false]]) {
    const g = setup({ assist }); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(100, 25); g.ride(130, 30); g.step(1); assert.equal(g.mi.astray(), null); g.ride(160, 30); const q = g.mi.astray();
    if (taken) { assert.ok(Math.hypot(q.x - 100, q.z - 20) < 3.5, `${q.x} ${q.z}`); assert.equal(q.yaw, 0); assert.equal(g.mi.astray(), null); } else assert.equal(q, null);
  }
});
test('yarış: aynı kapıya üç kez alınıp yine giden bırakılır, kapı geçince hak yenilenir', () => {
  const g = setup({ assist: 'kolay' }), off = () => { g.ride(130, 30); g.ride(190, 30); return !!g.mi.astray(); }; g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(100, 25);
  assert.deepEqual([off(), off(), off(), off()], [true, true, true, false]); g.ride(100, 41); assert.equal(off(), true);
});
test('yarış: süre dolar, ışınlanma bitirir, bırakma ödülsüz, başa dönüş yeniden başlatır', () => {
  const g = setup(), money = () => g.store.data.money; g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); const m0 = money(); g.step(85); assert.equal(g.last('mission').state, 'fail'); assert.match(g.last('mission').reason, /Time is up/); assert.equal(g.mi.active, null);
  g.mi.start('yaris'); g.step(3.2); g.tp(100, 70); assert.equal(g.last('mission').state, 'fail'); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.mi.abort(); assert.equal(g.last('mission').state, 'cancel'); assert.equal(money(), m0); assert.equal(g.store.data.best.yaris, undefined);
  g.mi.start('yaris'); g.step(3.2); g.ride(100, 30); g.tp(100, -3); g.step(0.1); assert.equal(g.mi.active.phase, 'count');
});
test('yarış: madalyasız bitirmek de dereceyi yazar', () => { const g = setup(); race(g, 3.5); assert.equal(g.last('mission').state, 'win'); assert.equal(g.last('mission').medal, null); assert.ok(g.store.data.best.yaris > 20); assert.equal(g.mi.list.find(i => i.id === 'yaris').medal, 0); });

/* ---- Meydan ---- */
const zone = g => { g.tp(-100, 0); g.mi.start('meydan'); g.step(0.1); g.p.airborne = true; g.step(0.2); g.p.airborne = false; };
test('bölge: süre ilk zıplayışta başlar, puanla madalya, ikinci sefer azalan ödül', () => {
  const g = setup(); g.tp(-100, 0); g.mi.start('meydan'); g.step(5); assert.equal(g.mi.active.run.left, 60); zone(g); kombo(g, 1500); kombo(g, 1200); g.step(61); let m = g.last('mission'); assert.equal(m.medal, 'silver'); assert.equal(m.reward, 6); assert.equal(g.store.data.best.meydan, 2700);
  zone(g); kombo(g, 6000); g.step(61); m = g.last('mission'); assert.equal(m.medal, 'gold'); assert.equal(m.reward, 4); zone(g); kombo(g, 6000); g.step(61); assert.ok(g.last('mission').reward >= 1 && g.last('mission').reward < 4);
});
test('bölge: yetersiz puan, dışarıda kalma ve bırakma', () => {
  const g = setup(); zone(g); kombo(g, 400); g.step(61); assert.equal(g.last('mission').state, 'fail'); assert.equal(g.store.data.best.meydan, 400);
  zone(g); g.ride(-60, 0); kombo(g, 9000); assert.equal(g.mi.active.run.score, 0); g.step(9); assert.match(g.last('mission').reason, /left the area/); zone(g); kombo(g, 3000); g.mi.abort(); assert.equal(g.last('mission').state, 'cancel'); assert.equal(g.mi.list.find(i => i.id === 'meydan').count, 0);
});
test('bölge: süre dolarken açık kombo beklenir', () => { const g = setup(); zone(g); g.step(59.5); g.bus.emit('combo', { total: 1200, mult: 1, items: [], state: 'add' }); g.step(2); assert.ok(g.mi.active); g.bus.emit('combo', { total: 1200, mult: 1, items: [], state: 'bank' }); g.step(0.1); assert.equal(g.last('mission').medal, 'bronze'); });

test('aynı kimlikli transfer ve bölge birbirinin kaydına karışmaz', () => {
  const bus = createBus(), store = createStore(bus, { storage: null }), w = WORLD(); w.transfers[0].id = 'meydan'; const mi = createMissions({ world: w, ground: flat(), store, bus }), by = k => mi.list.find(i => i.src === k);
  bus.emit('land', { from: A, pos: A2, airTime: 1, quality: 'clean', tricks: [] }); assert.equal(store.data.done.meydan, 1); assert.equal(by(w.transfers[0]).done, true); assert.equal(by(w.scoreZones[0]).done, false); assert.equal(by(w.scoreZones[0]).count, 0); assert.equal(new Set(mi.list.map(i => i.id)).size, mi.list.length); assert.ok(mi.start('meydan')); assert.equal(mi.active.kind, 'zone');
});

/* ---- Teslimat ---- */
const deliver = (g, v = 8) => { g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const r = g.mi.active.run; for (const s of [...r.plan.stops]) { g.ride(s.x, s.z, v); g.step(0.1); } return r; };
test('teslimat: hiç koli düşmeden, bahşiş ve primle biter', () => { const g = setup(), m0 = g.store.data.money, r = deliver(g), m = g.last('mission'), q = g.mi.result(); assert.equal(m.state, 'win'); assert.ok(paid(q).Tip > 0 && paid(q)['Nothing lost'] > 0); assert.equal(q.note, 'Not one parcel lost'); assert.equal(q.medal, null); assert.equal(g.store.data.stats.simitSold, r.plan.simit); assert.ok(g.store.data.money >= m0 + m.reward); assert.equal(g.store.data.stats.deliveries, 1); });
test('teslimat: rota tohumlu; iptal edip yeniden almak rotayı değiştirmez, bitince değişir', () => {
  const g = setup(), route = () => { g.tp(0, -40); g.mi.start('teslimat'); const r = g.mi.active.run.plan.stops.map(s => s.id).join(); g.mi.abort(); return r; }; const seen = new Set(); for (let i = 0; i < 8; i++) { const a = route(); assert.equal(route(), a); seen.add(a); deliver(g); assert.equal(g.last('mission').state, 'win'); } assert.ok(seen.size >= 4, [...seen].join(' | '));
});
test('teslimat: düşünce koli eksilir ve ödül azalır, hepsi biterse kaybedilir', () => {
  const g = setup(); g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const r = g.mi.active.run, n = r.simit; g.bus.emit('crash', { impact: 4 }); assert.ok(r.simit < n); const s = r.plan.stops[0]; if (g.mi.active) { g.ride(s.x, s.z, 8); g.step(0.1); const q = g.mi.result(); assert.match(q.note, /^\d+ parcels? delivered$/); assert.equal(paid(q)['Nothing lost'], undefined); }
  g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); for (let i = 0; i < 9 && g.mi.active; i++) g.bus.emit('crash', { impact: 12 }); assert.equal(g.last('mission').state, 'fail'); assert.match(g.last('mission').reason, /You lost the parcels/);
});
test('teslimat: süre, servis ve hızlı geçiş', () => {
  const g = setup(); g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); g.step(200, 0.1); assert.match(g.last('mission').reason, /Time is up/); g.mi.start('teslimat'); g.step(0.1); const s = g.mi.active.run.plan.stops[0]; g.tp(s.x, s.z); assert.match(g.last('mission').reason, /left the parcels behind/);
  g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const q = g.mi.active.run.plan.stops[0]; g.ride(q.x, q.z, 12); assert.equal(g.mi.active.run.stop, 0); g.step(0.1); assert.ok(!g.mi.active || g.mi.active.run.stop === 1);
});

/* ---- Simit, taşlar, etkileşim ---- */
test('altın simit bir kez toplanır, kayıttan sonra da geri gelmez', () => {
  const st = mem(), g = setup({ storage: st }); g.tp(195, 200); g.ride(262, 200, 25, 1 / 15); assert.equal(g.store.data.found.length, 12); assert.equal(g.last('simit').found, 12); const money = g.store.data.money; g.ride(195, 200, 10); assert.equal(g.store.data.money, money); g.store.save();
  const h = setup({ storage: st }); h.tp(195, 200); h.ride(262, 200, 10); assert.equal(h.n('simit'), 0); assert.equal(h.store.data.found.length, 12);
});
test('kilometre taşı bir kez ödenir', () => { const g = setup(); g.store.stat('dist', 6000); g.step(2.5); assert.equal(g.n('milestone', m => m.id === 'ms_yol5'), 1); g.step(5); assert.equal(g.n('milestone', m => m.id === 'ms_yol5'), 1); assert.ok(g.mi.milestones().length >= 15); });
test('merdivenin üstünden uçan da inmiş sayılır; başka yerden atlayan ve ışınlanan sayılmaz', () => {
  const g = setup(), n = () => g.store.data.stats.stairs || 0, fly = (from, to, o = {}) => { g.p.airborne = false; g.p.pos.y = from; g.step(0.1); g.p.airborne = true; for (let i = 1; i <= 6; i++) { g.p.pos.y = from + 0.3 - i * 0.05; g.p.overStairs = !!o.over && i > 2 && i < 5; g.step(0.05); } g.p.overStairs = false; g.p.airborne = false; g.p.pos.y = to; g.step(0.1); };
  fly(1.6, 0); assert.equal(n(), 0, 'duvardan atlamak merdiven değildir'); fly(1.6, 0, { over: true }); assert.ok(Math.abs(n() - 1.6) < 0.01, 'uçarak ' + n()); fly(0, 0.4, { over: true }); assert.ok(Math.abs(n() - 1.6) < 0.01, 'yukarı çıkmak inmek değildir'); g.tp(0, 60); g.p.pos.y = 0; g.step(0.1); assert.ok(Math.abs(n() - 1.6) < 0.01);
});
test('eski kayıt: hiçbir şeyi eksilmez; döngü onda da baştan başlar, her hattın ilk inişi bir kez büyük öder', () => {
  const st = mem({ 'junior-freeride': JSON.stringify({ v: 1, money: 4000, xp: 3000, owned: ['he_ff', 'gl_kor'], loadout: { helmet: 'he_ff', gloves: 'gl_kor' }, done: { tutorial: 9, dam: 2, 'n:yaris': 4 }, best: { yaris: 13 } }) }), g = setup({ storage: st, rides: 0 });
  g.step(3); assert.ok(g.store.data.money >= 40 && g.store.data.money < 100, String(g.store.data.money)); assert.equal(g.store.data.loadout.helmet, 'he_ff'); assert.equal(g.mi.list.find(i => i.id === 'yaris').medal, 2); assert.equal(g.mi.list.find(i => i.id === 'yaris').count, 4); assert.equal(g.mi.list.find(i => i.id === 'dam').count, 2);
  assert.equal(g.mi.rides('yaris'), 0); race(g, 10); assert.equal(paid(g.mi.result())['First run'], LINE_PAY.first); assert.equal(g.store.data.owned.filter(id => byId[id].price > 0).length, 2, 'eldiveni olana eldiven gelmez');
});
test('kolay: bronz süresi uzar, puan hedefi düşer, altın değişmez; alınan madalya geri gitmez ve primi iki kez ödenmez', () => {
  const g = setup({ assist: 'kolay' }), it = g.mi.list.find(i => i.id === 'yaris'); assert.ok(it.src.times.bronze > 20 && it.src.times.gold === 10); assert.ok(g.mi.list.find(i => i.id === 'meydan').src.target.bronze < 1000); race(g, 3.5); assert.equal(g.last('mission').medal, 'bronze'); assert.equal(g.last('mission').reward, LINE_PAY.again + LINE_PAY.medal);
  g.store.setting('assist', 'pro'); assert.equal(it.src.times.bronze, 20); assert.equal(it.medal, 1); race(g, 4.5); assert.equal(g.last('mission').medal, 'bronze'); assert.equal(g.last('mission').reward, LINE_PAY.again);
});
test('yardım düzeyi değişince eski dereceden görünen madalya ödenmiş sayılmaz', () => {
  const g = setup({ assist: 'pro' }), it = g.mi.list.find(i => i.id === 'yaris'); race(g, 3.5); assert.equal(g.last('mission').medal, null);
  g.store.setting('assist', 'kolay'); assert.equal(it.medal, 1); race(g, 3.6); assert.equal(g.last('mission').medal, 'bronze'); assert.equal(g.last('mission').reward, LINE_PAY.again + LINE_PAY.medal);
});
test('sürüş parası: gezmek kazandırır, yerinde dönmek kazandırmaz', () => {
  const g = setup(); g.p.speed = 6; g.step(0.1); const m0 = g.store.data.money; g.ride(300, 0, 6); assert.equal(g.store.data.money, m0, 'dolmayan kavanoz ödemez'); g.ride(300, 250, 6); g.ride(0, 250, 6); g.ride(0, -200, 6); const roam = g.store.data.money - m0; assert.ok(roam >= 1 && roam <= 3, String(roam)); assert.ok(g.store.data.xp > 0); g.tp(-300, 0); const m1 = g.store.data.money; for (let i = 0; i < 30; i++) { g.ride(-300, 4, 6); g.ride(-296, 0, 6); g.ride(-300, 0, 6); } assert.ok(g.store.data.money - m1 <= 1);
});
test('kendi pedallayan bisiklet: geri sayımda durur, müşterinin önünde yavaşlar, görevsizken serbest', () => {
  const g = setup(); g.step(0.1); assert.equal(g.mi.pace(g.p), 99); g.tp(100, -3); g.mi.start('yaris'); g.step(0.5); assert.equal(g.mi.pace(g.p), 0); g.step(3); assert.equal(g.mi.pace(g.p), 99); g.mi.abort();
  g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const s = g.mi.active.run.plan.stops[0]; Object.assign(g.p.pos, { x: s.x - 3, z: s.z }); assert.ok(g.mi.pace(g.p) <= 4.6); assert.equal(g.mi.active, g.mi.active);
});
test('yarış yaya bitirilemez; binince kaldığı kapıdan sürer', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); assert.equal(g.mi.active.phase, 'run'); g.p.mode = 'walk'; g.ride(100, 90, 9); assert.equal(g.n('mission', e => e.state === 'win'), 0); assert.equal(g.mi.active.run.gate, 1);
  g.p.mode = 'ride'; g.ride(100, 10); g.ride(100, 90); assert.equal(g.n('mission', e => e.state === 'win'), 1);
});
test('teslimat simitçinin yanından başlatılınca kendi ışınlanması hile sayılmaz', () => {
  for (const d of [2, 4, 5.5, 20]) { const g = setup(); g.tp(d, -40); g.step(0.5); g.bus.emit('respawn', { travel: true }); Object.assign(g.p.pos, { x: 0, z: -40 }); g.mi.start('teslimat'); g.step(0.5); assert.equal(g.n('mission', e => e.state === 'fail'), 0, d + ' m'); assert.equal(g.mi.active.phase, 'run'); }
});
test('aynı kimlikli yarış, bölge ve transfer arayüzde karışmaz', () => {
  const list = [{ id: 'dag', kind: 'race', src: { id: 'dag' } }, { id: 'zone:dag', kind: 'zone', src: { id: 'dag' } }, { id: 'transfer:dag', kind: 'transfer', src: { id: 'dag' } }], ctx = { missions: { list }, store: { data: { best: { dag: 50, 'zone:dag': 8000 }, done: {} } } };
  assert.deepEqual(['race', 'zone', 'transfer'].map(k => missionId(ctx, k, 'dag')), ['dag', 'zone:dag', 'transfer:dag']); assert.equal(zoneBest(ctx, { id: 'dag' }), 8000); assert.equal(missionId({}, 'zone', 'x'), 'x');
});
test('prompt: yerine göre metin, havada ve hızlıyken yok, görevdeyken yalnız baştan başla', () => {
  const g = setup(); g.tp(-20, 1); assert.equal(g.mi.prompt(g.p), null, 'yeni gelen, geldiği kapının düğmesini hemen görmez'); g.step(6.1); g.mi.prompt(g.p).run(); assert.equal(g.last('ui-open').screen, 'garage'); g.tp(0, 200); g.step(6.1); g.mi.prompt(g.p).run(); assert.equal(g.last('ui-open').screen, 'stops');
  g.mi.setShuttle({ id: 'zirve', name: 'Cresta Peak' }); assert.equal(g.mi.prompt(g.p).text, 'Shuttle to Cresta Peak'); g.mi.prompt(g.p).run(); assert.deepEqual(g.last('goto'), { stop: 'zirve' }); g.mi.setShuttle(null); assert.equal(g.mi.prompt(g.p).text, 'Take the shuttle'); g.p.speed = 12; assert.equal(g.mi.prompt(g.p).text, 'Take the shuttle', 'düğme parmak yetişsin diye bir an daha durur'); g.step(0.8); assert.equal(g.mi.prompt(g.p), null); g.p.speed = 0; g.mi.prompt(g.p); g.p.airborne = true; assert.equal(g.mi.prompt(g.p).text, 'Take the shuttle'); g.step(0.8); assert.equal(g.mi.prompt(g.p), null); g.p.airborne = false;
  g.tp(0, -40); assert.equal(g.mi.prompt(g.p).text, 'Pick up the parcels'); g.tp(100, -3); g.mi.prompt(g.p).run(); assert.equal(g.mi.active.id, 'yaris'); assert.equal(g.mi.prompt(g.p), null); g.step(3.2); assert.equal(g.mi.prompt(g.p), null); g.step(4); assert.equal(g.mi.prompt(g.p).text, 'Start again'); g.mi.prompt(g.p).run(); g.step(0.1); assert.equal(g.mi.active.phase, 'count'); g.tp(20, 0); assert.equal(g.mi.prompt(g.p), null);
  g.mi.abort(); g.tp(300, -300); assert.equal(g.mi.prompt(g.p), null);
});
test('kombo: bir inişin yalnız en iyisi ödenir, 4.000, 16.000 ve 30.000 puanda birer Coin; aynı köşede tekrar azalır', () => {
  const g = setup(); for (const k of ['kombo1', 'kombo5']) g.store.data.done['ms_' + k] = 1; g.tp(300, 0); const still = () => { const m = g.store.data.money; g.p.speed = 0; g.step(1.4); return g.store.data.money - m; }, run = (...t) => { const m = g.store.data.money; g.p.speed = 5; g.step(0.1); for (const x of t) kombo(g, x); const d = g.store.data.money - m; assert.equal(still(), 0, 'durunca yalnız söylenir'); return d; };
  assert.equal(run(3000), 0); assert.equal(run(9000, 17000, 6000), 1, 'aynı köşede azalan pay: 17.000 puan 16.000 sayılmaz'); let b = 1; for (let i = 0; i < 9; i++) b = run(9000); assert.equal(b, 0); g.tp(300, 100); assert.equal(run(17000, 9000, 17000), 2, 'üçünden en iyisi'); g.tp(300, 200); assert.equal(run(130000), 3); assert.equal(g.store.data.stats.combo, 130000);
});
/* ---- Döngü: in, kart, yukarı çık ---- */
const fly = (g, v = 10) => { const q = g.mi.rollPoint('yaris'); g.bus.emit('respawn', { travel: true }); Object.assign(g.p.pos, { x: q.x, y: q.y, z: q.z }); g.mi.fly('yaris'); g.step(1 / 60); g.ride(100, 81, v); };
test('yukarı çık: geri sayım yok, süre ilk takı geçince işler; başındaki ışınlanma hile sayılmaz', () => {
  const g = setup(), q = g.mi.rollPoint('yaris'); assert.deepEqual([q.x, q.z, q.yaw, q.v], [100, -7, 0, 6.5]); g.tp(100, 60); g.bus.emit('respawn', { travel: true }); Object.assign(g.p.pos, { x: q.x, z: q.z }); assert.ok(g.mi.fly('yaris')); g.step(0.1);
  assert.equal(g.n('countdown'), 0); assert.equal(g.mi.active.phase, 'fly'); assert.equal(g.mi.hud().time, 0); assert.equal(g.mi.pace(g.p), 99); g.ride(100, -1); assert.equal(g.mi.active.phase, 'fly'); g.ride(100, 1); assert.equal(g.mi.active.phase, 'run'); assert.ok(g.mi.active.run.time < 0.2); assert.equal(g.mi.fly('meydan'), null); assert.equal(g.mi.rollPoint('meydan'), null);
});
test('sonuç: tek ödeme, parçaların toplamı; koşu biter bitmez yazılır, kart açılınca bir kez söylenir', () => {
  const g = setup({ rides: 0 }), m0 = g.store.data.money; g.tp(195, 200); g.ride(207, 200); g.tp(100, -20); fly(g); assert.ok(g.mi.due); assert.equal(g.n('money'), 0, 'sürerken para yazısı yok'); assert.equal(g.n('result'), 0); const sum = g.store.data.money - m0; assert.ok(sum >= LINE_PAY.first + 3 * LINE_PAY.medal + 2, String(sum));
  g.step(3); assert.equal(g.n('money'), 0, 'kart açılmadan durmak da söyletmez'); assert.equal(g.mi.hud(), null, 'bitişle kart arasında yeni hedef gösterilmez'); const q = g.mi.result(); assert.equal(g.last('result'), q); assert.equal(g.mi.due, null); assert.equal(g.mi.result(), null); assert.equal(q.money, sum); assert.equal(q.parts.reduce((n, p) => n + p.money, 0), sum); assert.ok(q.parts.every((p, i, L) => !i || p.money <= L[i - 1].money));
  assert.deepEqual([q.kind, q.id, q.name, q.medal, q.before, q.best, q.fail], ['race', 'yaris', 'Çarşı inişi', 'gold', null, g.store.data.best.yaris, '']); assert.equal(paid(q)['Gold cog ×2'], 2); assert.equal(q.aim, null, 'altından ötesi yok'); assert.deepEqual([q.up.id, q.up.drop], ['yaris', 0]); assert.equal(q.next.left, g.store.cost(q.next.bike) - g.store.data.money);
  g.mi.tell(q); assert.equal(g.n('money'), 1); assert.equal(g.last('money').amount, sum); g.step(3); g.mi.settle(); assert.equal(g.n('money'), 1); assert.ok(g.mi.hud(), 'kart kapanınca öneri döner');
});
test('sonuç: alınmamış bir üst madalya hedef olur; süresi dolan da kart alır, ışınlanan almaz', () => {
  const g = setup(); fly(g, 6.5); let q = g.mi.result(); assert.equal(q.medal, 'silver'); assert.deepEqual(q.aim, { medal: 'gold', at: 10 }); const at = g.mi.rollPoint('yaris'); g.bus.emit('respawn', { travel: true }); Object.assign(g.p.pos, { x: at.x, z: at.z }); g.mi.fly('yaris'); g.ride(100, 3); g.step(85); q = g.mi.result(); assert.equal(q.fail, 'Time is up'); assert.equal(q.medal, null); assert.equal(paid(q).Run, undefined);
  race(g, 10); g.mi.result(); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.tp(0, 0); assert.equal(g.last('mission').state, 'fail'); assert.equal(g.mi.due, null); assert.equal(g.mi.result(), null);
});
test('ilk üç iniş: kaçan kapının ne cezası ne uyarısı var; dördüncüde ikisi de gelir', () => {
  const g = setup({ rides: 0, assist: 'kolay' }), off = () => { const q = g.mi.rollPoint('yaris'), n = g.n('toast', e => /[Gg]ate/.test(e.text)); g.bus.emit('respawn', { travel: true }); Object.assign(g.p.pos, { x: q.x, z: q.z }); g.mi.fly('yaris'); g.ride(100, 3); g.ride(110, 14); g.ride(110, 27); g.ride(100, 36); g.ride(100, 81); return [g.last('mission').fine, g.n('toast', e => /[Gg]ate/.test(e.text)) - n > 0]; };
  for (let i = 0; i < 3; i++) assert.deepEqual(off(), [0, false], `${i + 1}. iniş`); assert.deepEqual(off(), [2, true]);
});
test('hediye: ilk inişte eldiven, ikincide kask; her kart tek hediye taşır, sahip olunan iyisi ezilmez', () => {
  const g = setup({ rides: 0 }), own = s => g.store.data.owned.find(id => byId[id].slot === s && byId[id].price > 0), gift = () => { fly(g); return g.mi.result().gift; }; assert.ok(!own('gloves') && !own('helmet'));
  assert.deepEqual(gift(), { kind: 'item', id: GIFTS[1].id, name: GIFTS[1].name }); assert.equal(own('gloves'), GIFTS[1].id); assert.equal(g.store.data.loadout.gloves, GIFTS[1].id, 'takılı gelir'); assert.ok(!own('helmet')); assert.equal(gift().id, GIFTS[2].id); assert.equal(own('helmet'), GIFTS[2].id); assert.notEqual(gift()?.kind, 'item');
  const h = setup({ rides: 0 }); h.store.data.money = 1e5; h.store.xp(1e5); assert.ok(h.store.buy('he_ff').ok); h.store.equip('he_ff'); for (let i = 0; i < 2; i++) { fly(h); h.mi.result(); } assert.equal(h.store.data.loadout.helmet, 'he_ff'); assert.ok(!h.store.data.owned.includes(GIFTS[2].id));
  const st = mem(), a = setup({ storage: st, rides: 0 }); fly(a); a.store.save(); const b = setup({ storage: st, rides: 0 }); for (const i of [1, 2]) { fly(b); assert.equal(b.mi.result().gift.id, GIFTS[i].id, 'kart açılmadan kapanan oyunun hediyesi sıradaki kartta'); }
});
test('kese: sürerken sessiz birikir, 1,2 sn durunca bir kez söylenir; görev sürerken söylenmez', () => {
  const g = setup(); g.p.speed = 6; g.step(0.1); g.land(A, A2); g.step(3); assert.equal(g.n('money'), 0); assert.ok(g.mi.earned >= DAM); g.p.speed = 0; g.step(1); assert.equal(g.n('money'), 0); g.step(0.4); assert.equal(g.n('money'), 1); assert.ok(g.last('money').amount >= DAM); assert.equal(g.mi.earned, g.last('money').amount, 'söylenen de bir süre okunur'); g.p.speed = 6; g.step(0.1); assert.equal(g.mi.earned, 0); g.p.speed = 0; g.step(5); assert.equal(g.n('money'), 1);
  g.tp(-100, 0); g.mi.start('meydan'); g.step(0.1); g.land(B1, B2); g.step(5); assert.equal(g.n('money'), 1); g.mi.abort(); g.step(2); assert.equal(g.n('money'), 2);
});
test('kese: kart açıldığında süren kombo sayılır, sonra yazılınca yalnız artanı ödenir', () => {
  const g = setup(); g.p.speed = 6; g.step(0.1); const m0 = g.store.data.money, up = t => g.bus.emit('combo', { items: [], total: t, mult: 1, state: 'add' }); up(5000); g.mi.settle(); assert.equal(g.store.data.money - m0, comboPay(5000)); for (let i = 0; i < 20; i++) g.mi.settle(); assert.equal(g.store.data.money - m0, comboPay(5000), 'ekran açık kaldıkça yeniden ödenmez'); assert.equal(g.n('money'), 1);
  up(8000); g.bus.emit('combo', { items: [], total: 8000, mult: 1, state: 'bank' }); assert.equal(g.store.data.money - m0, comboPay(8000)); g.mi.settle(); kombo(g, 3000); assert.equal(g.store.data.money - m0, comboPay(8000) + comboPay(3000, 0.88), 'yeni kombo yeni ödeme');
});
test('seviye zarfı ve kilometre taşı da keseden geçer; kart ikisinden birini hediye diye gösterir', () => {
  const g = setup({ rides: 9 }); g.store.stat('dist', 1200); fly(g); let q = g.mi.result(); assert.equal(paid(q)['Ride 1 km'], 1); g.mi.tell(q); assert.equal(g.n('milestone'), 1, 'birkaçı birden gelirse yalnız en değerlisi söylenir'); assert.equal(g.last('milestone').id, 'ms_yarishepsi'); assert.ok(g.store.data.done.ms_yol1); assert.equal(q.gift.kind, 'level'); assert.equal(q.gift.level, g.store.data.level); assert.equal(g.last('level').level, g.store.data.level); assert.equal(g.n('level'), 1);
});
test('öneri: yukarıdaki iş gösterilmez, önündeki ve aşağıdaki gösterilir; aşağıda iş kalmayınca yavaşlayana yukarı çıkış', () => {
  const w = WORLD(); w.races = []; w.scoreZones = []; w.deliveries = []; for (const [i, t] of w.transfers.entries()) { t.from.y = t.to.y = i ? -8 : 9; } const bus = createBus(), store = createStore(bus, { storage: null }); w.races = [{ id: 'dag_slalom', name: 'Park Slalomu', desc: '', points: [0, 1, 2].map(i => ({ x: 400, y: 60 - i * 20, z: i * 30, yaw: 0, w: 5 })), times: { gold: 10, silver: 14, bronze: 20 } }];
  const mi = createMissions({ world: w, ground: flat(), store, bus }), p = { mode: 'ride', pos: { x: 0, y: 0, z: 50 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 8, grounded: true, airborne: false }, step = s => { for (let t = 0; t < s; t += 0.1) mi.update(0.1, p); }; step(1);
  assert.equal(mi.nextGoal.id, 'kemer', 'yalnız aşağıdaki'); assert.equal(mi.lift, null); p.pos.z = 119; step(7); assert.equal(mi.nextGoal, null, '40 metreden yakındaki yeni öneri olmaz'); store.data.done.kemer = 1; step(7); assert.equal(mi.nextGoal, null); assert.equal(mi.lift, null, 'inen oyuncu bölünmez'); p.speed = 1; step(1); assert.deepEqual({ ...mi.lift }, { id: 'dag_slalom', name: 'Park Slalomu', drop: 40 }); assert.equal(mi.lift, mi.lift);
});
test('sıradaki hat: hiç inilmemişlerin ilki, sonra en düşük madalya, az önce inilen ardışık gelmez', () => {
  const data = { done: {} }, ids = ['dag_kaz', 'yeni', 'dag_slalom', 'tepedenLimana'], list = ids.map(id => ({ id, kind: 'race', name: id, medal: 0, src: { points: [{ x: 0, y: 30, z: 0, yaw: 0 }, { x: 0, y: 4, z: 90, yaw: 0 }] } })), B = createLineBook({ list, ground: flat(), data }), seen = [];
  for (let i = 0; i < 4; i++) { const l = B.next(); seen.push(l.id); B.rode(l.id); } assert.deepEqual(seen, ['tepedenLimana', 'dag_slalom', 'dag_kaz', 'yeni'], 'listede olmayan sona'); assert.equal(B.total(), 4); assert.equal(B.get('yeni').drop, 26);
  for (const [i, m] of [3, 2, 1, 1].entries()) list[i].medal = m; assert.equal(B.next().id, 'tepedenLimana'); B.rode('tepedenLimana'); assert.equal(B.next().id, 'dag_slalom'); B.forget(); assert.equal(B.next().id, 'dag_slalom', 'aynı madalyada az inilen'); const one = createLineBook({ list: [list[0]], ground: flat(), data: { done: {} } }); one.rode('dag_kaz'); assert.equal(one.next().id, 'dag_kaz', 'tek hat varsa yine o');
});
test('kumbara: sahip olunandan bir sonraki bisiklet, kalan para, dolunca tamam', () => {
  const g = setup(), b = nextBike(g.store.data), cost = g.store.cost(b.id); let q = g.mi.piggy; assert.deepEqual([q.bike, q.left, q.price], [b.id, cost - 5, cost]); assert.ok(Math.abs(q.k - 5 / cost) < 1e-9); g.store.money(b.price); q = g.mi.piggy; assert.deepEqual([q.left, q.k], [0, 1]); g.store.xp(1e6); assert.ok(g.store.buy(b.id).ok); assert.ok(byId[g.mi.piggy.bike].price > b.price); g.store.money(1e7); while (g.mi.piggy) assert.ok(g.store.buy(g.mi.piggy.bike).ok);
});
test('blip ve hud sözleşmesi', () => { const g = setup(); g.step(0.1); const b = g.mi.blips(); for (const t of ['race', 'transfer', 'score', 'cafe', 'shop', 'garage', 'shuttle']) assert.ok(b.some(q => q.type === t && Number.isFinite(q.x)), t); assert.equal(g.mi.blips(), b); g.mi.start('yaris'); assert.equal(g.mi.blips().length, 0); const o = g.mi.hud(); for (const k of ['title', 'time', 'progress', 'x', 'y', 'z']) assert.ok(k in o); });
test('sıfırlama her şeyi temizler', () => { const g = setup(); g.step(0.1); g.land(A, A2); g.mi.start('yaris'); g.store.reset(); assert.equal(g.mi.active, null); assert.equal(g.store.data.money, 5); assert.equal(g.mi.rides('yaris'), 0); assert.equal(g.mi.earned, 0); assert.equal(g.mi.list.find(i => i.id === 'dam').done, false); });
test('kaydet, yükle: ilerleme ve ilk ödül hakkı korunur', () => { const st = mem(), g = setup({ storage: st }); g.step(0.1); g.land(A, A2); race(g, 10); g.store.save(); const h = setup({ storage: st }); h.step(0.1); h.land(A, A2); assert.equal(h.last('transfer').first, false); assert.equal(h.mi.list.find(i => i.id === 'yaris').medal, 3); race(h, 10); assert.equal(h.last('mission').reward, LINE_PAY.again); });

/* ---- Hayalet ---- */
test('hayalet: küçük, doğru, ışınlanmaya dayanıklı, bozuk veride null', () => {
  const r = createRecorder(), f = t => ({ x: Math.sin(t * 0.4) * 30, y: Math.sin(t) * 2, z: t * 8 }); r.start(f(0), 0); let t = 0; while (t < 90) { const dt = 0.01 + (t % 0.03); t += dt; r.step(dt, f(t), t * 0.7); } const g = JSON.parse(JSON.stringify(r.finish(t, [0, 1]))); assert.ok(JSON.stringify(g).length < 2600);
  const d = decodeGhost(g), o = {}; for (let u = 1; u < 88; u += 0.13) { d.at(u, o); const e = f(u); assert.ok(Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < 0.25, String(u)); } assert.equal(d.at(500, o), false);
  r.start({ x: 0, y: 0, z: 0 }, 0); r.step(1, { x: 0, y: 0, z: 0 }, 0); for (let i = 0; i < 40; i++) r.step(0.2, { x: 30, y: 0, z: 0 }, 0); decodeGhost(r.finish(1, [])).at(8, o); assert.ok(Math.abs(o.x - 30) < 0.1);
  assert.equal(decodeGhost({ o: [0, 0], d: 'x' }), null); assert.equal(decodeGhost({ o: [0, 0, 0], d: '%%%' }), null); assert.equal(decodeGhost(null), null);
});
test('kısa ışınlanma da yarışı ve teslimatı bozar: işaretle kestirme yok', () => {
  const g = setup(), m0 = g.store.data.money; g.tp(100, -2); g.mi.start('yaris'); g.step(3.2); assert.equal(g.mi.active.phase, 'run'); g.tp(100, 38); assert.equal(g.mi.active, null); assert.equal(g.last('mission').state, 'fail');
  g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); assert.equal(g.mi.active.phase, 'run'); const s = g.mi.active.run.plan.stops[0]; g.tp(s.x, s.z); assert.equal(g.mi.active, null); assert.equal(g.last('mission').state, 'fail'); assert.equal(g.store.data.money, m0);
});
test('sıradaki alım: önce yeni bir bisiklet; para yetince dükkâna yollar, dükkân görülünce ısrar etmez', () => {
  const g = setup(), first = SHOPPING[0].id; assert.equal(byId[first].slot, 'bike'); assert.deepEqual([g.mi.nextBuy.id, g.mi.nextBuy.ok], [first, false]); g.step(0.1); assert.notEqual(g.mi.nextGoal.kind, 'shop');
  g.store.money(byId[first].price); g.store.xp(60000); g.step(6.2); g.step(0.1); assert.equal(g.mi.nextGoal.kind, 'shop'); g.bus.emit('ui-open', { screen: 'shop' }); g.step(12.2); assert.notEqual(g.mi.nextGoal.kind, 'shop'); g.store.buy(first); assert.equal(g.mi.nextBuy.id, SHOPPING[1].id);
});

/* ---- Sayfa yenilenince (ui/donus.js) ---- */
/** Süren oyunun saklananı JSON'dan geçer, aynı kayıtla yeni bir oyun açılır, sürücü yerine konur. */
function reopen(g) {
  const kept = JSON.parse(JSON.stringify(g.mi.keep())), storage = mem(), h = setup({ storage, rides: 3 }); Object.assign(h.store.data, JSON.parse(JSON.stringify(g.store.data))); Object.assign(h.p.pos, g.p.pos); h.mi.load(kept); h.mi.update(1 / 60, h.p); return h;
}
test('yenilenen sayfada yarış süresi ve kapısıyla kaldığı yerden sürer; yarım hayalet saklanmaz', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(100, 45, 10); const t = g.mi.active.run.time; assert.ok(t > 4 && t < 6); assert.equal(g.mi.active.run.gate, 3);
  const h = reopen(g); assert.equal(h.mi.active.phase, 'run'); assert.equal(h.mi.active.run.gate, 3); assert.ok(Math.abs(h.mi.active.run.time - t) < 0.05); h.ride(100, 81, 10); const m = h.last('mission'); assert.equal(m.state, 'win'); assert.equal(m.medal, 'gold'); assert.ok(m.time > 7.9 && m.time < 8.8, String(m.time)); assert.equal(h.store.data.ghosts.yaris, undefined);
  const k = setup(); k.tp(100, -8); k.mi.fly('yaris'); k.step(0.05); const j = reopen(k); assert.equal(j.mi.active.phase, 'fly'); j.ride(100, 81, 10); assert.equal(j.last('mission').state, 'win'); assert.ok(j.store.data.ghosts.yaris, 'baştan koşulanın hayaleti saklanır');
});
test('yenilenen sayfada puan bölgesi, teslimat ve söylenmemiş kazanç kaybolmaz', () => {
  const g = setup(); g.tp(-100, 0); g.mi.start('meydan'); g.step(0.1); g.p.airborne = true; g.step(0.1); g.p.airborne = false; g.bus.emit('combo', { total: 1200, mult: 1, state: 'add' }); g.bus.emit('combo', { total: 1200, mult: 1, state: 'bank' }); g.step(20); const h = reopen(g), r = h.mi.active.run; assert.equal(r.score, 1200); assert.ok(r.left > 39 && r.left < 41, String(r.left)); h.step(45); assert.equal(h.last('mission').medal, 'bronze');
  const d = setup(); d.store.data.stats.deliveries = 6; d.tp(0, -40); d.mi.start('teslimat'); d.step(0.1); const plan = d.mi.active.run.plan, first = plan.stops[0]; assert.ok(plan.stops.length > 1); d.bus.emit('crash', { impact: 4 }); d.ride(first.x, first.z, 8); d.p.speed = 2; d.step(0.1); assert.equal(d.mi.active.run.stop, 1); const e = reopen(d), q = e.mi.active.run; assert.equal(q.phase, 'run'); assert.equal(q.stop, d.mi.active.run.stop); assert.equal(q.simit, d.mi.active.run.simit); assert.deepEqual(q.plan.stops.map(s => s.id), plan.stops.map(s => s.id));
  const f = setup(); f.step(0.1); f.land(A, A2); assert.ok(f.mi.earned > 0); const money = f.store.data.money, w = reopen(f); assert.equal(w.mi.earned, f.mi.earned); assert.equal(w.store.data.money, money, 'para iki kez ödenmez'); w.step(2); assert.equal(w.last('money').amount, f.mi.earned);
});
