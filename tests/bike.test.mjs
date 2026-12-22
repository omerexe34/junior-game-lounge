import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../src/data/catalog.js';
import { makeSpec, makeLinkState, solveLink } from '../src/models/bike-spec.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

for (const item of ITEMS.filter(i => i.slot === 'bike' && i.geo.shock)) test(item.name + ' arka bağlantısı', () => {
  const o = makeSpec(item), s = makeLinkState(), len = []; let minSt = 9;
  for (let k = 0; k <= 20; k++) {
    solveLink(o, k / 20, s); assert.ok(s.ok, 'mekanizma koptu ' + k); len.push(s.len);
    assert.ok(Math.abs(s.axle[0] - o.axleR[0] - o.geo.travelR * k / 20) < 1e-6, 'teker yolu');
    assert.ok(Math.abs(dist(s.P2, s.P3) - dist(o.P2, o.P3)) < 1e-6 && Math.abs(dist(o.P4, s.P3) - dist(o.P4, o.P3)) < 1e-6, 'kol boyu');
    if (!k) assert.ok(Math.abs(wrap(s.arm)) + Math.abs(wrap(s.stay)) + Math.abs(wrap(s.rock)) + Math.abs(wrap(s.shock)) < 1e-6, 'boşta sıfır');
    const [a, b] = o.st, u = [b[0] - a[0], b[1] - a[1]]; // lastik - sele borusu mesafesi
    for (let t = 0; t <= 1; t += 0.05) minSt = Math.min(minSt, dist(s.axle, [a[0] + u[0] * t, a[1] + u[1] * t]) - o.R - 0.0175);
  }
  const stroke = len[0] - len[20], mono = len.every((v, i) => !i || v < len[i - 1]);
  // selenin arka altı ile lastik
  const tail = [o.seat[0] - 0.045, o.seat[1] - 0.125], gap = dist(s.axle, tail) - o.R;
  if (process.env.SHOW) console.log(item.id, 'göz-göz', len[0].toFixed(3), 'strok', stroke.toFixed(3), 'oran', (o.geo.travelR / stroke).toFixed(2), 'salıncak°', (wrap(s.rock) * 57.3).toFixed(0), 'maşa°', (wrap(s.arm) * 57.3).toFixed(0), 'sele borusu payı', minSt.toFixed(3), 'sele payı', gap.toFixed(3));
  assert.ok(mono, 'amortisör hep sıkışmalı'); assert.ok(stroke > 0.05 && stroke < 0.085, 'strok ' + stroke); assert.ok(minSt > 0.002, 'lastik sele borusuna değiyor ' + minSt); assert.ok(gap > 0, 'lastik seleye değiyor ' + gap);
});

const { createBike } = await import('../src/models/bike.js');
const { BONE } = await import('../src/models/bike-spec.js');
const { barCurve, forkMatrix, leverLayout } = await import('../src/models/bike-parts.js');
const { Vector3 } = await import('three');
const bikes = ITEMS.filter(i => i.slot === 'bike'), bones = b => b.group.children[0].skeleton.bones, near = (a, b, e, m) => assert.ok(a.distanceTo(b) < e, `${m}: ${a.distanceTo(b).toFixed(4)}`);
const count = b => { let t = 0, n = 0; b.group.traverse(m => { if (m.isMesh) { n++; t += m.geometry.index.count / 3 * (m.isInstancedMesh ? m.count : 1); } }); return [t, n]; };

test('üçgen ve çizim çağrısı bütçesi', () => {
  for (const i of bikes) for (const brakes of ['br_tel', 'br_pro']) for (const tires of ['ti_std', 'ti_dh']) for (const lod of [0, 1]) { const b = createBike({ bike: i.id, brakes, tires }, { lod }), [t, n] = count(b); assert.ok(t <= (lod ? 4000 : 45000) && n <= (lod ? 1 : 14), `${i.id} lod${lod} ${t}/${n}`); b.dispose(); }
});

