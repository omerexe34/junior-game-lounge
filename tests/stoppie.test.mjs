import test from 'node:test'; import assert from 'node:assert/strict';
import { IN, rig } from './physics.test.mjs'; import { RULES } from '../src/game/physics.js'; import { BALANCE } from '../src/game/stoppie.js'; import { createDouble } from '../src/core/double.js'; import { createTricks } from '../src/game/tricks.js'; import { createFingers } from '../src/ui/fingers.js'; import { padLayout } from '../src/ui/padlayout.js'; import { poseOf, blankPose } from '../src/net/pose.js'; import { DEFAULT_LOADOUT, ITEMS } from '../src/data/catalog.js';
/** Ön tekerin üstünde gitme sınavı: düz asfaltta v ile süzülen bisiklet. log: 'stoppie' olayları. */
function go(level, { bike = 'marti', build, y = 10, z = -100, v = 7 } = {}) {
  const r = rig(build, { ...DEFAULT_LOADOUT, bike }); Object.assign(r.p.rules, RULES[level]); r.log = []; r.bus.on('stoppie', e => r.log.push({ ...e })); r.bus.on('crash', e => r.log.push({ phase: 'crash', reason: e.reason })); r.ph.place(0, y, z, 0, v); r.W = r.p.stoppie; r.run(0.25, {});
  r.drive = (sec, inp, each) => r.run(sec, (t, p) => IN(typeof inp === 'function' ? inp(t, p) : inp), each); r.ends = () => r.log.filter(e => e.phase === 'end'); return r;
}
const LEVEL = ['kolay', 'normal', 'pro'], MID = 0.62, rnd = s => () => (s = s * 16807 % 2147483647) / 2147483647, soft = q => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * q * (10 - 15 * q + 6 * q * q));
/** Gerçek parmak: uç noktalar [sn, px aşağı] arasında yumuşak gider, titrer; dokunmatik katmandan geçip fiziğe varır. */
function thumb(P, { level = 'kolay', v = 7, sec = 2, seed = 5, tremor = 1 } = {}) {
  const T = {}, F = createFingers({ T }), L = padLayout({ w: 844, h: 390, controls: 'basit' }), D = createDouble(), r = go(level, { v }), R = rnd(seed), y = t => { for (let i = 1; i < P.length; i++) if (t < P[i][0]) { const [a, m] = P[i - 1], [b, n] = P[i]; return m + (n - m) * soft((t - a) / (b - a)); } return P.at(-1)[1]; }; let first = null, brake = null, top = 0; F.layout(L, 'basit', false); F.down(1, L.stick.x, L.stick.y, 0);
  for (let t = 0; t < sec; t += 1 / 60) { F.move(1, L.stick.x + (R() - 0.5) * 2 * tremor, L.stick.y + y(t) + (R() - 0.5) * 2 * tremor); F.tick(t * 1000, 1 / 60); if (T.pedal) D.clear(); const held = D.step(1 / 60, T.back || 0, !r.p.airborne); if (T.brake && brake === null) brake = t; r.run(1 / 60 - 1e-6, IN({ pedal: T.pedal, brake: T.brake ? T.squeeze || 1 : 0, nose: held ? Math.max(0.001, T.back) : 0 })); if (r.W.on && first === null) first = t; top = Math.max(top, r.W.a); }
  return { r, first, brake, top, live: r.log.length > 0 };
}
/** İki çekiş: amp px, bir hareketin süresi st, bekleyiş dw (sn), ortaya dönerken kalan pay left. */
const pulls = (amp, st, dw, left, from, R) => { const j = () => 0.85 + R() * 0.3, a = amp * j(), P = [[0, 0], [0.25, from], [0.4, from]]; let t = 0.4; for (const y of [a, left * a, amp * j()]) { P.push([t += st * j(), y], [t += dw * j(), y]); } P.push([9, P.at(-1)[1]]); return { P, end: t }; };

