import { Ground } from '../src/core/ground.js';
import { createWorld } from '../src/world/index.js';
/** Kasaba gerçek dünyanın içinde: [saat, kamera, hedef]. */
const SHOTS = [
  [10, 'spawn'], [16, [31, 47.6, -76], [26, 43, -52]], [17, [-20, 31, 22], [14, 29.5, 12]], [11, [-6, 11.6, 131], [-11, 11, 112]], [18.5, [30, 5.2, 175], [-6, 10, 120]],
  [15, [-16, 17.6, 92], [26, 19, 84]], [20.5, [-3, 11.4, 126], [30, 11, 118]], [12, [90, 70, 230], [-10, 18, 20]], [16, [-83.5, 32, -6], [-83, 24, 30]], [16, [23, 41.6, -41], [28, 36, -30]],
  [14, [-40, 5, 172], [-72, 5, 150]], [17, [-44, 38, -18], [-35, 30, 12]],
];
export default async ({ scene, camera, renderer, view }) => {
  const quality = { level: 'mid', shadows: true, shadowSize: 1536, foliage: 0.7, far: 900 }, ground = new Ground(), w = await createWorld({ scene, renderer, ground, quality }), [h, c, l] = SHOTS[view], s = w.spawn;
  camera.fov = 66; camera.near = 0.15; camera.far = 2600; camera.updateProjectionMatrix(); if (c === 'spawn') { camera.position.set(s.x, s.y + 2.1, s.z - 2.4); camera.lookAt(s.x, s.y + 0.4, s.z + 10); } else { camera.position.set(...c); camera.lookAt(...l); }
  camera.updateMatrixWorld(); w.env.setHour(h, true); w.update(3, { camera, player: { pos: camera.position, yaw: 0, speed: 0 }, time: 1 });
  return { render() { renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, camera); console.log('[info] çizim', view, renderer.info.render.calls, renderer.info.render.triangles); } };
};
