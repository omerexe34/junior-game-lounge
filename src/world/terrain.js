import * as THREE from 'three';
import { BOUNDS, baseHeight } from './layout.js';
/** plans: town.plan() ve mountain.plan() çıktıları. Yükseklik haritasını kurar, ground'a verir, ağı çizer. */
const CELL = 2;
const inB = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
export function buildTerrain({ scene, ground, mats, plans }) {
  const nx = (BOUNDS.x1 - BOUNDS.x0) / CELL + 1, nz = (BOUNDS.z1 - BOUNDS.z0) / CELL + 1, data = new Float32Array(nx * nz);
  const mods = plans.flatMap(p => p.mods || []), surf = plans.flatMap(p => p.surfaces || []);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = BOUNDS.x0 + i * CELL, z = BOUNDS.z0 + j * CELL; let y = baseHeight(x, z); for (const m of mods) if (inB(m.bounds, x, z)) y = m.fn(x, z, y); data[j * nx + i] = y; }
  const matAt = (x, z) => { for (let k = surf.length - 1; k >= 0; k--) if (inB(surf[k].bounds, x, z)) { const m = surf[k].fn(x, z); if (m) return m; } return z > 178 ? 'sand' : 'grass'; };
  const hm = { x0: BOUNDS.x0, z0: BOUNDS.z0, cell: CELL, nx, nz, data }; ground.setHeightmap(hm, matAt);
  const TINT = { grass: '#8f9d52', dirt: '#a07a50', trail: '#8a5c38', sand: '#e2cfa2', rock: '#a0978a', gravel: '#ada08c', cobble: '#a59a88', asphalt: '#5a5c5e', stone: '#b5a88f', concrete: '#b9b5ab' };
  const CH = 32, c = new THREE.Color(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  for (let cj = 0; cj < nz - 1; cj += CH) for (let ci = 0; ci < nx - 1; ci += CH) {
    const w = Math.min(CH, nx - 1 - ci), h = Math.min(CH, nz - 1 - cj), P = [], C = [], I = [], N = [];
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const gi = ci + i, gj = cj + j, x = BOUNDS.x0 + gi * CELL, z = BOUNDS.z0 + gj * CELL, at = (a, b) => data[Math.min(nz - 1, Math.max(0, b)) * nx + Math.min(nx - 1, Math.max(0, a))];
      P.push(x, at(gi, gj), z); const dx = at(gi - 1, gj) - at(gi + 1, gj), dz = at(gi, gj - 1) - at(gi, gj + 1), l = Math.hypot(dx, 2 * CELL, dz); N.push(dx / l, 2 * CELL / l, dz / l);
      c.set(TINT[matAt(x, z)] || '#8f9d52'); C.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, d = a + 1, b = a + w + 1, e = b + 1; I.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh);
  }
  return hm;
}