test('yavaş, olağan ve aceleci baş parmak iki kez çekip tutunca arka kalkar; ilk çekiş fren olarak hiç beklemez', () => {
  for (const [name, amp, st, dw, left] of [['yavaş', 42, 0.19, 0.05, 0], ['olağan', 45, 0.13, 0.03, 0.1], ['aceleci', 34, 0.08, 0.02, 0.35]]) for (const from of [-16, 0]) {
    let ok = 0, late = 0; for (let s = 1; s <= 20; s++) { const { P, end } = pulls(amp, st, dw, left, from, rnd(s * 977)), q = thumb(P, { seed: s * 31 }); if (q.live) { ok++; late = Math.max(late, q.first - end); } if (from) assert.ok(q.brake < 0.4 + st * 1.15 + 0.02, `${name}: fren ${q.brake?.toFixed(2)}`); } assert.ok(ok >= 18, `${name} ${from}: ${ok}/20`); assert.ok(late < 0.15, `${name}: ${late.toFixed(2)} sn gecikme`);
  }
});
test('tek çekiş, panik freni ve pompalanan fren arkayı kaldırmaz', () => {
  for (let s = 1; s <= 30; s++) { const R = rnd(s * 577), a = 30 + R() * 45, P = [[0, 0], [0.25, -16], [0.5, -16], [0.55 + R() * 0.15, a]]; for (let i = 0, t = 0.8; i < 5; i++) P.push([t += 0.15 + R() * 0.2, a * (0.75 + R() * 0.4)]); const q = thumb(P, { seed: s * 7, tremor: 2.5 }); assert.equal(q.first, null, 'panik ' + s); }
  for (const hz of [1.2, 2, 2.5, 3, 4]) for (let s = 1; s <= 12; s++) {
    const R = rnd(s * 577), T = 1 / hz, a = 30 + R() * 30, back = R() * 0.4, P = [[0, 0], [0.25, -16], [0.45, -16]]; let t = 0.45; for (let i = 0; i < 5; i++) { const on = T * (0.4 + R() * 0.22), st = Math.min(0.12, T * 0.22); for (const [d, y] of [[st, a], [on - st, a], [st, a * back], [T - on - st, a * back]]) P.push([t += Math.max(0.01, d), y]); }
    const q = thumb(P, { seed: s * 7, sec: t + 0.4 }); assert.ok(!q.live && q.top < 0.24, `${hz} Hz ${s}: arka ${q.top.toFixed(2)} rad`); // en çok hafifler, hiç başlamamış sayılır
  }
});
test('çifte çekiş: araya uzun fren, uzun ara ya da ileri itiş girerse sayılmaz; havada başlamaz ama sürer', () => {
  const run = (S, fresh = true, D = null) => { let on = false; if (!D) (D = createDouble()).step(1, 0); for (const [sec, x] of S) for (let i = 0; i < Math.round(sec * 60); i++) on = D.step(1 / 60, x, fresh); return on; }, two = [[0.12, 1], [0.12, 0], [0.4, 1]];
  assert.ok(run(two)); assert.ok(!run([[2, 1]])); assert.ok(!run([[0.5, 1], [0.12, 0], [0.4, 1]]), 'uzun ilk çekiş frendir'); assert.ok(!run([[0.12, 1], [0.5, 0], [0.4, 1]]), 'uzun ara'); assert.ok(!run([[0.12, 1], [0.12, 0], [0.05, 1]]), 'henüz tutulmadı'); assert.ok(!run([[0.12, 1], [0.12, 0], [0.12, 1], [0.12, 0], [0.12, 1], [0.12, 0], [0.5, 1]]), 'pompa'); assert.ok(!run(two, false), 'havada');
  const D = createDouble(); assert.ok(run(two, true, D)); D.step(0.2, 1); D.step(0.2, 1); assert.ok(run([[0.2, 0]], false, D), 'kısa bırakış sürer'); assert.ok(!run([[0.5, 0]], true, D)); const E = createDouble(); run(two, true, E); E.clear(); assert.ok(!E.held && !run([[0.3, 1]], true, E));
});
test('her bisiklet, her düzey: orta çekiş dengede tutar, 5 ile 15 metre arası yuvarlanır ve kendi biter', () => {
  for (const b of ITEMS.filter(i => i.slot === 'bike')) for (const level of LEVEL) { const r = go(level, { bike: b.id, v: 7.4 }); let low = 9; r.drive(8, { nose: MID }, (t, p) => { low = Math.min(low, p.pos.y - 10); return !r.ends().length; }); const [e] = r.ends(); assert.ok(e && e.how === 'down' && e.m > 5 && e.m < 15 && e.good > e.m * 0.6, `${b.id} ${level}: ${e?.how} ${e?.m.toFixed(1)} m`); assert.ok(!r.has('crash')); assert.ok(low > -0.12, `yere gömülmez ${low.toFixed(2)}`); assert.ok(Math.abs(r.p.pitch) < 0.03 && Math.abs(r.p.speed) < 0.6); }
});
test('kolay gidonun üstünden uçmaz, normal önce uyarır sonra arkayı kendisi indirir, pro uçar', () => {
  const k = go('kolay'); let top = 0; k.drive(8, { nose: 1 }, () => { top = Math.max(top, k.W.a); }); assert.ok(top < BALANCE + 0.2 && !k.has('crash')); assert.ok(!k.log.some(e => e.phase === 'edge'));
  const n = go('normal'); n.drive(4, { nose: 1 }); assert.ok(n.log.some(e => e.phase === 'edge') && !n.has('crash')); assert.equal(n.ends().length, 1, 'tutulan çubuk yeniden kaldırmaz');
  const p = go('pro'); p.drive(3, { nose: 1 }, () => !p.has('crash')); assert.equal(p.log.at(-1).phase, 'crash'); assert.equal(p.log.at(-1).reason, 'Over the bars');
});
test('derinlik yüksekliği söyler: ortaya yaklaşınca iner, bırakınca yumuşak konar, ileri itince hemen iner ve pedala geçilir', () => {
  for (const level of LEVEL) {
    const r = go(level, { v: 8 }); r.drive(1.1, { nose: MID }); const hi = r.W.a; assert.ok(hi > 0.6, level); r.drive(0.4, { nose: 0.2 }); const lo = r.W.a; assert.ok(lo < hi - 0.2 && lo > 0.2, `${hi.toFixed(2)} -> ${lo.toFixed(2)}`); r.drive(0.4, { nose: MID }); assert.ok(r.W.a > lo + 0.1);
    const time = inp => { const q = go(level, { v: 8 }); q.drive(1.1, { nose: MID }); let at = 9, vy = 0; q.drive(1.5, inp, t => { if (q.W.on) vy = q.W.v; else if (at > 2) at = t; }); return { at, q }; }, free = time({}), fwd = time({ pedal: true, nose: 0 }); assert.ok(free.at > 0.3 && free.at < 0.85, `bırakınca ${free.at.toFixed(2)}`); assert.ok(fwd.at < 0.26, `ileri ${fwd.at.toFixed(2)}`); assert.ok(fwd.q.p.speed > 4 && fwd.q.p.pedaling, 'sürüş sürer');
  }
});
test('yavaşken, merdivende, dik inişte ve tek tekerde başlamaz; önü kenarsa hemen iner', () => {
  const none = (r, inp = { nose: MID }) => { let on = false; r.drive(1, inp, () => { on ||= r.W.on; }); return !on; }; assert.ok(none(go('kolay', { v: 2.6 }))); const w = go('kolay'); w.drive(1, { manual: true, pedal: true }); assert.ok(w.p.wheelie.on); assert.ok(none(w, { manual: true, pedal: true, nose: MID }));
  const st = g => { g.addBox({ x: 0, z: -20, w: 8, d: 40, y0: 9, y1: 16 }); g.addStairs({ x: 0, z: 5.5, w: 8, d: 11, yLow: 10, yHigh: 16, steps: 36, yaw: Math.PI }); }; const s = go('kolay', { build: st, y: 16, z: -4, v: 7 }); s.drive(2, {}, (t, p) => !(p.onStairs && p.stair.k > 0.6)); assert.ok(s.p.onStairs && none(s));
  const e = go('kolay', { build: st, y: 16, z: -9, v: 8 }); let on = false, bad = false; e.drive(3, { nose: MID }, (t, p) => { on ||= e.W.on; bad ||= p.onStairs && e.W.on && e.W.a > 0.3; }); assert.ok(on && !bad && !e.has('crash'), 'kenara burnu dik girmez');
});
test('yana itilen çubuk arkayı savurur: hızlıyken biraz, durmaya yakınken yarım tur; sonra ters yöne sürülür', () => {
  for (const level of LEVEL) for (const side of [1, -1]) {
    const f = go(level, { v: 9 }); f.drive(0.75, { nose: MID, steer: side }); assert.ok(f.W.turn * side > 0.2 && Math.abs(f.W.turn) < 1.2, `hızlı ${f.W.turn.toFixed(2)}`); assert.ok(Math.abs(Math.atan2(f.p.vel.x, f.p.vel.z)) < 0.35, 'yol düz kalır');
    const r = go(level, { v: 5 }), at = r.p.pos.clone(); r.drive(4, { nose: MID, steer: side }, () => !r.ends().length); const [e] = r.ends(); assert.ok(e.turn > 170, `${level} ${e.turn}`); assert.ok(e.t < 2.4); r.drive(2, { pedal: true }); assert.ok(r.p.speed > 2.5 && r.p.vel.z < -2, 'geri döner'); assert.ok(!r.has('crash')); assert.ok(Math.abs(r.p.pos.x - at.x) < 2.5);
  }
});
test('dönüş ön tekerin değdiği yerin çevresindedir: o nokta yoldan çıkmaz', () => {
  const r = go('normal', { v: 5 }), hb = 0.6; let far = 0; r.drive(3, { nose: MID, steer: 1 }, (t, p) => { if (!r.W.on) return false; const g = r.ph.player, c = Math.cos(g.pitch), h = (globalThis.WB ||= 1.2) / 2, x = p.pos.x + Math.sin(p.yaw) * c * hb; far = Math.max(far, Math.abs(x)); }); assert.ok(far < 1.2, far.toFixed(2));
});
test('çıkışları: zıplamak bitirir ve çubuk hâlâ gerideyse ön tekerin üstüne inilir; puan kombo içinde birikir', () => {
  const r = go('normal', { v: 9 }), C = createTricks({ bus: r.bus, player: r.p }), got = []; r.p.rules.pop = true; r.bus.on('trick', e => got.push(e.id)); const step = (sec, inp) => r.run(sec, () => IN(inp), () => { r.p.landInfo && r.ev.push(1); });
  const ride = (sec, inp, stop) => { for (let t = 0; t < sec; t += 1 / 60) { r.ph.step(1 / 60, IN(inp)); C.update(1 / 60); if (stop?.()) break; } }; ride(0.9, { nose: MID }); assert.ok(r.W.live); ride(0.05, { nose: MID, jump: true }); assert.equal(r.ends()[0].how, 'hop'); ride(2, { nose: MID }, () => r.W.on); assert.ok(r.W.on && r.W.land, 'ön tekerin üstüne indi'); assert.ok(!r.has('crash')); ride(5, { nose: MID }, () => r.ends().length > 1); assert.equal(r.ends()[1].how, 'down'); assert.ok(got.filter(i => i.startsWith('stoppie')).length === 2 && C.combo.active, got.join()); void step;
});
test('duvara dayanan, suya bakan, bırakılan: hiçbiri bisikleti boşlukta bırakmaz; öbür telefona görünen açısı gider', () => {
  const r = go('kolay', { v: 9, build: g => g.addBox({ x: 0, z: -90, w: 20, d: 1, y0: 9, y1: 14 }) }); r.drive(4, { nose: MID, steer: 0.4 }); assert.ok(Number.isFinite(r.p.pos.x) && r.p.pos.z < -90, `z ${r.p.pos.z}`); assert.ok(!r.W.on, `a ${r.W.a}`);
  const q = go('kolay'); q.drive(1, { nose: MID }); const o = poseOf(q.p, blankPose()); assert.ok(o.pitch < -0.5 && !o.air && o.manual < 0.02); q.ph.crash('x', 5); assert.ok(!q.W.on && q.W.k === 0); q.ph.place(0, 10, 0, 0, 5); assert.ok(!q.W.on);
});
test('çifte çekiş yokken fizik bir bit değişmez', () => {
  const run = extra => { const r = go('normal'); r.run(6, t => IN({ pedal: t < 2 || t > 4, brake: t > 2.4 && t < 3 ? 1 : 0, steer: Math.sin(t * 2) * 0.6, jump: t > 4.5 && t < 4.7, manual: t > 1 && t < 2, ...extra })); return [r.p.pos.x, r.p.pos.y, r.p.pos.z, r.p.pitch, r.p.yaw, r.p.speed]; }; assert.deepEqual(run({}), run({ nose: 0 }));
});
