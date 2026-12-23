// Çevre sahnesi: gerçek arazi + (varsa) gerçek planlar + deneme cisimleri. ?: view = SHOTS sırası
import { Batch } from '../src/world/batch.js';
import { Ground } from '../src/core/ground.js';
import { createMaterials } from '../src/world/materials.js';
import { buildTerrain } from '../src/world/terrain.js';
import { createEnvironment } from '../src/world/environment.js';
import * as mountain from '../src/world/mountain.js';
import * as town from '../src/world/town.js';
window.__plans = { mountain: mountain.plan, town: town.plan };
const SHOTS = [ // [saat, kamera, bakış, oyuncu]
  [17.2, [6, 57, -132], [0, 30, 0]], [17.2, [-26, 6.5, 172], [8, 2, 215]], [13, [40, 34, 10], [0, 20, 70]], [19.35, [-10, 14, 150], [-90, 12, 230]], [23, [6, 57, -132], [0, 30, 0]], [17.2, [13, 8.2, 163], [0, 6.5, 146]], [17.2, [0, 168, -492], [30, 60, 0]], [8, [120, 30, 60], [-60, 20, 40]], [15, [200, 60, -20], [240, 40, -80]], [17.2, [60, 130, -340], [0, 90, -240]], [17.2, [-60, 60, -60], [30, 20, 60]], [11, [0, 60, 60], [0, 90, -200]],
];
export function props(batch, ground) {
  const y = 5.4, B = 3; let i = 0;
  for (const m of ['plaster', 'stoneWall', 'concrete', 'wood', 'plank', 'marble']) { const x = -12 + i++ * 5; batch.box({ x, z: 146, w: 4, d: 3, y0: 0, y1: 6.5 + B, mat: m, top: 'concrete' }); batch.quad([x - 0.5, 6.4, 147.52], [x + 0.5, 6.4, 147.52], [x + 0.5, 7.7, 147.52], [x - 0.5, 7.7, 147.52], 'glass'); batch.quad([x - 2.2, 9.4, 148.2], [x + 2.2, 9.4, 148.2], [x + 2.2, 10.9, 146], [x - 2.2, 10.9, 146], 'roofTile'); }
  batch.box({ x: 0, z: 154, w: 34, d: 7, y0: 0, y1: y + 0.55, mat: 'stoneWall', top: 'cobble' }); void ground;
}
export default async function ({ THREE, scene, camera, renderer, view }) {
  const lv = window.__level || 'high', Q = { level: lv, shadows: lv !== 'low', shadowSize: lv === 'high' ? 2048 : 1024 }, t0 = performance.now(), mats = createMaterials(Q, renderer), t1 = performance.now(), env = createEnvironment({ scene, renderer, quality: Q }), t2 = performance.now(), ground = new Ground();
  const plans = []; for (const f of ['mountain', 'town']) try { plans.push(window.__plans?.[f]?.() || {}); } catch (e) { console.log('plan yok', f, e.message); }
  await buildTerrain({ scene, ground, mats, plans, quality: Q }).ready; const t3 = performance.now(); console.log(`süre: malzeme ${t1 - t0 | 0}, çevre ${t2 - t1 | 0}, arazi ${t3 - t2 | 0} ms`);
  const batch = new Batch(); props(batch, ground); await batch.flush(scene, mats).ready;
  const y0 = 5.95, ball = new THREE.SphereGeometry(0.8, 32, 20); ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3));
  ['paint', 'metal', 'glass', 'plaster', 'rock', 'emissive'].forEach((k, i) => { const m = new THREE.Mesh(ball, k === 'paint' ? new THREE.MeshPhysicalMaterial({ color: '#c8502b', roughness: 0.3, clearcoat: 1 }) : mats[k]); m.position.set(-8 + i * 3, y0 + 0.8, 153); m.castShadow = m.receiveShadow = true; scene.add(m); });
  const [h, c, l] = SHOTS[view]; camera.fov = 62; camera.near = 0.15; camera.far = 1600; camera.updateProjectionMatrix(); camera.position.set(...c); camera.lookAt(...l); camera.updateMatrixWorld();
  const g = ground.terrainY(c[0], c[2]); if (camera.position.y < g + 1.7) camera.position.y = g + 1.7;
  env.setHour(h, true); env.update(3, { camera, player: { pos: camera.position }, time: 0 }); renderer.info.autoReset = false; renderer.info.reset();
  return { render() { renderer.render(scene, camera); const err = renderer.getContext().getError(); if (err) console.log('GL hata', err); } };
}
