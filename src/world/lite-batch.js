import * as THREE from 'three';
import { ask } from './crew.js';
import { tile } from './lod-tiles.js';
import { weave } from './weave.js';
/** Telefon yolunda durağan yapıların (batch.js) ağları. Örme işi ayrı bir işçidedir (weave.js, crew.js): ana iş parçacığı o sırada canlıları, sürücüyü ve arayüzü kurar. */

/** Kutunun dizileri işçiye bir seferde kopyalanabilen türde. Çift duyarlıdır: yuvarlama işçide yapılır. */
const packed = ({ mat, cell, noShadow, strip, parts, p, n, u, c, i, w, far }) => ({ mat, cell, noShadow, strip, parts, p: new Float64Array(p), n: new Float64Array(n), u: new Float64Array(u), c: new Float64Array(c), i: new Uint32Array(i), w: new Float64Array(w), far: new Uint32Array(far) });

/**
 * Doku dizisindeki bütün kutuları karolu ağlara çevirip root'a ekler. o: { layers, wrap, level, range, cell, material, scene }. Dönen söz ağlar
 * eklenince çözülür. O zamana dek root'ta malzemeyi taşıyan boş bir ağ durur: gölgelendirici, ağlar örülürken derlenmeye başlar.
 */
export function tiledMeshes(root, bins, { material, scene, ...o }) {
  const hold = new THREE.Mesh(new THREE.BufferGeometry(), material); hold.isBatchedMesh = true; hold.visible = false; root.add(hold);
  const job = { ...o, bins: bins.map(packed) }; return ask('dokumaci', 'yapi', job).then(r => { root.remove(hold); for (const m of r || weave(job)) root.add(mesh(m, material, scene)); });
}

function mesh({ position, normal, uv, color, index, nodes, shade }, material, scene) {
  const g = new THREE.BufferGeometry(); for (const [k, a, size, unit] of [['position', position, 3], ['normal', normal, 4, true], ['uv', uv, 2], ['color', color, 4, true]]) g.setAttribute(k, new THREE.BufferAttribute(a, size, !!unit)); g.setIndex(new THREE.BufferAttribute(index, 1));
  const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = material.name; return tile(m, nodes, scene, shade);
}
