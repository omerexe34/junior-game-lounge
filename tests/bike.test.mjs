import test from 'node:test';
import assert from 'node:assert/strict';
import { kitOf } from '../src/models/bike-kit.js';
import { Euler, Quaternion, Scene, Triangle, Vector3 } from 'three';
import { DEFAULT_LOADOUT, ITEMS, choices, frontTravel } from '../src/data/catalog.js';
import { createAvatar } from '../src/game/avatar.js';
import { BONE, PITCH, makeSpec, makeLinkState, solveLink } from '../src/models/bike-spec.js';
import { createBike } from '../src/models/bike.js';
import { createHeadlamp } from '../src/models/headlamp.js';
import { assemble, barCurve, forkMatrix } from '../src/models/bike-build.js';
import { SCALE } from '../src/models/builder.js';
import { ChainPath } from '../src/models/flex.js';
import { FLEX } from '../src/models/model-material.js';

const bikes = ITEMS.filter(i => i.slot === 'bike'), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const near = (a, b, e, m) => assert.ok(a.distanceTo(b) < e, `${m}: ${a.distanceTo(b).toFixed(4)}`), item = id => ITEMS.find(i => i.id === id), REST = { dt: 0.016, steer: 0, barspin: 0, whip: 0, table: 0, crank: 0, wheelF: 0, wheelR: 0, compF: 0, compR: 0, brakeF: 0, brakeR: 0 };
/** Ekrana çizilen köşeler (gölge sürümü ve kablolar hariç), kemikleriyle araç çerçevesine taşınmış: her(kemik, x, y, z). */
function each(b, fn, only = null) {
  const g = b.group.children.find(m => m.name === 'bisiklet').geometry, p = g.attributes.position.array, m = g.attributes.aMix.array, k = SCALE / 32767, seen = new Uint8Array(m.length / 4), v = new Vector3(); for (let i = 0; i < g.userData.main; i++) seen[g.index.array[i]] = 1;
  for (let i = 0; i < seen.length; i++) { const bone = m[i * 4 + 2]; if (!seen[i] || bone >= FLEX.wrap || (only && !only.has(bone))) continue; v.set(p[i * 4] * k, p[i * 4 + 1] * k, p[i * 4 + 2] * k).applyMatrix4(b.bones[bone]); fn(bone, v.x, v.y, v.z); }
}

for (const it of bikes.filter(i => i.geo.shock)) test(it.name + ' arka bağlantısı', () => {
  const o = makeSpec(it), s = makeLinkState(), len = []; let minSt = 9;
  for (let k = 0; k <= 20; k++) {
    solveLink(o, k / 20, s); assert.ok(s.ok, 'mekanizma koptu ' + k); len.push(s.len);
    assert.ok(Math.abs(s.axle[0] - o.axleR[0] - o.geo.travelR * k / 20) < 1e-4, 'teker yolu');
    assert.ok(Math.abs(dist(s.P2, s.P3) - dist(o.P2, o.P3)) < 1e-6 && Math.abs(dist(o.P4, s.P3) - dist(o.P4, o.P3)) < 1e-6, 'kol boyu');
    if (!k) assert.ok(Math.abs(wrap(s.arm)) + Math.abs(wrap(s.stay)) + Math.abs(wrap(s.rock)) + Math.abs(wrap(s.shock)) < 1e-6, 'boşta sıfır');
    const [a, b] = o.st, u = [b[0] - a[0], b[1] - a[1]]; // lastik - sele borusu mesafesi
    for (let t = 0; t <= 1; t += 0.05) minSt = Math.min(minSt, dist(s.axle, [a[0] + u[0] * t, a[1] + u[1] * t]) - o.Rr - 0.0175);
  }
  const stroke = len[0] - len[20], ratio = o.geo.travelR / stroke; if (process.env.SHOW) console.log(it.id, 'strok', stroke.toFixed(3), 'oran', ratio.toFixed(2), 'sele borusu payı', minSt.toFixed(3));
  assert.ok(len.every((v, i) => !i || v < len[i - 1]), 'amortisör hep sıkışmalı'); assert.ok(stroke > 0.03 && stroke < 0.085 && ratio > 1.9 && ratio < 3.3, `strok ${stroke} oran ${ratio}`); assert.ok(minSt > 0, 'lastik sele borusuna değiyor ' + minSt);
});

