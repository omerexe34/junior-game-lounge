import { TURN, swingBar, swingCrank } from '../src/models/whip-shape.js';
import { layBar } from '../src/models/trick-shape.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Matrix4, Vector3 } from 'three';
import { Ground } from '../src/core/ground.js';
import { createRider } from '../src/models/rider.js';
import { createBike } from '../src/models/bike.js';
import { DEFAULT_LOADOUT, ITEMS, PRO_LOADOUT, SLOTS } from '../src/data/catalog.js';
import { B, BONE_COUNT, L, SIDE_N } from '../src/models/rider-rig.js';
import { BIG } from '../src/models/rider-scale.js';
import { pack } from '../src/models/packs.js';
import { Ragdoll } from '../src/models/rider-ragdoll.js';
import { rng } from '../src/core/math.js';

const world = () => { const g = new Ground(), n = 41, data = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = j < 14 ? (14 - j) * 0.9 : 0; g.setHeightmap({ x0: -40, z0: -40, cell: 2, nx: n, nz: n, data }); g.addBox({ x: 3, z: 6, w: 4, d: 1, y0: 0, y1: 2.5 }); g.addStairs({ x: -4, z: 0, w: 4, d: 6, yLow: 0, yHigh: 3.4, steps: 20, yaw: Math.PI }); return g; };
const finite = r => r.rig.skeleton.boneMatrices.every(Number.isFinite);
const ride = (bike, o = {}) => ({ dt: 1 / 60, mode: 'ride', bike, crouch: 0, fore: 0, lean: 0, steer: 0, grounded: true, airTime: 0, speed: 8, pedaling: false, sprint: false, brake: 0, trick: null, look: 0, impact: 0, idle: false, ...o });
const knees = r => { const J = r.rig.J; for (let s = 0; s < 2; s++) { const h = J.H[s], k = J.K[s], a = J.A[s]; assert.ok(Math.abs(h.distanceTo(k) - L.thigh) < 0.03 && Math.abs(k.distanceTo(a) - L.shin) < 0.03, 'bacak uzunluğu'); } };

