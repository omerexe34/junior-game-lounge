import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { Matrix4, Scene, Vector3 } from 'three';
import { createBus } from '../src/core/events.js';
import { Ground } from '../src/core/ground.js';
import { ITEMS, PRO_LOADOUT, byId, deriveStats } from '../src/data/catalog.js';
import { createAvatar } from '../src/game/avatar.js';
import { createBreakage } from '../src/game/kirik.js';
import { APART, HARD, PART, createHurt } from '../src/game/kirik-derece.js';
import { BONE } from '../src/models/bike-spec.js';
import { RULES, createPhysics } from '../src/game/physics.js';
import { createBike } from '../src/models/bike.js';
import { createRider } from '../src/models/rider.js';
import { createOtherPose } from '../src/game/other-pose.js';
import { SIZE, readState, writeState } from '../src/net/codec.js';
import { blankPose, poseOf } from '../src/net/pose.js';

const bikes = ITEMS.filter(i => i.slot === 'bike'), DT = 1 / 60, POSE = { dt: DT, steer: 0.3, crank: 0.4, wheelF: 1, wheelR: 2, compF: 0.1, compR: 0.1 };
/** 50 basamak: z 0'dan 15'e iner (ground.js'teki gibi: height teker merkezinin izini verir, basamağın kendisi solid'den okunur). */
const Y = 20, stair = { kind: 2, x: 0, z: 7.5, s: 0, c: -1, hd: 7.5, run: 0.3, rise: 0.16, steps: 50, yLow: Y - 8 };
const ground = { height(x, z, y, o) { const on = z > 0 && z < 15; if (o) o.solid = on ? stair : null; return z <= 0 ? Y : z >= 15 ? Y - 8 : Y - z / 0.3 * 0.16; }, normal: (x, z, y, n) => n.set(0, 1, 0), collide: (x, z, r, a, b, o) => { o.hit = false; } };
const floor = z => (z <= 0 ? Y : z >= 15 ? Y - 8 : stair.yLow + (Math.min(49, Math.floor((15 - z) / 0.3)) + 1) * 0.16), hurt = (grade, part, seed) => ({ grade, part, seed }), finite = m => m.elements.every(Number.isFinite);

test('derece darbenin sertliğinden: hafif düşüş kırmaz, dağılma sınırın çok üstünü ister ve arka arkaya gelmez', () => {
  const H = createHurt(), j = (v, how = 'wall', lim = 6.9, hs = 0) => H.judge(v, hs, how, PART.flat, lim, 3, 4).grade;
  assert.equal(j(3), 0); assert.equal(j(8.5), 0, 'düşüren en küçük darbe kırmaz'); assert.equal(j(HARD + 0.2), 1); assert.equal(j(HARD + 0.5), 0, 'hemen ardından yine kırılmaz'); assert.equal(j(HARD * 1.35), 2, 'çok daha sert vuran yine kırar');
  for (let i = 0; i < 4; i++) assert.ok(j(APART + 1) < 2, 'hemen ardından yine dağılmaz'); assert.equal(j(APART + 1), 2);
  const N = createHurt(), normal = v => N.judge(v, 0, 'wall', PART.front, 9.75, 0, 0).grade; assert.equal(normal(11.2), 0); assert.equal(normal(12), 1); assert.equal(N.judge(9, 0, 'side', PART.side, 9.75, 0, 0).grade, 0);
  const easy = v => createHurt().judge(v, 0, 'wall', PART.front, 14, 0, 0).grade; assert.equal(easy(14.2), 1, 'kolayda düşmek zordur, düşenin bisikleti hep bir şey yaşar'); assert.equal(easy(15.5), 1); assert.equal(easy(16.2), 2);
  const a = { ...createHurt().judge(10, 5, 'wall', PART.front, 7, 12.3, 45.6) }, b = createHurt().judge(10, 5, 'wall', PART.front, 7, 12.3, 45.6); assert.deepEqual(a, { ...b }); assert.ok(b.seed >= 0 && b.seed < 16);
});

