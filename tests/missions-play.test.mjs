import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { Ground } from '../src/core/ground.js';
import { byId } from '../src/data/catalog.js';
import { createStore } from '../src/game/store.js';
import { SHOPPING, TUTORIAL } from '../src/game/missions-data.js';
import { createMissions, inBox } from '../src/game/missions.js';
import { createAim } from '../src/game/missions-aim.js';
import { createRecorder, decodeGhost } from '../src/game/missions-ghost.js';
import { missionId, zoneBest } from '../src/ui/worldinfo.js';

/* ---- Sahte dünya: düz zemin, z ekseninde uzanan yarış, iki transfer, bölge, beş müşteri, 12 simit ---- */
const flat = () => { const g = new Ground(); g.setHeightmap({ x0: -500, z0: -500, cell: 10, nx: 101, nz: 101, data: new Float32Array(101 * 101) }, () => 'stone'); return g; };
const box = (x, z, yaw = 0) => ({ x, y: 0, z, yaw, w: 3, d: 2 });
const WORLD = () => ({
  spawn: { x: 0, y: 0, z: 0, yaw: 0 }, places: { shop: { x: 20, y: 0, z: 0, name: 'Dükkân' }, garage: { x: -20, y: 0, z: 0 }, cafe: { x: 0, y: 0, z: -40, yaw: 0 } },
  races: [{ id: 'yaris', name: 'Çarşı inişi', desc: '', points: [0, 1, 2, 3, 4].map(i => ({ x: 100, y: 0, z: i * 20, yaw: 0, w: 5 })), times: { gold: 10, silver: 14, bronze: 20 } }],
  transfers: [{ id: 'dam', name: 'Damdan dama', difficulty: 2, reward: 400, from: box(0, 100), to: box(0, 106) }, { id: 'kemer', name: 'Kemer üstü', difficulty: 3, reward: 600, from: box(0, 120, Math.PI / 2), to: box(6, 120, Math.PI / 2) }],
  scoreZones: [{ id: 'meydan', name: 'Meydan', x: -100, y: 0, z: 0, r: 15, target: { bronze: 1000, silver: 2500, gold: 5000 } }],
  deliveries: [[60, -40], [0, 40], [-60, -60], [40, 60], [-70, 30]].map(([x, z], i) => ({ id: 'm' + i, name: 'Müşteri ' + i, x, y: 0, z })),
  simit: Array.from({ length: 12 }, (_, i) => ({ x: 200 + i * 5, y: 1, z: 200 })), shuttleStops: [{ id: 's1', name: 'Tepe', x: 0, y: 0, z: 200, yaw: 0 }], zones: [],
});
const mem = (init = {}) => { const m = { ...init }; return { m, getItem: k => (k in m ? m[k] : null), setItem(k, v) { m[k] = String(v); }, removeItem(k) { delete m[k]; } }; };
// Ölçüler yardımsız kurallarladır; kolaydaki yumuşatma ayrı testte
function setup({ storage = null, skip = true, assist = 'pro' } = {}) {
  const bus = createBus(), store = createStore(bus, { storage }), ground = flat(), log = []; store.data.settings.assist = assist;
  for (const t of ['mission', 'transfer', 'toast', 'simit', 'checkpoint', 'money', 'ui-open', 'countdown', 'milestone', 'goto']) bus.on(t, d => log.push([t, d]));
  const mi = createMissions({ world: WORLD(), ground, store, bus, touch: false }); if (skip) mi.skipTutorial();
  const p = { mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0, grounded: true, airborne: false, pedaling: false, brake: 0, onStairs: false };
  const step = (s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) mi.update(dt, p); };
  const tp = (x, z, y = 0) => { bus.emit('respawn', { travel: true }); Object.assign(p.pos, { x, y, z }); mi.update(1 / 60, p); };
  const ride = (x, z, v = 10, dt = 1 / 60) => { for (;;) { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < 1e-6 || !mi.active && d < 0) break; const k = Math.min(1, v * dt / d); p.pos.x += dx * k; p.pos.z += dz * k; p.speed = v; mi.update(dt, p); if (k === 1) break; } p.speed = 0; };
  const land = (from, to, o = {}) => bus.emit('land', { from, pos: to, airTime: 0.8, drop: 1, quality: 'clean', tricks: [], score: 0, ...o });
  const last = t => log.filter(l => l[0] === t).at(-1)?.[1], n = (t, f = () => true) => log.filter(l => l[0] === t && f(l[1])).length;
  return { bus, store, mi, p, step, tp, ride, land, last, n, log, ground };
}
const kombo = (g, total) => { g.bus.emit('combo', { items: [], total, mult: 1, state: 'add' }); g.bus.emit('combo', { items: [], total, mult: 1, state: 'bank' }); };
const A = { x: 0, y: 0, z: 100 }, A2 = { x: 0, y: 0, z: 106 }, B1 = { x: 0, y: 0, z: 120 }, B2 = { x: 6, y: 0, z: 120 };

