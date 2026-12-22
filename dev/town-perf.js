import { Ground } from '../src/core/ground.js';
import { createWorld } from '../src/world/index.js';
/** Bütün dünyada kasabadan bakışta çizim bütçesi: grup grup çağrı ve üçgen (gölgesiz / gölgeli). */
const VIEWS = [[[26, 50.6, -98.6], [26, 48, -80]], [[-20, 31, 22], [14, 29.5, 12]], [[30, 5.2, 175], [-6, 10, 120]]];
export default async ({ scene, camera, renderer, view }) => {
  const quality = { level: 'low', shadows: true, shadowSize: 1024, foliage: 0.45, far: 700 }, w = await createWorld({ scene, renderer, ground: new Ground(), quality }), [c, l] = VIEWS[view];
  camera.fov = 66; camera.far = 2600; camera.updateProjectionMatrix(); camera.position.set(...c); camera.lookAt(...l); camera.updateMatrixWorld(); w.update(3, { camera, player: { pos: camera.position, yaw: 0, speed: 0 }, time: 1 });
  renderer.info.autoReset = false; const kids = scene.children.filter(o => !o.isLight && o.visible), groups = {}; for (const k of kids) (groups[k.name || k.type] ||= []).push(k);
  const count = (label, shadow) => { renderer.shadowMap.autoUpdate = shadow; renderer.shadowMap.needsUpdate = shadow; renderer.info.reset(); renderer.render(scene, camera); return `${label} ${renderer.info.render.calls}/${Math.round(renderer.info.render.triangles / 1000)}k`; };
  const out = [count('hepsi', false), count('gölgeli', true)];
  for (const g in groups) { for (const k of kids) k.visible = groups[g].includes(k); out.push(`${g}: ` + count('', false) + count(' +g', true)); } for (const k of kids) k.visible = true;
  console.log('[info] döküm', out.join(' | ')); return {};
};
