import { stubWorld, light } from './missions-world.js';
import { createMarkers } from '../src/game/markers.js';
import { createGhostView, createRecorder, decodeGhost } from '../src/game/missions-ghost.js';
/** Görünümler: 0 yarış yolu, 1 meydan, 2 merdiven ve tebeşir, 3 bayraklar yakın, 4 altın dişli yakın, 5 atlas, 6 hayalet, 7 teraslar, 8 önerilen transferin bayrakları */
export default async function ({ THREE, scene, camera, renderer, view }) {
  const { ground, world } = stubWorld(scene, renderer); light(scene);
  const m = createMarkers({ scene, ground, races: world.races, transfers: world.transfers, zones: world.scoreZones, deliveries: world.deliveries, simit: world.simit, simitci: world.places.cafe });
  const p = { pos: new THREE.Vector3(0, 0, 40) }; const look = (x, y, z, a, b, c) => { camera.position.set(x, y, z); camera.lookAt(a, b, c); };
  if (view === 0) { m.gates(world.races[0].points, 1); m.gates(world.races[0].points, 3); look(1.5, 5.8, 1, -1, 1.6, 26); }
  if (view === 1) look(36, 5.5, 52, 16, 1.5, 28);
  if (view === 2) look(20.5, 8.3, 8, 20, 2.6, 18);
  if (view === 3) { m.target(world.deliveries[1]); look(-16, 2.4, 51, -15, 1.3, 42); p.pos.set(-13.2, 0, 40.2); }
  if (view === 4) { p.pos.set(0, 0, 50); m.burst(3, 1, 38, 'gold'); for (let k = 0; k < 22; k++) m.update(1 / 60, 2, p); look(3.3, 1.2, 39.7, 3, 1, 38); }
  if (view === 7) look(-9, 7.5, 6, -22, 3, 20);
  if (view === 6) { const g = createGhostView(scene), r = createRecorder(); r.start({ x: 0, y: 0, z: 30 }, 0); for (let i = 0; i < 200; i++) r.step(0.02, { x: Math.sin(i * 0.015) * 2, y: 0, z: 30 + i * 0.08 }, Math.cos(i * 0.015) * 0.3); g.load(decodeGhost(r.finish(4, []))); p.pos.set(0, 0, 25); for (let k = 0; k < 60; k++) g.update(k / 60 + 1, 1 / 60, p); look(-1.7, 1.5, 40, 0.9, 0.9, 37.9); }
  if (view === 8) { const t = world.transfers[0], f = t.from; look(f.x - Math.sin(f.yaw || 0) * 9 + 1, f.y + 3, f.z - Math.cos(f.yaw || 0) * 9, t.to.x, t.to.y + 0.8, t.to.z); m.update(1 / 60, 2, p, f); }
  if (view !== 4) m.update(1 / 60, 3, p, view === 8 ? world.transfers[0].from : null);
  if (view === 5) { const t = scene.getObjectByName('bezler').material.map, k = scene.getObjectByName('boyalar').material.map; scene.clear(); scene.background = new THREE.Color('#777'); const q = (map, x, w, h) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false })); o.position.x = x; scene.add(o); }; q(t, -2.6, 5, 5); q(k, 2.7, 5, 2.5); look(0, 0, 6.6, 0, 0, 0); }
}
