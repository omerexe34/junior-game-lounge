import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { ITEMS } from '../src/data/catalog.js';
import { createBreakage } from '../src/game/kirik.js';
import { APART, HARD, PART, createHurt } from '../src/game/kirik-derece.js';
import { BONE } from '../src/models/bike-spec.js';
import { createBike } from '../src/models/bike.js';
import { SIZE, readState, writeState } from '../src/net/codec.js';
import { blankPose, poseOf } from '../src/net/pose.js';

const bikes = ITEMS.filter(i => i.slot === 'bike'), DT = 1 / 60, POSE = { dt: DT, steer: 0.3, crank: 0.4, wheelF: 1, wheelR: 2, compF: 0.1, compR: 0.1 };
/** 50 basamak: z 0'dan 15'e iner (ground.js'teki gibi: height teker merkezinin izini verir, basamağın kendisi solid'den okunur). */
const Y = 20, stair = { kind: 2, x: 0, z: 7.5, s: 0, c: -1, hd: 7.5, run: 0.3, rise: 0.16, steps: 50, yLow: Y - 8 };
const ground = { height(x, z, y, o) { const on = z > 0 && z < 15; if (o) o.solid = on ? stair : null; return z <= 0 ? Y : z >= 15 ? Y - 8 : Y - z / 0.3 * 0.16; }, normal: (x, z, y, n) => n.set(0, 1, 0), collide: (x, z, r, a, b, o) => { o.hit = false; } };
const floor = z => (z <= 0 ? Y : z >= 15 ? Y - 8 : stair.yLow + (Math.min(49, Math.floor((15 - z) / 0.3)) + 1) * 0.16), hurt = (grade, part, seed) => ({ grade, part, seed }), finite = m => m.elements.every(Number.isFinite);

test('derece darbenin sertliğinden: hafif düşüş kırmaz, dağılma sınırın çok üstünü ister ve arka arkaya gelmez', () => {
  const H = createHurt(), j = (v, how = 'land', lim = 8, hs = 0) => H.judge(v, hs, how, PART.flat, lim, 3, 4).grade;
  assert.equal(j(3), 0); assert.equal(j(HARD - 0.2, 'wall', 6.9), 0); assert.equal(j(HARD + 0.5, 'wall', 6.9), 1); assert.equal(j(APART + 0.1), 2);
  for (let i = 0; i < 4; i++) assert.equal(j(APART + 1), 1, 'hemen ardından yine dağılmaz'); assert.equal(j(APART + 1), 2);
  const K = createHurt(), easy = v => K.judge(v, 0, 'wall', PART.front, 14, 0, 0).grade; assert.equal(easy(14.2), 1, 'kolayda düşmek zordur, düşenin bisikleti hep bir şey yaşar'); assert.equal(easy(15.5), 1); assert.equal(easy(16.2), 2);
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
      if (grade === 1) { assert.equal(off.length, 0); assert.ok(['wheelF', 'wheelR', 'tyreF', 'tyreR', 'bar'].some(k => bike.hurt[k]), name + ' hiçbir şey bozulmadı'); }
      else {
        assert.ok(off.length >= 2 && K.lead.disc, name); assert.equal(K.lead.name, part === PART.tail ? 'wheelR' : 'wheelF'); assert.ok(far > 4, `${name} teker merdivenden yuvarlanmadı ${far.toFixed(1)}`); assert.equal(mesh.frustumCulled, false);
        for (const q of off) { assert.ok(q.pos.y > floor(q.pos.z) - 0.12, `${name} ${q.name} yere gömüldü ${(q.pos.y - floor(q.pos.z)).toFixed(2)}`); assert.ok(q.v.length() < 25 && q.pos.y < Y + 4, name + ' fırladı'); }
        for (const q of off) { p.copy(q.com).applyMatrix4(M.multiplyMatrices(vf, bike.bones[q.bones[0]])); assert.ok(p.distanceTo(q.pos) < 1e-3, `${name} ${q.name} kemiği cisimle gitmedi`); }
      }
      K.end(); bike.update(POSE); bike.bones.forEach((b, i) => b.elements.forEach((v, k) => assert.ok(Math.abs(v - whole[i].elements[k]) < 1e-9, `${name} kemik ${i} yerine dönmedi`))); assert.ok(Object.values(bike.hurt).every(v => !v)); assert.equal(mesh.frustumCulled, true); assert.equal(K.grade, 0);
    }
    bike.dispose();
  }
});

test('kırılma karede bellek istemez, sahneye bir şey eklemez', () => {
  const bike = createBike({ bike: bikes[0].id }, { quality: { level: 'low' }, game: true }); bike.update(POSE); const K = createBreakage({ bike, ground }), vf = new Matrix4().setPosition(0, Y, -2), v = new Vector3(0, -4, 7), n = bike.group.children.length, run = k => { for (let i = 0; i < k; i++) { if (i % 600 === 0) K.start(vf, v, hurt(2, 0, i / 600 & 15)); K.update(DT, vf); } };
  run(6000); if (!globalThis.gc) return assert.equal(bike.group.children.length, n); globalThis.gc(); const a = process.memoryUsage().heapUsed; run(6000); assert.ok(process.memoryUsage().heapUsed - a < 400000); assert.equal(bike.group.children.length, n);
});

test('arkadaşa giden durum kırılmayı taşır, ileti boyu değişmez', () => {
  const b = new Uint8Array(SIZE), P = { mode: 'crash', pos: { x: 1, y: 2, z: 3 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, turn: 0, pitch: 0, lean: 1, steer: 0, slip: 0, crouch: 0.4, manual: 0, trick: null, compF: 0, compR: 0, stair: { k: 0 }, skid: 0, brake: 0, walk: {}, speed: 0 };
  for (const grade of [0, 1, 2]) for (const part of [0, 1, 2, 3]) for (const seed of [0, 7, 15]) { P.hurt = { grade, part, seed }; writeState(poseOf(P, blankPose()), b); const s = readState(b, 0, 0), c = Math.round(s.k * 15); assert.deepEqual([c & 3, c >> 2, Math.round(s.crouch * 15), s.manual, s.trick], [grade, part, seed, 0, null]); }
});
