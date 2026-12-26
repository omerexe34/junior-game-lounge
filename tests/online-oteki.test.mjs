// Birlikte sürerken öteki sürücüler: uzak ağ (üçgen sınırı, kemikler, bozuk giysi) ve hattan akan durumdan duruş
import assert from 'node:assert/strict';
import test from 'node:test';
import { ITEMS } from '../src/data/catalog.js';
import { finish } from '../src/core/slice.js';
import { FAR_BONES } from '../src/models/lite-model.js';
import { TARGET, createFarRider } from '../src/models/far-model.js';
import { createOtherPose } from '../src/game/other-pose.js';
import { loadoutOf } from '../src/net/wear.js';

const flat = { height: () => 0, cover: () => 0, normal: (x, z, y, n) => { n.x = n.z = 0; n.y = 1; return n; }, collide: (x, z, r, lo, hi, o) => { if (o) o.hit = false; return o; } };
const view = o => ({ mode: 'ride', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 6, yaw: 0, pitch: 0, lean: 0, steer: 0, crouch: 0, manual: 0, trick: null, k: 0, spin: 0, compF: 0.2, compR: 0.2, air: false, pedal: true, brake: false, stairs: false, skid: false, still: false, speed: 6, fresh: false, hidden: false, ...o });
const far = createFarRider({ quality: { level: 'mid' } });

test('uzaktaki sürücü her bisikletle 3000 üçgeni geçmez, kemikleri yerinde', () => {
  const bikes = ITEMS.filter(i => i.slot === 'bike').map(i => i.id), helmets = ITEMS.filter(i => i.slot === 'helmet').map(i => i.id);
  for (const [k, bike] of bikes.entries()) {
    finish(far.dressing(loadoutOf({ bike, helmet: helmets[k * 3 % helmets.length] }))); assert.ok(far.tris > 1500 && far.tris <= TARGET, `${bike} ${far.tris}`); far.tiny(true); assert.ok(far.mesh.geometry.drawRange.count <= 3000 && far.mesh.geometry.drawRange.count > 2400, `${bike} çok uzakta ${far.mesh.geometry.drawRange.count / 3}`); far.tiny(false); const { position: p, aSkin: s } = far.mesh.geometry.attributes, used = new Set(); let high = 0;
    for (let i = 0; i < s.count; i++) { assert.ok(s.getX(i) < FAR_BONES && s.getY(i) < FAR_BONES); used.add(s.getX(i)); high = Math.max(high, p.getY(i)); } assert.ok(used.has(3) && used.has(4) && high > 1.7 && high < 2, `${bike}: tekerler ya da baş eksik`);
  }
});

test('bilinmeyen giysi başlangıç donanımıyla çizilir', () => { finish(far.dressing(loadoutOf({ bike: 'uzaylı', helmet: 7, jersey: { id: 1 } }))); assert.ok(far.tris > 1500); });

test('duruş: teker yolu kadar döner, havada, harekette, yürürken, düşerken sayılar sağlam', () => {
  finish(far.dressing(loadoutOf({}))); const pose = createOtherPose({ ground: flat, deck: flat }), dt = 1 / 60, ok = () => { for (const M of [pose.vf, pose.body, ...far.bike.bones]) assert.ok(M.elements.every(Number.isFinite)); assert.ok(far.rider.rig.skeleton.boneMatrices.every(Number.isFinite)); }; pose.use(far); let z = 0;
  const run = (o, n, near) => { for (let i = 0; i < n; i++) { z += 6 * dt; const v = view({ z, ...o }); pose.place(v, dt, near, 'marti'); pose.pose(v, dt, near, true); ok(); } };
  run({}, 60, true); run({ air: true, y: 1.5, vy: 2, trick: 'barspin', k: 1, spin: 2, pedal: false }, 30, true); run({ stairs: true, crouch: 0.5 }, 30, false); assert.ok(Math.abs(pose.vf.elements[14] - z) < 0.05);
  run({ mode: 'crash', lean: 1.2, speed: 3 }, 60, true); assert.ok(pose.doll); assert.ok(pose.at.y > -0.2 && pose.at.y < 2); { far.place(pose.vf, pose.body, false, pose.at); const b = far.mesh.geometry.boundingSphere; assert.ok(b.containsPoint(pose.at) && Math.abs(b.center.z - z) < 6, 'düşen sürücü görüş dışında sanılıyor'); } run({ mode: 'walk', speed: 0 }, 20, true); assert.ok(!pose.doll && !pose.bikeless); pose.reset(); run({ mode: 'walk', speed: 0 }, 2, false); assert.ok(pose.bikeless); run({}, 5, false);
});

test('tek teker: ön kalkıkken arka teker yerde kalır, yakında da uzakta da', () => {
  finish(far.dressing(loadoutOf({}))); const pose = createOtherPose({ ground: flat, deck: flat }), dt = 1 / 60; pose.use(far); const at = p => p.y * pose.vf.elements[5] + p.z * pose.vf.elements[9] + pose.vf.elements[13]; let z = 0;
  const rear = (near, o) => { pose.reset(); for (let i = 0; i < 60; i++) { z += 6 * dt; pose.place(view({ z, ...o }), dt, near, 'marti'); } const { axleR, axleF } = far.bike.points; return [at(axleR), at(axleF)]; };
  for (const near of [false, true]) { const [r0] = rear(near, {}), pitch = 0.42, y = -far.bike.points.axleR.z * Math.sin(pitch), [r, f] = rear(near, { pitch, manual: 1, y }); assert.ok(Math.abs(r - r0) < 0.06, `arka teker ${r - r0}`); assert.ok(f - r > 0.35, `ön teker ${f - r}`); }
});
