import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { Batch } from '../src/world/batch.js';
import { createMaterials } from '../src/world/materials.js';
import { buildTerrain } from '../src/world/terrain.js';
import * as town from '../src/world/town.js';
import { createKit } from '../src/world/kit.js';
/** Yalnız kasaba sahnesi: gerçek malzeme ve arazi, basit gökyüzü. makeKit verilirse gerçek kit. */
export async function townScene({ scene, renderer, makeKit = createKit, quality = { level: 'mid', shadows: true, shadowSize: 2048, dpr: 1, foliage: 0.7, far: 700 }, shadowBox = 90, focus = [0, 20, 40] }) {
  scene.background = new THREE.Color('#bfe0ee'); scene.fog = new THREE.Fog('#cfe3e6', 180, 900);
  const mats = createMaterials(quality, renderer), ground = new Ground(), plans = [town.plan()]; await buildTerrain({ scene, ground, mats, plans, quality }).ready;
  const batch = new Batch(), kit = makeKit({ scene, batch, ground, quality, mats }), t0 = performance.now(), out = town.build({ scene, batch, ground, quality, mats, kit, plans });
  await batch.flush(scene, mats).ready; kit.flush?.(); console.log('[info] kasaba kurulumu ms', Math.round(performance.now() - t0), JSON.stringify(kit.stats));
  scene.add(new THREE.HemisphereLight('#dff0ff', '#b59a78', 1.3)); const sun = new THREE.DirectionalLight('#ffe9c4', 3.4); sun.position.set(focus[0] - 90, focus[1] + 110, focus[2] + 100); sun.target.position.set(...focus); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -shadowBox, right: shadowBox, top: shadowBox, bottom: -shadowBox, near: 1, far: 500 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 900), new THREE.MeshStandardMaterial({ color: '#12a0a8', roughness: 0.15 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0, 580); scene.add(sea);
  return { out, ground, kit, mats };
}
/** views: [[kamera], [hedef], fov?] */
export const shoot = views => async ctx => {
  const v = views[ctx.view], r = await townScene({ ...ctx, ...(v[3] || {}), focus: v[1] }); ctx.camera.position.set(...v[0]); ctx.camera.fov = v[2] || 60; ctx.camera.updateProjectionMatrix(); ctx.camera.lookAt(...v[1]); r.kit.update?.(0.016, { camera: ctx.camera, time: 1 }); return r;
};