/** Kalite düzeyi -> [vitrin, oyun, gölge] en çok üçgen. */
// ilk sayı yalnız garajın yakın görünüşüdür (tek bisiklet çizilir); sürüşün sınırı ikinci sayıdır, o büyümez
const BUDGET = { high: [242000, 104000, 9000], mid: [242000, 31500, 9000], low: [104000, 31500, 9000], lean: [104000, 12000, 9000] };
test('bütün bisiklet tek çizim, üçgen bütçesi aşılmaz, kalite düştükçe hafifler', () => {
  for (const { id } of bikes) for (const [brakes, tires] of [['br_tel', 'ti_std'], ['br_pro', 'ti_dh']]) {
    const at = {}; for (const level in BUDGET) for (const game of [false, true]) {
      const b = createBike({ bike: id, brakes, tires }, { quality: level === 'lean' ? { level: 'low', lean: true } : { level }, game }), g = b.group.children[0].geometry, dark = (g.index.count - g.userData.dark) / 3; at[level + game] = b.tris; assert.equal(b.group.children.length, 1);
      assert.ok(b.tris <= BUDGET[level][+game] && dark <= (game ? BUDGET[level][2] : 0), `${id} ${level} ${game} ${b.tris} gölge ${dark}`); assert.ok(g.attributes.position.count < 65536 || !game || level === 'high', id + ' köşe sayısı'); b.dispose();
    }
    assert.ok(at.leantrue < at.midtrue * 0.6 && at.lowtrue === at.midtrue && at.midtrue < at.hightrue * 0.5, `${id} ${JSON.stringify(at)}`); const far = createBike({ bike: id, brakes, tires }, { lod: 1 }); assert.ok(far.tris <= 11000, id + ' lod1 ' + far.tris); far.dispose();
  }
});