test('her bisiklet her yanından kırılır, parçalar yere iner, kalkınca bütündür', () => {
  const vf = new Matrix4().setPosition(0, Y, -2), M = new Matrix4(), p = new Vector3();
  for (const { id } of bikes) {
    const bike = createBike({ bike: id, brakes: 'br_h4' }, { quality: { level: 'low' }, game: true }); bike.update(POSE); const whole = bike.bones.map(b => b.clone()), mesh = bike.group.children[0], K = createBreakage({ bike, ground });
    for (const grade of [1, 2]) for (const part of [0, 1, 2, 3]) for (const seed of [1, 6, 11]) {
      bike.update(POSE); K.start(vf, new Vector3(0.3, -4, 7), hurt(grade, part, seed)); assert.equal(K.grade, grade); let far = 0;
      for (let i = 0; i < 150; i++) { bike.update(POSE); K.update(DT, vf); for (const b of bike.bones) if (!finite(b)) assert.fail(`${id} ${grade} ${part} ${seed}`); if (K.lead) far = Math.max(far, K.star.z); }
      const off = K.pieces.filter(q => q.on), name = `${id} ${part} ${seed}`;
      if (grade === 1) { assert.equal(off.length, 0); assert.ok(['wheelF', 'wheelR', 'tyreF', 'tyreR'].filter(k => Math.abs(bike.hurt[k]) >= 0.08).length === 1, name + ' tek ve belirgin bir hasar yok'); }
      else {
        assert.ok(off.length >= 2 && K.lead.disc, name); assert.equal(K.lead.name, part === PART.tail ? 'wheelR' : 'wheelF'); assert.ok(far > 4, `${name} teker merdivenden yuvarlanmadı ${far.toFixed(1)}`); assert.equal(mesh.frustumCulled, false);
        for (const q of off) { assert.ok(q.pos.y > floor(q.pos.z) - 0.12, `${name} ${q.name} yere gömüldü ${(q.pos.y - floor(q.pos.z)).toFixed(2)}`); assert.ok(q.v.length() < 25 && q.pos.y < Y + 4, name + ' fırladı'); }
        for (const q of off) if (q.name === 'fork' || q.name === 'front') assert.ok(q.pos.distanceTo(p.set(0, bike.spec.head1[0], bike.spec.head1[1]).applyMatrix4(vf)) < 1.05, `${name} ${q.name} hortumundan koptu`);
        for (const q of off) { p.copy(q.com).applyMatrix4(M.multiplyMatrices(vf, bike.bones[q.bones[0]])); assert.ok(p.distanceTo(q.pos) < 1e-3, `${name} ${q.name} kemiği cisimle gitmedi`); }
      }
      K.end(); bike.update(POSE); bike.bones.forEach((b, i) => b.elements.forEach((v, k) => assert.ok(Math.abs(v - whole[i].elements[k]) < 1e-9, `${name} kemik ${i} yerine dönmedi`))); assert.ok(Object.values(bike.hurt).every(v => !v)); assert.equal(mesh.frustumCulled, true); assert.equal(K.grade, 0);
    }
    bike.dispose();
  }
});

test('144 Hz ekranda ve ağırlaşan zamanda teker her karede yürür', () => {
  const bike = createBike({ bike: bikes[0].id }, { quality: { level: 'low' }, game: true }), vf = new Matrix4().setPosition(0, Y, -9), was = new Vector3(); bike.update(POSE); const K = createBreakage({ bike, ground });
  for (const dt of [1 / 144, 0.32 / 144, 1 / 60, 1 / 30]) { K.start(vf, new Vector3(0, -2, 7), hurt(2, 0, 3)); K.update(dt, vf); let a = 0; for (let i = 0; i < 40; i++) { was.copy(K.star); K.update(dt, vf); const v = K.star.distanceTo(was) / dt; assert.ok(v > 2, `${dt} ${i} takıldı`); if (i) assert.ok(Math.abs(v - a) < 6, `${dt} ${i} ${v} ${a}`); a = v; } K.end(); }
});

