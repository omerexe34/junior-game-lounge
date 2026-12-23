// Kitin çizdiği yüzey ile çarpışma yüzeyi aynı yerde mi? Çizilen üçgenlerin tepeden görünümü ground.height ile karşılaştırılır.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { Ground } from '../src/core/ground.js'; import { Batch } from '../src/world/batch.js'; import { createKit, kickerProfile } from '../src/world/kit.js'; import { rng } from '../src/core/math.js';

const any = new THREE.MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (k === 'leafcard' ? undefined : any) });
function world(build) {
  const ground = new Ground(); ground.setHeightmap({ x0: -60, z0: -60, cell: 2, nx: 61, nz: 61, data: new Float32Array(61 * 61).fill(-5) }, () => 'grass');
  const scene = new THREE.Scene(), batch = new Batch(), kit = createKit({ scene, batch, ground, quality: { level: 'high' }, mats }), out = build(kit); batch.flush(scene, mats); const tris = [];
  const take = root => root.traverse(m => { if (!m.isMesh || m.isSwarm) return; const P = m.geometry.attributes.position, I = m.geometry.index; for (let i = 0; i < I.count; i += 3) { const t = []; for (let k = 0; k < 3; k++) { const v = I.getX(i + k); t.push(P.getX(v), P.getY(v), P.getZ(v)); } tris.push(t); } });
  kit.flush(); take(scene); return { ground, kit, tris, out };
}
/** (x,z) üstünde çizilen en yüksek nokta. */
function drawnTop(tris, x, z) {
  let y = -Infinity; for (const t of tris) { const ax = t[0], az = t[2], ux = t[3] - ax, uz = t[5] - az, vx = t[6] - ax, vz = t[8] - az, d = ux * vz - vx * uz; if (Math.abs(d) < 1e-9) continue; const px = x - ax, pz = z - az, a = (px * vz - vx * pz) / d, b = (ux * pz - px * uz) / d; if (a < 0 || b < 0 || a + b > 1) continue; y = Math.max(y, t[1] + a * (t[4] - t[1]) + b * (t[7] - t[1])); } return y;
}
/** Yerel w x d alanında rastgele noktalarda fark listesi. */
function diffs(W, { x, z, yaw }, w, d, n = 260) { const r = rng(5), c = Math.cos(yaw), s = Math.sin(yaw), D = []; for (let i = 0; i < n; i++) { const lx = (r() - 0.5) * w, lz = (r() - 0.5) * d, X = x + lx * c + lz * s, Z = z - lx * s + lz * c, y = drawnTop(W.tris, X, Z); D.push(Math.abs(y - W.ground.height(X, Z, 1e3))); } return D.sort((a, b) => a - b); }
const pct = (D, p) => D[Math.floor(D.length * p)];

