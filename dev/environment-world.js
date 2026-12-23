// Bütün dünya (kasaba + dağ hazırsa) ile çevre denemesi.
import { Ground } from '../src/core/ground.js';
import { Batch } from '../src/world/batch.js';
import { createMaterials } from '../src/world/materials.js';
import { buildTerrain } from '../src/world/terrain.js';
import { createKit } from '../src/world/kit.js';
import { createEnvironment } from '../src/world/environment.js';
import * as town from '../src/world/town.js';
import * as mountain from '../src/world/mountain.js';
// index.js ile aynı sıra; ek olarak env.setLamps(kit.lamps)
async function createWorld({ scene, renderer, ground, quality }) {
  const mats = createMaterials(quality, renderer), plans = [mountain.plan(), town.plan()], env = createEnvironment({ scene, renderer, quality }); await buildTerrain({ scene, ground, mats, plans, quality }).ready;
  const batch = new Batch(), kit = createKit({ scene, batch, ground, quality, mats }), ctx = { scene, batch, ground, quality, mats, kit, plans }, a = town.build(ctx), b = mountain.build(ctx); await batch.flush(scene, mats).ready; kit.flush(); env.setLamps(kit.lamps); console.log('lamba', kit.lamps.length);
  return { env, spawn: a.spawn, update(dt, v) { env.update(dt, v); a.update?.(dt, v); b.update?.(dt, v); kit.update(dt, v); } };
}
const SHOTS = [
  [17.2, [16, 9, 134], [30, 4, 170]], [17.2, [6, 60, -128], [0, 25, 20]], [17.2, [-40, 10, 176], [20, 14, 60]], [13, [60, 48, 40], [-10, 15, 90]], [19.35, [10, 34, 20], [-60, 6, 200]], [21.8, [-14, 5, 176], [20, 6, 140]], [17.2, [0, 172, -500], [20, 60, 0]], [23.5, [-40, 14, 176], [20, 14, 60]],
];
export default async function ({ scene, camera, renderer, view }) {
  const quality = { level: window.__level || 'high', shadows: true, shadowSize: 2048, foliage: 1, far: 1200 }, ground = new Ground(), t = performance.now(), w = await createWorld({ scene, renderer, ground, quality }); console.log('dünya ms', performance.now() - t | 0);
  const [h, c, l] = SHOTS[view]; camera.fov = 62; camera.near = 0.15; camera.far = 2600; camera.updateProjectionMatrix(); const s = w.spawn;
  if (c === 'spawn') { camera.position.set(s.x - Math.sin(s.yaw) * 5, s.y + 2.2, s.z - Math.cos(s.yaw) * 5); camera.lookAt(s.x + Math.sin(s.yaw) * 10, s.y + 0.6, s.z + Math.cos(s.yaw) * 10); }
  else { camera.position.set(...c); camera.position.y = Math.max(c[1], ground.height(c[0], c[2], 1e3) + 1.8); camera.lookAt(...l); }
  camera.updateMatrixWorld(); w.env.setHour(h, true); w.update(3, { camera, player: { pos: camera.position, yaw: 0, speed: 0 }, time: 1 });
  return { render() { renderer.render(scene, camera); const n = renderer.info.render, a = n.calls, b = n.triangles; console.log('toplam (gölge dahil)', a, b); renderer.info.reset(); renderer.render(scene, camera); console.log('ikinci kare', n.calls, n.triangles);
    if (window.__view === 2 || window.__view === 6) { const kids = [...scene.children]; for (const k of kids) { if (k.isLight || !k.visible) continue; const by = {}; for (const o of kids) if (o !== k && !(o.name === 'cevre')) { by[o.uuid] = o.visible; o.visible = false; } renderer.info.reset(); renderer.render(scene, camera); if (n.calls > 6) console.log('  ', k.name || k.type, n.calls, n.triangles); for (const o of kids) if (o.uuid in by) o.visible = by[o.uuid]; } renderer.render(scene, camera); } } };
}