test('kırılma kalkışı ne geciktirir ne yerini değiştirir', () => {
  const G = new Ground(), M = 41, IN = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false }; G.setHeightmap({ x0: -80, z0: -80, cell: 4, nx: M, nz: M, data: new Float32Array(M * M).fill(4) }, () => 'stone'); G.addStairs({ x: 0, z: 8, w: 8, d: 12, y0: 3, yLow: 4, yHigh: 9, steps: 30, yaw: Math.PI });
  const lo = { ...PRO_LOADOUT }, run = fragile => {
    const bus = createBus(), ph = createPhysics({ ground: G, bus, stats: () => deriveStats(lo), geo: () => byId[lo.bike].geo }), P = ph.player, A = createAvatar({ scene: new Scene(), ground: G, quality: { level: 'low' }, player: P, loadout: lo, cam: { yaw: 0 }, fx: { scrape() {}, sparks() {}, shards() {} }, isDemo: () => false }); let grade = -1; Object.assign(P.rules, RULES.normal);
    bus.on('crash', () => { A.fragile = fragile; A.startCrash(ph.matrix); grade = A.broken.grade; }); ph.place(0, 4, -10, 0, 8); ph.step(DT, IN); A.pose(DT); ph.crash('Landed too hard', 25, 0, 'land', PART.front, 0); for (let i = 0; i < 150; i++) { ph.step(DT, IN); A.pose(DT); } const at = [...P.pos.toArray(), P.yaw, P.crashT]; ph.respawn(1); A.pose(DT); assert.equal(P.mode, 'ride'); assert.equal(A.broken.grade, 0); assert.ok(!A.broken.pieces.some(p => p.on)); return { grade, at };
  };
  const a = run(true), b = run(false); assert.equal(a.grade, 2); assert.equal(b.grade, 0); assert.deepEqual(a.at, b.at);
});

test('kolayda gösteri yarıda kesilmez, ağırlaşan zaman kalkışı geciktirmez, dokunan hep hemen kalkar', async () => {
  const { makeWorld } = await import('./feel-world.mjs'), { createGame, DEFAULT_LOADOUT } = await import('./feel-bots.mjs'), W = makeWorld(), IN = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false };
  const run = (level, grade, slow, tap = 9) => {
    const g = createGame(W, { level }), P = g.P, A = createAvatar({ scene: new Scene(), ground: W.ground, quality: { level: 'low' }, player: P, loadout: DEFAULT_LOADOUT, cam: { yaw: 0 }, fx: { scrape() {}, sparks() {}, shards() {} }, isDemo: () => false }); g.bus.on('crash', () => { P.hurt.grade = grade; P.hurt.seed = 1; P.hurt.part = 0; A.startCrash(g.ph.matrix); A.heavy.begin(slow); }); g.ph.place(0, 59.8, -43, 0, 8); for (let i = 0; i < 20; i++) { g.ph.step(DT, IN); A.pose(DT); } P.pos.y += 0.4; g.ph.crash('x', 30, 0, 'wall', 0, 0);
    let t = 0; for (; t < 5; t += DT) { const dt = A.heavy.step(DT, DT); P.crashT += DT - dt; const key = { ...IN, jump: t > tap }; g.assist.update(dt); g.assist.filter(key, dt); g.ph.step(dt, IN); if (g.assist.recover(key, A.settled, A.risen, A.broken.grade > 1 ? A.broken.t : 9)) break; A.pose(dt); } return { t, seen: A.broken.t };
  };
  for (const slow of [false, true]) { const q = run('kolay', 2, slow); assert.ok(q.seen > 1.85 && q.t < 2.5, `kolay ${slow}: ${q.seen.toFixed(2)} sn görüldü, ${q.t.toFixed(2)} sn'de kalktı`); } assert.ok(run('kolay', 1, false).t < 1.7, 'bir parçası giden beklemez');
  for (const level of ['normal', 'pro']) { const a = run(level, 0, false).t, b = run(level, 2, false).t, c = run(level, 2, true).t; assert.ok(Math.abs(a - b) < 0.02, `${level} ${a} ${b}`); assert.ok(c - a < 0.2, `${level} ağır zamanda ${(c - a).toFixed(2)} sn geç`); }
  for (const level of ['kolay', 'normal', 'pro']) assert.ok(run(level, 2, true, 0.5).t < 0.6, level + ' dokununca kalkmadı');
});

