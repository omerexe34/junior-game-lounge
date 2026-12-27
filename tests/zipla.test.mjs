import test from 'node:test'; import assert from 'node:assert/strict'; import { Scene, Vector3 } from 'three';
import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { createPhysics, RULES } from '../src/game/physics.js'; import { createAvatar } from '../src/game/avatar.js';
import { deriveStats, DEFAULT_LOADOUT, PRO_LOADOUT, byId } from '../src/data/catalog.js'; import { makeWorld } from './feel-world.mjs'; import { createGame, DT } from './feel-bots.mjs'; import { linesOf } from '../src/game/assist-lines.js';
// Zıplayışın oranı, hareketlerin küçük uçuştaki hâli, çöküş, düşüş ve kalkış: oyuncunun gözünün gördüğü şeyler gerçek fizik ve gerçek bedenle ölçülür
const IN = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false }, R1 = 1 / 120;
const flat = (h = () => 10, step = 2) => { const g = new Ground(), n = Math.round(400 / step) + 1, d = new Float32Array(n * n); for (let j = 0; j < n; j++) d.fill(h(-200 + j * step), j * n, j * n + n); g.setHeightmap({ x0: -200, z0: -200, cell: step, nx: n, nz: n, data: d }, () => 'asphalt'); return g; };
function make(ground, { bike = 'marti', level = 'kolay', skill = {}, body = false } = {}) {
  const lo = { ...(bike === 'marti' ? DEFAULT_LOADOUT : PRO_LOADOUT), bike }, bus = createBus(), ph = createPhysics({ ground, bus, stats: () => deriveStats(lo), geo: () => byId[bike].geo }), P = ph.player; Object.assign(P.rules, RULES[level], { pop: true, skill });
  const A = body && createAvatar({ scene: new Scene(), ground, quality: { level: 'low' }, player: P, loadout: lo, cam: { yaw: 0 }, fx: { scrape() {} }, isDemo: () => false }); return { bus, ph, P, A, wheel: byId[bike].geo.wheelR };
}
/** Zeminin dikmesi boyunca en çok kaç metre yükselir. line(z): zıplanan çizginin yüksekliği. */
function hop(ground, line, V, o, c = 1) {
  const { ph, P } = make(ground, o); ph.place(0, line(-4) + 0.01, -4, 0, V); P.vel.y = V * (line(1) - line(0)); let top = 0, up = false; for (let t = 0; t < 2.5; t += R1) { ph.step(R1, { ...IN, jump: P.pos.z > -1.4 + o.at && t < 0.9, hold: true }); if (P.airborne) { up = true; top = Math.max(top, (P.pos.y - line(P.pos.z)) * c); } else if (up) break; } return top;
}
test('zıplayış yokuş aşağıda ve boş kenarda da düz yoldaki boydadır: gizli pay yok', () => {
  for (const o of [{ bike: 'marti' }, { bike: 'taklaci' }, { bike: 'taklaci', skill: { hop: 5, transfer: 5 } }]) for (const V of [8, 12.5]) {
    const f = hop(flat(), () => 10, V, { ...o, at: 0 }), say = JSON.stringify([o, V, f]); assert.ok(f > 0.24 && f < 0.95, say); if (o.bike === 'marti') assert.ok(f < 0.42, say);
    for (const a of [10, 20, 28]) { const k = Math.tan(a * Math.PI / 180), line = z => 90 - z * k, h = hop(flat(line), line, V, { ...o, at: 0 }, Math.cos(a * Math.PI / 180)); assert.ok(h < f * 1.3 && h > f * 0.7, `${say} eğim ${a}: ${h}`); }
    const g = flat(); g.addBox({ x: 0, z: -10, w: 6, d: 20, y0: 9, y1: 12 }); const h = hop(g, () => 12, V, { ...o, at: -V * 0.1 }); assert.ok(h < f * 1.15, `${say} kenar: ${h}`);
  }
});
test('kasabanın merdiveninde de öyle: kalkış yerinin üstüne fırlamaz', () => {
  const W = makeWorld(), S = linesOf(W.world, W.ground).filter(l => l.kind === 'stairs').slice(0, 40).filter((_, i) => i % 3 === 0), o = {}; let n = 0;
  for (const s of S) {
    const g = createGame(W, { level: 'kolay', lo: DEFAULT_LOADOUT }), P = g.P; s.at(0.5, o); g.ph.place(o.x, W.ground.height(o.x, o.z, s.y(0.5) + 1), o.z, Math.atan2(o.tx, o.tz), 6);
    let go = 0, off = 0, y0 = 0, rise = 0; for (let t = 0; t < 7; t += DT) { if (!go && P.stair.on && P.stair.n >= 4) go = t; g.frame({ jump: !!go && t - go < 0.3, hold: !!go && t - go < 0.3 }); if (go && P.airborne) { if (!off) { off = t; y0 = P.pos.y; } rise = Math.max(rise, P.pos.y - y0); } else if (off && t - off > 0.12) break; if (go && t - go > 2.5) break; }
    if (off) { n++; assert.ok(rise < 0.35, `${s.id} ${rise}`); assert.equal(g.count.crash || 0, 0, s.id); }
  } assert.ok(n >= 4, `${n} merdiven`);
});
/** Rampadan boşluğa ve inişe bir atlayış; kareler f(o) ile izlenir. */
function jump(id, { bike, V, lip }, f) {
  const g = flat(), curve = k => Array.from({ length: 17 }, (_, i) => 10 + lip * k(i / 16)); if (lip) { g.addProfile({ x: 0, z: 0, w: 4, d: 3.2, y0: 9, ys: curve(u => u ** 1.8) }); g.addProfile({ x: 0, z: 6.6 + V * 0.55, w: 5, d: 10, y0: 9, ys: curve(u => 1 - u) }); }
  const { ph, P, A, bus, wheel } = make(g, { bike, body: true }); let off = 0, t = 0, crash = '', wasAir = false; bus.on('crash', e => { crash = e.reason; }); ph.place(0, 10, lip ? -1.6 - V * 0.6 : -10, 0, V); let old = null;
  for (; t < 3; t += R1) {
    const near = lip ? P.pos.z + V * 0.17 > 0.9 : t > 0.4; ph.step(R1, { ...IN, jump: near && (!off || t - off < 0.3), hold: near, trick: id && off && t - off > 0.03 ? id : null }); P.landInfo = P.done = null; if (crash) break; A.pose(R1); A.vf.updateMatrixWorld(true); if (P.airborne && !off) off = t;
    const J = A.rider.rig.J, m = A.vf.matrixWorld, now = [A.rider.rig.pos[4], ...J.W, ...J.A].map(q => q.clone().applyMatrix4(m).sub(P.pos)), v = old && now.map((q, i) => q.distanceTo(old[i]) / R1); old = now;
    if (off && t - off > 0.02) f({ t, air: t - off, P, A, J, v, g, m, wheel, down: wasAir && !P.airborne }); if (wasAir && !P.airborne && t - off > 0.2) return { air: t - off, crash }; wasAir = P.airborne;
  } return { air: t - off, crash };
}
test('küçük uçuşta her hareket biter: değerken eller elcikte, ayaklar pedalda, tekerler yerin üstünde; uzuvlar savrulmaz', () => {
  const seen = new Set(), p = new Vector3();
  for (const [bike, V, lip] of [['marti', 6, 0.4], ['firtina', 7, 0.6], ['taklaci', 7, 0], ['taklaci', 8, 0.9], ['marti', 9, 1.1]]) for (const id of ['tabletop', 'superman', 'nohander', 'cancan', 'nofoot', 'onehand', 'xup', 'barspin', 'tailwhip', 'whip:l']) {
    let fast = 0, hand = 0, foot = 0, sink = 0, open = 0; const r = jump(id, { bike, V, lip }, ({ air, P, A, J, v, g, m, wheel, down }) => {
      if (P.trick) seen.add(id); if (air > 0.05 && !down) fast = Math.max(fast, ...v.slice(1)); if (!down) return; const po = A.rider.pose; open = P.trick?.k || 0; for (let s = 0; s < 2; s++) { hand = Math.max(hand, J.W[s].distanceTo(po.gw[s])); foot = Math.max(foot, J.A[s].distanceTo(po.pa[s])); }
      for (const a of [A.bike.points.axleF, A.bike.points.axleR]) { p.copy(a).applyMatrix4(m); sink = Math.max(sink, g.height(p.x, p.z, 40) - p.y + wheel); }
    }), say = `${id} ${bike} ${V} ${lip} hava ${r.air.toFixed(2)}`; assert.equal(r.crash, '', say); assert.ok(open < 0.05, `${say} açık ${open}`); assert.ok(hand < 0.02 && foot < 0.02, `${say} el ${hand} ayak ${foot}`); assert.ok(sink < 0.025, `${say} teker ${sink}`); assert.ok(fast < 11.5, `${say} hız ${fast}`);
  } assert.equal(seen.size, 10, [...seen].join());
});
test('inişin kenarına takılan bisiklette baş bir karede yerinden sıçramaz', () => {
  for (const [bike, V, lip] of [['firtina', 7, 0.6], ['firtina', 8, 0.9], ['yaman', 8.5, 0.8]]) { let far = 0; jump('onehand', { bike, V, lip }, o => { if (o.air > 0.3 && o.v) far = Math.max(far, o.v[0] * R1); }); assert.ok(far < 0.07, `${bike} ${V}: ${far}`); }
});
test('üç ucuz bisiklette, normalde hareket düğmesi zıplamadan biraz önce de sonra da çalışır', () => {
  const W = makeWorld(); for (const bike of ['marti', 'yoruk', 'kaya']) {
    const g = createGame(W, { level: 'normal', lo: { ...DEFAULT_LOADOUT, bike } }), P = g.P; let off = 0; const run = d => { g.ph.place(6, W.ground.height(6, 160, 60), 160, -Math.PI / 2, 6); for (let t = 0; t < 0.5; t += DT) g.frame({ hold: false }); let id = '', o = 0; for (let t = 0; t < 1.6; t += DT) { const i = t < 0.15 ? { jump: true, hold: true } : { hold: false }; if (P.airborne && !o) o = t; if (d < 1 && t >= off + d && t < off + d + 0.12) i.trick = 'oto'; g.frame(i); id ||= P.trick?.id || ''; } if (d > 1) off = o; assert.equal(g.count.crash || 0, 0); return id; };
    run(9); for (const d of [-0.1, -0.05, 0, 0.05, 0.1, 0.15]) assert.ok(run(d), `${bike} ${d}`);
  }
});
test('zıplamadan önce gövde belirgin çöker, sonra ayaklarını iterek uzanır; tekerler gecikmez', () => {
  for (const bike of ['marti', 'taklaci', 'firtina', 'devran']) { const { ph, P, A } = make(flat(), { bike, body: true }); ph.place(0, 10, -50, 0, 6); let h0 = 0, low = 0, leg0 = 0, leg = 0, off = 0; for (let t = 0; t < 1.1; t += R1) { ph.step(R1, { ...IN, jump: t > 0.6, hold: t > 0.6 }); P.landInfo = null; A.pose(R1); const J = A.rider.rig.J, h = A.rider.rig.pos[0].y + A.vf.position.y, l = Math.max(J.H[0].distanceTo(J.A[0]), J.H[1].distanceTo(J.A[1])); if (t < 0.6) { h0 = h; leg0 = l; } else if (P.airborne && !off) { off = t - 0.6; leg = l; } else if (!off) low = Math.max(low, h0 - h); }
    assert.ok(low > 0.115 && low < 0.22, `${bike} çöküş ${low}`); assert.ok(leg > leg0 + 0.05, `${bike} bacak ${leg0} ${leg}`); assert.ok(off < 0.16, `${bike} ${off}`); }
});
test('sert düşen beden geri sekmez; sonra elini dayar, dizine çöker ve ayağa kalkar', () => {
  for (const [level, late] of [['kolay', 1.6], ['normal', 2.1], ['pro', 2.4]]) for (const [why, vy, pitch] of [['sert', -9, 0], ['burun', -3, -0.9], ['yan', 0, 0]]) {
    const { ph, P, A, bus } = make(flat(), { bike: 'firtina', level, body: true }); bus.on('crash', () => A.startCrash(ph.matrix)); ph.place(0, 10, -3, 0, 9); for (let i = 0; i < 10; i++) { ph.step(R1, IN); A.pose(R1); } P.vel.y = vy; P.pitch = pitch; ph.crash(why, 9);
    let up = 0, low = 9, back = 0, hit = false, was = null, far = 0; for (let t = 0; t < 3; t += R1) { ph.step(R1, IN); A.pose(R1); const y = A.crashView.pos.y - 10; if (y < 0.45) hit = true; if (hit && !A.risen) { low = Math.min(low, y); back = Math.max(back, y - low); } const p = A.rider.rig.pos.map(q => q.clone()); if (was && A.risen > 0 && A.risen < 1) p.forEach((q, i) => { far = Math.max(far, q.distanceTo(was[i])); }); was = p; if (A.risen >= 1 && !up) { up = t; const q = A.rider.rig.pos; assert.ok(q[0].y - 10 > 0.85 && q[4].y - 10 > 1.4, `${why} leğen ${q[0].y - 10} baş ${q[4].y - 10}`); } }
    assert.ok(back < 0.18, `${level} ${why} sekme ${back}`); assert.ok(up && up < late, `${level} ${why} ayakta ${up}`); assert.ok(far < 0.09, `${level} ${why} sıçrama ${far}`); A.endCrash(); assert.equal(A.risen, 0);
  }
});
