import test from 'node:test'; import assert from 'node:assert/strict';
import { IN, rig } from './physics.test.mjs'; import { RULES } from '../src/game/physics.js'; import { BALANCE, LEVELS } from '../src/game/wheelie.js'; import { createTricks } from '../src/game/tricks.js'; import { DEFAULT_LOADOUT, ITEMS } from '../src/data/catalog.js';
/** Tek teker sınavı: düz asfaltta 7 m/s ile giden bisiklet. log: 'wheelie' olayları. */
function go(level, { bike = 'marti', build, y = 10, z = -100, v = 7 } = {}) {
  const r = rig(build, { ...DEFAULT_LOADOUT, bike }); Object.assign(r.p.rules, RULES[level]); r.log = []; r.off = 0; r.bus.on('wheelie', e => r.log.push({ ...e })); r.bus.on('stepoff', () => r.off++); r.bus.on('crash', e => r.log.push({ phase: 'crash', reason: e.reason }));
  r.ph.place(0, y, z, 0, v); r.W = r.p.wheelie; r.drive = (sec, inp, each) => r.run(sec, (t, p) => IN({ pedal: p.speed < 7.4, ...(typeof inp === 'function' ? inp(t, p) : inp) }), each); r.ends = () => r.log.filter(e => e.phase === 'end'); return r;
}
/** Robot baş parmak: gördüğü react sn eskidir, bisikletin gideceği yeri look sn ileriden kestirir, elinin ayarı bir parça şaşar. */
function thumb(r, { react = 0.3, look = react + 0.1, seed = 1, sloppy = 0.06 } = {}) {
  const past = []; let hold = true, wait = 0, q = seed * 7919; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647;
  return t => { past.push([r.W.e, r.W.v]); const [e, v] = past[Math.max(0, past.length - 1 - Math.round(react * 60))]; if ((wait -= 1 / 60) <= 0) { const h = t < react + 0.3 || e + v * look + (rnd() - 0.5) * sloppy < 0; if (h !== hold) { hold = h; wait = 0.08; } } return { manual: hold }; };
}
const STAIRS = g => { g.addBox({ x: 0, z: -20, w: 8, d: 40, y0: 9, y1: 16 }); g.addStairs({ x: 0, z: 5.5, w: 8, d: 11, yLow: 10, yHigh: 16, steps: 36, yaw: Math.PI }); };

