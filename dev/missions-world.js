import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { Batch } from '../src/world/batch.js';
import { createMaterials } from '../src/world/materials.js';

/** İşaretleri denemek için küçük vekil dünya: eğimli arazi, merdiven, iki teras, taş meydan. */
export function stubWorld(scene, renderer) {
  const nx = 81, nz = 81, data = new Float32Array(nx * nz), hill = z => (z > 20 ? 0 : Math.min(9, (20 - z) * 0.18)), y0 = z => hill(z);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = y0(-80 + j * 2); const ground = new Ground(); ground.setHeightmap({ x0: -80, z0: -80, cell: 2, nx, nz, data }, (x, z) => (Math.abs(x) < 7 ? 'asphalt' : 'grass'));
  const batch = new Batch(), mats = createMaterials({ level: 'mid' }, renderer), P = [], I = [], U = [], C = [], c = new THREE.Color();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -80 + i * 2, z = -80 + j * 2; P.push(x, data[j * nx + i], z); U.push(x, z); c.set(Math.abs(x) < 7 ? '#6a6c6e' : '#8f9d52'); C.push(c.r, c.g, c.b); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, d = a + 1, b = a + nx, e = b + 1; I.push(a, b, d, b, e, d); } batch.surface(P, I, U, 'concrete', '#fff', C);
  const box = (x, z, w, d, y1, mat, color) => { batch.box({ x, z, w, d, y0: -1, y1, mat, color }); ground.addBox({ x, z, w, d, y0: -1, y1, mat: 'stone' }); };
  box(20, 34, 26, 20, 0.12, 'cobble', '#fff'); box(-22, 14, 8, 10, 4.2, 'stoneWall', '#fff'); box(-22, 27, 8, 8, 2.6, 'stoneWall', '#fff');
  const st = { x: 20, z: 19.5, w: 6, d: 9, yLow: 0.12, yHigh: 4.92, steps: 30, yaw: Math.PI }; ground.addStairs({ ...st, y0: -1, mat: 'stone' }); // güneye iner
  for (let k = 0; k < 30; k++) { const rise = 0.16, run = 0.3, lz = -4.5 + (k + 0.5) * run; batch.box({ x: 20, z: 19.5 - lz, w: 6, d: run, y0: -1, y1: 0.12 + (k + 1) * rise, mat: 'stoneWall' }); }
  box(20, 12.5, 6, 5, 4.92, 'stoneWall', '#fff'); batch.flush(scene, mats);
  const at = (x, z) => ({ x, y: ground.height(x, z, 99), z });
  const world = {
    spawn: { ...at(0, 30), yaw: 0 }, places: { cafe: { ...at(12, 40), yaw: 0 }, shop: at(30, 40), garage: at(26, 40) }, shuttleStops: [],
    races: [{ id: 'r1', name: 'Çınaraltı İnişi', points: [-40, -22, -4, 14, 32].map((z, i) => ({ ...at(Math.sin(i) * 2, z), yaw: 0, w: 7 })), times: { gold: 20, silver: 25, bronze: 35 } }, { id: 'r2', name: 'Kız Kulesi Sprint', points: [{ ...at(30, -10), yaw: 1.2, w: 4 }, at(40, 0)], times: { gold: 20, silver: 25, bronze: 35 } }],
    transfers: [{ id: 't1', name: 'Teras', difficulty: 3, reward: 500, from: { x: -22, y: 4.2, z: 17, yaw: 0, w: 4, d: 3 }, to: { x: -22, y: 2.6, z: 25.5, yaw: 0, w: 4, d: 4 } }, { id: 't2', name: 'Basamak', difficulty: 2, reward: 300, from: { x: 20, y: 4.92, z: 13.2, yaw: 0, w: 4, d: 3 }, to: { x: 20, y: 2.4, z: 19.6, yaw: 0, w: 5, d: 4 } }, ...[1, 4, 5].map((d, i) => ({ id: 'g' + d, name: 'x', difficulty: d, from: { ...at(-10 + i * -5, 40), yaw: 0, w: 3, d: 3 }, to: { ...at(-10 + i * -5, 46), yaw: 0, w: 3, d: 3 } }))],
    scoreZones: [{ id: 'z1', name: 'Pazar Meydanı', ...at(20, 34), r: 10, target: { bronze: 1000, silver: 2000, gold: 4000 } }], deliveries: [at(5, 44), at(-14, 36), at(26, 30)].map((p, i) => ({ id: 'd' + i, name: 'Müşteri', ...p })),
    simit: [at(3, 38), at(15, 31), { x: 20, y: 7, z: 17 }, at(-3, 36)], zones: [],
  };
  return { ground, world, mats };
}
export function light(scene, sunDir = [-60, 70, 50]) {
  scene.background = new THREE.Color('#a9d3df'); scene.fog = new THREE.Fog('#c4dfe2', 90, 330); scene.add(new THREE.HemisphereLight('#dceffa', '#a58a62', 1.5)); const s = new THREE.DirectionalLight('#ffe2b0', 3.2); s.position.set(...sunDir); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.04;
  Object.assign(s.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 220 }); scene.add(s);
}
