// Yalnız gökyüzü/bulut: 4 yön, 17.2
import { createMaterials } from '../src/world/materials.js';
import { createEnvironment } from '../src/world/environment.js';
export default async function ({ scene, camera, renderer, view }) {
  createMaterials({ level: 'low' }, renderer); const env = createEnvironment({ scene, renderer, quality: { level: 'low', shadows: false } }), a = view * 90;
  camera.fov = 75; camera.updateProjectionMatrix(); camera.position.set(0, 60, 0); camera.rotation.set(0.45, -a * Math.PI / 180 + Math.PI, 0, 'YXZ'); camera.updateMatrixWorld(); env.setHour([17.2, 17.2, 17.2, 17.2, 13, 19.5, 22, 6.6][view]); env.update(1, { camera });
}
