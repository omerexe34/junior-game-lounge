// Telefon yolunun arazisi, dokuları, güneş haritaları ve uzak dağları. Masaüstü yolu aynı süreçte açılmışsa telefon yolu açılamaz (materials.js patchChunks); bu yüzden ayrı dosyadadır.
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
import { createSunMaps } from '../src/world/sun.js';
import { farLandGeometry } from '../src/world/environment.js';
import { lampPool, pkOut } from '../src/world/lite-glsl.js';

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

test('yakın güneş haritasına giren arazi yarmaların dibinde de zeminin üstüne çıkmaz', async () => {
  const cut = (x, z, y) => y - 3 * Math.max(0, 1 - Math.max(0, Math.abs(x + z) - 3) / 3) - 3 * Math.max(0, 1 - Math.max(0, Math.abs(x - z) - 3) / 3); // iki köşegen boyunca dik kenarlı iki yarma
  const scene = new THREE.Scene(), ground = new Ground(), hm = buildTerrain({ scene, ground, mats: createMaterials({ level: 'mid' }), plans: [{ mods: [{ bounds: { x0: -90, x1: 90, z0: -90, z1: 90 }, fn: cut }] }], quality: { level: 'mid' } }); await hm.ready; let n = 0, high = 0, area = 0, land = 0; const p = new THREE.Vector3();
  scene.traverse(o => {
    if (o.name !== 'arazi' || !o.userData.tiles) return; const P = o.geometry.attributes.position, I = o.geometry.index, at = (q, k) => p.fromBufferAttribute(P, I.getX(q + k));
    for (const [b, from, count] of o.userData.tiles.shade.near) {
      assert.equal(b[3] - b[0], 64, 'karo küçülürse haritanın çizim sayısı artar'); if (b[0] < -96 || b[3] > 96 || b[2] < -96 || b[5] > 96) continue; land += 64 * 64;
      for (let q = from; q < from + count; q += 3) { const [A, B, C] = [0, 1, 2].map(k => at(q, k).clone()), s = Math.abs((B.x - A.x) * (C.z - A.z) - (C.x - A.x) * (B.z - A.z)) / 2; if (s < 1e-6) continue; area += s; // dik etekler sayılmaz
        for (const [u, v] of [[1 / 3, 1 / 3], [0.5, 0.5], [0.5, 0], [0, 0.5]]) { p.copy(A).multiplyScalar(1 - u - v).addScaledVector(B, u).addScaledVector(C, v); n++; high = Math.max(high, p.y - ground.terrainY(p.x, p.z)); } }
    }
  });
  assert.ok(n > 4000 && Math.abs(area - land) < 1, `örnek ${n}, alan ${area} / ${land}`); assert.ok(high < 0.1, `gölge atan yüzey zeminin ${high.toFixed(2)} m üstünde`);
});