for (const [roof, ridge] of [['gable', 'x'], ['gable', 'z'], ['hip', 'x'], ['flat', 'x']]) for (const yaw of [0, 0.7, Math.PI / 2, -2.4]) test(`çatı ${roof}/${ridge} yaw ${yaw.toFixed(2)}`, () => {
  const o = { x: 3, y: 2, z: -4, w: 9, d: 7, floors: 2, yaw, seed: 4, roof, ridge, props: false, balcony: false, cumba: false }, W = world(k => k.house(o)), D = diffs(W, o, 9, 7);
  assert.ok(pct(D, 0.88) < 0.01, `çatı düzlemi örtüşmüyor: ${pct(D, 0.88)}`); assert.ok(D[D.length - 1] < 0.14, `en büyük sapma ${D[D.length - 1]}`); // mahya kiremidi en çok 11 cm
  assert.equal(W.out.eaveY, 8); if (roof === 'gable') assert.ok(Math.abs(W.out.ridgeY - (8 + 0.4 * ((ridge === 'x' ? 7 : 9) / 2 + 0.35))) < 1e-6); assert.ok(W.out.tris <= 2500, 'üçgen ' + W.out.tris);
});
test('yokuştaki servis minibüsü yolla birlikte yatar', () => {
  const ground = new Ground(), n = 21, data = new Float32Array(n * n), up = z => 5 - 0.13 * z; for (let j = 0; j < n; j++) data.fill(up(-20 + j * 2), j * n, (j + 1) * n); ground.setHeightmap({ x0: -20, z0: -20, cell: 2, nx: n, nz: n, data }, () => 'cobble');
  createKit({ scene: new THREE.Scene(), batch: new Batch(), ground, quality: { level: 'low' }, mats }).shuttleVan({ x: 1, y: up(2), z: 2, yaw: Math.PI });
  for (const z of [1, 2, 4]) assert.ok(Math.abs(ground.height(1, z, 99) - up(z) - 2.42) < 0.03, `tavan zeminden ${(ground.height(1, z, 99) - up(z)).toFixed(2)} m yukarıda (z ${z})`);
});
test('dönen değerler çarpışmayla aynı', () => { const W = world(k => k.house({ x: 0, y: 1, z: 0, w: 8, d: 6, floors: 2, yaw: 0.3, seed: 9, props: false })); assert.ok(Math.abs(W.ground.height(0, 0, 99) - W.out.ridgeY) < 1e-4); });
for (const curve of [0, 0.5, 1]) test(`kicker eğrisi ${curve}`, () => {
  const o = { x: -2, y: 0.5, z: 6, w: 2.4, d: 3.2, h: 1.3, yaw: 1.1, curve }, W = world(k => k.kicker(o)), D = diffs(W, o, 2.3, 3.18, 400);
  assert.ok(pct(D, 0.9) < 0.004, 'kalas yüzeyi: ' + pct(D, 0.9)); assert.ok(D.filter(d => d > 0.01).length < D.length * 0.12, 'kalas aralığı en çok 12 mm'); assert.ok(Math.abs(W.out.lipY - 1.8) < 1e-9);
  const ys = kickerProfile(1.3, 3.2, curve), n = ys.length - 1, a = Math.atan2(ys[n] - ys[n - 1], 3.2 / n); assert.ok(Math.abs(a - W.out.lipAngle) < 0.05, 'dudak açısı');
});
test('eğimli duvar ve kemer', () => {
  const W = world(k => { k.wall({ from: [-8, 0, 0], to: [-2, 1.5, 2], h: 1, t: 0.4 }); k.arch({ x: 6, y: 0, z: 0, w: 3, h: 3.4, yaw: 0.5 }); }), yaw = Math.atan2(6, 2), D = diffs(W, { x: -5, z: 1, yaw }, 0.4, 6.2, 200); assert.ok(pct(D, 0.97) < 0.01, 'duvar ' + pct(D, 0.97));
  const o = {}; W.ground.collide(6, 0, 0.4, 0.3, 2, o); assert.ok(!o.hit, 'kemer altından geçilir'); assert.equal(W.ground.height(6, 0, 2.5), -5); assert.ok(W.ground.height(6, 0, 9) > 4);
});
test('araç, konteyner, tezgâh, şemsiye üstleri', () => { const W = world(k => { k.container({ x: 0, y: 0, z: 0, yaw: 0.4 }); k.car({ x: 10, y: 0, z: 0, yaw: 0, kind: 'sahin' }); k.umbrella({ x: 0, y: 0, z: 9 }); }), g = W.ground; assert.ok(Math.abs(g.height(0, 0, 9) - 2.59) < 1e-5); assert.ok(Math.abs(g.height(10, -0.2, 9) - 1.4) < 0.01); assert.ok(Math.abs(g.height(10, 1.5, 9) - 0.89) < 0.02); assert.ok(Math.abs(g.height(0, 9, 9) - 2.6) < 1e-5); });
test('ev bütçesi ve çeşitlilik', () => {
  const max = [], sig = new Set(); for (let s = 1; s <= 40; s++) { const W = world(k => k.house({ x: 0, y: 0, z: 0, w: 7 + (s % 4), d: 8, floors: 1 + (s % 3), yaw: 0, seed: s, wall: s % 3 ? 'plaster' : 'stoneWall', shop: s % 7 === 0 ? { sign: 'Dükkân' } : null })); max.push(W.out.tris); sig.add(W.out.tris); }
  max.sort((a, b) => a - b); console.log('üçgen ortanca', max[20], 'en çok', max.at(-1)); assert.ok(max[20] < 2200 && max.at(-1) <= 2500); assert.ok(sig.size > 32);
});