test('dönük kutu testi', () => { const b = { x: 0, y: 0, z: 0, yaw: Math.PI / 2, w: 6, d: 2 }; assert.ok(inBox(b, { x: 0, y: 0, z: 3.5 })); assert.ok(!inBox(b, { x: 3.5, y: 0, z: 0 })); assert.ok(!inBox(b, { x: 0, y: 2, z: 0 })); });

/* ---- Transfer ---- */
test('transfer: ilk ödül tam, tekrar azalır, yanlış iniş saymaz', () => {
  const g = setup(); g.step(0.1); g.land(A, { x: 0, y: 0, z: 112 }); g.land(A, { x: 0, y: 3, z: 106 }); g.land(A2, A); assert.equal(g.n('transfer'), 0);
  g.land(A, A2); assert.deepEqual([g.last('transfer').first, g.last('transfer').reward], [true, 400]); assert.equal(g.store.data.done.dam, 1);
  const pays = [400]; for (let i = 0; i < 12; i++) { g.step(30, 0.05); g.land(A, A2); const t = g.last('transfer'); assert.equal(t.first, false); assert.ok(t.reward <= pays.at(-1)); pays.push(t.reward); }
  assert.equal(pays[1], 120); assert.ok(pays.at(-1) <= 20 && pays.at(-1) > 0);
});
test('transfer: düşerek, yürürken ya da havada kalmadan sayılmaz', () => {
  const g = setup(); g.step(0.1); g.land(A, A2, { quality: 'crash' }); g.land(A, A2, { airTime: 0.1 }); g.p.mode = 'walk'; g.step(0.1); g.land(A, A2); assert.equal(g.n('transfer'), 0);
});
test('zincir: yalnız farklı transferler, süre ve düşme sıfırlar', () => {
  const g = setup(); g.step(0.1); g.land(A, A2); g.step(5); g.land(A, A2); assert.equal(g.last('transfer').chain, 1); assert.equal(g.last('transfer').bonus, 0);
  g.step(5); g.land(B1, B2); assert.equal(g.last('transfer').chain, 2); assert.equal(g.last('transfer').bonus, 90);
  g.land(A, A2); assert.equal(g.last('transfer').bonus, 0); // zincirdeki eski halkaya dönmek uzatmaz
  g.step(26); g.land(A, A2); assert.equal(g.last('transfer').chain, 1); g.bus.emit('crash', { impact: 5 }); g.land(B1, B2); assert.equal(g.last('transfer').chain, 1); assert.equal(g.store.data.stats.chain, 2);
});
test('seçilmiş transfer hedefi yapılınca kendiliğinden kapanır', () => { const g = setup(); g.step(0.1); g.mi.start('dam'); assert.equal(g.mi.hud().title, 'Damdan dama'); g.land(A, A2); assert.equal(g.mi.active, null); });