test('parçalar her pozda birleşik kalır, noktalar gerçek yüzeyde', () => {
  const v = new Vector3(), w = new Vector3();
  for (const i of bikes) {
    const b = createBike({ bike: i.id, brakes: 'br_h4' }), B = bones(b), o = b.spec, M = forkMatrix(o), at = (bone, x, p, out) => out.set(x, p[0], p[1]).applyMatrix4(B[bone].matrix);
    const poses = [{}, { compF: 1, compR: 1 }, { steer: 0.7, compF: 0.5 }, { barspin: 2.5 }, { whip: 2.2, compR: 0.3 }, { table: 1.2, steer: -0.5 }, { crank: 2, compR: 0.7 }];
    for (const s of poses) {
      b.update({ dt: 0.016, steer: 0, barspin: 0, whip: 0, table: 0, crank: 0, wheelF: 1, wheelR: 1, compF: 0, compR: 0, brakeF: 0, brakeR: 0, ...s });
      for (const k of B) for (const e of k.matrix.elements) assert.ok(Number.isFinite(e));
      if (o.fs) { near(at(BONE.arm, 0, o.P1, v), at(BONE.frame, 0, o.P1, w), 1e-6, 'P1'); near(at(BONE.arm, 0, o.P2, v), at(BONE.stay, 0, o.P2, w), 1e-6, 'P2'); near(at(BONE.stay, 0, o.P3, v), at(BONE.rock, 0, o.P3, w), 1e-6, 'P3'); near(at(BONE.rock, 0, o.P4, v), at(BONE.frame, 0, o.P4, w), 1e-6, 'P4');
        const up = o.P6[0] < o.P5[0]; near(at(up ? BONE.shockA : BONE.shockB, 0, o.P5, v), at(BONE.rock, 0, o.P5, w), 1e-6, 'P5'); near(at(up ? BONE.shockB : BONE.shockA, 0, o.P6, v), at(BONE.frame, 0, o.P6, w), 1e-6, 'P6'); }
      near(at(BONE.wheelR, 0, o.axleR, v), at(BONE.arm, 0, o.axleR, w), 1e-6, 'arka dingil'); near(v, b.points.axleR, 1e-6, 'axleR'); near(at(BONE.wheelF, 0, o.axleF, v), at(BONE.lowers, 0, o.axleF, w), 1e-6, 'ön dingil'); near(v, b.points.axleF, 1e-6, 'axleF');
      for (const [x, bone, p] of [[1, BONE.pedalL, b.points.pedalL], [-1, BONE.pedalR, b.points.pedalR]]) { near(at(bone, x * 0.0795, [o.bb[0], o.bb[1] + x * o.crank], v), at(BONE.crank, x * 0.0795, [o.bb[0], o.bb[1] + x * o.crank], w), 1e-6, 'pedal mili'); assert.ok(p.distanceTo(v) < 0.065); }
      const c = barCurve(o); near(v.set(...c.g0).add(w.set(...c.g1)).multiplyScalar(0.5).applyMatrix4(M).applyMatrix4(B[BONE.steer].matrix), b.points.gripL, 1e-6, 'tutamaç');
      // Zincir: ardışık baklalar bitişik
      const ch = b.group.children.find(m => m.isInstancedMesh), a = ch.instanceMatrix.array, step = 0.0127; for (let k = 0; k < ch.count; k++) { const n = (k + 1) % ch.count, d = Math.hypot(a[k * 16 + 13] - a[n * 16 + 13], a[k * 16 + 14] - a[n * 16 + 14]); assert.ok(d < step * 1.12 && d > step * 0.8, `bakla aralığı ${i.id} ${k} ${d}`); }
      // Fren kolu tutamaca yaklaşır
      const L = leverLayout(o), tip = L.at(0.07, 0.05).applyMatrix4(M), grip = L.at(0.07, 0).applyMatrix4(M).applyMatrix4(B[BONE.steer].matrix), d0 = tip.clone().applyMatrix4(B[BONE.leverL].matrix).distanceTo(grip), r = v.set(-tip.x, tip.y, tip.z).clone(), gr = L.at(0.07, 0); gr.x *= -1; gr.applyMatrix4(M).applyMatrix4(B[BONE.steer].matrix); const r0 = r.clone().applyMatrix4(B[BONE.leverR].matrix).distanceTo(gr);
      b.update({ brakeF: 1, brakeR: 1 }); const d1 = tip.clone().applyMatrix4(B[BONE.leverL].matrix).distanceTo(grip), r1 = r.clone().applyMatrix4(B[BONE.leverR].matrix).distanceTo(gr); assert.ok(d1 < d0 - 0.012 && d1 > 0.018 && Math.abs(r1 - d1) < 1e-4 && Math.abs(r0 - d0) < 1e-4, `kol ${d0} ${d1} ${r0} ${r1}`);
    }
    b.dispose();
  }
});

test('fizik sıkışması: teker yerde kalır, kuşanım değişimi çalışır', () => {
  const b = createBike({ bike: 'marti' });
  for (const i of bikes) { b.apply({ bike: i.id }); b.update({ compF: 0.5, compR: 0.5 }); const o = b.spec; assert.ok(Math.abs(b.points.axleF.y - o.R - 0.5 * o.geo.travelF) < 0.006, i.id + ' ön ' + b.points.axleF.y); assert.ok(Math.abs(b.points.axleR.y - o.R - 0.5 * Math.max(o.geo.travelR, 0.07)) < 0.006, i.id + ' arka'); assert.equal(b.group.children.length, 5); }
  const t = performance.now(); for (let k = 0; k < 2000; k++) b.update({ dt: 0.016, crank: k * 0.1, steer: Math.sin(k), compR: 0.5 + 0.5 * Math.sin(k * 0.3), compF: 0.3 }); const ms = (performance.now() - t) / 2000; if (process.env.SHOW) console.log('kare başı güncelleme ms', ms.toFixed(3)); assert.ok(ms < 2); b.dispose();
});
test('kalite düştükçe bisiklet hafifler', () => {
  const tris = b => { let t = 0; b.group.traverse(m => { if (m.isMesh) t += m.geometry.index.count / 3 * (m.isInstancedMesh ? m.count : 1); }); return t; };
  for (const i of ITEMS.filter(i => i.slot === 'bike')) { const [hi, mid, low] = ['high', 'mid', 'low'].map(level => tris(createBike({ bike: i.id }, { quality: { level } }))); assert.ok(low < mid && mid < hi && low < 38000, `${i.id} ${hi} ${mid} ${low}`); }
});
