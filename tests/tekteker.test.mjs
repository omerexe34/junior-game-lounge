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
test('emek ister: normalde ve proda yalnız basılı tutan geriden iner, bisikleti elinde kalır', () => {
  for (const level of ['normal', 'pro']) { const q = go(level), T = []; q.drive(4, t => ({ manual: t < 2.2, pedal: true }), (t, p) => { T.push(p.mode); }); assert.equal(q.off, 1, level); assert.equal(q.ends()[0].how, 'off'); assert.ok(!q.has('crash'), 'kaza sahnesi yok'); assert.ok(T.every(m => m === 'ride'), 'bisiklet elinde kalır'); assert.ok(q.p.pitch < 0.03 && q.p.speed > 1.5, 'yeniden bindi'); }
});
test('bırakınca ön teker yarım saniyede ve yumuşak iner, yerde titremez', () => {
  for (const level of ['kolay', 'normal', 'pro']) for (const bike of ['marti', 'ida', 'cakal']) {
    const r = go(level, { bike }); r.drive(4, { manual: true }, () => r.W.e < -0.02); assert.ok(r.W.on); let t0 = 9, hard = 0; r.drive(1.2, { pedal: false }, (t, p) => { if (!r.W.on && t0 > 2) { t0 = t; hard = r.p.vel.y; } }); assert.ok(t0 < 0.64, `${level} ${bike}: ${t0.toFixed(2)} sn`); assert.ok(Math.abs(hard) < 1.5); assert.ok(Math.abs(r.p.pitch) < 0.03);
  }
});
/** Çubukla dengeleyen baş parmak: diske yalnız dokunur, sonra ileri iter ya da ortaya bırakır. */
const stick = (r, o) => { const T = thumb(r, o); return t => ({ manual: t < 0.12, pedal: T(t).manual }); };
test('diske dokunan çubukla sürer: ileri iten çocuk kolayda 15 metreyi geçer, dengeleyen usta 150 metreyi; ortaya bırakan yarım saniyede iner, geri çeken daha çabuk', () => {
  for (const bike of ['marti', 'ida', 'cakal']) {
    const r = go('kolay', { bike }); r.drive(20, t => ({ manual: t < 0.12, pedal: true })); assert.equal(r.off, 0); assert.ok(r.ends()[0].m > 25, bike); assert.ok(!r.W.on, 'tek dokunuş tek tekerdir');
    const down = inp => { const q = go('kolay', { bike }); q.drive(1.4, t => ({ manual: t < 0.12, pedal: true })); assert.ok(q.W.latch && q.W.zone > 0.5); let at = 9; q.drive(1.2, inp, t => { if (at > 2 && !q.W.on) at = t; }); return at; }, mid = down({ pedal: false }), back = down({ pedal: false, brake: 1 }); assert.ok(mid < 0.64 && back < mid, `${bike} ${mid.toFixed(2)} ${back.toFixed(2)}`);
  }
  for (const [level, react] of [['kolay', 0.3], ['normal', 0.25], ['pro', 0.2]]) for (const seed of [1, 2]) { const r = go(level), T = stick(r, { react, seed }); r.drive(30, T, () => r.W.m < 150 && !r.ends().length); assert.ok(r.W.m >= 150, `${level} ${seed}: ${r.W.m.toFixed(0)} m`); }
  const p = go('normal'); p.drive(3, t => ({ manual: t < 0.12, pedal: true })); assert.equal(p.off, 1, 'hep iten geriden iner');
});
test('diski ne kadar basılı tutarsa tutsun, çubuğu ileri iten bırakınca tekerin üstünde kalır; geriye kaçan önce dengeye iner', () => {
  for (const level of ['kolay', 'normal']) for (const sec of [0.1, 0.3, 0.4, 0.7, 1, 1.3]) { const r = go(level); r.drive(sec, { manual: true, pedal: true }); const e = r.W.e; r.drive(0.7, { pedal: true }); assert.ok(r.W.on && r.W.latch, `${level} ${sec} sn`); if (e > 0.1) assert.ok(r.W.e < e, `${level} ${sec}: ${e.toFixed(2)} -> ${r.W.e.toFixed(2)}`); const e1 = r.W.e; r.drive(0.95, { pedal: false }); assert.ok(!r.W.on, `${level} ${sec} çubuk ortada iner ${e1}`); }
  const q = go('kolay'); q.drive(12, { manual: true, pedal: false }); assert.equal(q.ends()[0]?.how, 'down', 'pedalsız tutulan düz yolda ağırlaşıp iner'); assert.equal(q.off, 0);
});
/** İnsan eli: gördüğü eski, kestirimi eksik, elinin ayarı her 0,4 saniyede başka şaşar. */
function human(r, react, seed, brake = 0) {
  const past = []; let hold = true, wait = 0, q = seed * 7919, err = 0, et = 0; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647;
  return t => { past.push([r.W.e, r.W.v]); const [e, v] = past[Math.max(0, past.length - 1 - Math.round(react * 60))]; if ((et -= 1 / 60) <= 0) { et = 0.4; err = (rnd() - 0.5) * 0.32; } if ((wait -= 1 / 60) <= 0) { const h = t < react + 0.3 || e + v * react * 0.7 + err < 0; if (h !== hold) { hold = h; wait = 0.12; } } return { manual: t < 0.12, pedal: hold, brake: hold ? 0 : brake }; };
}
test('insan eli: 0,4 saniyede tepki veren baş parmak çubukla kolayda ve normalde düzeltirken ön tekeri yere düşürmez; proda yol kısalır', () => {
  const mid = level => { const M = [1, 2, 3, 4, 5].map(seed => { const r = go(level); r.run(30, (t => { const T = human(r, 0.4, seed); return t => IN(T(t)); })(), () => !r.ends().length); return r.W.m; }).sort((a, b) => a - b); return M[2]; }, [a, b, c] = ['kolay', 'normal', 'pro'].map(mid);
  assert.ok(a > 120 && b > 80 && c > 40 && c < b, `${a.toFixed(0)} ${b.toFixed(0)} ${c.toFixed(0)}`);
});
test('insan eli çubuğu ileri iter, geri çeker: geri çekmek önce düzeltir, süren çekiş yere koyar', () => {
  const mid = (level, react, brake) => [1, 2, 3, 4, 5].map(seed => { const r = go(level); r.run(30, (t => { const T = human(r, react, seed, brake); return t => IN(T(t)); })(), () => !r.ends().length); return r.W.m; }).sort((a, b) => a - b)[2];
  for (const [level, react, brake, least] of [['kolay', 0.4, 0.45, 150], ['kolay', 0.4, 1, 100], ['kolay', 0.5, 1, 25], ['normal', 0.4, 0.45, 100], ['normal', 0.3, 1, 60], ['pro', 0.3, 0.45, 60]]) { const m = mid(level, react, brake); assert.ok(m > least, `${level} ${react} sn, fren ${brake}: ${m.toFixed(0)} m`); }
  for (const level of ['kolay', 'normal', 'pro']) { const r = go(level); r.drive(4, { manual: true }, () => r.W.e < -0.02); let at = 9; r.drive(1.2, { pedal: false, brake: 1 }, t => { if (at > 2 && !r.W.on) at = t; }); assert.ok(at < 0.68, `${level}: geri tutunca ${at.toFixed(2)} sn'de iner`); }
});
test('ileri tutup yalnız diske dokunan: normalde sarı yaydan taşınca dokunmak dengeye indirir, 60 metreyi geçer', () => {
  const r = go('normal'); let see = 0; r.run(30, t => { if (!see && t > 0.3 && r.W.e > 0.16) see = t + 0.3; const h = t < 0.12 || see && t >= see; if (h && t > see + 0.1) see = 0; return IN({ pedal: true, manual: !!h }); }, () => !r.ends().length); assert.ok(r.W.m > 60, r.W.m.toFixed(0));
});
test('zayıf telefon: saniyede 20 karede de aynı bisiklettir', () => {
  const at = hz => { const r = go('kolay'); for (let t = 0; t < 10; t += 1 / hz) r.ph.step(1 / hz, IN({ pedal: true, manual: t < 0.12 })); return r.ends()[0]?.m ?? 0; }, a = at(60), b = at(20); assert.ok(b > 25 && Math.abs(a - b) < a * 0.35, `${a.toFixed(0)} ${b.toFixed(0)}`);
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
  assert.deepEqual(r.log.filter(e => !['edge', 'mark'].includes(e.phase)).map(e => e.phase + (e.how || '') + (e.tail ? 1 : '')), ['start', 'endhop', 'start1']); assert.ok(top > 0.12, `boy ${top.toFixed(2)}`); assert.ok(r.W.on && r.W.m > 5); assert.ok(r.get('land').at(-1).quality !== 'sketchy');
  let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let k = 0; k < 3; k++) { const q = go(['kolay', 'normal', 'pro'][k], { build: STAIRS, y: 16, z: -30 }); for (let i = 0; i < 120; i++) { const inp = { steer: R() * 2 - 1, pitch: R() * 2 - 1, brake: R() > 0.8 ? 1 : 0, jump: R() > 0.8, manual: R() > 0.3 }; q.drive(0.3, inp); if (q.p.mode === 'crash') q.ph.respawn(); assert.ok(Number.isFinite(q.p.pitch + q.p.pos.y + q.W.a)); } }
});
test('zincir: hareket, arka tekere iniş, zıplama, hareket tek komboda kalır; metreler puan olur', () => {
  const r = go('kolay', { bike: 'taklaci' }); r.p.rules.pop = true; const tricks = createTricks({ bus: r.bus, player: r.p }), ev = []; r.bus.on('combo', e => ev.push({ state: e.state, n: e.items.length, total: e.total }));
  let t = 0; const step = (sec, inp) => { for (let e = t + sec; t < e; t += 1 / 60) { r.ph.step(1 / 60, IN({ pedal: r.p.speed < 7.4, ...inp })); tricks.update(1 / 60); } };
  step(0.5, {}); for (let i = 0; i < 3; i++) { step(0.05, { jump: true }); step(0.12, {}); step(0.3, { trick: ['barspin', 'tabletop', 'nofoot'][i] }); step(3.2, { manual: true }); assert.ok(r.W.on, `${i}. inişte tek teker yok`); }
  step(5, { pedal: false }); assert.equal(ev.filter(e => e.state === 'bank').length, 1, 'tek kombo'); assert.equal(ev.filter(e => e.state === 'lost').length, 0); const bank = ev.find(e => e.state === 'bank'); assert.ok(bank.n >= 6, `${bank.n} parça`); assert.ok(bank.total > 1500, String(bank.total));
});
test('düzeyler sıralıdır', () => { const { kolay: a, normal: b, pro: c } = LEVELS; assert.ok(a.zone > b.zone && b.zone > c.zone && a.fall < b.fall && b.fall < c.fall && a.wob < b.wob && b.wob < c.wob); assert.ok(BALANCE > 0.75 && BALANCE < 0.88); });
test('bağ: merdiveni arka tekerde inmek, büyük düşüşe arka tekerden kalkmak ve arka tekere inmek kendi puanını verir; iki tekerle inen almaz', () => {
  const play = (build, y, z, inp, sec, out = 7) => { const r = go('kolay', { build, y, z, v: 6.5 }), C = createTricks({ bus: r.bus, player: r.p }), got = []; r.p.rules.pop = true; r.bus.on('combo', e => { if (e.state === 'bank') got.push(...e.items.map(i => i.id)); });
    for (let t = 0; t < sec + out; t += 1 / 60) { r.ph.step(1 / 60, IN(t < sec ? { pedal: r.p.speed < 7.4, ...inp(t, r.p) } : { brake: 1 })); C.update(1 / 60); } assert.ok(!r.has('crash')); return got; }, hold = () => ({ manual: true });
  assert.ok(play(STAIRS, 16, -9, hold, 5).includes('tekbasamak')); assert.ok(!play(STAIRS, 16, -9, () => ({}), 5).includes('tekbasamak'));
  const ledge = g => g.addBox({ x: 0, z: -20, w: 8, d: 40, y0: 9, y1: 11.7 }), a = play(ledge, 11.7, -14, hold, 5), b = play(ledge, 11.7, -14, () => ({}), 5); assert.ok(a.includes('tekucus') && a.includes('tailbig'), a.join()); assert.ok(!b.some(k => k === 'tekucus' || k.startsWith('tail')), b.join());
  const c = play(ledge, 11.7, -14, (t, p) => ({ manual: p.pos.z < -2 }), 5); assert.ok(!c.includes('tailbig'), 'iki tekere inen');
});