/* ---- Yarış ---- */
const race = (g, v) => { g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); assert.equal(g.mi.active.phase, 'run'); g.ride(100, 81, v); };
test('yarış: altın, kayıt, hayalet; tekrar aynı ödülü vermez', () => {
  const g = setup(); race(g, 10); let m = g.last('mission'); assert.equal(m.state, 'win'); assert.equal(m.medal, 'gold'); assert.ok(m.time > 7.9 && m.time < 8.8, String(m.time)); const first = m.reward;
  assert.ok(g.store.data.ghosts.yaris.d.length > 40); assert.equal(g.store.data.ghosts.yaris.s.length, 5); assert.equal(g.store.data.best.yaris, +m.time.toFixed(2));
  race(g, 9); m = g.last('mission'); assert.ok(m.delta > 0 && !m.record); assert.ok(m.reward <= first * 0.26); let p = m.reward; for (let i = 0; i < 10; i++) { race(g, 9); m = g.last('mission'); assert.ok(m.reward <= p); p = m.reward; } assert.ok(p <= first * 0.08);
  const cp = g.log.filter(l => l[0] === 'checkpoint').at(-1)[1]; assert.ok(cp.delta > 0);
});
test('yarış: madalya yükseltmek yalnız farkı öder (bilerek yavaş gitmek kazandırmaz)', () => {
  const one = setup(); race(one, 10); const direct = one.last('mission').reward; const g = setup(); let sum = 0; for (const v of [4.5, 7, 10]) { race(g, v); sum += g.last('mission').reward; } assert.equal(g.last('mission').medal, 'gold'); assert.ok(Math.abs(sum - direct) <= 2, `${sum} ${direct}`);
});
test('yarış: erken çıkış geri sayımı yeniden başlatır', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(1); g.ride(100, 5); assert.equal(g.mi.active.phase, 'goto'); assert.match(g.last('toast').text, /Erken/); g.ride(100, -3); g.step(0.1); assert.equal(g.mi.active.phase, 'count'); g.step(3.1); assert.equal(g.mi.active.phase, 'run');
});
test('yarış: başlangıç yerinin tam sınırında milim oynayan bisiklet geri sayımı baştan almaz', () => {
  for (const [a, b] of [[-8.97, -9.04], [0.97, 1.04]]) {
    const g = setup(); g.tp(100, a); g.mi.start('yaris'); for (let k = 0; k < 20; k++) { g.p.pos.z = k & 1 ? b : a; g.step(0.16); }
    assert.equal(g.mi.active.phase, 'run', `${a}`); assert.equal(g.n('toast', e => /Erken/.test(e.text)), 0);
  }
});
test('yarış: kaçan kapı uyarır, sonrakinden geçince 5 sn ceza; kapılar sıradan', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(110, 10); g.ride(110, 25); assert.match(g.last('toast').text, /kaçırdın/); assert.equal(g.mi.active.run.gate, 1); g.ride(100, 35); g.ride(100, 45); assert.equal(g.mi.active.run.gate, 3); assert.ok(g.mi.active.run.time > 9);
  g.ride(100, 81); const m = g.last('mission'); assert.equal(m.state, 'win'); assert.ok(Math.abs(m.time - 14.1) < 0.15, String(m.time)); assert.equal(m.medal, 'bronze'); // 91 m yol + 5 sn ceza
});
test('yarış: bitişi yandan geçen, yardım açıkken cezayla bitirir; proda kapıdan geçmesi gerekir', () => {
  const run = assist => { const g = setup({ assist }); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.ride(100, 65); g.ride(112, 78); g.ride(112, 84); return g; };
  for (const [assist, fine] of [['kolay', 2], ['normal', 3]]) { const g = run(assist), m = g.last('mission'); assert.equal(m.state, 'win'); assert.ok(m.time > 8 + fine && m.time < 9.5 + fine, String(m.time)); assert.match(m.sub, new RegExp(`\\+${fine} sn ceza`)); assert.equal(g.mi.active, null); }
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
  const g = setup(), money = () => g.store.data.money; g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); const m0 = money(); g.step(85); assert.equal(g.last('mission').state, 'fail'); assert.match(g.last('mission').reason, /Süre/); assert.equal(g.mi.active, null);
  g.mi.start('yaris'); g.step(3.2); g.tp(100, 70); assert.equal(g.last('mission').state, 'fail'); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); g.mi.abort(); assert.equal(g.last('mission').state, 'cancel'); assert.equal(money(), m0); assert.equal(g.store.data.best.yaris, undefined);
  g.mi.start('yaris'); g.step(3.2); g.ride(100, 30); g.tp(100, -3); g.step(0.1); assert.equal(g.mi.active.phase, 'count');
});
test('yarış: madalyasız bitirmek de dereceyi yazar', () => { const g = setup(); race(g, 3.5); assert.equal(g.last('mission').state, 'win'); assert.equal(g.last('mission').medal, null); assert.ok(g.store.data.best.yaris > 20); assert.equal(g.mi.list.find(i => i.id === 'yaris').medal, 0); });

