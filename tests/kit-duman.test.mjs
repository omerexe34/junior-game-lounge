// Kitin bütün işlevleri DOM olmadan çalışır, sonlu geometri üretir ve flush/update hatasız biter.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { Ground } from '../src/core/ground.js'; import { Batch } from '../src/world/batch.js'; import { createKit } from '../src/world/kit.js'; import { closeCrew, openCrew } from '../src/world/crew.js';

const any = new THREE.MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (k === 'leafcard' ? undefined : any) }), at = (x, z, o) => ({ x, y: 0, z, yaw: 0.4, ...o });
const calls = {
  house: at(0, 0, { w: 8, d: 7, floors: 2, seed: 3, shop: { sign: 'Çınaraltı Fırını' } }), lamp: at(10, 0), bench: at(12, 0), planter: at(14, 0, { w: 1.2 }), pot: at(16, 0), bin: at(18, 0), cafeTable: at(20, 0, { chairs: 4, umbrella: true }), chair: at(23, 0), umbrella: at(26, 0),
  stall: at(30, 0), crate: at(33, 0), barrel: at(35, 0), bollard: at(37, 0), net: at(39, 0), bike: at(41, 0), tree: at(44, 0, { kind: 'olive' }), bougainvillea: at(48, 0, { w: 2, h: 3 }), car: at(52, 0, { kind: 'hatch' }), scooter: at(56, 0), boat: at(60, 0), shuttleVan: at(66, 0),
  streetSign: at(0, 20, { text: 'Şeytan Sofrası Yokuşu' }), sign: at(4, 20, { text: 'Iğdır İğne', style: 'trail' }), railing: { from: [8, 0, 20], to: [12, 1, 20] }, wall: { from: [14, 0, 20], to: [18, 0, 20], h: 1, t: 0.3 }, cable: { from: [20, 4, 20], to: [28, 5, 20] }, laundry: { from: [20, 3, 24], to: [26, 3, 24] }, bunting: { from: [20, 5, 26], to: [28, 5, 26] },
  awning: at(30, 20, { y: 2.6, w: 3 }), flag: at(34, 20), arch: at(40, 20, { w: 3, h: 3.2 }), fountain: at(46, 20), well: at(50, 20), clockTower: at(56, 20), windmill: at(70, 20), kiosk: at(0, 40), pergola: at(12, 40, { w: 4, d: 3 }), billboard: at(22, 40, { text: 'Ağustos Şenliği' }), container: at(32, 40), kicker: at(42, 40, { w: 2.4, d: 3, h: 1.2 }), ramp: at(48, 40, { w: 2, d: 2, h: 0.8 }), woodKicker: at(54, 40, { w: 2, d: 2, h: 0.8 }),
  fan: at(0, -20, { tip: 0, color: '#c5402f' }), photographer: at(2, -20), barrier: at(6, -20), hay: at(9, -20), foam: at(12, -20), tent: at(17, -20), finishArch: at(-12, -20), startGate: at(-26, -20), grandstand: at(26, -30, { l: 6 }), podium: at(26, -20),
};
function setup() { const ground = new Ground(), scene = new THREE.Scene(), batch = new Batch(); ground.setHeightmap({ x0: -40, z0: -40, cell: 4, nx: 41, nz: 41, data: new Float32Array(41 * 41) }, () => 'grass'); return { ground, scene, batch, kit: createKit({ scene, batch, ground, quality: { level: 'high' }, mats }) }; }

test('her API işlevi tek başına çalışır', () => { for (const n in calls) { const { kit, batch, scene } = setup(); assert.equal(typeof kit[n], 'function', n + ' yok'); assert.doesNotThrow(() => { kit[n](calls[n]); batch.flush(scene, mats); kit.flush(); }, n); let k = 0; scene.traverse(o => { if (o.isMesh) k++; }); assert.ok(k > 0, n + ' hiçbir şey çizmedi'); } });
test('hepsi birlikte: sonlu köşeler, geçerli dizinler, az çizim çağrısı', () => {
  const { kit, batch, scene } = setup(); for (const n in calls) kit[n](calls[n]); batch.flush(scene, mats); kit.flush(); let meshes = 0;
  scene.traverse(o => { if (!o.isMesh) return; meshes++; const g = o.geometry, p = g.attributes.position; if (o.isSwarm) return; for (let i = 0; i < p.count * 3; i++) if (!Number.isFinite(p.array[i])) assert.fail('sonsuz köşe: ' + o.name); if (g.index) for (const i of g.index.array) if (i >= p.count) assert.fail('dizin taşması: ' + o.name); });
  assert.ok(meshes < 45, 'ağ sayısı ' + meshes); const camera = new THREE.PerspectiveCamera(); for (let i = 0; i < 30; i++) { camera.position.set(i * 3, 2, 10); camera.updateMatrixWorld(); kit.update(0.016, { camera, time: i * 0.016 }); } kit.setClock(14.5);
});
test('işçiler açıkken eşya sonradan gelir: beklerken hiçbir şey bozulmaz, sonuç ve saat aynıdır', async () => {
  const A = setup(), B = setup(), camera = new THREE.PerspectiveCamera(), rec = s => { const q = s.kit.swarms.solid; return [q.n, q.pieces, Buffer.from(q.rec.buffer).toString('base64'), Buffer.from(q.uniforms.uSwarm.value.image.data.buffer).toString('base64')]; }; for (const s of [A, B]) for (const n in calls) s.kit[n](calls[n]);
  A.kit.flush(); openCrew(); const wait = B.kit.flush(); assert.equal(B.kit.swarms.solid.near, null); assert.ok(B.kit.swarms.solid.mesh.parent); for (const s of [A, B]) s.kit.update(0.016, { camera, hour: 9.5 });
  await wait; closeCrew(); assert.ok(B.kit.swarms.solid.near.length); assert.deepEqual(rec(B), rec(A)); B.kit.update(0.016, { camera, hour: 9.5 }); assert.equal(B.kit.stats.props, A.kit.stats.props);
});
test('aynı tohum aynı evi verir', () => { const f = () => { const s = setup(), r = s.kit.house(calls.house); return JSON.stringify(r); }; assert.equal(f(), f()); });