test('havada burnunun üstüne dönen bisiklet basamağın içine girmez: ne sağlamı ne kırığı', () => {
  const G = new Ground(), M = 41, IN = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false }, p = new Vector3(), ax = new Vector3(), dn = new Vector3(), m = new Matrix4(), hit = {}; G.setHeightmap({ x0: -80, z0: -80, cell: 4, nx: M, nz: M, data: new Float32Array(M * M).fill(4) }, () => 'stone'); G.addStairs({ x: 0, z: 10, w: 12, d: 20, y0: 3, yLow: 4, yHigh: 14, steps: 60, yaw: Math.PI });
  const step = (x, z, y) => { const h = G.height(x, z, y, hit), q = hit.solid; return q?.kind === 2 ? q.yLow + (Math.min(q.steps - 1, Math.max(0, Math.floor(((x - q.x) * q.s + (z - q.z) * q.c + q.hd) / q.run))) + 1) * q.rise : h; }, lo = { ...PRO_LOADOUT };
  for (const grade of [0, 1, 2]) for (const v of [6, 9]) for (const lean of [-0.2, 0.2]) {
    const ph = createPhysics({ ground: G, bus: createBus(), stats: () => deriveStats(lo), geo: () => byId[lo.bike].geo }), P = ph.player, A = createAvatar({ scene: new Scene(), ground: G, quality: { level: 'low' }, player: P, loadout: lo, cam: { yaw: 0 }, fx: { scrape() {}, sparks() {}, shards() {} }, isDemo: () => false }); Object.assign(P.rules, RULES.normal);
    ph.place(0, 14, 1, 0, v); P.pos.y += 1.4; P.lean = lean; A.pose(DT); ph.crash('x', 9, 0, 'land', PART.front, 0); Object.assign(P.hurt, { grade, part: 0, seed: 3 }); A.startCrash(ph.matrix); let low = 9, tip = 0;
    for (let i = 0; i < 100; i++) {
      ph.step(DT, IN); A.pose(DT); if (P.mode !== 'crash') break; tip = Math.min(tip, P.pitch); A.vf.updateMatrixWorld(true); const W = A.vf.matrixWorld, q = A.bike.points, see = () => { low = Math.min(low, p.y - step(p.x, p.z, P.pos.y + 1.2)); };
      for (const [c, b, r, off] of [[q.axleF, BONE.steer, A.bike.spec.R, A.broken.front || A.broken.head], [q.axleR, BONE.frame, A.bike.spec.Rr, A.broken.rear]]) { if (off) continue; m.multiplyMatrices(W, A.bike.bones[b]); ax.setFromMatrixColumn(m, 0).normalize(); dn.set(0, -1, 0).addScaledVector(ax, ax.y).normalize(); p.copy(c).applyMatrix4(W).addScaledVector(dn, r * 0.95); see(); }
      if (!A.broken.head) for (const c of [q.gripL, q.gripR]) { p.copy(c).applyMatrix4(W); see(); } p.copy(q.seat).applyMatrix4(W); see();
    }
    assert.ok(tip < -0.9, 'sınama burnunun üstüne düşürmüyor'); assert.ok(low > -0.2, `derece ${grade} hız ${v}: ${low.toFixed(2)} m gömüldü`);
  }
});