test('teras kenarı ve duvar dibi yokuş gibi aydınlanmaz: set yanındaki düz zeminin normali diktir', async () => {
  for (const level of ['mid', 'high']) {
    const scene = new THREE.Scene(), ground = new Ground(), quality = { level }, hm = buildTerrain({ scene, ground, mats: createMaterials(quality), plans: [{ mods: [{ bounds: { x0: -60, x1: 60, z0: -60, z1: 60 }, fn: (x, z) => (Math.abs(x) < 21 && Math.abs(z) < 21 ? 12.5 : 6) }] }], quality }); await hm.ready; let n = 0, worst = 1;
    scene.traverse(o => { if (o.name === 'arazi' && !o.isMesh) return; const g = o.isMesh && o.geometry, P = g?.attributes.position, N = g?.attributes.normal; if (!N || !P) return; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 40 && Math.abs(P.getZ(i)) < 40 && Math.abs(P.getY(i) - ground.terrainY(P.getX(i), P.getZ(i))) < 1e-3) { n++; worst = Math.min(worst, N.getY(i)); } });
    assert.ok(n > 60, `${level}: ${n} köşe`); assert.ok(worst > 0.98, `${level}: en eğik normal ${worst.toFixed(2)}`);
  }
});
test('telefonda uzak dağlar su çizgisinde biter: denizde düz yüz kalmaz', () => {
  const g = farLandGeometry(true), P = g.attributes.position, I = g.index; let shore = 0;
  for (let q = 0; q < I.count; q += 3) { const v = [0, 1, 2].map(k => I.getX(q + k)), y = v.map(i => P.getY(i)); if (v.every(i => P.getZ(i) <= 0)) continue; assert.ok(Math.max(...y) > 0 && Math.min(...y) >= -6, `yüz ${y}`); if (y.filter(k => k === 0).length === 2) shore++; } // -6: ada etekleri (lite-sky.js suya oturtur); kuzeyde deniz yoktur
  assert.ok(shore > 100, `kıyı ${shore}`); assert.ok(I.count / 6 < 8000);
});
test('uzak kara: ufuk çizgisi iki yolda aynıdır (adaların yalnız arka yüzü eksik), sırtlar ışık alır', () => {
  const sky = (g, x, y, z) => { const P = g.attributes.position, I = g.index, out = new Float32Array(720).fill(-9), at = (i, k) => P.getComponent(i, k) - [x, y, z][k]; for (let q = 0; q < I.count / 2; q += 3) for (let k = 0; k < 3; k++) { const a = I.getX(q + k), b = I.getX(q + (k + 1) % 3); for (let t = 0; t <= 1; t += 0.125) { const X = at(a, 0) * (1 - t) + at(b, 0) * t, Z = at(a, 2) * (1 - t) + at(b, 2) * t, e = Math.atan2(at(a, 1) * (1 - t) + at(b, 1) * t, Math.hypot(X, Z)) * 180 / Math.PI, o = Math.floor((Math.atan2(Z, X) / Math.PI / 2 + 1) * 720) % 720; if (e > out[o]) out[o] = e; } } return out; };
  const few = farLandGeometry(true), full = farLandGeometry(); for (const [x, y, z] of [[0, 60, -100], [300, 5, 170], [-300, 5, 170], [-3, 175, -489]]) { // zirvenin arkasındaki sıra çok yakındır, köşe farkı orada büyür
    const a = sky(few, x, y, z), b = sky(full, x, y, z); let bad = 0; for (let i = 0; i < 720; i++) if (Math.abs(a[i] - b[i]) > 0.6) bad++; assert.ok(bad < (z < -400 ? 80 : 40), `${x},${z}: ${bad} yarım derecede ufuk farklı`); }
  const N = few.attributes.normal, L = few.attributes.aLand; let s = 0, q = 0, haze = 1; for (let i = 0; i < N.count; i++) { const v = N.getX(i); s += v; q += v * v; haze = Math.min(haze, L.getW(i)); } assert.ok(Math.sqrt(q / N.count - (s / N.count) ** 2) > 0.2, 'yüzler düz boya gibi'); assert.ok(haze < 0.2, 'yakın sıra pusun içinde kaybolmaz');
});

test('güneş haritası: alçak güneşte direk tek satırda kalır ve yitmez, gündüz eksen dünyanınkidir, sürerken doku noktaları yerinden oynamaz', () => {
  const world = { near: new THREE.Matrix4(), far: new THREE.Matrix4(), rider: new THREE.Matrix4() }, renderer = { autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {} }, maps = createSunMaps({ renderer, level: 'mid', world }), cam = new THREE.PerspectiveCamera(), p = new THREE.Vector3(), S = maps.debug()[0].width;
  maps.setWorld({ scene: new THREE.Scene(), ground: { solids: [], terrainY: () => 0 } }); const texel = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(world.near).multiplyScalar(S), near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.02, `${why}: ${a} ${b}`);
  for (const [deg, low] of [[14, true], [55, false]]) {
    const y = Math.sin(deg * Math.PI / 180), k = Math.sqrt(1 - y * y); maps.turn(new THREE.Vector3(-0.8 * k, y, 0.6 * k)); maps.refresh(); p.set(5, 0, 7); let turns = 0;
    for (let i = 0; i < 60; i++, p.x += 0.8, p.z -= 0.5) { const old = world.near.clone(), n = maps.stats.near; maps.plan(p, cam); maps.step(p); if (maps.stats.near === n || !i) continue; turns++; const a = texel(9, 0, -4), b = new THREE.Vector3(9, 0, -4).applyMatrix4(old).multiplyScalar(S); for (const c of ['x', 'y']) near(a[c] - b[c], Math.round(a[c] - b[c]), 'yenilenince kaydı'); }
    assert.ok(turns > 1, 'harita yolda yenilenmedi'); const x = p.x + 6, z = p.z - 9, foot = texel(x, 0, z);
    if (low) { near(texel(x, 6, z).y, foot.y, 'direğin gölgesi satırdan çıktı'); assert.ok(Math.abs(texel(x + 0.6 * 0.08, 0, z + 0.8 * 0.08).y - foot.y) >= 1, '8 cm direk iki satırın arasına düşebilir'); }
    else { near(texel(x + 5, 0, z).y, foot.y, 'x ekseni'); near(texel(x, 0, z + 5).x, foot.x, 'z ekseni'); }
  }
  maps.dispose();
});

