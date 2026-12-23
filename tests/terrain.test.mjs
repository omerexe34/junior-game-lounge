import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { buildTerrain } from '../src/world/terrain.js';
import { makeTexture, TEXTURE_NAMES } from '../src/world/textures.js';
import { buildTextures } from '../src/world/tex-set.js'; import { LAYERS } from '../src/world/materials.js'; import { LAYER_PACKS } from '../src/world/layer-packs.js';

test('yakın arazi ağı çarpışmayla birebir, uzak ağ hiç yüksekte değil', () => {
  const scene = new THREE.Scene(), ground = new Ground(), tex = new THREE.Texture(), mats = { ground: { albedo: tex, normal: tex, scale: new Float32Array(8), lite: true } };
  const plans = [{ mods: [{ bounds: { x0: -40, x1: 40, z0: -40, z1: 40 }, fn: (x, z, y) => y + Math.sin(x * 0.7) * 2 }], surfaces: [{ bounds: { x0: -5, x1: 5, z0: -40, z1: 40 }, fn: () => 'trail' }] }];
  buildTerrain({ scene, ground, mats, plans, quality: { level: 'high' } }); scene.updateMatrixWorld(true); assert.equal(ground.matFn(0, 0), 'trail'); assert.equal(ground.matFn(0, 100), 'grass');
  let lods = 0; scene.traverse(o => {
    const L = o.userData.lod; if (o.name !== 'arazi' || !L) return; lods++; const A = o.geometry.attributes.position, I = o.geometry.index, [near, ...far] = L.ranges; assert.ok(far.length >= 1);
    const mid = t => { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const i = I.getX(t + k); x += A.getX(i) / 3; y += A.getY(i) / 3; z += A.getZ(i) / 3; } return [x, y, z]; };
    for (let t = near[0]; t < near[0] + near[1]; t += 99) { const [x, y, z] = mid(t); assert.ok(Math.abs(ground.terrainY(x, z) - y) < 1e-3); }
    for (const [a, n] of far) { assert.ok(n > 0); for (let i = a; i < a + n; i += 7) { const v = I.getX(i); assert.ok(A.getY(v) < ground.terrainY(A.getX(v), A.getZ(v))); } }
    for (const [a, n] of far) for (let t = a; t < a + n; t += 99) { const [x, y, z] = mid(t); assert.ok(y < ground.terrainY(x, z) + 0.6, 'en uzak ağ zeminden taşıyor'); } // üçgen ortası da belirgin biçimde yükselmez
  }); assert.ok(lods > 20);
});
test('dokular dikişsiz döşenir', () => {
  for (const n of TEXTURE_NAMES) { const S = 64, t = makeTexture(n, S).albedo; const col = (a, b) => { let s = 0; for (let y = 0; y < S; y++) s += Math.abs(t[(y * S + a) * 4] - t[(y * S + b) * 4]); return s; }; let inner = 0; for (let x = 1; x < S; x++) inner = Math.max(inner, col(x - 1, x)); assert.ok(col(S - 1, 0) <= inner * 1.15, `${n}: kenar ${col(S - 1, 0)}, iç en çok ${inner}`); }
});

test('telefon dokuları: hazır renk tablosu üretilen dokularla aynı', () => {
  const names = LAYERS();
  for (const S of [256, 512]) {
    const { packs } = buildTextures({ S, names }); assert.deepEqual(Object.keys(LAYER_PACKS[S]), names, 'katman sırası');
    packs.forEach((p, i) => [...p.c0, ...p.c1, p.mean, ...p.avg, ...p.metres].forEach((v, k) => assert.ok(Math.abs(v - LAYER_PACKS[S][names[i]][k]) < 1e-3, `${S} ${names[i]} ${k}: tablo eski (tools/layer-packs.mjs)`)));
  }
});
