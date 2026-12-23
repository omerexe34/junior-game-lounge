import { townScene } from './town-scene.js';
import { createKit } from '../src/world/kit.js';
import { createMarkers } from '../src/game/markers.js';
/** Gerçek kasabada işaretler. ?: her görünüm bir transferin gerisinden/yanından bakar. */
const IDS = ['dolmus', 'cayci', 'dirsek', 'liman', 'hasan', 'begonvil'];
export default async function (ctx) {
  const { THREE, scene, camera, view } = ctx; const first = IDS[view % IDS.length]; const r = await townScene({ ...ctx, makeKit: createKit, focus: [0, 20, 40] });
  const o = r.out, m = createMarkers({ scene, ground: r.ground, races: o.races || [], transfers: o.transfers, zones: o.scoreZones || [], deliveries: o.deliveries || [], simit: o.simit || [], simitci: o.places?.cafe || null });
  console.log('[info]', (o.races || []).length, 'yarış', o.transfers.length, 'transfer', (o.scoreZones || []).length, 'bölge', (o.simit || []).length, 'simit'); let tri = 0; for (const c of m.root.children) { const n = (c.geometry.index?.count || 0) / 3 * (c.isInstancedMesh ? c.count : 1); tri += n; console.log('[info]', c.name, Math.round(n), c.visible); }
  const cam = (x, y, z, a, b, c) => { camera.fov = 62; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(a, b, c); }, p = { pos: new THREE.Vector3(0, -99, 0) };
  if (view >= 6) { // yarış başlangıcı (6), yarış ortası (7), meydan (8), çarşıda simitçi (9)
    const R = o.races[view === 7 ? 1 : 0].points, i = view === 7 ? 6 : 0, g = R[i], s = Math.sin(g.yaw), c = Math.cos(g.yaw), z = o.scoreZones[1], k = o.places.cafe;
    if (view < 8) { m.gates(R, view === 7 ? 6 : 1); cam(g.x - s * 9, g.y + 2.6, g.z - c * 9, g.x + s * 6, g.y + 1.6, g.z + c * 6); p.pos.set(g.x - s * 5, g.y, g.z - c * 5); } else if (view === 8) cam(z.x + z.r * 1.3, z.y + 7, z.z + z.r * 1.2, z.x, z.y + 1, z.z); else cam(k.x + 7, k.y + 3, k.z + 8, k.x, k.y + 1, k.z);
    return m.update(1 / 60, 2, p);
  }
  const t = o.transfers.find(q => q.id === first), f = t.from, s = Math.sin(f.yaw), c = Math.cos(f.yaw), at = p.pos.set(f.x - s * 5, f.y, f.z - c * 5);
  camera.fov = 62; camera.updateProjectionMatrix(); camera.position.set(f.x - s * 8 + c * 1.2, f.y + 2.8, f.z - c * 8 - s * 1.2); camera.lookAt(t.to.x, t.to.y + 0.8, t.to.z); m.update(1 / 60, 0, p, f); m.update(1 / 60, 2, p, f);
}