test('ekran eğrisi: karşıtlık artar, siyah ve beyaz taşmaz; gölge serin, güneş ılık okunur', () => {
  let last = -1; for (let i = 0; i <= 60; i++) { const c = pkOut([i / 40, i / 40, i / 40]), l = c[1]; assert.ok(l >= last - 1e-3 && l <= 1.03, `${i}: ${l}`); last = l; }
  assert.ok(pkOut([0, 0, 0]).every(v => v < 1e-6)); const dark = pkOut([0.03, 0.03, 0.03]), light = pkOut([0.7, 0.7, 0.7]); assert.ok(dark[2] > dark[0] * 1.03 && dark[2] < dark[0] * 1.1, 'gölge az serin, mavi değil'); assert.ok(light[0] > light[2] * 1.015 && light[0] < light[2] * 1.05, 'ışık az ılık, portakal değil');
  const grey = v => pkOut([v, v, v])[1]; assert.ok(grey(0.35) - grey(0.05) > 0.4, 'orta tonlar birbirinden ayrılır');
});

test('sokak lambası taşı yakmaz: gücü biri geçmez, akşam yanar, gündüz söner', () => {
  assert.equal(lampPool(1, 3, 0), 0); let top = 0; for (let r = 0; r <= 1; r += 0.05) for (let h = -2; h < 12; h += 0.5) top = Math.max(top, lampPool(r, h, 1)); assert.ok(top <= 1, `en çok ${top}`);
  assert.ok(lampPool(0.9, 3, 0.4) > 0.75, 'alacakaranlıkta havuz görünür'); assert.ok(lampPool(0.4, 3, 1) < 0.2, 'havuzun kenarı yumuşak söner');
});

test('arazi parçaları tek ağda: üçgenler, karoların ve gölgenin aralıkları aynı yüzeyi gösterir', async () => {
  const { joined } = await import('../src/world/lite-terrain.js'), part = (k, nv, ni) => { const run = [0, ni]; return { position: Float32Array.from({ length: nv * 3 }, (_, i) => k * 100 + i), normal: new Int8Array(nv * 4).fill(k), soft: new Uint8Array(nv * 4), hard: new Uint8Array(nv * 4), lay: new Uint8Array(nv * 4), index: Uint16Array.from({ length: ni }, (_, i) => i % nv), blocks: [{ b: [k], run: [[...run]], kids: [{ b: [k], run: [[3, 3]], kids: null }] }], shade: { near: [[[k], 0, 3]], far: [[[k], 3, 3]] } }; }, A = part(1, 5, 9), B = part(2, 7, 6), J = joined([part(1, 5, 9), part(2, 7, 6)]);
  const at = (m, i) => m.position[m.index[i] * 3], q = J.blocks[1]; assert.equal(J.position.length, 36); assert.equal(J.index.length, 15); for (let i = 0; i < 9; i++) assert.equal(at(J, i), at(A, i)); for (let i = 0; i < 6; i++) assert.equal(at(J, 9 + i), at(B, i)); assert.deepEqual(q.run, [[9, 6]]); assert.deepEqual(q.kids[0].run, [[12, 3]]); assert.deepEqual(J.shade, { near: [[[1], 0, 3], [[2], 9, 3]], far: [[[1], 3, 3], [[2], 12, 3]] }); assert.equal(J.normal[20], 2);
});