test('parçalar her pozda birleşik kalır, tutunma noktaları yerinde', () => {
  const v = new Vector3(), w = new Vector3(), quality = { level: 'low' };
  for (const i of bikes) {
    const b = createBike({ bike: i.id, brakes: 'br_h4' }, { quality }), B = b.bones, o = b.spec, M = forkMatrix(o), at = (bone, x, p, out) => out.set(x, p[0], p[1]).applyMatrix4(B[bone]), A = assemble(i, { brake: item('br_h4'), tire: item('ti_std') }, 3);
    for (const s of [{}, { compF: 1, compR: 1 }, { steer: 0.7, compF: 0.5 }, { barspin: 2.5 }, { whip: 2.2, compR: 0.3 }, { table: 1.2, steer: -0.5 }, { crank: 2, compR: 0.7 }]) {
      b.update({ ...REST, wheelF: 1, wheelR: 1, ...s }); for (const k of B) assert.ok(k.elements.every(Number.isFinite));
      if (o.fs) { // amortisör çatalı olan kadroda (META.shock.yoke) mil gözü mafsalın önündedir, çatal mil kemiğiyle mafsala uzanır
        near(at(BONE.arm, 0, o.P1, v), at(BONE.frame, 0, o.P1, w), 1e-6, 'P1'); near(at(BONE.arm, 0, o.P2, v), at(BONE.stay, 0, o.P2, w), 1e-6, 'P2'); near(at(BONE.stay, 0, o.P3, v), at(BONE.rock, 0, o.P3, w), 1e-6, 'P3'); near(at(BONE.rock, 0, o.P4, v), at(BONE.frame, 0, o.P4, w), 1e-6, 'P4');
        const { moving0 } = A.shock, P5 = moving0 ? [BONE.shockA, A.shock.e0] : [BONE.shockB, o.P5], P6 = moving0 ? [BONE.shockB, A.shock.e1] : [BONE.shockA, A.shock.e0]; near(at(...[P5[0], 0, P5[1]], v), at(o.shockOn === 'arm' ? BONE.arm : o.shockOn === 'stay' ? BONE.stay : BONE.rock, 0, o.P5, w), 1e-6, i.id + ' P5'); near(at(P6[0], 0, P6[1], v), at(BONE.frame, 0, o.P6, w), 1e-6, i.id + ' P6');
      }
      near(at(BONE.wheelR, 0, o.axleR, v), at(o.fs ? (o.axleOn === 'arm' ? BONE.arm : BONE.stay) : BONE.frame, 0, o.axleR, w), 1e-6, 'arka dingil'); near(v, b.points.axleR, 1e-6, 'axleR'); near(at(BONE.wheelF, 0, o.axleF, v), at(BONE.lowers, 0, o.axleF, w), 1e-6, 'ön dingil'); near(v, b.points.axleF, 1e-6, 'axleF');
      for (const [x, bone, p] of [[1, BONE.pedalL, b.points.pedalL], [-1, BONE.pedalR, b.points.pedalR]]) { near(at(bone, x * 0.0795, [o.bb[0], o.bb[1] + x * o.crank], v), at(BONE.crank, x * 0.0795, [o.bb[0], o.bb[1] + x * o.crank], w), 1e-6, 'pedal mili'); assert.ok(p.distanceTo(v) < 0.075, `ayak pedalda ${p.distanceTo(v)}`); }
      const c = barCurve({ ...o, barY: A.o.barY }), G = c.half.at(-1); near(v.set(G[0] - 0.0675, G[1], G[2]).applyMatrix4(M).applyMatrix4(B[BONE.steer]), b.points.gripL, 0.02, i.id + ' tutamaç');
    }
    b.dispose();
  }
});

test('zincir her sıkışmada dişliye oturur: adım 12,7 mm, bakla sayısı çift', () => {
  for (const i of bikes) {
    const o = makeSpec(i), C = new ChainPath(o), s = makeLinkState(); assert.equal(C.N % 2, 0); let lo = 9, hi = 0;
    if (!o.fs) { C.update(1, o.axleR, o.jock0, o.jock1); lo = hi = C.info[1] / PITCH; } else for (let k = 0; k <= 10; k++) { solveLink(o, k / 10, s); C.update(k, s.axle, o.jock0 && [o.jock0[0] + s.axle[0] - o.axleR[0], o.jock0[1] + s.axle[1] - o.axleR[1]], o.jock1 && [o.jock1[0] + s.axle[0] - o.axleR[0], o.jock1[1] + s.axle[1] - o.axleR[1]]); lo = Math.min(lo, C.info[1] / PITCH); hi = Math.max(hi, C.info[1] / PITCH); }
    assert.ok(lo > 0.93 && hi < 1.07, `${i.id} zincir adımı ${lo.toFixed(3)}–${hi.toFixed(3)}`);
  }
});

test('fren kolu çekilince tutamaca yaklaşır ama değmez', () => {
  for (const id of ['marti', 'kartal', 'ida']) for (const brakes of ['br_tel', 'br_h2', 'br_h4', 'br_pro']) {
    const b = createBike({ bike: id, brakes }, { quality: { level: 'mid' }, game: true }), P = b.points, u = new Vector3(), gap = (bone, grip) => { let m = 9; u.copy(P.barDir); each(b, (_, x, y, z) => { const dx = x - grip.x, dy = y - grip.y, dz = z - grip.z, t = dx * u.x + dy * u.y + dz * u.z; if (Math.abs(t) < 0.05) m = Math.min(m, Math.sqrt(dx * dx + dy * dy + dz * dz - t * t)); }, new Set([bone])); return m; };
    b.update({ ...REST }); const L0 = gap(BONE.leverL, P.gripL), R0 = gap(BONE.leverR, P.gripR); b.update({ brakeF: 1, brakeR: 1 }); const L1 = gap(BONE.leverL, P.gripL), R1 = gap(BONE.leverR, P.gripR); if (process.env.SHOW) console.log(id, brakes, L0.toFixed(3), L1.toFixed(3));
    assert.ok(L1 < L0 - 0.01 && L1 > 0.017 && Math.abs(L0 - R0) < 0.004 && Math.abs(L1 - R1) < 0.004, `${id} ${brakes} ${L0} ${L1} ${R0} ${R1}`); b.dispose();
  }
});

