import { stage, sheet, createRider, PRO_LOADOUT, FULL, DEFAULT_LOADOUT } from './rider-stage.js';
import { createBike } from '../src/models/bike.js';
import { Ground } from '../src/core/ground.js';
/** Ragdoll dizisi: 0 düz zemin, 1 merdiven aşağı, 2 duvara çarpma. */
export default function (C) {
  const { THREE, scene, view } = C; stage(C); const ground = new Ground(); ground.setHeightmap({ x0: -40, z0: -40, cell: 40, nx: 3, nz: 3, data: new Float32Array(9) });
  const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: '#d8b886' })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
  if (view === 1) { const n = 14, rise = 0.17, run = 0.3; ground.addStairs({ x: 0, z: 1.5, w: 5, d: n * run, yLow: 0, yHigh: n * rise, steps: n, yaw: Math.PI }); for (let k = 0; k < n; k++) box(5, (k + 1) * rise, run, 0, (k + 1) * rise / 2, 1.5 + n * run / 2 - (k + 0.5) * run); }
  if (view === 2) { ground.addBox({ x: 0, z: 3, w: 5, d: 0.5, y0: 0, y1: 2 }); box(5, 2, 0.5, 0, 1, 3); }
  const r = createRider([PRO_LOADOUT, FULL, DEFAULT_LOADOUT][view]), b = createBike(PRO_LOADOUT, { lod: 1 }); b.update({ dt: 0 }); scene.add(r.group); for (let i = 0; i < 9; i++) r.update({ dt: 1 / 60, mode: 'ride', bike: b, crouch: 0.3, fore: 0, grounded: true, speed: 9 });
  const m = new THREE.Matrix4().makeRotationX(0.25).setPosition(0, view === 1 ? 2.6 : 0.1, view === 1 ? -0.6 : 0); r.startRagdoll({ matrix: m, vel: new THREE.Vector3(0.6, 1, [7, 5, 8][view]), spin: new THREE.Vector3(3, 0.5, 0.8) });
  const T = [0.02, 0.2, 0.4, 0.6, 0.9, 1.3, 2.0, 4.5]; let t = 0, q = { x: 0, y: 1, z: 0 };
  return sheet(C, 4, 2, T.map(u => { const c = { fov: 32, at: [0, 0, 0], from: [0, 0, 0], before() { while (t < u) { q = r.updateRagdoll(1 / 60, ground); t += 1 / 60; } c.at = [q.x, q.y, q.z]; c.from = [q.x + 3.6, q.y + 1.6, q.z + 0.9]; if (u > 4) console.log('durdu', q.settled); } }; return c; }));
}
