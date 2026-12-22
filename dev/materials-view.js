// Doku panosu: her malzeme 3x3 m duvar + küre. Görünüm 0-1.
import { createMaterials, MATERIAL_KEYS } from '../src/world/materials.js';
export default async function ({ THREE, scene, camera, renderer, view }) {
  const t = performance.now(), mats = createMaterials({ level: 'high' }, renderer); console.log('malzeme ms', (performance.now() - t) | 0);
  renderer.toneMapping = THREE.NeutralToneMapping; scene.background = new THREE.Color('#9cc4dd');
  const sun = new THREE.DirectionalLight('#ffe9c4', 3.2); sun.position.set(-3, 4, 5); scene.add(sun, new THREE.HemisphereLight('#a8c4e2', '#c2a67c', 1.2));
  const keys = MATERIAL_KEYS.slice(view * 12, view * 12 + 12);
  keys.forEach((k, i) => {
    const x = (i % 4) * 3.1 - 4.65, y = 3.1 - ((i / 4) | 0) * 3.1, card = k === 'leafcard', g = new THREE.PlaneGeometry(3, 3), u = g.attributes.uv; if (!card) for (let n = 0; n < u.count; n++) u.setXY(n, u.getX(n) * 3, u.getY(n) * 3);
    const col = geo => { geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3)); return geo; };
    const p = new THREE.Mesh(col(g), mats[k]); p.position.set(x, y, 0); scene.add(p); if (card) return;
    const sg = new THREE.SphereGeometry(0.55, 32, 20), su = sg.attributes.uv; for (let n = 0; n < su.count; n++) su.setXY(n, su.getX(n) * 3.4, su.getY(n) * 1.7);
    const s = new THREE.Mesh(col(sg), mats[k]); s.position.set(x + 0.8, y - 0.8, 0.6); scene.add(s);
  });
  camera.fov = 40; camera.position.set(0, 0, 12.6); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
}