test('tam sıkışmada teker kadroya, boşta hiçbir parça yere değmez', () => {
  for (const i of bikes) {
    const b = createBike({ bike: i.id, tires: 'ti_std' }, { quality: { level: 'mid' }, game: true }), o = b.spec, still = new Set([BONE.frame, BONE.shockA, BONE.shockB, BONE.spring, BONE.steer]);
    b.update({ ...REST }); let low = 9; each(b, (bone, x, y) => { if (bone !== BONE.wheelF && bone !== BONE.wheelR) low = Math.min(low, y); }); assert.ok(low > 0.05, `${i.id} yere ${low.toFixed(3)} m`);
    for (const c of [0, 0.5, 1]) {
      b.update({ ...REST, compF: c, compR: c }); const { axleF: F, axleR: R } = b.points; let gf = 9, gr = 9; each(b, (_, x, y, z) => { if (Math.abs(x) > 0.022) return; gf = Math.min(gf, Math.hypot(y - F.y, z - F.z) - o.R); gr = Math.min(gr, Math.hypot(y - R.y, z - R.z) - o.Rr); }, still);
      if (process.env.SHOW) console.log(i.id, c, 'ön boşluk', gf.toFixed(3), 'arka boşluk', gr.toFixed(3)); assert.ok(gf > 0.001 && gr > 0.001, `${i.id} ${c} ön ${gf.toFixed(4)} arka ${gr.toFixed(4)}`);
    }
    b.dispose();
  }
});

