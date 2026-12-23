// Telefon yolunun arazisi ve dokuları. Masaüstü yolu aynı süreçte açılmışsa telefon yolu açılamaz (materials.js patchChunks); bu yüzden ayrı dosyadadır.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { Batch } from '../src/world/batch.js';
import { buildTerrain } from '../src/world/terrain.js';
import { buildTextures } from '../src/world/tex-set.js';
import { LAYERS, createMaterials } from '../src/world/materials.js';
import { buildTerrainSet, terrainBuffers } from '../src/world/terrain-set.js';
import { LAYER_PACKS } from '../src/world/layer-packs.js';

test('telefon dokuları: hazır renk tablosu üretilen dokularla aynı', () => {
  const names = LAYERS();
  for (const S of [256, 512]) {
    const { packs } = buildTextures({ S, names }); assert.deepEqual(Object.keys(LAYER_PACKS[S]), names, 'katman sırası');
    packs.forEach((p, i) => [...p.c0, ...p.c1, p.mean, ...p.avg, ...p.metres].forEach((v, k) => assert.ok(Math.abs(v - LAYER_PACKS[S][names[i]][k]) < 1e-3, `${S} ${names[i]} ${k}: tablo eski (tools/layer-packs.mjs)`)));
  }
});

test('telefon arazisi: yakın ağ çarpışmayla birebir, iş ile sonuç işçiye taşınabilir', async () => {
  const scene = new THREE.Scene(), ground = new Ground(), mats = createMaterials({ level: 'mid' }), plans = [{ mods: [{ bounds: { x0: -40, x1: 40, z0: -40, z1: 40 }, fn: (x, z, y) => y + Math.sin(x * 0.7) * 2 }], surfaces: [{ bounds: { x0: -5, x1: 5, z0: -40, z1: 40 }, fn: () => 'trail' }] }];
  const hm = buildTerrain({ scene, ground, mats, plans, quality: { level: 'mid' } }); await hm.ready; let n = 0, worst = 0; const map = new THREE.Vector3();
  scene.traverse(o => {
    if (o.name !== 'arazi' || !o.userData.tiles) return; const P = o.geometry.attributes.position, I = o.geometry.index;
    for (const block of o.userData.tiles.nodes) for (const patch of block.kids) for (const t of patch.kids) for (let [q, count] = t.run[0], e = q + count; q < e; q += 3) { // karonun ilk kademesi
      map.set(0, 0, 0); let low = 1e9; for (let k = 0; k < 3; k++) { const i = I.getX(q + k); map.x += P.getX(i) / 3; map.y += P.getY(i) / 3; map.z += P.getZ(i) / 3; low = Math.min(low, P.getY(i) - ground.terrainY(P.getX(i), P.getZ(i))); }
      if (low < -0.1) continue; n++; worst = Math.max(worst, Math.abs(map.y - ground.terrainY(map.x, map.z))); // aşağı sarkan etekler sayılmaz
    }
  });
  assert.ok(n > 2000, `örnek ${n}`); assert.ok(worst < 0.02, `sapma ${worst}`);
  const { x0, z0, cell, nx, nz, data } = hm, W = (nx - 1) * 2, H = (nz - 1) * 2, job = { hm: { x0, z0, cell, nx, nz, data }, map: { W, H, idx: new Uint8Array(W * H) }, kinds: [{ layer: 0, tint: [1, 1, 1] }], avg: mats.ground.layers.map(l => l.avg), macro: mats.ground.macro, level: 'low' };
  const r = buildTerrainSet(structuredClone(job)), moved = structuredClone(r, { transfer: terrainBuffers(r) }); assert.ok(moved.meshes.length > 8 && moved.base.length === W * H * 4 && r.base.length === 0);
});

test('telefonda yapılar: her yüz yakın karolarda tam bir kez, uzakta duvarlar yönüne göre', async () => {
  const scene = new THREE.Scene(), mats = createMaterials({ level: 'mid' }), batch = new Batch(80); let quads = 0;
  for (let i = 0; i < 40; i++) { batch.box({ x: i * 13 - 260, z: (i % 5) * 31, w: 6, d: 5, y0: 0, y1: 4 + i % 3, mat: 'plaster', top: 'cobble' }); quads += 5; }
  const root = batch.flush(scene, mats, { level: 'mid' }); await root.ready; const list = root.children.filter(m => m.userData.tiles); assert.equal(list.length, root.children.length, 'yer tutan boş ağ kalmamalı'); let near = 0, far = 0;
  for (const m of list) for (const q of m.userData.tiles.nodes) { for (const k of q.kids) near += k.run[0][1] / 3; far += (q.run[0].s[8] - q.run[0].d) / 3; const P = m.geometry.attributes.position; for (let k = 0; k < 3; k++) assert.ok(q.b[k] <= q.b[k + 3]); assert.ok(P.count >= 4); }
  assert.equal(near, quads * 2); assert.equal(far, quads * 2);
});
