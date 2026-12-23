// Önizleme: CAM ortam değişkeni yerine dev/mountain-cams.js listesi kullanılır.
import { Ground } from '../src/core/ground.js'; import { Batch } from '../src/world/batch.js'; import { createMaterials } from '../src/world/materials.js'; import { buildTerrain } from '../src/world/terrain.js';
import { createKit } from '../src/world/kit.js'; import * as mountain from '../src/world/mountain.js'; import { CAMS } from './mountain-cams.js';
export default async function ({ THREE, scene, camera, renderer, view }) {
  const quality = { level: 'high', shadows: true, shadowSize: 2048, dpr: 1, foliage: 1, far: 900 }, mats = createMaterials(quality, renderer), ground = new Ground(), plans = [mountain.plan()];
  await buildTerrain({ scene, ground, mats, plans, quality }).ready; const batch = new Batch(); const kit = createKit({ scene, batch, ground, quality, mats });
  const t0 = performance.now(), ctx = { scene, batch, ground, quality, mats, kit, plans }, w = mountain.build(ctx); await w.ready; await batch.flush(scene, mats).ready; kit?.flush?.(); console.log('kurulum ms', (performance.now() - t0).toFixed(0));
  scene.background = new THREE.Color('#bcd7e6'); scene.fog = new THREE.Fog('#c9dbe0', 150, 900); scene.add(new THREE.HemisphereLight('#cfe4f2', '#8a7a5a', 1.5));
  const c = CAMS[view % CAMS.length], [px, py, pz] = c.from, [tx, ty, tz] = c.to, G = (x, y, z) => y < 0 ? -1e3 : y;
  const base = (x, z, y) => c.rel === false ? y : ground.height(x, z, 1e4, {}) + y; camera.position.set(px, G(px, base(px, pz, py), pz), pz); camera.lookAt(tx, base(tx, tz, ty), tz); camera.fov = c.fov || 60; camera.far = 1200; camera.near = 0.1; camera.updateProjectionMatrix();
  const sun = new THREE.DirectionalLight('#ffe2b4', 3.2); const tgt = new THREE.Vector3(tx, base(tx, tz, ty), tz), S = c.sh || 60; sun.position.set(tgt.x - 90, tgt.y + 95, tgt.z + 70); sun.target.position.copy(tgt); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);
  w.update?.(0.016, { camera, player: null, time: 1 });
}