test('kolay: basılı tutan çocuk ilk denemede 15 metreyi geçer, hiçbir bisiklette düşmez, geriden inmez', () => {
  for (const b of ITEMS.filter(i => i.slot === 'bike')) { const r = go('kolay', { bike: b.id }); r.drive(12, { manual: true }); const [e] = r.ends(); assert.ok(e && e.m > 25, `${b.id}: ${e?.m.toFixed(1)} m`); assert.equal(e.how, 'down'); assert.equal(r.off, 0); assert.ok(!r.has('crash')); }
});
test('kolay: basıp bırakan, sıkılan, rastgele dokunan çocuk da düşmez', () => {
  for (let k = 1; k < 9; k++) { const r = go('kolay'); let s = k * 101, on = true, t1 = 0; r.drive(20, t => { if (t > t1) { s = s * 16807 % 2147483647; on = !on; t1 = t + 0.1 + (s % 1000) / 700; } return { manual: on, steer: Math.sin(t * k) * 0.3 }; }); assert.equal(r.off, 0); assert.ok(!r.has('crash')); }
});
test('usta 150 metreyi geçer: kolayda yavaş, normalde alışık, yardımsızda çabuk parmakla', () => {
  for (const [level, react] of [['kolay', 0.3], ['normal', 0.25], ['pro', 0.2]]) for (const bike of ['marti', 'ida', 'keci']) for (const seed of [1, 2]) { const r = go(level, { bike }), T = thumb(r, { react, seed }); r.drive(30, T, () => r.W.m < 150 && !r.ends().length); assert.ok(r.W.m >= 150, `${level} ${bike}: ${r.W.m.toFixed(0)} m`); }
});
test('emek ister: 0,45 saniyede tepki veren parmak yardımsızda 40 metreye varamaz, yalnız basılı tutan geriden iner', () => {
  const r = go('pro'); r.drive(30, thumb(r, { react: 0.45 })); assert.ok(r.ends()[0].m < 40);
  for (const level of ['normal', 'pro']) { const q = go(level), T = []; q.drive(4, t => ({ manual: t < 1.8, pedal: true }), (t, p) => { T.push(p.mode); }); assert.equal(q.off, 1, level); assert.equal(q.ends()[0].how, 'off'); assert.ok(!q.has('crash'), 'kaza sahnesi yok'); assert.ok(T.every(m => m === 'ride'), 'bisiklet elinde kalır'); assert.ok(q.p.pitch < 0.03 && q.p.speed > 1.5, 'yeniden bindi'); }
});
test('bırakınca ön teker yarım saniyede ve yumuşak iner, yerde titremez', () => {
  for (const level of ['kolay', 'normal', 'pro']) for (const bike of ['marti', 'ida', 'cakal']) {
    const r = go(level, { bike }); r.drive(4, { manual: true }, () => r.W.e < -0.02); assert.ok(r.W.on); let t0 = 9, hard = 0; r.drive(1.2, {}, (t, p) => { if (!r.W.on && t0 > 2) { t0 = t; hard = r.p.vel.y; } }); assert.ok(t0 < 0.56, `${level} ${bike}: ${t0.toFixed(2)} sn`); assert.ok(Math.abs(hard) < 1.5); assert.ok(Math.abs(r.p.pitch) < 0.03);
  }
});
/** Çubukla dengeleyen baş parmak: diske yalnız dokunur, sonra ileri iter ya da ortaya bırakır. */
const stick = (r, o) => { const T = thumb(r, o); return t => ({ manual: t < 0.12, pedal: T(t).manual }); };
test('diske dokunan çubukla sürer: ileri iten çocuk kolayda 15 metreyi geçer, dengeleyen usta 150 metreyi; ortaya bırakan yarım saniyede iner, geri çeken daha çabuk', () => {
  for (const bike of ['marti', 'ida', 'cakal']) {
    const r = go('kolay', { bike }); r.drive(20, t => ({ manual: t < 0.12, pedal: true })); assert.equal(r.off, 0); assert.ok(r.ends()[0].m > 25, bike); assert.ok(!r.W.on, 'tek dokunuş tek tekerdir');
    const down = inp => { const q = go('kolay', { bike }); q.drive(1.4, t => ({ manual: t < 0.12, pedal: true })); assert.ok(q.W.latch && q.W.zone > 0.5); let at = 9; q.drive(1.2, inp, t => { if (at > 2 && !q.W.on) at = t; }); return at; }, mid = down({ pedal: false }), back = down({ pedal: false, brake: 1 }); assert.ok(mid < 0.56 && back < mid, `${bike} ${mid.toFixed(2)} ${back.toFixed(2)}`);
  }
  for (const [level, react] of [['kolay', 0.3], ['normal', 0.25], ['pro', 0.2]]) for (const seed of [1, 2]) { const r = go(level), T = stick(r, { react, seed }); r.drive(30, T, () => r.W.m < 150 && !r.ends().length); assert.ok(r.W.m >= 150, `${level} ${seed}: ${r.W.m.toFixed(0)} m`); }
  const p = go('normal'); p.drive(3, t => ({ manual: t < 0.12, pedal: true })); assert.equal(p.off, 1, 'hep iten geriden iner');
});
test('diski basılı tutan bırakınca pedal basılı olsa da iner; pedalsız tutulan düz yolda ağırlaşıp iner', () => {
  const r = go('kolay'); r.drive(1.4, { manual: true, pedal: true }); assert.ok(r.W.on && !r.W.latch); r.drive(0.6, { pedal: true }); assert.ok(!r.W.on);
  const q = go('kolay'); q.drive(12, { manual: true, pedal: false }); assert.equal(q.ends()[0]?.how, 'down'); assert.equal(q.off, 0);
});
test('kısa bisiklet çabuk kalkar, uzun olan ağır; hepsinin arka tekeri yerde kalır, açı sıçramaz', () => {
  const up = bike => { const r = go('normal', { bike }); let t1 = 0, was = 0, jump = 0, gap = 0; r.drive(1.2, { manual: true }, (t, p) => { if (!t1 && r.W.zone > 0.5) t1 = t; jump = Math.max(jump, Math.abs(p.pitch - was)); was = p.pitch; gap = Math.max(gap, Math.abs(p.compR - 0.28)); return !t1; }); assert.ok(jump < 0.07, `${bike} bir karede ${jump.toFixed(3)} rad`); assert.ok(!r.has('takeoff')); return t1; };
  const a = up('cakal'), b = up('ida'); assert.ok(a < 0.45 && b < 0.8 && b > a * 1.3, `${a.toFixed(2)} ${b.toFixed(2)}`);
});
test('fren burnu indirir ve hızı tutar; dönüş geniş ama vardır', () => {
  const r = go('normal'); r.drive(3, { manual: true }, () => r.W.e < 0.1); const v = r.p.speed; r.drive(0.9, { brake: 0.8, pedal: false }); assert.ok(!r.W.on && r.p.speed < v - 1.5);
  const s = go('kolay'); s.drive(1, { manual: true }); const y0 = s.p.yaw; s.drive(1, { manual: true, steer: 1 }); const w = s.p.yaw - y0; assert.ok(w > 0.4 && w < 1.3, `saniyede ${w.toFixed(2)} rad`); assert.ok(s.W.on);
});
test('merdivenden arka tekerin üstünde inilir: havalanmaz, burun birden düşmez, dipte de sürer', () => {
  for (const [level, bike] of [['kolay', 'marti'], ['kolay', 'firtina'], ['normal', 'sahin']]) {
    const r = go(level, { build: STAIRS, y: 16, z: -9, v: 6.5, bike }), T = level === 'kolay' ? () => ({ manual: true }) : thumb(r, { react: 0.2 }); let jump = 0, was = 0, low = 9, at = 0; r.drive(5, T, (t, p) => { jump = Math.max(jump, t > 0.1 ? Math.abs(p.pitch - was) : 0); was = p.pitch; if (p.onStairs) low = Math.min(low, r.W.a); at = p.pos.z; return at < 14; });
    assert.ok(r.p.pos.z > 13.9 && !r.has('crash'), `${level} ${bike} z ${r.p.pos.z.toFixed(1)}`); assert.equal(r.ends().length, 0, JSON.stringify(r.ends())); assert.ok(jump < 0.09, `${level} ${bike}: bir karede ${jump.toFixed(3)} rad`); assert.ok(low > 0.3);
  }
});
test('kaldırımdan ve alçak setten inen tek teker sürer', () => {
  for (const h of [0.14, 0.3]) { const r = go('kolay', { build: g => g.addBox({ x: 0, z: -20, w: 8, d: 40, y0: 9, y1: 10 + h }), y: 10 + h, z: -9 }); r.drive(2.6, { manual: true }); assert.equal(r.ends().length, 0, `${h} m: ${JSON.stringify(r.ends())}`); assert.ok(r.W.on && r.p.pos.z > 6); }
});
test('zıplayıp çıkar, havada disk basılıyken arka tekerin üstüne iner ve sürer; duvara çarpmaz, NaN üretmez', () => {
  const r = go('kolay'); r.p.rules.pop = true; r.drive(1.5, { manual: true }); let top = 0; r.drive(2.4, t => ({ jump: t < 0.05, manual: t > 0.3 }), (t, p) => { top = Math.max(top, p.pos.y - 10); });
  assert.deepEqual(r.log.filter(e => !['edge', 'mark'].includes(e.phase)).map(e => e.phase + (e.how || '') + (e.tail ? 1 : '')), ['start', 'endhop', 'start1']); assert.ok(top > 0.6); assert.ok(r.W.on && r.W.m > 5); assert.ok(r.get('land').at(-1).quality !== 'sketchy');
  let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let k = 0; k < 3; k++) { const q = go(['kolay', 'normal', 'pro'][k], { build: STAIRS, y: 16, z: -30 }); for (let i = 0; i < 120; i++) { const inp = { steer: R() * 2 - 1, pitch: R() * 2 - 1, brake: R() > 0.8 ? 1 : 0, jump: R() > 0.8, manual: R() > 0.3 }; q.drive(0.3, inp); if (q.p.mode === 'crash') q.ph.respawn(); assert.ok(Number.isFinite(q.p.pitch + q.p.pos.y + q.W.a)); } }
});
test('zincir: hareket, arka tekere iniş, zıplama, hareket tek komboda kalır; metreler puan olur', () => {
  const r = go('kolay', { bike: 'taklaci' }); r.p.rules.pop = true; const tricks = createTricks({ bus: r.bus, player: r.p }), ev = []; r.bus.on('combo', e => ev.push({ state: e.state, n: e.items.length, total: e.total }));
  let t = 0; const step = (sec, inp) => { for (let e = t + sec; t < e; t += 1 / 60) { r.ph.step(1 / 60, IN({ pedal: r.p.speed < 7.4, ...inp })); tricks.update(1 / 60); } };
  step(0.5, {}); for (let i = 0; i < 3; i++) { step(0.05, { jump: true }); step(0.12, {}); step(0.3, { trick: ['barspin', 'tabletop', 'nofoot'][i] }); step(3.2, { manual: true }); assert.ok(r.W.on, `${i}. inişte tek teker yok`); }
  step(4, {}); assert.equal(ev.filter(e => e.state === 'bank').length, 1, 'tek kombo'); assert.equal(ev.filter(e => e.state === 'lost').length, 0); const bank = ev.find(e => e.state === 'bank'); assert.ok(bank.n >= 6, `${bank.n} parça`); assert.ok(bank.total > 1500, String(bank.total));
});
test('düzeyler sıralıdır', () => { const { kolay: a, normal: b, pro: c } = LEVELS; assert.ok(a.zone > b.zone && b.zone > c.zone && a.fall < b.fall && b.fall < c.fall && a.wob < b.wob && b.wob < c.wob); assert.ok(BALANCE > 0.75 && BALANCE < 0.88); });
