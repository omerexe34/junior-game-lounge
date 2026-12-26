// Arayüz denemeleri için sahte zemin ve sahne. Kayıt ve görevler gerçek modüllerdir.
import * as THREE from 'three';
import { rng } from '../src/core/math.js';
import { Ground } from '../src/core/ground.js';

export function stubGround() { const g = new Ground(), nx = 5, nz = 5; g.setHeightmap({ x0: -400, z0: -600, cell: 250, nx, nz, data: new Float32Array(nx * nz) }, () => 'stone'); return g; }

/** Arayüzün arkasında duracak, ışığı ve renkleri gerçeğe benzeyen küçük bir kasaba. */
export function stubScene(scene, camera) {
  const r = rng(5); scene.background = new THREE.Color('#a9d3e6'); scene.fog = new THREE.Fog('#cfe0dd', 60, 190); scene.add(new THREE.HemisphereLight('#cfe6f5', '#c9a071', 1.6)); const sun = new THREE.DirectionalLight('#ffdca8', 3); sun.position.set(30, 30, 12); scene.add(sun);
  const box = (x, y, z, w, h, d, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })); m.position.set(x, y + h / 2, z); scene.add(m); };
  box(0, -9.2, 100, 600, 0.2, 240, '#129aa3'); for (let i = 0; i < 26; i++) box(0, -i * 0.32 - 1, 4 + i * 1.1, 7, 1, 1.1, i % 2 ? '#cbb894' : '#d8c6a3'); box(0, -1, -20, 40, 1, 47, '#c4b391');
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const w = r.range(6, 9), h0 = r.range(5, 9), z = -8 + i * 8, y = -Math.max(0, z - 4) * 0.29 - 1; box(s * (4 + w / 2 + r() * 2), y - 3, z, w, h0 + 3, 7, r.pick(['#fbf7ee', '#e9cfa0', '#f3e3c8'])); box(s * (4 + w / 2 + 1), y + h0, z, w + 1.4, 0.6, 8, '#c25a34'); for (let k = 0; k < 3; k++) box(s * 4.6, y + 1.6 + k * 2.4, z - 1 + (k % 2) * 2, 1, 1.3, 1, '#2d6aa8'); }
  box(0, -1, -4, 0.3, 1.7, 0.9, '#d6402b'); camera.position.set(1.4, 2.6, -10.5); camera.lookAt(0, -0.6, 8); camera.fov = 60; camera.updateProjectionMatrix();
}
