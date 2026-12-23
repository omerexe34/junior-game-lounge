/** Taşıtlar gerçek kit malzemesiyle. Adres: ?a=sahin,hatch. Görünümler: 0 ön çapraz, 1 arka çapraz, 2 yan, 3 ön yakın, 4 kademeler, 5 üst. */
import { Ground } from '../src/core/ground.js'; import { Batch } from '../src/world/batch.js'; import { createMaterials } from '../src/world/materials.js'; import { createKit } from '../src/world/kit.js'; import { createEnvironment } from '../src/world/environment.js'; import { parkCar } from '../src/world/park-cars.js'; import { PROPS } from '../src/world/kit-props.js';
const Q = window.__arac || 'sahin', KAM = null, COLORS = ['#c8302a', '#e0a526', '#1f5f8b', '#fbf7ee', '#2f6350'];
export default async function ({ THREE, scene, camera, renderer, view }) {
  const quality = { level: window.__level || 'high', shadows: true, shadowSize: 2048, foliage: 1, far: 400 }, ground = new Ground(), mats = createMaterials(quality, renderer), env = createEnvironment({ scene, renderer, quality }), batch = new Batch(), kit = createKit({ scene, batch, ground, quality, mats }), ids = Q.split(',');
  const g = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#b9ac94', roughness: 1 })); g.receiveShadow = true; scene.add(g);
  for (const q of ids) for (const l of [0, 1, 2]) { const [id, k = l] = q.split(':'); PROPS['dene_' + q + (l || '')] = { build: S => parkCar(S, id, +k), d: 300, keep: true }; } // ad:kademe
  const list = view === 4 && !KAM ? ids.flatMap(id => ['dene_' + id, 'dene_' + id + '1', 'dene_' + id + '2']) : ids.map(id => 'dene_' + id), n = list.length, gap = 3.1;
  list.forEach((t, i) => kit.put(t, { x: (i - (n - 1) / 2) * gap, y: 0, z: 0, yaw: view === 2 ? Math.PI / 2 : 0 }, COLORS[(view === 4 ? Math.floor(i / 3) : i) % 5]));
  batch.flush(scene, mats); kit.flush(); const C = KAM ? KAM[view] : { 0: [[3.2 + n, 1.7, 5.2 + n * 1.2], [0, 0.6, 0]], 1: [[-3.4 - n, 2.1, -5 - n * 1.2], [0, 0.6, 0]], 2: [[0, 1.2, 9], [0, 0.65, 0]], 3: [[1.6, 1.15, 4.2], [0.1, 0.6, 1.2]], 4: [[4, 2.2, 9 + n * 1.2], [0, 0.6, 0]], 5: [[2.2, 5, 3.4], [0, 0.4, 0.2]] }[view];
  camera.fov = C[2] || 38; camera.near = 0.1; camera.far = 600; camera.updateProjectionMatrix(); camera.position.set(...C[0]); camera.lookAt(...C[1]); camera.updateMatrixWorld(); env.setHour(16, true); env.update(3, { camera, player: { pos: camera.position, yaw: 0, speed: 0 }, time: 1 }); kit.update?.(1, { camera });
}
