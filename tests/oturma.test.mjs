// Bankta oturma: dünyanın bütün oturaklarında robot oturur ve kalkar; duvara girmez, düşmez; kamera hiçbir şeyin içinde kalmaz.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { makeWorld, IN } from './feel-world.mjs'; import { createBus } from '../src/core/events.js'; import { createPhysics } from '../src/game/physics.js'; import { DEFAULT_LOADOUT, byId, deriveStats } from '../src/data/catalog.js';
import { createOturma } from '../src/game/oturma.js'; import { ACTS, HIP, act, createSit, sitting } from '../src/models/sit.js'; import { Pose } from '../src/models/rider-pose.js'; import { B as BONES, Rig, SIDE_N } from '../src/models/rider-rig.js';
import { blankPose, poseOf, same } from '../src/net/pose.js';

const { ground, world } = makeWorld(), DT = 1 / 60, st = deriveStats(DEFAULT_LOADOUT);
/** Oyunun ekransız hâli: gerçek fizik, gerçek kamera hesabı. */
function game({ people = [], riders = [] } = {}) {
  const bus = createBus(), ph = createPhysics({ ground, bus, stats: () => st, geo: () => byId[DEFAULT_LOADOUT.bike].geo }), P = ph.player, camera = new THREE.PerspectiveCamera(60, 844 / 390), view = {}, cam = { snaps: 0, snap() { this.snaps++; } }, said = []; bus.on('sit', e => said.push(e.what));
  const cues = { n: 0, list: Array.from({ length: 4 }, () => ({})) }, life = { walkers: { list: people }, cues }, avatar = { rider: { group: { visible: true } } }, others = { list: riders.map(r => ({ r })) };
  const S = createOturma({ camera, ground, world, life, player: P, ph, avatar, cam, bus, view, tel: null, others: () => others, room: () => false });
  const G = { S, P, ph, camera, view, cues, said, others, tick(inp = {}) { const i = IN(inp); if (S.on) S.step(DT, i); else ph.step(DT, i, 0); camera.position.set(P.pos.x - Math.sin(P.yaw) * 3, P.pos.y + 2, P.pos.z - Math.cos(P.yaw) * 3); if (S.on) S.look(DT, DT); }, run(sec, inp, stop) { for (let t = 0; t < sec; t += DT) { G.tick(inp); if (stop?.()) return t; } return sec; },
    walk(x, y, z, yaw) { S.off(); ph.place(x, y, z, yaw, 0); ph.step(DT, IN(), 0); assert.ok(ph.dismount()); P.pos.set(x, y, z); P.yaw = yaw; P.walk.speed = 0; } };
  return G;
}
/** Oturağın önünde, bir adım ötede yürünebilen bir yer. */
function start(S, q) { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); for (const [f, u] of [[0.8, 0.3], [0.8, -0.3], [0.3, 0.5], [0.3, -0.5], [0.1, 0.1], [0, 0]]) { const x = q.sx + s * f + c * u, z = q.sz + c * f - s * u, y = ground.height(x, z, q.sy + 0.3); if (Math.abs(y - q.sy) < 0.2 && S.seats.way(q, { x, y, z })) return { x, y, z }; } return null; }

