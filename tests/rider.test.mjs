import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Matrix4, Vector3 } from 'three';
import { Ground } from '../src/core/ground.js';
import { createRider } from '../src/models/rider.js';
import { createBike } from '../src/models/bike.js';
import { DEFAULT_LOADOUT, ITEMS, PRO_LOADOUT, SLOTS } from '../src/data/catalog.js';
import { L } from '../src/models/rider-rig.js';
import { Ragdoll } from '../src/models/rider-ragdoll.js';
import { rng } from '../src/core/math.js';

const world = () => { const g = new Ground(), n = 41, data = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = j < 14 ? (14 - j) * 0.9 : 0; g.setHeightmap({ x0: -40, z0: -40, cell: 2, nx: n, nz: n, data }); g.addBox({ x: 3, z: 6, w: 4, d: 1, y0: 0, y1: 2.5 }); g.addStairs({ x: -4, z: 0, w: 4, d: 6, yLow: 0, yHigh: 3.4, steps: 20, yaw: Math.PI }); return g; };
const finite = r => r.rig.skeleton.boneMatrices.every(Number.isFinite);
const ride = (bike, o = {}) => ({ dt: 1 / 60, mode: 'ride', bike, crouch: 0, fore: 0, lean: 0, steer: 0, grounded: true, airTime: 0, speed: 8, pedaling: false, sprint: false, brake: 0, trick: null, look: 0, impact: 0, idle: false, ...o });
const knees = r => { const J = r.rig.J; for (let s = 0; s < 2; s++) { const h = J.H[s], k = J.K[s], a = J.A[s]; assert.ok(Math.abs(h.distanceTo(k) - L.thigh) < 0.03 && Math.abs(k.distanceTo(a) - L.shin) < 0.03, 'bacak uzunluğu'); } };

