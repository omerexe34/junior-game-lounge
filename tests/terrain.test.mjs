import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { buildTerrain } from '../src/world/terrain.js';
import { makeTexture, TEXTURE_NAMES } from '../src/world/textures.js';

test('yakın arazi ağı çarpışmayla birebir, uzak ağ hiç yüksekte değil', () => {
  const scene = new THREE.Scene(), ground = new Ground(), tex = new THREE.Texture(), mats = { ground: { albedo: tex, normal: tex, scale: new Float32Array(8), lite: true } };
  const plans = [{ mods: [{ bounds: { x0: -40, x1: 40, z0: -40, z1: 40 }, fn: (x, z, y) => y + Math.sin(x * 0.7) * 2 }], surfaces: [{ bounds: { x0: -5, x1: 5, z0: -40, z1: 40 }, fn: () => 'trail' }] }];
  buildTerrain({ scene, ground, mats, plans, quality: { level: 'high' } }); scene.updateMatrixWorld(true); assert.equal(ground.matFn(0, 0), 'trail'); assert.equal(ground.matFn(0, 100), 'grass');
  let lods = 0; scene.traverse(o => {
    if (!o.isLOD) return; lods++; const A = o.levels[0].object.geometry.attributes.position, I = o.levels[0].object.geometry.index, q = o.position;
    for (let t = 0; t < I.count; t += 999) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const i = I.getX(t + k); x += A.getX(i) / 3; y += A.getY(i) / 3; z += A.getZ(i) / 3; } assert.ok(Math.abs(ground.terrainY(x + q.x, z + q.z) - y - q.y) < 1e-3); }
    const F = o.levels[1].object.geometry.attributes.position; for (let i = 0; i < F.count; i += 7) assert.ok(F.getY(i) + q.y < ground.terrainY(F.getX(i) + q.x, F.getZ(i) + q.z));
  }); assert.ok(lods > 20);
});
test('dokular dikişsiz döşenir', () => {
  for (const n of TEXTURE_NAMES) { const S = 64, t = makeTexture(n, S).albedo; const col = (a, b) => { let s = 0; for (let y = 0; y < S; y++) s += Math.abs(t[(y * S + a) * 4] - t[(y * S + b) * 4]); return s; }; let inner = 0; for (let x = 1; x < S; x++) inner = Math.max(inner, col(x - 1, x)); assert.ok(col(S - 1, 0) <= inner * 1.15, `${n}: kenar ${col(S - 1, 0)}, iç en çok ${inner}`); }
});
