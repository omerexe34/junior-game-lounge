import * as THREE from 'three';
import { runWorker } from '../core/worker.js';
import { BOUNDS } from './layout.js';
import { groundTint } from './ground-bake.js';
import { groundMaterial } from './lite-ground.js';
import { tile } from './lod-tiles.js';
import { SHARED } from './materials.js';
import { buildTerrainSet } from './terrain-set.js';
import workerCode from './terrain-worker.js?isci';
/**
 * Telefon arazisinin ağları. 256 m'lik her ağ bir karo ağacıdır (lod-tiles.js): oyuncunun çevresinde 32 m'lik karolar çarpışmayla birebirdir;
 * uzaklaştıkça karolar büyür ve seyrekleşir. Seyrek yüzey asıl zeminin üstüne en çok birkaç santim çıkabilir, yollar ve hatlar gömülmez.
 * Hesap ayrı bir işçidedir (terrain-set.js). Dönen: { ink: dış tepelerin rengi (ground-bake.js), material, ready: ağlar root'a eklenince çözülen söz }.
 */
export function phoneTerrain({ hm, ground, kinds, map, root, scene, level }) {
  const { x0, z0, cell, nx, nz, data } = hm, avg = ground.layers.map(l => l.avg), macro = ground.macro, job = { hm: { x0, z0, cell, nx, nz, data }, map, kinds, avg, macro, level };
  const { material, fill } = groundMaterial({ ground, shared: SHARED, box: [BOUNDS.x0, BOUNDS.z0, 1 / (BOUNDS.x1 - BOUNDS.x0), 1 / (BOUNDS.z1 - BOUNDS.z0)] });
  const show = r => { fill(r); for (const m of r.meshes) root.add(terrainMesh(m, material, scene)); };
  return { ink: groundTint(avg, macro), material, ready: runWorker(workerCode, job).then(r => show(r || buildTerrainSet(job))) };
}

function terrainMesh({ position, normal, soft, hard, lay, index, blocks, shade }, material, scene) {
  const geo = new THREE.BufferGeometry(); for (const [k, a, unit] of [['normal', normal, true], ['aSoft', soft, true], ['aHard', hard, true], ['aLay', lay, false]]) geo.setAttribute(k, new THREE.BufferAttribute(a, 4, unit)); geo.setAttribute('position', new THREE.BufferAttribute(position, 3)); geo.setIndex(new THREE.BufferAttribute(index, 1));
  const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'arazi'; return tile(m, blocks, scene, shade);
}