/* ---- Puan bölgesi ---- */
const zone = g => { g.tp(-100, 0); g.mi.start('meydan'); g.step(0.1); g.p.airborne = true; g.step(0.2); g.p.airborne = false; };
test('bölge: süre ilk zıplayışta başlar, puanla madalya, ikinci sefer azalan ödül', () => {
  const g = setup(); g.tp(-100, 0); g.mi.start('meydan'); g.step(5); assert.equal(g.mi.active.run.left, 60); zone(g); kombo(g, 1500); kombo(g, 1200); g.step(61); let m = g.last('mission'); assert.equal(m.medal, 'silver'); assert.equal(m.reward, 600); assert.equal(g.store.data.best.meydan, 2700);
  zone(g); kombo(g, 6000); g.step(61); m = g.last('mission'); assert.equal(m.medal, 'gold'); assert.equal(m.reward, 350); zone(g); kombo(g, 6000); g.step(61); assert.ok(g.last('mission').reward < 250);
});
test('bölge: yetersiz puan, dışarıda kalma ve bırakma', () => {
  const g = setup(); zone(g); kombo(g, 400); g.step(61); assert.equal(g.last('mission').state, 'fail'); assert.equal(g.store.data.best.meydan, 400);
  zone(g); g.ride(-60, 0); kombo(g, 9000); assert.equal(g.mi.active.run.score, 0); g.step(9); assert.match(g.last('mission').reason, /çıktın/); zone(g); kombo(g, 3000); g.mi.abort(); assert.equal(g.last('mission').state, 'cancel'); assert.equal(g.mi.list.find(i => i.id === 'meydan').count, 0);
});
test('bölge: süre dolarken açık kombo beklenir', () => { const g = setup(); zone(g); g.step(59.5); g.bus.emit('combo', { total: 1200, mult: 1, items: [], state: 'add' }); g.step(2); assert.ok(g.mi.active); g.bus.emit('combo', { total: 1200, mult: 1, items: [], state: 'bank' }); g.step(0.1); assert.equal(g.last('mission').medal, 'bronze'); });

test('aynı kimlikli transfer ve bölge birbirinin kaydına karışmaz', () => {
  const bus = createBus(), store = createStore(bus, { storage: null }), w = WORLD(); w.transfers[0].id = 'meydan'; const mi = createMissions({ world: w, ground: flat(), store, bus, touch: false }), by = k => mi.list.find(i => i.src === k);
  bus.emit('land', { from: A, pos: A2, airTime: 1, quality: 'clean', tricks: [] }); assert.equal(store.data.done.meydan, 1); assert.equal(by(w.transfers[0]).done, true); assert.equal(by(w.scoreZones[0]).done, false); assert.equal(by(w.scoreZones[0]).count, 0); assert.equal(new Set(mi.list.map(i => i.id)).size, mi.list.length); assert.ok(mi.start('meydan')); assert.equal(mi.active.kind, 'zone');
});

/* ---- Teslimat ---- */
const deliver = (g, v = 8) => { g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const r = g.mi.active.run; for (const s of [...r.plan.stops]) { g.ride(s.x, s.z, v); g.step(0.1); } return r; };
test('teslimat: tam simit, bahşiş ve primle biter', () => { const g = setup(), m0 = g.store.data.money, r = deliver(g), m = g.last('mission'); assert.equal(m.state, 'win'); assert.ok(m.clean > 0 && m.tip > 0); assert.equal(m.sold, r.plan.simit); assert.ok(g.store.data.money >= m0 + m.reward); assert.equal(g.store.data.stats.deliveries, 1); });
test('teslimat: rota tohumlu; iptal edip yeniden almak rotayı değiştirmez, bitince değişir', () => {
  const g = setup(), route = () => { g.tp(0, -40); g.mi.start('teslimat'); const r = g.mi.active.run.plan.stops.map(s => s.id).join(); g.mi.abort(); return r; }; const seen = new Set(); for (let i = 0; i < 8; i++) { const a = route(); assert.equal(route(), a); seen.add(a); deliver(g); assert.equal(g.last('mission').state, 'win'); } assert.ok(seen.size >= 4, [...seen].join(' | '));
});
test('teslimat: düşünce simit eksilir ve ödül azalır, hepsi biterse kaybedilir', () => {
  const g = setup(); g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const r = g.mi.active.run, n = r.simit; g.bus.emit('crash', { impact: 4 }); assert.ok(r.simit < n); const s = r.plan.stops[0]; if (g.mi.active) { g.ride(s.x, s.z, 8); g.step(0.1); assert.equal(g.last('mission').clean, 0); }
  g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); for (let i = 0; i < 9 && g.mi.active; i++) g.bus.emit('crash', { impact: 12 }); assert.equal(g.last('mission').state, 'fail'); assert.match(g.last('mission').reason, /saçıldı/);
});
test('teslimat: süre, servis ve hızlı geçiş', () => {
  const g = setup(); g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); g.step(200, 0.1); assert.match(g.last('mission').reason, /soğudu/); g.mi.start('teslimat'); g.step(0.1); const s = g.mi.active.run.plan.stops[0]; g.tp(s.x, s.z); assert.match(g.last('mission').reason, /Servis/);
  g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const q = g.mi.active.run.plan.stops[0]; g.ride(q.x, q.z, 12); assert.equal(g.mi.active.run.stop, 0); assert.match(g.mi.hud().sub, /Yavaşla/); g.step(0.1); assert.ok(!g.mi.active || g.mi.active.run.stop === 1);
});

