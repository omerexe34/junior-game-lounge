import * as THREE from 'three';
import { ask } from './crew.js';
import { bakeContact, packSolids, stainGround } from './contact-bake.js';
import { BOUNDS } from './layout.js';
import { groundTint } from './ground-bake.js';
import { groundMaterial } from './lite-ground.js';
import { tile } from './lod-tiles.js';
import { SHARED } from './materials.js';
import { baking, keep } from './pismis.js';
import { buildTerrainSet } from './terrain-set.js';
/**
 * Telefon arazisi. 256 m'lik parçalar hesaplanır, tek ağda birleşir (bütün arazi tek çizimdir) ve karo ağacıyla çizilir (lod-tiles.js): oyuncunun çevresinde 32 m'lik karolar çarpışmayla birebirdir;
 * uzaklaştıkça karolar büyür ve seyrekleşir. Seyrek yüzey asıl zeminin üstüne en çok birkaç santim çıkabilir, yollar ve hatlar gömülmez.
 * Hesap ayrı bir işçidedir (terrain-set.js, crew.js). Dönen: { ink: dış tepelerin rengi (ground-bake.js), material, ready: ağlar root'a eklenince çözülen söz,
 * contact(solids, floor): bütün yapılar kurulunca çağrılır; temas gölgesi haritaya işlenince çözülen söz, değeri çimin okuyacağı haritadır (lite-grass.js) }.
 */
export function phoneTerrain({ hm, ground, kinds, map, root, scene, level, hot = null }) {
  const { x0, z0, cell, nx, nz, data } = hm, avg = ground.layers.map(l => l.avg), macro = ground.macro;
  const { material, map: paint, fill } = groundMaterial({ ground, shared: SHARED, box: [BOUNDS.x0, BOUNDS.z0, 1 / (BOUNDS.x1 - BOUNDS.x0), 1 / (BOUNDS.z1 - BOUNDS.z0)] });
  let green = null, stain = hot?.temas; const show = r => { fill(r); green = r.green; root.add(terrainMesh(joined(r.meshes), material, scene)); };
  const soil = hot?.arazi, ready = hot ? soil.meshes.then(meshes => show({ ...soil, meshes })) : ask('dokumaci', 'arazi', { hm: { x0, z0, cell, nx, nz, data }, map: map(), kinds, avg, macro, level, seed: baking }, buildTerrainSet, { label: null }).then(r => { if (baking) keep('arazi', { W: r.W, H: r.H, base: r.base, green: r.green, ...r.seed }); show(r); });
  async function contact(solids, floor) {
    const { W, H, dark, bare } = stain || await ask('boyaci', 'temas', { hm: { nx, nz, data }, solids: packSolids(solids, floor), W: (nx - 1) * 2, H: (nz - 1) * 2 }, bakeContact); stain = null; await ready; const base = paint.image.data, field = { W, H, base, green };
    stainGround(base, dark); paint.needsUpdate = true; for (let i = 0; i < bare.length; i++) green[i] = bare[i] === 2 ? 1 : bare[i] || green[i] < 2 ? 0 : green[i]; // 1: üstü çimli duvar (lite-grass.js)
    if (level === 'low') return field;
    const t = new THREE.DataTexture(dark, W, H, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; SHARED.uContact.value.dispose(); SHARED.uContact.value = t; return field;
  }
  return { ink: groundTint(avg, macro), material, ready, contact };
}

/** Parçaları (terrain-set.js buildMesh) tek ağa dizer. Karoların dizin aralıkları kayar. */
export function joined(L) {
  if (L.length === 1) return L[0]; const sum = f => L.reduce((n, m) => n + f(m), 0), nv = sum(m => m.position.length / 3), index = new Uint32Array(sum(m => m.index.length)), out = { index, blocks: [], shade: { near: [], far: [] } }; for (const [k, size] of [['position', 3], ['normal', 4], ['soft', 4], ['hard', 4], ['lay', 4]]) out[k] = new L[0][k].constructor(nv * size); let v = 0, i = 0;
  for (const m of L) {
    for (const k of ['position', 'normal', 'soft', 'hard', 'lay']) out[k].set(m[k], v * (k === 'position' ? 3 : 4)); for (let k = 0; k < m.index.length; k++) index[i + k] = m.index[k] + v;
    const move = q => { q.run = q.run.map(([a, n]) => [a + i, n]); q.kids?.forEach(move); }; m.blocks.forEach(move); out.blocks.push(...m.blocks); for (const k of ['near', 'far']) for (const [b, a, n] of m.shade[k]) out.shade[k].push([b, a + i, n]); v += m.position.length / 3; i += m.index.length;
  } return out;
}

export function terrainMesh({ position, normal, soft, hard, lay, index, blocks, shade }, material, scene) {
  const geo = new THREE.BufferGeometry(); for (const [k, a, unit] of [['normal', normal, true], ['aSoft', soft, true], ['aHard', hard, true], ['aLay', lay, false]]) geo.setAttribute(k, new THREE.BufferAttribute(a, 4, unit)); geo.setAttribute('position', new THREE.BufferAttribute(position, 3)); geo.setIndex(new THREE.BufferAttribute(index, 1));
  const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'arazi'; return tile(m, blocks, scene, shade);
}
