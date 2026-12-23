// Kit önizlemesi. Görünüm grubu KIT_SCENE yerine 'view' ile seçilir:
// 0 sokak, 1 çatılar, 2-4 cephe yakın plan, 5 sokak ters yön, 6.. eşya sergileri
import { Batch } from '../src/world/batch.js';
import { createKit } from '../src/world/kit.js';
import { createMaterials } from '../src/world/materials.js';
import { Ground } from '../src/core/ground.js';
import { street, showcase, SHOWS } from './kit-scenes.js';

export function stage({ THREE, scene, camera, renderer }) {
  scene.background = new THREE.Color('#a9cfe0'); scene.fog = new THREE.Fog('#c9dde0', 60, 400);
  scene.add(new THREE.HemisphereLight('#cfe4f2', '#b79a72', 1.5)); const sun = new THREE.DirectionalLight('#ffe2b4', 3.4); sun.position.set(-26, 34, 30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -32; c.right = c.top = 32; c.far = 120; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  const ground = new Ground(); ground.setHeightmap({ x0: -100, z0: -100, cell: 2, nx: 101, nz: 101, data: new Float32Array(101 * 101) }, () => 'stone');
  const mats = createMaterials({ level: 'mid' }, renderer), batch = new Batch(), kit = createKit({ scene, batch, ground, quality: { level: 'high' }, mats });
  const cam = (x, y, z, tx, ty, tz, fov = 50) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); };
  return { ground, mats, batch, kit, sun, cam };
}
export default async function (o) {
  const s = stage(o), { view, scene } = o; s.batch.box({ x: 0, z: 0, w: 120, d: 120, y0: -0.2, y1: 0, mat: false, top: 'cobble', topColor: '#fff' });
  const n = globalThis.__kitView ?? view; if (n < 8) street(s, n); else showcase(s, n - 8, SHOWS); await s.batch.flush(scene, s.mats).ready; s.kit.flush(); s.kit.update(0.8, { camera: o.camera, time: 0 }); console.log('kit', JSON.stringify(s.kit.stats));
}