/* ---- Simit, taşlar, öğretici, etkileşim ---- */
test('altın simit bir kez toplanır, kayıttan sonra da geri gelmez', () => {
  const st = mem(), g = setup({ storage: st }); g.tp(195, 200); g.ride(262, 200, 25, 1 / 15); assert.equal(g.store.data.found.length, 12); assert.equal(g.last('simit').found, 12); const money = g.store.data.money; g.ride(195, 200, 10); assert.equal(g.store.data.money, money); g.store.save();
  const h = setup({ storage: st }); h.tp(195, 200); h.ride(262, 200, 10); assert.equal(h.n('simit'), 0); assert.equal(h.store.data.found.length, 12);
});
test('kilometre taşı bir kez ödenir', () => { const g = setup(); g.store.stat('dist', 6000); g.step(2.5); assert.equal(g.n('milestone', m => m.id === 'ms_yol5'), 1); g.step(5); assert.equal(g.n('milestone', m => m.id === 'ms_yol5'), 1); assert.ok(g.mi.milestones().length >= 15); });
test('öğretici beş kısa adımda biter, her adım bir kez öder, eldiven ve kask hediye gelir', () => {
  const g = setup({ skip: false }), at = () => g.mi.tutorial?.id, own = s => g.store.data.owned.some(id => byId[id].slot === s && byId[id].price > 0); assert.ok(TUTORIAL.length <= 5); assert.equal(at(), 'sur'); assert.match(g.mi.hud().sub, /^W ile/);
  g.mi.setTouch(true); assert.match(g.mi.hud().sub, /başparmağınla/); g.store.setting('controls', 'klasik'); assert.match(g.mi.hud().sub, /Pedala/); for (const s of TUTORIAL) for (const k of ['text', 'touchText', 'padText']) assert.ok(!s[k] || s[k].length <= 48, s[k]);
  const m0 = g.store.data.money; g.p.steer = 0.6; g.ride(0, 20, 8); g.step(0.1); g.p.steer = 0; assert.equal(at(), 'zipla'); assert.equal(g.store.data.money, m0 + TUTORIAL[0].reward); g.step(1.2); assert.ok(own('gloves') && byId[g.store.data.loadout.gloves].price > 0);
  const hop = auto => { g.bus.emit('jump', { k: 1, auto }); g.land({ x: 50, y: 0, z: 50 }, { x: 53, y: 0, z: 50 }); g.step(0.1); }; hop(true); assert.equal(at(), 'zipla', 'yardımın zıplaması sayılmaz'); hop(false); g.step(1.3); assert.equal(at(), 'hareket');
  g.bus.emit('trick', { id: 'stairs' }); g.step(0.1); assert.equal(at(), 'hareket'); g.bus.emit('trick', { id: 'superman' }); g.step(0.1); assert.equal(at(), 'merdiven');
  g.p.onStairs = true; g.p.vel.y = -2; g.step(1); assert.equal(at(), 'merdiven', 'yapılmış adım da kısa bir süre görünür'); g.step(0.4); g.p.onStairs = false; assert.equal(at(), 'transfer'); assert.ok(!own('helmet')); assert.equal(g.mi.hud().x, 0); g.land(A, A2); g.step(1.3); assert.equal(at(), undefined); assert.ok(own('helmet'));
  g.step(7); assert.ok(g.mi.nextGoal && /^(Transfer|Yarış|Puan bölgesi): /.test(g.mi.hud().title), 'kalın satır gidilecek yeri söyler'); assert.match(g.mi.hud().sub, / için .*₺ kaldı$/);
});
test('öğretici: erken yapılan adımlar atlanır, ilgilenmeyen oyuncu beklemez, geçilebilir; hediyeler yine gelir', () => {
  const g = setup({ skip: false }); g.land(A, A2); g.p.speed = 4; g.step(50, 0.05); assert.equal(g.mi.tutorial.id, 'zipla'); g.step(430, 0.05); assert.equal(g.mi.tutorial, null, 'hiçbir adım kilitlemez');
  const h = setup({ skip: false }); h.mi.skipTutorial(); assert.equal(h.mi.tutorial, null); h.step(3); assert.equal(h.store.data.owned.filter(id => byId[id].price > 0).length, 2); assert.equal(h.store.data.stats.earned, 0);
});
test('merdivenin üstünden uçan da inmiş sayılır; başka yerden atlayan ve ışınlanan sayılmaz', () => {
  const g = setup({ skip: false }), n = () => g.store.data.stats.stairs || 0, fly = (from, to, o = {}) => { g.p.airborne = false; g.p.pos.y = from; g.step(0.1); g.p.airborne = true; for (let i = 1; i <= 6; i++) { g.p.pos.y = from + 0.3 - i * 0.05; g.p.overStairs = !!o.over && i > 2 && i < 5; g.step(0.05); } g.p.overStairs = false; g.p.airborne = false; g.p.pos.y = to; g.step(0.1); };
  fly(1.6, 0); assert.equal(n(), 0, 'duvardan atlamak merdiven değildir'); fly(1.6, 0, { over: true }); assert.ok(Math.abs(n() - 1.6) < 0.01, 'uçarak ' + n()); fly(0, 0.4, { over: true }); assert.ok(Math.abs(n() - 1.6) < 0.01, 'yukarı çıkmak inmek değildir'); g.tp(0, 60); g.p.pos.y = 0; g.step(0.1); assert.ok(Math.abs(n() - 1.6) < 0.01);
});
test('öğretici oyuncuyu aşağısında kaldığı yere geri çağırmaz: önündekini gösterir', () => {
  const at = (x, y, z) => ({ from: { x, y, z, yaw: 0, w: 3, d: 2 }, difficulty: 1 }), A = createAim({ transfers: [at(0, 6, 0), at(0, 0, 32), { ...at(0, 0, 8), after: true }], ground: flat() });
  assert.equal(A.at('transfer', { x: 0, y: 6, z: -8 }).z, 0); A.tick(3); assert.equal(A.at('transfer', { x: 0, y: 6, z: 14 }).z, 0, 'aynı kotta kaldıkça hedef değişmez'); A.tick(3); assert.equal(A.at('transfer', { x: 0, y: 0, z: 14 }).z, 32, 'aşağıdaysa öndeki; damdaki hiç seçilmez');
});
test('öğreticinin yeri oyuncuya göre seçilir; uzaktaysa oraya götüren düğme çıkar', () => {
  const at = (x, y, z, yaw = 0) => ({ from: { x, y, z, yaw, w: 3, d: 2 }, difficulty: 1 }), g = flat(), J = [at(0, 0, 0), at(60, 0, 0), at(20, 12, 0), { ...at(8, 0, 0), difficulty: 4 }], A = createAim({ transfers: J, ground: g });
  assert.equal(A.at('transfer', { x: 22, y: 0, z: 0 }).x, 0, 'tepedeki de zor olan da seçilmez'); A.tick(3); assert.equal(A.at('transfer', { x: 34, y: 0, z: 0 }).x, 0, 'az farkla yer değişmez'); A.tick(3); assert.equal(A.at('transfer', { x: 75, y: 0, z: 0 }).x, 60); const r = A.approach(); assert.deepEqual([r.x, r.z, r.yaw], [60, -16, 0]); assert.equal(createAim({ transfers: [], ground: g }).at('transfer', { x: 0, y: 0, z: 0 }), null);
  const m = setup({ skip: false }); m.store.data.done.tutorial = 4; m.step(5); assert.equal(m.mi.prompt(m.p), null); m.step(2); const q = m.mi.prompt(m.p); assert.equal(q.text, 'Beni oraya götür'); q.run(); assert.deepEqual([m.last('goto').x, m.last('goto').z], [0, 84]); m.tp(0, 84); assert.equal(m.mi.prompt(m.p), null, 'yanındayken gerek yok');
});
test('eski kayıt: öğreticisi bitmiş ya da kaskı olan oyuncu bozulmaz', () => {
  const st = mem({ 'junior-freeride': JSON.stringify({ v: 1, money: 4000, xp: 3000, owned: ['he_ff', 'gl_siyah'], loadout: { helmet: 'he_ff', gloves: 'gl_siyah' }, done: { tutorial: 9, dam: 2 }, best: { yaris: 13 } }) }), g = setup({ storage: st, skip: false });
  g.step(3); assert.equal(g.mi.tutorial, null); assert.equal(g.store.data.loadout.helmet, 'he_ff'); assert.equal(g.store.data.loadout.gloves, 'gl_siyah', 'hediye eldiven dolaba girer, takılı olanı değiştirmez'); assert.deepEqual(g.store.data.owned.filter(id => byId[id].price > 0), ['he_ff', 'gl_siyah', 'gl_kor'], 'daha iyi kaskı olana kask gelmez'); assert.equal(g.mi.list.find(i => i.id === 'yaris').medal, 2); assert.equal(g.mi.list.find(i => i.id === 'dam').count, 2);
});
test('kolay: bronz süresi uzar, puan hedefi düşer, altın değişmez; alınan madalya geri gitmez ve iki kez ödenmez', () => {
  const g = setup({ assist: 'kolay' }), it = g.mi.list.find(i => i.id === 'yaris'); assert.ok(it.src.times.bronze > 20 && it.src.times.gold === 10); assert.ok(g.mi.list.find(i => i.id === 'meydan').src.target.bronze < 1000); race(g, 3.5); assert.equal(g.last('mission').medal, 'bronze'); const pay = g.last('mission').reward;
  g.store.setting('assist', 'pro'); assert.equal(it.src.times.bronze, 20); assert.equal(it.medal, 1); race(g, 4.5); assert.equal(g.last('mission').medal, 'bronze'); assert.ok(g.last('mission').reward < pay * 0.5);
});
test('yardım düzeyi değişince eski dereceden görünen madalya ödenmiş sayılmaz', () => {
  const full = setup({ assist: 'kolay' }); race(full, 3.5); const pay = full.last('mission').reward, g = setup({ assist: 'pro' }), it = g.mi.list.find(i => i.id === 'yaris'); race(g, 3.5); assert.equal(g.last('mission').medal, null);
  g.store.setting('assist', 'kolay'); assert.equal(it.medal, 1); race(g, 3.6); assert.equal(g.last('mission').medal, 'bronze'); assert.ok(g.last('mission').reward > pay * 0.9, `${g.last('mission').reward} ${pay}`);
});
test('sürüş parası: gezmek kazandırır, yerinde dönmek kazandırmaz', () => {
  const g = setup(); g.p.speed = 6; g.step(0.1); const m0 = g.store.data.money; g.ride(300, 0, 6); const roam = g.store.data.money - m0; assert.ok(roam >= 60, String(roam)); g.tp(-300, 0); const m1 = g.store.data.money; for (let i = 0; i < 30; i++) { g.ride(-300, 4, 6); g.ride(-296, 0, 6); g.ride(-300, 0, 6); } assert.ok(g.store.data.money - m1 <= 60);
});
test('kendi pedallayan bisiklet: geri sayımda durur, müşterinin önünde yavaşlar, görevsizken serbest', () => {
  const g = setup(); g.step(0.1); assert.equal(g.mi.pace(g.p), 99); g.tp(100, -3); g.mi.start('yaris'); g.step(0.5); assert.equal(g.mi.pace(g.p), 0); g.step(3); assert.equal(g.mi.pace(g.p), 99); g.mi.abort();
  g.tp(0, -40); g.mi.start('teslimat'); g.step(0.1); const s = g.mi.active.run.plan.stops[0]; Object.assign(g.p.pos, { x: s.x - 3, z: s.z }); assert.ok(g.mi.pace(g.p) <= 4.6); assert.equal(g.mi.active, g.mi.active);
});
test('yarış yaya bitirilemez; binince kaldığı kapıdan sürer', () => {
  const g = setup(); g.tp(100, -3); g.mi.start('yaris'); g.step(3.2); assert.equal(g.mi.active.phase, 'run'); g.p.mode = 'walk'; g.ride(100, 90, 9); assert.equal(g.n('mission', e => e.state === 'win'), 0); assert.equal(g.mi.active.run.gate, 1); assert.match(g.mi.hud().sub, /Bisikletine bin/);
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
  g.mi.setShuttle({ id: 'zirve', name: 'Zirve' }); assert.equal(g.mi.prompt(g.p).text, 'Servise bin: Zirve'); g.mi.prompt(g.p).run(); assert.deepEqual(g.last('goto'), { stop: 'zirve' }); g.mi.setShuttle(null); assert.equal(g.mi.prompt(g.p).text, 'Servise bin'); g.p.speed = 12; assert.equal(g.mi.prompt(g.p).text, 'Servise bin', 'düğme parmak yetişsin diye bir an daha durur'); g.step(0.8); assert.equal(g.mi.prompt(g.p), null); g.p.speed = 0; g.mi.prompt(g.p); g.p.airborne = true; assert.equal(g.mi.prompt(g.p).text, 'Servise bin'); g.step(0.8); assert.equal(g.mi.prompt(g.p), null); g.p.airborne = false;
  g.tp(0, -40); assert.match(g.mi.prompt(g.p).text, /teslimat/); g.tp(100, -3); g.mi.prompt(g.p).run(); assert.equal(g.mi.active.id, 'yaris'); assert.equal(g.mi.prompt(g.p), null); g.step(3.2); assert.equal(g.mi.prompt(g.p), null); g.step(4); assert.equal(g.mi.prompt(g.p).text, 'Baştan başla'); g.mi.prompt(g.p).run(); g.step(0.1); assert.equal(g.mi.active.phase, 'count'); g.tp(20, 0); assert.equal(g.mi.prompt(g.p), null);
  g.mi.abort(); g.tp(300, -300); assert.equal(g.mi.prompt(g.p), null);
});
test('kombo: aynı köşede tekrar azalır, başka yerde tam öder; dev kombo kırılır', () => {
  const g = setup(); g.tp(300, 0); const pay = t => { const m = g.store.data.money; kombo(g, t); return g.store.data.money - m; }; const a = pay(700); assert.equal(a, 70); let b = a; for (let i = 0; i < 8; i++) b = pay(700); assert.equal(b, 21); g.tp(300, 100); assert.equal(pay(700), 70); g.tp(300, 200); assert.equal(pay(13000), 202); assert.equal(g.store.data.stats.combo, 13000);
});
test('blip ve hud sözleşmesi', () => { const g = setup(); g.step(0.1); const b = g.mi.blips(); for (const t of ['race', 'transfer', 'score', 'cafe', 'shop', 'garage', 'shuttle']) assert.ok(b.some(q => q.type === t && Number.isFinite(q.x) && q.label), t); assert.equal(g.mi.blips(), b); g.mi.start('yaris'); assert.equal(g.mi.blips().length, 0); const o = g.mi.hud(); for (const k of ['title', 'sub', 'time', 'progress', 'x', 'y', 'z']) assert.ok(k in o); });
test('sıfırlama her şeyi temizler', () => { const g = setup(); g.step(0.1); g.land(A, A2); g.mi.start('yaris'); g.store.reset(); assert.equal(g.mi.active, null); assert.equal(g.store.data.money, 1500); assert.equal(g.mi.tutorial.id, 'sur'); assert.equal(g.mi.list.find(i => i.id === 'dam').done, false); });
test('kaydet, yükle: ilerleme ve ilk ödül hakkı korunur', () => { const st = mem(), g = setup({ storage: st }); g.step(0.1); g.land(A, A2); race(g, 10); g.store.save(); const h = setup({ storage: st }); h.step(0.1); h.land(A, A2); assert.equal(h.last('transfer').first, false); assert.equal(h.mi.list.find(i => i.id === 'yaris').medal, 3); race(h, 10); assert.ok(h.last('mission').reward < 300); });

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
  const g = setup(), first = SHOPPING[0].id; assert.equal(byId[first].slot, 'bike'); assert.deepEqual([g.mi.nextBuy.id, g.mi.nextBuy.ok], [first, false]); g.step(0.1); assert.notEqual(g.mi.nextGoal.kind, 'shop'); assert.match(g.mi.hud().sub, /kaldı/);
  g.store.money(byId[first].price); g.store.xp(60000); g.step(6.2); g.step(0.1); assert.equal(g.mi.nextGoal.kind, 'shop'); g.bus.emit('ui-open', { screen: 'shop' }); g.step(12.2); assert.notEqual(g.mi.nextGoal.kind, 'shop'); g.store.buy(first); assert.equal(g.mi.nextBuy.id, SHOPPING[1].id);
});