test('odadaki arkadaşın devrilen bisikleti de basamağa gömülmez (ağdan gelen durumla)', () => {
  const G = new Ground(), M = 41, IN = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false }, p = new Vector3(), m = new Matrix4(), hit = {}; G.setHeightmap({ x0: -80, z0: -80, cell: 4, nx: M, nz: M, data: new Float32Array(M * M).fill(4) }, () => 'stone'); G.addStairs({ x: 0, z: 10, w: 12, d: 20, y0: 3, yLow: 4, yHigh: 14, steps: 60, yaw: Math.PI });
  const step = (x, z, y) => { const h = G.height(x, z, y, hit), q = hit.solid; return q?.kind === 2 ? q.yLow + (Math.min(q.steps - 1, Math.max(0, Math.floor(((x - q.x) * q.s + (z - q.z) * q.c + q.hd) / q.run))) + 1) * q.rise : h; }, lo = { ...PRO_LOADOUT }, o = { quality: { level: 'low' }, game: true }, pair = { bike: createBike(lo, o), rider: createRider(lo, o) }, geo = pair.bike.group.children[0].geometry, pos = geo.attributes.position, mix = geo.attributes.aMix;
  for (const grade of [0, 2]) for (const v of [6, 9]) for (const lean of [-0.2, 0.2]) {
    const ph = createPhysics({ ground: G, bus: createBus(), stats: () => deriveStats(lo), geo: () => byId[lo.bike].geo }), P = ph.player, w = createBreakage({ ground: G, few: true }), A = createOtherPose({ ground: G, deck: G, wrecks: { on: true, list: [w] } }), V = blankPose(), see = () => { poseOf(P, V); V.speed = P.speed; V.x = P.pos.x; V.y = P.pos.y; V.z = P.pos.z; A.place(V, DT, true, lo.bike); A.pose(V, DT, true, true); }; Object.assign(P.rules, RULES.normal); A.use(pair);
    ph.place(0, 14, 1, 0, v); for (let i = 0; i < 10; i++) { ph.step(DT, IN); see(); } P.pos.y += 0.8; P.lean = lean; ph.crash('x', 9, 0, 'land', PART.front, 0); Object.assign(P.hurt, { grade, part: 0, seed: 3 }); let low = 9;
    for (let i = 0; i < 100 && P.mode === 'crash'; i++) {
      ph.step(DT, IN); see(); if (i % 4) continue; const off = new Set(w.pieces.filter(q => q.on).flatMap(q => q.bones)), B = pair.bike.bones.map(b => new Matrix4().multiplyMatrices(A.vf, b));
      for (let k = 0; k < pos.count; k += 5) { const b = mix.getZ(k); if (off.has(b) || !B[b]) continue; p.set(pos.getX(k) * 1.5, pos.getY(k) * 1.5, pos.getZ(k) * 1.5).applyMatrix4(B[b]); low = Math.min(low, p.y - step(p.x, p.z, P.pos.y + 1.2)); }
    }
    assert.equal(w.grade, grade); assert.ok(low > -0.2 && low < 0.1, `derece ${grade} hız ${v}: ${low.toFixed(2)} m gömüldü`); A.release();
  }
});

test('kırılma karede nesne kurmaz (kalan birkaç yüz bayt, işlevlerin döndürdüğü sayılardır), sahneye bir şey eklemez', () => {
  const bike = createBike({ bike: bikes[0].id }, { quality: { level: 'low' }, game: true }); bike.update(POSE); const K = createBreakage({ bike, ground }), vf = new Matrix4().setPosition(0, Y, -2), v = new Vector3(0, -4, 7), n = bike.group.children.length, run = k => { for (let i = 0; i < k; i++) { if (i % 600 === 0) K.start(vf, v, hurt(2, 0, i / 600 & 15)); K.update(DT, vf); } };
  run(6000); setFlagsFromString('--expose-gc'); runInNewContext('gc')(); const a = process.memoryUsage().heapUsed; run(6000); const b = (process.memoryUsage().heapUsed - a) / 6000; assert.ok(b < 4096, `karede ${b.toFixed(0)} bayt`); assert.equal(bike.group.children.length, n);
});

test('arkadaşa giden durum kırılmayı taşır, ileti boyu değişmez', () => {
  const b = new Uint8Array(SIZE), P = { mode: 'crash', pos: { x: 1, y: 2, z: 3 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, turn: 0, pitch: 0, lean: 1, steer: 0, slip: 0, crouch: 0.4, manual: 0, trick: null, compF: 0, compR: 0, stair: { k: 0 }, skid: 0, brake: 0, walk: {}, speed: 0 };
  for (const grade of [0, 1, 2]) for (const part of [0, 1, 2, 3]) for (const seed of [0, 7, 15]) { P.hurt = { grade, part, seed }; writeState(poseOf(P, blankPose()), b); const s = readState(b, 0, 0), c = Math.round(s.k * 15); assert.deepEqual([c & 3, c >> 2, Math.round(s.crouch * 15), s.manual, s.trick], [grade, part, seed, 0, null]); }
});

test('matematik adları alınmadan kullanılmaz (main.js sınamalarda çalışmaz: eksik ad ancak oyuncu düşünce ortaya çıkardı)', () => {
  const names = [...readFileSync('src/core/math.js', 'utf8').matchAll(/export (?:const|function) (\w+)/g)].map(m => m[1]); assert.ok(names.includes('smooth'));
  const s = readFileSync('src/main.js', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/ .*/g, ''), taken = s.match(/import \{([^}]*)\} from '\.\/core\/math\.js'/)[1].split(',').map(q => q.trim()); for (const n of names) if (new RegExp(`(?<![.\\w$])${n}\\(`).test(s)) assert.ok(taken.includes(n), `${n} alınmamış`);
});
