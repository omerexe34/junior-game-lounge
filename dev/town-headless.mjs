import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { Batch } from '../src/world/batch.js';
import { BOUNDS, baseHeight } from '../src/world/layout.js';
import * as town from '../src/world/town.js';
import { createStubKit } from './town-stubkit.js';
/** Çizimsiz kasaba: gerçek Ground + araziyi terrain.js ile aynı ızgarada kurar. makeKit verilmezse vekil kit kullanılır. */
export function buildHeadless(makeKit = createStubKit, quality = { level: 'high', foliage: 1 }) {
  const plan = town.plan(), ground = new Ground(), batch = new Batch(), scene = new THREE.Scene(), cell = 2;
  const nx = (BOUNDS.x1 - BOUNDS.x0) / cell + 1, nz = (BOUNDS.z1 - BOUNDS.z0) / cell + 1, data = new Float32Array(nx * nz);
  const inB = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = BOUNDS.x0 + i * cell, z = BOUNDS.z0 + j * cell; let y = baseHeight(x, z); for (const m of plan.mods) if (inB(m.bounds, x, z)) y = m.fn(x, z, y); data[j * nx + i] = y; }
  ground.setHeightmap({ x0: BOUNDS.x0, z0: BOUNDS.z0, cell, nx, nz, data }, (x, z) => { for (const s of plan.surfaces) if (inB(s.bounds, x, z)) { const m = s.fn(x, z); if (m) return m; } return 'grass'; });
  batch.bands = quality.level !== 'high'; const kit = makeKit({ scene, batch, ground, quality, mats: {} }); // telefonun uzaklık bantları
  const out = town.build({ scene, batch, ground, quality, mats: {}, kit, plans: [plan] }); return { ground, batch, scene, kit, town: out, plan };
}
/**
 * Balistik deneme. Kalkıştan 'v' hızla yüzeyi izler, yüzey altından kaçınca uçar (g=12), inişte durur.
 * hop > 0 ise dudakta dikey hız eklenir. Dönüş: {ok, reason, x,y,z, t, vn, inBox}
 */
const G = 12, col = {}, n = {};
export function fly(ground, tr, v, hop = 0) {
  const f = tr.from, s = Math.sin(f.yaw), c = Math.cos(f.yaw), dt = 1 / 240; let x = f.x - s * 1, z = f.z - c * 1, y = ground.height(x, z, f.y + 0.3), vy = 0, slope = 0, air = false, t = 0;
  for (let i = 0; i < 1200; i++) {
    const px = x, pz = z; x += s * v * dt * (air ? 1 : 1 / Math.hypot(1, slope)); z += c * v * dt * (air ? 1 : 1 / Math.hypot(1, slope));
    if (!air) {
      const g = ground.height(x, z, y + 0.3); if (y - g > 0.06) { air = true; vy = slope * v / Math.hypot(1, slope) + hop; v = v / Math.hypot(1, slope); }
      else { slope = (g - y) / Math.hypot(x - px, z - pz); y = g; if (Math.hypot(x - f.x, z - f.z) > 5) return { ok: false, reason: 'kalkmadı', x, y, z }; }
    }
    if (air) {
      y += vy * dt - G / 2 * dt * dt; vy -= G * dt; t += dt;
      ground.collide(x, z, 0.4, y + 0.28, y + 1.5, col); if (col.hit && t > 0.05) return { ok: false, reason: 'duvar', x, y, z, solid: col.solid };
      const g = ground.height(x, z, y + 0.3);
      if (vy < 0 && y <= g) {
        ground.normal(x, z, g + 0.4, n); const vn = -(s * v * n.x + vy * n.y + c * v * n.z), b = tr.to, dx = x - b.x, dz = z - b.z, lx = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw), lz = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw);
        const inBox = Math.abs(lx) <= b.w / 2 + 0.05 && Math.abs(lz) <= b.d / 2 + 0.05; return { ok: inBox, reason: inBox ? 'indi' : 'kutu dışı', x, y: g, z, t, vn, lx, lz };
      }
    }
  }
  return { ok: false, reason: 'zaman' };
}