test('arka fren hortumu ve vites kablosu kalipere ve aktarıcıya varır, hiçbir kablonun ucu boşlukta kalmaz', () => {
  // Başka çatal ve yüksek gidon hortumun iki ucunu da yerinden oynatır: her gövde bir yakın, bir uzak düzeyde
  const forks = it => choices(it, 'fork').filter((f, i, l) => f.body && l.findIndex(g => g.body === f.body) === i).flatMap(fork => [['br_h4', 1, { fork, bar: item('gi_yuksek') }], ['br_pro', 3, { fork }]]);
  for (const it of bikes) for (const [brakes, level, set] of [['br_tel', 1], ['br_h4', 1], ['br_h2', 2], ['br_pro', 3], ['br_tel', 3], ...forks(it)]) {
    const A = assemble(it, { brake: item(brakes), tire: item('ti_std'), ...set }, level, { flex: true }), o = A.o, g = A.geometry, p = g.attributes.position.array, m = g.attributes.aMix.array, idx = g.index.array, k = SCALE / 32767, hose = A.mats.indexOf('hose'), ince = it.id === 'ari' ? 4 : 0, ids = new Map(), pt = [], use = new Map(), other = [], at3 = i => new Vector3(p[i * 4] * k, p[i * 4 + 1] * k, p[i * 4 + 2] * k);
    const weld = i => { const q = p.subarray(i * 4, i * 4 + 3).join(); let a = ids.get(q); if (a === undefined) { ids.set(q, a = pt.length); pt.push([p[i * 4] * k, p[i * 4 + 1] * k, p[i * 4 + 2] * k]); } return a; };
    for (let t = 0; t < idx.length; t += 3) if (m[idx[t] * 4] === hose) { const q = [weld(idx[t]), weld(idx[t + 1]), weld(idx[t + 2])]; for (let e = 0; e < 3; e++) { const a = q[e], b = q[(e + 1) % 3], c = Math.min(a, b) + ':' + Math.max(a, b); use.set(c, (use.get(c) || 0) + 1); } } else if (m[idx[t] * 4 + 2] !== FLEX.chain) other.push(new Triangle(at3(idx[t]), at3(idx[t + 1]), at3(idx[t + 2])));
    const next = new Map(); for (const [e, n] of use) if (n === 1) { const [a, b] = e.split(':').map(Number); for (const [x, y] of [[a, b], [b, a]]) next.set(x, [...(next.get(x) || []), y]); } // borunun açık ağızları
    const ends = []; while (next.size) { const ring = [], todo = [next.keys().next().value]; while (todo.length) { const a = todo.pop(), n = next.get(a); if (!n) continue; next.delete(a); ring.push(pt[a]); todo.push(...n); } ends.push([0, 1, 2].map(c => ring.reduce((s, q) => s + q[c], 0) / ring.length)); }
    const v = new Vector3(), w = new Vector3(), far = ends.map(e => { let d = 9; v.set(...e); for (const q of other) if (Math.min(q.a.distanceTo(v), q.b.distanceTo(v), q.c.distanceTo(v)) < 0.12) { const r = q.closestPointToPoint(v, w).distanceTo(v); if (r < d) d = r; } return d; }), worst = Math.max(...far), wired = !o.bare && !kitOf(it).pod && it.id !== 'sis', count = 6 + (wired ? 4 - ince : 0) + (o.dropper ? 2 : 0), at = (side, r) => ends.some(e => e[0] * side > 0.02 && Math.hypot(e[1] - o.axleR[0], e[2] - o.axleR[1]) < r);
    if (process.env.SHOW) console.log(it.id, brakes, level, set?.fork.name || '', 'uç', ends.length, count, 'en açık', (worst * 1000).toFixed(1), 'mm', ends[far.indexOf(worst)].map(v => v.toFixed(3)).join(' '));
    assert.ok(ends.length >= count, `${it.id} ${brakes} ${level} kablo ucu ${ends.length}`); assert.ok(worst < 0.014, `${it.id} ${brakes} ${level} ${set?.fork.name || ''}: kablo ucu ${(worst * 1000).toFixed(1)} mm açıkta`); assert.ok(at(1, 0.16), it.id + ' arka fren hortumu kalipere varmıyor'); assert.ok(!wired || ince || at(-1, 0.13), it.id + ' vites kablosu aktarıcıya varmıyor'); g.dispose();
  }
});