const G = game(), good = G.S.seats.all.filter(q => G.S.seats.check(q));
test('oturaklar kitin kendisinden gelir: her tür var, çoğu kullanılır', () => {
  const kinds = new Set(good.map(q => q.tip)); for (const k of ['bank', 'masa', 'duvar', 'balya', 'tribun']) assert.ok(kinds.has(k), k); assert.ok(good.length > 500, good.length + ' yer'); assert.ok(good.filter(q => q.tip === 'bank').length > 60);
});
test('robot dünyanın her oturağına oturur ve kalkar: duvara girmez, düşmez, kamera açıkta kalır', () => {
  const bad = [], col = {}; let sat = 0, eyes = 0; for (const q of good) {
    const a = start(G.S, q), id = `${q.tip} ${q.x.toFixed(1)} ${q.y.toFixed(1)} ${q.z.toFixed(1)}`; if (!a) { bad.push(id + ' önüne varılmıyor'); continue; } G.walk(a.x, a.y, a.z, Math.atan2(q.x - a.x, q.z - a.z)); if (!G.S.begin(q)) { bad.push(id + ' başlamadı'); continue; }
    let low = 9; const t = G.run(5, {}, () => { low = Math.min(low, G.P.pos.y - q.sy); return G.S.seated && G.S.sit.k >= 1; }); if (!G.S.seated) { bad.push(id + ' oturamadı ' + G.S.phase); continue; } if (t > 4.2) bad.push(id + ' uzun sürdü ' + t.toFixed(1)); if (low < -0.3) bad.push(id + ' çöktü ' + low.toFixed(2)); sat++;
    assert.ok(Math.hypot(G.P.pos.x - q.x, G.P.pos.z - q.z) < HIP + 0.02); const near = (world.seyirci || []).filter(p => Math.hypot(p.x - q.x, p.z - q.z) < 5 && Math.hypot(p.x - q.x - Math.sin(q.yaw) * 0.1, p.z - q.z - Math.cos(q.yaw) * 0.1) > 0.42); for (const yaw of [0, 0.7, -0.7, 1.6, -1.6, 2.8]) for (const pitch of [0, -0.5, 0.5]) { G.S.eye.yaw = q.yaw + yaw; G.S.eye.pitch = pitch; G.run(0.5); const c = G.camera.position; eyes++; for (const b of world.calilar) if (b.y + b.h > c.y + 0.02 && b.y < c.y && Math.hypot(b.x - c.x, b.z - c.z) < b.r * 0.9 && Math.hypot(b.x - q.x, b.z - q.z) > b.r + 0.1) bad.push(`${id} kamera çalıda ${yaw} ${pitch}`); for (const b of near) if (b.y + 1.75 > c.y && b.y < c.y && Math.hypot(b.x - c.x, b.z - c.z) < 0.36) bad.push(`${id} kamera seyircide ${yaw} ${pitch}`); { const e = [q.x + Math.sin(q.yaw) * 0.1, q.sy + q.h + 0.78, q.z + Math.cos(q.yaw) * 0.1], v = [c.x - e[0], c.y - e[1], c.z - e[2]], l = Math.hypot(...v); if (l > 0.4 && Math.min(ground.ray(...e, v[0] / l, v[1] / l, v[2] / l, l, 0.16), ground.shade(...e, v[0] / l, v[1] / l, v[2] / l, l)) < l - 0.02) bad.push(`${id} kamerayla arasında duvar ya da tente ${yaw} ${pitch}`); } if (ground.inside(c.x, c.y, c.z) || c.y < ground.height(c.x, c.z, c.y + 0.1) + 0.05) bad.push(`${id} kamera içeride ${yaw} ${pitch}`); }
    G.S.stand(); G.run(2, {}, () => !G.S.on); if (G.S.on) { bad.push(id + ' kalkamadı'); continue; } const y = G.P.pos.y; G.run(0.4); ground.collide(G.P.pos.x, G.P.pos.z, 0.2, G.P.pos.y + 0.4, G.P.pos.y + 1.7, col); if (Math.abs(G.P.pos.y - y) > 0.12 || !G.P.walk.grounded) bad.push(id + ' kalkınca düştü'); if (col.hit) bad.push(id + ' kalkınca duvarda');
  } console.log(`oturulan ${sat}, bakılan yön ${eyes}, kusur ${bad.length}`); assert.deepEqual(bad.slice(0, 12), []);
});
test('öneri yalnız yanında ve boşken çıkar; dolu yerin yanındaki boş yarı önerilir', () => {
  const q = good.find(o => o.tip === 'bank' && good.some(p => p !== o && Math.hypot(p.x - o.x, p.z - o.z) < 0.9) && start(G.S, o)), a = start(G.S, q); G.walk(a.x, a.y, a.z, q.yaw + Math.PI); G.S.scan(1); const first = G.S.offer; assert.ok(first);
  const w = [{ x: first.x, y: first.sy, z: first.z, gone: false }], H = game({ people: w }); H.walk(a.x, a.y, a.z, q.yaw + Math.PI); for (let i = 0; i < 6; i++) H.S.scan(1); /* çağrıda bir yeni yer ölçülür */ assert.notEqual(H.S.offer && H.S.offer.x, first.x, 'dolu yer önerilmez'); assert.ok(H.S.offer, 'yanındaki boş yarı önerilir'); assert.ok(Math.hypot(H.S.offer.x - first.x, H.S.offer.z - first.z) < 1);
  G.walk(a.x + Math.sin(q.yaw) * 4, a.y, a.z + Math.cos(q.yaw) * 4, 0); G.S.scan(1); assert.ok(!G.S.offer || G.S.offer !== q);
});
test('bisikletin üstünden de oturulur: durur, iner, bisiklet olduğu yerde kalır', () => {
  let n = 0; for (const q of good.filter(o => o.tip === 'bank')) { const a = start(G.S, q); if (!a) continue; G.S.off(); G.ph.place(a.x + Math.sin(q.yaw) * 0.5, a.y, a.z + Math.cos(q.yaw) * 0.5, q.yaw + 1.57, 0.4); G.ph.step(DT, IN(), 0); if (!G.S.scan(1)) continue; const b = G.P.pos.clone(); if (!G.S.prompt.run()) continue; G.run(5, {}, () => G.S.seated); assert.ok(G.S.seated); assert.ok(G.P.bikePos.distanceTo(b) < 0.8); n++; } assert.ok(n > 20, n + ' bank');
});
test('çubuk ya da düğme kaldırır; yürürken çubuk vazgeçirir; ışınlanınca biter', () => {
  const q = good.find(o => o.tip === 'bank' && start(G.S, o)), a = start(G.S, q), sit = () => { G.walk(a.x, a.y, a.z, q.yaw); G.S.begin(q); G.run(5, {}, () => G.S.sit.k >= 1); }; sit(); G.run(0.3, { moveY: 1 }); assert.equal(G.S.phase, 'rise'); G.run(1.5); assert.equal(G.S.on, false); assert.equal(G.P.crouch, 0);
  G.walk(a.x + Math.sin(q.yaw), a.y, a.z + Math.cos(q.yaw), q.yaw); G.S.begin(q); G.run(0.7, { steer: 1 }); assert.equal(G.S.on, false); sit(); G.P.pos.x += 30; G.run(0.1); assert.equal(G.S.on, false); assert.equal(G.view.seat, null);
});
test('alkış: bir dokunuş, bir ses; tavrı ağdan aynen geçer', () => {
  const q = good.find(o => o.tip === 'bank' && start(G.S, o)), a = start(G.S, q); G.cues.n = 0; G.walk(a.x, a.y, a.z, q.yaw); G.S.begin(q); G.run(5, {}, () => G.S.sit.k >= 1); const A = poseOf(G.P, blankPose()); G.S.clap(); G.S.clap(); G.run(0.2); assert.equal(G.cues.n, 1); const B = poseOf(G.P, blankPose()); assert.equal(Math.round(B.crouch * 15), act.clap); assert.equal(B.mode, 'walk'); assert.ok(!same(A, B), 'duran oyuncunun yeni tavrı yollanır'); G.run(3); assert.notEqual(G.S.code, act.clap); assert.ok(ACTS.length < 15);
});
test('izleme: arkadaş izlenir, kaydırınca sıradaki; giden bırakılır', () => {
  const q = good.find(o => o.tip === 'bank' && start(G.S, o)), a = start(G.S, q), R = (name, d) => ({ name, id: name, track: { shown: 1, view: { x: q.x + Math.sin(q.yaw) * d, y: q.sy, z: q.z + Math.cos(q.yaw) * d, vx: 0, vy: 0, vz: 0, mode: 'ride', hidden: false, fresh: false } } }), H = game({ riders: [R('Ada', 12), R('Mert', 20)] }); H.walk(a.x, a.y, a.z, q.yaw); H.S.begin(q); H.run(5, {}, () => H.S.sit.k >= 1);
  H.S.watch(); assert.equal(H.S.target.name, 'Ada'); H.run(2); assert.ok(H.S.eye.zoom > 1.2, 'yaklaşır'); H.S.next(1); assert.equal(H.S.target.name, 'Mert'); H.others.list.pop(); H.run(2.5); assert.equal(H.S.target.name, 'Ada'); H.S.watch(); assert.equal(H.S.watching, false); H.run(1.2); assert.equal(H.view.star, null); assert.ok(Math.abs(H.view.zoom - 1) < 0.05);
});
test('duruş: kalça oturakta, ayaklar yerde, avuçlar uylukta; hiçbir karede sıçramaz', () => {
  for (const [h, back] of [[0.46, 1], [0.6, 0], [0.4, 0]]) { const rig = new Rig(), pose = new Pose(rig), sit = createSit(), rp = { dt: DT, mode: 'walk', walk: { speed: 0, grounded: true, turn: 0, vy: 0 }, sit: null }; sit.h = h; sit.back = back; let step = 0; const was = new THREE.Vector3(), foot = new THREE.Vector3();
    for (let i = 0; i < 60; i++) pose.update(rp); was.copy(rig.pos[4]); rp.sit = sit; const go = (sec, on, code) => { for (let t = 0; t < sec; t += DT) { sit.update(DT, on, code); pose.update(rp); step = Math.max(step, was.distanceTo(rig.pos[4])); was.copy(rig.pos[4]); } };
    go(2.5, true, act.rest); for (let s = 0; s < 2; s++) { assert.ok(Math.abs(rig.J.A[s].y - 0.088) < 0.03, 'ayak yerde ' + rig.J.A[s].y.toFixed(3)); { const u = rig.J.K[s].clone().sub(rig.J.H[s]).normalize(), w = rig.J.W[s].clone().sub(rig.J.H[s]), f = w.dot(u), up = w.addScaledVector(u, -f).length(); assert.ok(up > 0.1 && up < 0.125, 'avuç uylukta ' + up.toFixed(3)); assert.ok(f > 0.15 && f < 0.3); const along = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.quat[BONES.hand + s * SIDE_N]).dot(u); assert.ok(along > 0.95, 'el uyluk boyunca yatar ' + along.toFixed(2)); } assert.ok(rig.J.K[s].y > Math.min(h, 0.5) - 0.04, 'diz ' + rig.J.K[s].y.toFixed(2)); } assert.ok(Math.abs(rig.pos[0].y - h - 0.1) < 0.03);
    for (const c of ACTS) go(4, true, act[c]); go(1.6, false, act.rest); assert.ok(step < 0.05, 'baş bir karede ' + step.toFixed(3)); }
});
test('oturanın karesi yürüyenin karesinden çok çöp üretmez', { skip: !globalThis.gc }, () => {
  const q = good.find(o => o.tip === 'bank' && start(G.S, o)), a = start(G.S, q), inp = IN(), ray = ground.ray; ground.ray = (a, b, c, d, e, f, max) => max; // ışın takip kamerasınınkiyle aynıdır, burada sorulan oturmanın kendisi
  const least = f => { for (let i = 0; i < 9000; i++) f(); let more = 1e9; for (let k = 0; k < 4; k++) { gc(); const h = process.memoryUsage().heapUsed; for (let i = 0; i < 4000; i++) f(); more = Math.min(more, process.memoryUsage().heapUsed - h); } return more / 4000; };
  G.walk(a.x, a.y, a.z, q.yaw); const walk = least(() => G.ph.step(DT, inp, 0)); G.S.begin(q); G.run(5, {}, () => G.S.sit.k >= 1); const sit = least(() => { G.S.step(DT, inp); G.S.look(DT, DT); }); ground.ray = ray; console.log(`karede bayt: yürürken ${walk.toFixed(0)}, otururken ${sit.toFixed(0)}`); assert.ok(sit < Math.max(walk, 1200));
});
test('arkadaş oturanı doğru yerde ve tavırda görür; eski sürümün yayanı ayakta kalır', async () => {
  const { readState, writeState } = await import('../src/net/codec.js'), { createOtherPose } = await import('../src/game/other-pose.js'); const { createFarRider } = await import('../src/models/far-model.js'); const { finish } = await import('../src/core/slice.js'); const { loadoutOf } = await import('../src/net/wear.js');
  const q = good.find(o => o.tip === 'bank' && start(G.S, o)), a = start(G.S, q); G.walk(a.x, a.y, a.z, q.yaw); G.S.begin(q); G.run(5, {}, () => G.S.sit.k >= 1); G.S.code = act.rest; G.run(0.1); const far = createFarRider({ quality: { level: 'mid' } }); finish(far.dressing(loadoutOf({}))); const pose = createOtherPose({ ground, deck: ground }), s = poseOf(G.P, blankPose()), v = { ...s, speed: 0, fresh: false, hidden: false, pedal: false, stairs: false, skid: false }; pose.use(far);
  const b = new Uint8Array(26), o = blankPose(); writeState(s, b, 0); readState(b, 0, s.t, o); assert.equal(Math.round(o.crouch * 15), act.rest); assert.equal(o.mode, 'walk');
  const run = (sec, code) => { v.crouch = code / 15; for (let t = 0; t < sec; t += DT) { pose.place(v, DT, true, 'marti'); pose.pose(v, DT, true, true); if (pose.clap) claps++; } return far.rider.rig.pos[0].y; }; let claps = 0;
  const up = run(1, 0); assert.ok(up > 0.8 && !pose.rp.sit, 'ayakta ' + up); const low = run(2.5, act.rest); assert.ok(Math.abs(low - q.h - 0.1) < 0.05, 'kalça ' + low.toFixed(2)); assert.equal(pose.rp.sit.back, 1); run(1.5, act.clap); assert.equal(claps, 1); assert.equal(pose.rp.sit.hand, act.clap); assert.ok(run(2, 0) > 0.8); v.x += 8; pose.reset(); run(1, act.rest);
});
test('kimse sürmüyorken de izlenecek biri vardır: bankların beşte dördünden bir atlayış görünür', async () => {
  const { createStunt } = await import('../src/game/telefon-dublor.js'), K = createStunt({ ground, world }), L = good.filter(q => q.tip === 'bank'), n = L.filter(q => K.seen({ x: q.x + Math.sin(q.yaw) * 0.1, y: q.y + 0.78, z: q.z + Math.cos(q.yaw) * 0.1 })).length; console.log(`atlayış gören bank: ${n} / ${L.length}`); assert.ok(n > L.length * 0.75);
});
test('telefon banktan da ayakta da çalışır: her karesi hesaplanır, göz oturanın boyundadır', async () => {
  const { createTelefon } = await import('../src/game/telefon.js'); globalThis.innerWidth ??= 844; globalThis.innerHeight ??= 390; const camera = new THREE.PerspectiveCamera(60, 844 / 390), H = game(), group = new THREE.Group(), avatar = { bike: { lite: true }, rider: { group } }, input = { state: { jump: false }, lookX: 0, lookY: 0, zoom: 1 };
  const T = createTelefon({ scene: new THREE.Scene(), camera, ground, world, life: { walkers: { list: [] } }, quality: { level: 'mid' }, player: H.P, ph: H.ph, input, avatar, cam: { snap() {} }, bus: createBus(), view: H.view, stage: {}, album: { ready: Promise.resolve(), list: [] }, sound() {}, draw() {}, others: () => null, friends: () => null, moveTo() {}, place: () => '' });
  const q = good.find(o => o.tip === 'bank' && start(G.S, o)), a = start(G.S, q), shoot = () => { assert.ok(T.open()); for (let t = 0; t < 1.6; t += DT) T.update(DT, DT); assert.equal(T.phase, 'lens'); const y = camera.position.y; T.close(); for (let t = 0; t < 0.6; t += DT) T.update(DT, DT); assert.equal(T.phase, 'off'); return y; };
  H.walk(a.x, a.y, a.z, q.yaw); const up = shoot() - H.P.pos.y; H.S.begin(q); H.run(5, {}, () => H.S.sit.k >= 1); const low = shoot() - H.P.pos.y; assert.ok(Math.abs(up - 1.5) < 0.1, 'ayakta ' + up.toFixed(2)); assert.ok(Math.abs(low - q.h - 0.72) < 0.1, 'oturan ' + low.toFixed(2)); assert.ok(H.S.seated);
});
