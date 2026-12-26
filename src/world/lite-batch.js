import * as THREE from 'three';
import { drop } from '../core/release.js';
import { ask } from './crew.js';
import { tile } from './lod-tiles.js';
import { tint8 } from './tint.js';
import { weave } from './weave.js';
/** Telefon yolunda durağan yapıların (batch.js) ağları. Örme işi ayrı bir işçidedir (weave.js, crew.js): ana iş parçacığı o sırada canlıları, sürücüyü ve arayüzü kurar. */

/** Kutu, işçiye kopyalanacak en küçük hâlinde: konum ve uv f32, normal i8, renk u8 (karekök). */
function packed({ mat, cell, noShadow, strip, parts, p, n, u, c, i, w, far }) {
  const C = new Uint8Array(c.n); for (let k = 0; k < C.length; k++) C[k] = tint8(c.a[k]); c.free();
  return { mat, cell, noShadow, strip, parts, p: p.take(), n: n.take(), u: u.take(), c: C, i: i.take(), w: w.take(), far: far.take() };
}

/**
 * Doku dizisindeki bütün kutuları karolu ağlara çevirip root'a ekler. o: { layers, wrap, level, range, cell, material, scene, label: pişmiş dünyadaki adı }. Dönen söz ağlar
 * eklenince çözülür. O zamana dek root'ta malzemeyi taşıyan boş bir ağ durur: gölgelendirici, ağlar örülürken derlenmeye başlar.
 */
export function tiledMeshes(root, bins, { material, scene, label, ...o }) {
  const hold = new THREE.Mesh(new THREE.BufferGeometry(), material); hold.isBatchedMesh = true; hold.visible = false; root.add(hold);
  const job = { ...o, bins: bins.map(packed) }; return ask('dokumaci', 'yapi', job, weave, { label }).then(r => { root.remove(hold); wovenMeshes(root, r, material, scene); for (const b of job.bins) for (const k in b) if (ArrayBuffer.isView(b[k])) drop(b[k]); }); // işçi yanıt verene dek saklanır: susarsa iş burada yapılır
}
/** Örülmüş ağları (weave.js) root'a ekler. */
export const wovenMeshes = (root, list, material, scene) => { for (const m of list) root.add(mesh(m, material, scene)); };

function mesh({ position, normal, uv, color, index, nodes, shade }, material, scene) {
  const g = new THREE.BufferGeometry(); for (const [k, a, size, unit] of [['position', position, 3], ['normal', normal, 4, true], ['uv', uv, 2], ['color', color, 4, true]]) g.setAttribute(k, new THREE.BufferAttribute(a, size, !!unit)); g.setIndex(new THREE.BufferAttribute(index, 1));
  const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = material.name; return tile(m, nodes, scene, shade);
}