test('fizik sıkışması: teker yerde kalır, kuşanım değişimi çalışır', () => {
  const b = createBike({ bike: 'marti' }, { quality: { level: 'low' }, game: true });
  for (const i of bikes) { b.apply({ bike: i.id }); b.update({ ...REST, compF: 0.5, compR: 0.5 }); const o = b.spec; assert.ok(Math.abs(b.points.axleF.y - o.R - 0.5 * frontTravel(o.geo)) < 0.006, i.id + ' ön ' + b.points.axleF.y); assert.ok(Math.abs(b.points.axleR.y - o.Rr - 0.5 * Math.max(o.geo.travelR, 0.07)) < 0.006, i.id + ' arka'); assert.equal(b.group.children.length, 1); }
  const t = performance.now(); for (let k = 0; k < 2000; k++) b.update({ dt: 0.016, crank: k * 0.1, steer: Math.sin(k), compR: 0.5 + 0.5 * Math.sin(k * 0.3), compF: 0.3 }); const ms = (performance.now() - t) / 2000; if (process.env.SHOW) console.log('kare başı güncelleme ms', ms.toFixed(3)); assert.ok(ms < 1); b.dispose();
});
test('gece lambaları: her bisiklette far gidonda, arka lamba sele borusunda; far öne ve hafif aşağı bakar, gündüz kapalıdır', () => {
  for (const { id } of bikes) {
    const b = createBike({ bike: id }, { quality: { level: 'mid' }, game: true }), lamps = createHeadlamp(b), beam = { at: new Vector3(), dir: new Vector3(), power: -1 }, env = { nightFactor: 0, setBeam(a, d, w) { beam.at.copy(a); beam.dir.copy(d); beam.power = w; } };
    b.group.position.set(10, 2, -5); b.group.rotation.y = Math.PI / 2; b.update({ dt: 0.016, steer: 0 }); lamps.update(env); assert.equal(beam.power, 0); assert.equal(lamps.far.visible, false);
    env.nightFactor = 1; lamps.update(env); const { at, dir } = beam, P = b.points; assert.ok(beam.power > 1 && lamps.far.visible && lamps.tail.visible, id);
    assert.ok(Math.abs(at.y - 2 - P.gripL.y) < 0.12 && Math.hypot(at.x - 10 - P.gripL.z, at.z + 5) < 0.2, `${id} far ${at.toArray()} elcik ${P.gripL.toArray()}`); assert.ok(dir.x > 0.98 && Math.abs(dir.z) < 1e-6 && dir.y < -0.05 && dir.y > -0.25, `${id} yön ${dir.toArray()}`);
    assert.ok(P.tail.y < P.seat.y - 0.05 && P.tail.y > P.seat.y - 0.14 && P.tail.z < 0, `${id} arka ${P.tail.toArray()} sele ${P.seat.toArray()}`); b.update({ dt: 0.016, steer: 0.5 }); lamps.update(env); assert.ok(Math.abs(beam.dir.z) > 0.3, id + ': far gidonla döner'); lamps.dispose(); b.dispose();
  }
});
for (const [ad, k] of [['düz yolda', 0], ['yokuşta', 0.25]]) test(`devrilen bisiklet ${ad} yere oturur: ne gömülür ne asılı kalır`, () => { // kaplama fizik zemininin 3 cm üstünde çizilir
  const ground = { height: (x, z) => k * z, cover: () => 0.03, normal: (x, z, y, n) => n.set(0, 1, -k).normalize() }, slope = Math.atan(k), v = new Vector3();
  const P = { mode: 'crash', pos: new Vector3(0, 0.03, 0), vel: new Vector3(), quat: new Quaternion(), walk: {}, yaw: 0, lean: 0, speed: 0, steer: 0, barspin: 0, whip: 0, table: 0, wheelF: 0, wheelR: 0, compF: 0.05, compR: 0.05, brake: 0, trick: null };
  const A = createAvatar({ scene: new Scene(), ground, quality: { level: 'mid' }, player: P, loadout: DEFAULT_LOADOUT, cam: { yaw: 0 }, fx: {}, isDemo: () => false }); A.rider.updateRagdoll = () => null;
  for (const { id } of bikes) for (const side of [1, -1]) {
    A.dress({ ...DEFAULT_LOADOUT, bike: id }); P.lean = side * 1.25; P.crank = side > 0 ? 3.9 : 0.76; P.quat.setFromEuler(new Euler(-slope, 0, -P.lean, 'YXZ')); for (let i = 0; i < 90; i++) A.pose(1 / 30);
    A.vf.updateMatrixWorld(true); const low = [9, 9]; each(A.bike, (b, x, y, z) => { v.set(x, y, z).applyMatrix4(A.vf.matrixWorld); const i = z > 0 ? 0 : 1; low[i] = Math.min(low[i], (v.y - 0.03 - k * v.z) * Math.cos(slope)); });
    low.forEach((h, i) => assert.ok(h > -0.01 && h < 0.02, `${id} ${side > 0 ? 'bir' : 'öbür'} yanında ${i ? 'arka' : 'ön'}: ${(h * 1000).toFixed(0)} mm`)); if (process.env.SHOW) console.log(id, side, low.map(h => (h * 1000).toFixed(0)).join(' '));
  }
});