/** Ağdaki sayılar geçerli mi: konum ve ağırlık sınırda, kemik numaraları iskelette var, normaller birim. */
function sound(r, label) {
  for (const m of r.group.children) {
    const g = m.geometry, { position: p, normal: n, uv, aMix, skinIndex: b, skinWeight: w } = g.attributes, N = p.count; for (const a of [p, n, uv, aMix, b, w]) assert.equal(a.count, N, label); assert.ok(g.index.count > 0 && g.index.array.every(i => i < N), label + ' sıra');
    for (let i = 0; i < N; i++) { const k = i * 4, sum = w.array[k] + w.array[k + 1] + w.array[k + 2] + w.array[k + 3]; if (sum !== 255) assert.fail(`${label} ağırlık ${sum}`); for (let j = 0; j < 4; j++) if (w.array[k + j] && b.array[k + j] >= BONE_COUNT) assert.fail(`${label} kemik ${b.array[k + j]}`); if (Math.abs(p.array[k]) > 32000 || Math.abs(p.array[k + 1]) > 32000) assert.fail(label + ' konum taştı'); }
  }
}
const ZIRH = { ...PRO_LOADOUT, armor: 'ar_zirh', helmet: 'he_karbon' }, ACIK = { ...PRO_LOADOUT, armor: 'ar_zirh_beyaz', helmet: 'he_yarim', pads: 'pa_yumusak', pants: 'pt_sort' };
test('her katalog parçası kurulur, sayı geçerli, ağırlıklar 1', () => {
  const r = createRider(DEFAULT_LOADOUT, { quality: { level: 'mid' }, game: true }); for (const { id: slot } of SLOTS.slice(5)) for (const it of ITEMS.filter(i => i.slot === slot)) { r.apply({ ...PRO_LOADOUT, [slot]: it.id }); assert.ok(r.drawCalls <= 2, it.id); sound(r, it.id); } r.dispose();
});
test('üçgen bütçesi, kalite düştükçe hafifler', () => {
  const B = { high: [90000, 56000], mid: [90000, 24000], low: [56000, 24000], lean: [56000, 12000] }; // [vitrin, oyun]
  for (const l of [DEFAULT_LOADOUT, PRO_LOADOUT, ZIRH, ACIK]) {
    const t = {}; for (const level in B) for (const game of [false, true]) { const r = createRider(l, { quality: level === 'lean' ? { level: 'low', lean: true } : { level }, game }); t[level + game] = r.tris; assert.ok(r.tris <= B[level][+game], `${level} ${game} ${r.tris}`); sound(r, level); r.dispose(); }
    assert.ok(t.leantrue < t.midtrue * 0.6 && t.lowtrue === t.midtrue && t.midtrue < t.hightrue * 0.6, JSON.stringify(t)); const far = createRider(l, { lod: 1 }); assert.ok(far.tris <= 12000 && far.drawCalls === 1, `lod1 ${far.tris}`); far.dispose();
  }
});
test('paketlerdeki giysi biçimleri düzgün: yönler ağın kendisine uyar, ters dönen köşe yok', () => {
  const oct = (a, b) => { let x = a, y = b; const z = 1 - Math.abs(a) - Math.abs(b), t = Math.max(-z, 0); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  for (const name of ['forma', 'pantolon', 'koruma', 'diz', 'kask', 'kaskb', 'kaskc', 'gozluk', 'ayak', 'eldiven', 'govde']) { const P = pack(name); for (const part in P.parts) for (const id of [null, ...(P.parts[part].alt || [])]) for (const level of [1, 2]) {
    const g = P.get(part, level), a = id && P.alt(part, level, id); if (!g || (id && !a)) continue; const n = g.nv, X = new Float64Array(n * 3), F = new Float64Array(n * 3); let bad = 0; if (a) for (let k = 0; k < n; k++) assert.ok(a.n[k * 8 + 6] > -128 && a.n[k * 8 + 7] > -128, `${part} ${id} yön taştı`);
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) X[k * 3 + j] = g.o[j] + g.u16[k * 12 + j] * g.s + (a ? a.d[k * 4 + j] * 2e-5 : 0);
    for (let i = 0; i < g.idx.length; i += 3) { const [A, B, C] = [g.idx[i] * 3, g.idx[i + 1] * 3, g.idx[i + 2] * 3], ux = X[B] - X[A], uy = X[B + 1] - X[A + 1], uz = X[B + 2] - X[A + 2], vx = X[C] - X[A], vy = X[C + 1] - X[A + 1], vz = X[C + 2] - X[A + 2]; for (const q of [A, B, C]) { F[q] += uy * vz - uz * vy; F[q + 1] += uz * vx - ux * vz; F[q + 2] += ux * vy - uy * vx; } }
    for (let k = 0; k < n; k++) { const N = a ? oct(a.n[k * 8 + 6] / 127, a.n[k * 8 + 7] / 127) : oct(g.i16[k * 12 + 4] / 32767, g.i16[k * 12 + 5] / 32767), l = Math.hypot(F[k * 3], F[k * 3 + 1], F[k * 3 + 2]); if (l && (F[k * 3] * N[0] + F[k * 3 + 1] * N[1] + F[k * 3 + 2] * N[2]) / l < 0) bad++; }
    if (process.env.SHOW && bad) console.log(name, part, id, level, `${bad}/${n}`); if (!process.env.SHOW) assert.ok(bad <= n * 0.05 + 2, `${name}.${part} ${id} düzey ${level}: ${bad}/${n} ters`);
  } }
});
test('kasktaki marka sürüşte de bütündür: yazının ve amblemin yaması resimde ayrıntılı ağdakiyle aynı yeri kaplar', () => {
  const yama = (P, part, level) => { const g = P.get(part, level), R = {}; for (let i = 0; i < g.idx.length; i += 3) { const v = [0, 1, 2].map(j => g.idx[i + j]), m = P.mats[g.raw[v[0] * 24 + 6]], [a, b, c] = v.map(k => [g.u16[k * 12 + 6] / 65535, g.u16[k * 12 + 7] / 65535]), r = R[m] ||= { alan: 0, kutu: [1, 1, 0, 0] }, q = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; if (q < 1e-7) continue; r.alan += q; for (const [x, y] of [a, b, c]) r.kutu = [Math.min(r.kutu[0], x), Math.min(r.kutu[1], y), Math.max(r.kutu[2], x), Math.max(r.kutu[3], y)]; } return R; };
  for (const [name, part, mats] of [['kask', 'rampa', ['label', 'amblem', 'shell']], ['kaskb', 'd4', ['label']], ['kaskb', 'transit', ['label']], ['kaskb', 'anayol', ['label']], ['kaskb', 'acik', ['label']], ['kaskc', 'hiz', ['shellB', 'shellD', 'shellE']], ['kaskc', 'onsoz', ['shellB', 'shellD', 'shellE']], ['kaskc', 'mahalle', ['shellB']]]) {
    const P = pack(name), ince = yama(P, part, 1), oyun = yama(P, part, 2); for (const m of mats) { const a = ince[m], b = oyun[m], k = b.alan / a.alan; assert.ok(a.alan > 1e-3 && k > 0.92 && k < 1.08 && b.kutu.every((q, i) => Math.abs(q - a.kutu[i]) < 0.02), `${part} ${m}: alan ${k.toFixed(2)}, kutu ${b.kutu.map(q => q.toFixed(2))} / ${a.kutu.map(q => q.toFixed(2))}`); }
  }
});
test('kumaş duruşa göre biçim değiştirir: sürüşte 0, ayakta 1', () => {
  const r = createRider(PRO_LOADOUT, { quality: { level: 'low' }, game: true }), b = createBike(PRO_LOADOUT, { lod: 1 }), cloth = r.group.children.find(m => m.name === 'surucu-kumas').geometry; assert.ok(cloth.attributes.aDur && cloth.attributes.aDurN, 'ayakta biçimi yok'); b.update({ dt: 0 });
  for (let i = 0; i < 60; i++) r.update(ride(b)); assert.equal(r.standing, 0); r.snap(); for (let i = 0; i < 60; i++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed: 0, run: false, turn: 0, grounded: true, vy: 0 }, speed: 0, look: 0, grounded: true, trick: null, crouch: 0, fore: 0, lean: 0, steer: 0, impact: 0, idle: true }); assert.ok(r.standing > 0.95, 'ayakta ' + r.standing); r.dispose(); b.dispose();
});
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
  for (const id of ['barspin', 'tailwhip', 'nohander', 'superman', 'cancan', 'nofoot', 'tabletop', 'xup', 'onehand', 'whip']) for (let i = 0; i < 80; i++) {
    const k = i < 40 ? Math.min(1, i / 11) : Math.max(0, 1 - (i - 40) / 11), spin = Math.min(1, i / 40) * Math.PI * 2; r.rig.pos.forEach((p, j) => prev[j].copy(p));
    b.update({ dt: 1 / 60, barspin: id === 'barspin' ? spin % (Math.PI * 2) : id === 'xup' ? k * 2 : 0, whip: id === 'tailwhip' ? spin % (Math.PI * 2) : 0, table: id === 'tabletop' ? k * 1.25 : 0, swing: id === 'whip' ? k * TURN : 0, steer: id === 'tabletop' ? layBar(k * 1.25) : id === 'whip' ? swingBar(k * TURN) : 0, crank: id === 'whip' ? swingCrank(0, k * TURN) : 0 }); r.update(ride(b, { grounded: false, airTime: 0.5, trick: k > 0 ? { id, k, swing: k * TURN } : null }));
    assert.ok(finite(r)); knees(r); if (id !== 'barspin' && id !== 'tailwhip') r.rig.pos.forEach((p, j) => assert.ok(p.distanceTo(prev[j]) < 0.26, `${id} kare ${i} kemik ${j} ${p.distanceTo(prev[j]).toFixed(2)}`));
  }
});
const stretch = (J, s, n = '') => { for (const [a, b, l] of [['S', 'E', L.upper], ['E', 'W', L.fore], ['H', 'K', L.thigh], ['K', 'A', L.shin]]) { const d = J[a][s].distanceTo(J[b][s]); assert.ok(d < l * 1.12, `${n} ${a}${b} uzadı: ${d.toFixed(3)}`); } };
test('ragdoll patlamaz, 5 saniyede durur, zeminde kalır', () => {
  const ground = world(), b = createBike(PRO_LOADOUT, { lod: 1 }); b.update({ dt: 0 });
  const cases = [[[0, 0, 0], [0, 0, 9], null], [[0, 4, 0], [2, -3, 12], { x: 6, y: 1, z: 2 }], [[3, 0.2, 2], [0, 1, 14], { x: 3, y: 0, z: 0 }], [[-4, 3.6, -2], [0, 0, 8], 5], [[0, 14, -20], [0, -8, -6], { x: -9, y: 4, z: 3 }], [[0, 0, 0], [0, 0, 0], null], [[0, 1, 0], [80, 60, -90], { x: 60, y: 0, z: 0 }], [[0, 1, 0], [NaN, 0, 0], null]];
  for (const [p, v, spin] of cases) {
    const r = createRider(PRO_LOADOUT, { lod: 1 }); r.update(ride(b)); const m = new Matrix4().makeRotationFromEuler(new Euler(0.2, 0.3, -0.4)).setPosition(...p); r.startRagdoll({ matrix: m, vel: new Vector3(...v), spin }); let t = 0, q;
    for (; t < 6; t += 1 / 60) { q = r.updateRagdoll(t % 0.3 < 0.02 ? 0.05 : 1 / 60, ground); assert.ok(finite(r), 'NaN'); if (q.settled) break; const J = r.rig.J; for (let s = 0; s < 2; s++) { stretch(J, s); } }
    assert.ok(q.settled, `durmadı ${p}`); assert.ok(q.y > ground.height(q.x, q.z, 1e9) - 0.6 && q.y < 14, `yükseklik ${q.y}`); r.stopRagdoll(); r.update(ride(b)); assert.ok(finite(r));
  }
});
test('merdivene, duvara ve yamaca savrulan bedenin kolu bacağı uzamaz', () => {
  const ground = world(), b = createBike(PRO_LOADOUT, { lod: 1 }), r = createRider(PRO_LOADOUT, { lod: 1 }), q = rng(77), of = (a, w) => q() * w + a; b.update({ dt: 0 });
  for (let n = 0; n < 260; n++) {
    r.stopRagdoll(); r.snap(); r.update(ride(b, { crouch: q() * 0.6 })); const p = [of(-8, 16), of(0, 4), of(-14, 24)], v = new Vector3(of(-4, 8), of(-4, 6), of(-2, 16)), spin = { x: of(-4, 14), y: of(-3, 6), z: of(-4, 8) }; p[1] += ground.height(p[0], p[2], 1e9);
    r.startRagdoll({ matrix: new Matrix4().makeRotationFromEuler(new Euler(q() - 0.5, q() * 6, q() * 1.4 - 0.7)).setPosition(...p), vel: v, spin });
    for (let t = 0; t < 6; t += 1 / 60) { if (r.updateRagdoll(t % 0.3 < 0.02 ? 0.05 : 1 / 60, ground).settled) break; for (let s = 0; s < 2; s++) stretch(r.rig.J, s, `kaza ${n}`); }
  }
});
test('düz zeminde kaza 2,5 saniyede durur, beden yere uzanır', () => {
  const g = new Ground(); g.setHeightmap({ x0: -80, z0: -80, cell: 2, nx: 81, nz: 81, data: new Float32Array(81 * 81) }); const b = createBike(PRO_LOADOUT, { lod: 1 }), r = createRider(PRO_LOADOUT, { lod: 1 }), q = rng(5); b.update({ dt: 0 });
  for (let n = 0; n < 25; n++) {
    r.snap(); r.update(ride(b, { crouch: q() * 0.6 })); const d = new Ragdoll(r.rig, { matrix: new Matrix4().makeRotationFromEuler(new Euler(q() * 2 - 1, q() * 6, q() * 1.6 - 0.8)).setPosition(0, q() * 2, 0), vel: new Vector3(q() * 6 - 3, q() * 2, q() * 10), spin: { x: q() * 10 - 3, y: q() * 4 - 2, z: q() * 6 - 3 } });
    let t = 0; for (; t < 6; t += 1 / 60) if (d.step(1 / 60, g).settled) break; assert.ok(t < 2.5, `kaza ${n}: ${t.toFixed(2)} sn`); assert.ok(d.pelvis.y < 0.3, `kaza ${n}: kalça havada ${d.pelvis.y.toFixed(2)}`);
  }
});
test('genç oran: baş ve ayak büyür, taban basılan yerde kalır, büyüme kareden kareye birikmez', () => {
  const r = createRider({ ...DEFAULT_LOADOUT, helmet: 'he_mahalle' }, { lod: 1 }), b = createBike(DEFAULT_LOADOUT, { lod: 1 }), M = new Matrix4(), v = new Vector3(), w = new Vector3(), at = i => M.fromArray(r.rig.skeleton.boneMatrices, i * 16), size = i => at(i).getMaxScaleOnAxis(); b.update({ dt: 0 });
  const olc = (head, label) => { for (const [i, k] of [[B.head, head], [B.lids, head], [B.neck, BIG.neck], [B.foot, BIG.foot], [B.toe + SIDE_N, BIG.foot], [B.chest, 1], [B.shin, 1]]) assert.ok(Math.abs(size(i) - k) < 1e-3, `${label} kemik ${i}: ${size(i)}`); };
  for (let i = 0; i < 90; i++) r.update(ride(b, { crouch: i / 90 })); olc(BIG.head, 'sürüş');
  for (const i of [B.foot, B.foot + SIDE_N]) { v.set(0, -0.1, 0).add(r.rig.bindPos[i]).applyMatrix4(at(i)); w.set(0, -0.1, 0).applyQuaternion(r.rig.quat[i]).add(r.rig.pos[i]); assert.ok(v.distanceTo(w) < 1e-3, 'taban kaydı ' + v.distanceTo(w)); }
  r.startRagdoll({ matrix: new Matrix4().setPosition(0, 1.5, 0), vel: new Vector3(3, 0, 3) }); for (let i = 0; i < 60; i++) r.updateRagdoll(1 / 60, world()); olc(BIG.head, 'düşüş'); r.stopRagdoll();
  r.apply({ ...DEFAULT_LOADOUT, helmet: 'he_dh' }); r.update(ride(b)); olc(BIG.full, 'tam kask');
});
test('kumaş hızla ve havada kabarır, dururken kıpırdamaz; plaka altında az kabarır', () => {
  const b = createBike(DEFAULT_LOADOUT, { lod: 1 }), o = { quality: { level: 'low' }, game: true }, r = createRider(DEFAULT_LOADOUT, o), kumas = q => q.group.children.find(m => m.name === 'surucu-kumas'), W = kumas(r).material.uniforms.uWind.value; b.update({ dt: 0 });
  r.update(ride(b, { speed: 0 })); assert.equal(W.y, 0); r.update(ride(b, { speed: 0, airTime: 0.6 })); assert.ok(W.y > 0.015); r.update(ride(b, { speed: 12 })); assert.ok(W.y > 0.03 && W.y < 0.05);
  const pay = q => { const { array: a, count: n } = kumas(q).geometry.attributes.aMix; let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, a[i * 4 + 2]); return m / 255; }; assert.ok(pay(r) > 0.9); assert.ok(pay(createRider({ ...DEFAULT_LOADOUT, armor: 'ar_gogus', pads: 'pa_sert' }, o)) < 0.25);
});

test('öz çekim: orta ayarda sürücü ayrıntılı giyinir, telefon inince eski ağına döner; düşük ayar değişmez', () => {
  const r = createRider(DEFAULT_LOADOUT, { quality: { level: 'mid' }, game: true }), play = r.tris; assert.equal(r.fine(true), true); assert.equal(r.fine(true), false); r.apply(DEFAULT_LOADOUT); assert.ok(r.tris > play * 1.8, r.tris + ' / ' + play); assert.equal(r.drawCalls, 2);
  assert.equal(r.fine(false), true); r.apply(DEFAULT_LOADOUT); assert.equal(r.tris, play); r.dispose();
  const low = createRider(DEFAULT_LOADOUT, { quality: { level: 'low' }, game: true }); assert.equal(low.fine(true), false); low.dispose();
});