test('her katalog parçası kurulur, sayı geçerli, ağırlıklar 1', () => {
  const r = createRider(DEFAULT_LOADOUT); for (const { id: slot } of SLOTS.slice(5)) for (const it of ITEMS.filter(i => i.slot === slot)) {
    r.apply({ ...PRO_LOADOUT, [slot]: it.id }); assert.ok(r.drawCalls <= 5); for (const m of r.group.children) { const g = m.geometry; for (const k of ['position', 'normal', 'uv', 'color', 'skinWeight']) assert.ok(g.attributes[k].array.every(Number.isFinite), `${it.id} ${m.name} ${k}`); const w = g.attributes.skinWeight.array; for (let i = 0; i < w.length; i += 4) assert.ok(Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 1) < 1e-4); }
  } r.dispose();
});
test('üçgen bütçesi', () => { for (const l of [DEFAULT_LOADOUT, PRO_LOADOUT, { ...PRO_LOADOUT, armor: 'ar_zirh', helmet: 'he_karbon' }, { ...PRO_LOADOUT, armor: 'ar_zirh', helmet: 'he_yarim' }, { ...PRO_LOADOUT, armor: 'ar_zirh', helmet: 'he_bere', goggles: 'go_mavi' }]) { const r = createRider(l), far = createRider(l, { lod: 1 }); assert.ok(r.tris <= 30000, `lod0 ${r.tris}`); assert.ok(far.tris <= 3000, `lod1 ${far.tris}`); assert.equal(far.drawCalls, 1); } });
test('sürüşte eller tutamaçta, ayaklar pedalda, kemikler sağlam', () => {
  for (const id of ITEMS.filter(i => i.slot === 'bike').map(i => i.id)) {
    const l = { ...PRO_LOADOUT, bike: id }, r = createRider(l, { lod: 1 }), b = createBike(l, { lod: 1 }), P = b.points, v = new Vector3();
    for (const q of [{}, { crouch: 1 }, { fore: 1 }, { fore: -1, brake: 1 }, { lean: 0.8, steer: 1 }, { lean: -0.8, steer: -1 }, { pedaling: true, sprint: true }, { pedaling: true, speed: 2 }, { idle: true, speed: 0 }, { grounded: false, airTime: 1 }]) for (let c = 0; c < 8; c++) {
      b.update({ dt: 1 / 60, steer: (q.steer || 0) * 0.35, crank: c * 0.8 }); for (let i = 0; i < 40; i++) r.update(ride(b, q)); assert.ok(finite(r)); knees(r);
      for (let s = 0; s < 2; s++) { const d = r.rig.J.W[s].distanceTo(s ? P.gripR : P.gripL); assert.ok(d < 0.125, `${id} ${JSON.stringify(q)} el ${s} ${d.toFixed(3)}`); if (q.idle && !s) continue; const f = v.copy(r.rig.J.A[s]).distanceTo(s ? P.pedalR : P.pedalL); assert.ok(f < 0.145, `${id} ${JSON.stringify(q)} ayak ${s} ${f.toFixed(3)}`); }
    }
  }
});
test('hareketler ve geçişler süreklidir', () => {
  const r = createRider(PRO_LOADOUT, { lod: 1 }), b = createBike(PRO_LOADOUT, { lod: 1 }), prev = r.rig.pos.map(p => p.clone()); b.update({ dt: 0 }); for (let i = 0; i < 30; i++) r.update(ride(b));
  for (const id of ['barspin', 'tailwhip', 'nohander', 'superman', 'cancan', 'nofoot', 'tabletop', 'xup', 'onehand']) for (let i = 0; i < 80; i++) {
    const k = i < 40 ? Math.min(1, i / 11) : Math.max(0, 1 - (i - 40) / 11), spin = Math.min(1, i / 40) * Math.PI * 2; r.rig.pos.forEach((p, j) => prev[j].copy(p));
    b.update({ dt: 1 / 60, barspin: id === 'barspin' ? spin % (Math.PI * 2) : id === 'xup' ? k * 2 : 0, whip: id === 'tailwhip' ? spin % (Math.PI * 2) : 0, table: id === 'tabletop' ? k * 1.25 : 0 }); r.update(ride(b, { grounded: false, airTime: 0.5, trick: k > 0 ? { id, k } : null }));
    assert.ok(finite(r)); knees(r); if (id !== 'barspin' && id !== 'tailwhip') r.rig.pos.forEach((p, j) => assert.ok(p.distanceTo(prev[j]) < 0.26, `${id} kare ${i} kemik ${j} ${p.distanceTo(prev[j]).toFixed(2)}`));
  }
});
test('ragdoll patlamaz, 5 saniyede durur, zeminde kalır', () => {
  const ground = world(), b = createBike(PRO_LOADOUT, { lod: 1 }); b.update({ dt: 0 });
  const cases = [[[0, 0, 0], [0, 0, 9], null], [[0, 4, 0], [2, -3, 12], { x: 6, y: 1, z: 2 }], [[3, 0.2, 2], [0, 1, 14], { x: 3, y: 0, z: 0 }], [[-4, 3.6, -2], [0, 0, 8], 5], [[0, 14, -20], [0, -8, -6], { x: -9, y: 4, z: 3 }], [[0, 0, 0], [0, 0, 0], null], [[0, 1, 0], [80, 60, -90], { x: 60, y: 0, z: 0 }], [[0, 1, 0], [NaN, 0, 0], null]];
  for (const [p, v, spin] of cases) {
    const r = createRider(PRO_LOADOUT, { lod: 1 }); r.update(ride(b)); const m = new Matrix4().makeRotationFromEuler(new Euler(0.2, 0.3, -0.4)).setPosition(...p); r.startRagdoll({ matrix: m, vel: new Vector3(...v), spin }); let t = 0, q;
    for (; t < 6; t += 1 / 60) { q = r.updateRagdoll(t % 0.3 < 0.02 ? 0.05 : 1 / 60, ground); assert.ok(finite(r), 'NaN'); if (q.settled) break; const J = r.rig.J; for (let s = 0; s < 2; s++) { assert.ok(J.H[s].distanceTo(J.K[s]) < 0.56, 'uyluk esnedi ' + J.H[s].distanceTo(J.K[s])); assert.ok(J.S[s].distanceTo(J.E[s]) < 0.42, 'kol esnedi'); } }
    assert.ok(q.settled, `durmadı ${p}`); assert.ok(q.y > ground.height(q.x, q.z, 1e9) - 0.6 && q.y < 14, `yükseklik ${q.y}`); r.stopRagdoll(); r.update(ride(b)); assert.ok(finite(r));
  }
});
test('düz zeminde kaza 2,5 saniyede durur, beden yere uzanır', () => {
  const g = new Ground(); g.setHeightmap({ x0: -80, z0: -80, cell: 2, nx: 81, nz: 81, data: new Float32Array(81 * 81) }); const b = createBike(PRO_LOADOUT, { lod: 1 }), r = createRider(PRO_LOADOUT, { lod: 1 }), q = rng(5); b.update({ dt: 0 });
  for (let n = 0; n < 25; n++) {
    r.snap(); r.update(ride(b, { crouch: q() * 0.6 })); const d = new Ragdoll(r.rig, { matrix: new Matrix4().makeRotationFromEuler(new Euler(q() * 2 - 1, q() * 6, q() * 1.6 - 0.8)).setPosition(0, q() * 2, 0), vel: new Vector3(q() * 6 - 3, q() * 2, q() * 10), spin: { x: q() * 10 - 3, y: q() * 4 - 2, z: q() * 6 - 3 } });
    let t = 0; for (; t < 6; t += 1 / 60) if (d.step(1 / 60, g).settled) break; assert.ok(t < 2.5, `kaza ${n}: ${t.toFixed(2)} sn`); assert.ok(d.pelvis.y < 0.3, `kaza ${n}: kalça havada ${d.pelvis.y.toFixed(2)}`);
  }
});
test('düşük kalite daha hafif kurulur, sayı geçerli kalır', () => {
  for (const l of [DEFAULT_LOADOUT, PRO_LOADOUT, { ...PRO_LOADOUT, helmet: 'he_sapka', goggles: 'go_yok', armor: 'ar_zirh_beyaz' }]) {
    const [hi, mid, low] = ['high', 'mid', 'low'].map(level => createRider(l, { quality: { level } })); assert.ok(mid.tris < hi.tris * 0.85 && low.tris < mid.tris, `${hi.tris} ${mid.tris} ${low.tris}`);
    for (const r of [mid, low]) for (const m of r.group.children) for (const k of ['position', 'normal', 'skinWeight']) assert.ok(m.geometry.attributes[k].array.every(Number.isFinite), `${m.name} ${k}`);
  }
});
