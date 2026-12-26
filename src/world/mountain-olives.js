import { mark } from '../i18n/index.js';
import { MILL, FARM, OLIVES } from './mountain-olive-plan.js';
import { bikeRack } from './mountain-summit.js';
/** Zeytinlik yapıları: tepede yel değirmeni, bağ evi avlusu, taş duvarlar, hasat eşyası. */
export const OLIVE_KEEP = [{ x: MILL.x, z: MILL.z, r: 10 }, { x: FARM.x, z: FARM.z, r: 11.5 }, { x: FARM.x - 8, z: FARM.z, r: 9 }, { x: FARM.x + 7, z: FARM.z - 3, r: 5 }];
export function buildOlives(ctx, W, terr) {
  const { kit, batch, ground } = ctx, T = { W, kit, terr }, at = (x, z) => ({ x, y: terr(x, z), z }), wall = (a, b, h = 0.9) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i < n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n], q = [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n]; kit.wall({ from: [p[0], terr(...p), p[1]], to: [q[0], terr(...q), q[1]], h, t: 0.42, cap: false }); } };
  // Değirmen tepesi
  kit.windmill({ ...at(MILL.x - 2, MILL.z - 1), yaw: 0.75 }); kit.bench({ ...at(MILL.x + 5.6, MILL.z + 5.4), yaw: 0.8 }); kit.bench({ ...at(MILL.x + 7.4, MILL.z + 3), yaw: 0.8 }); kit.sign({ ...at(MILL.x + 3.4, MILL.z + 7.6), yaw: 0.4, style: 'trail', w: 1.5, h: 0.4, text: 'Terrace Trail', bg: '#8a9a3c' }); bikeRack(T, MILL.x + 5.4, terr(MILL.x + 5.4, MILL.z - 6), MILL.z - 6, 0.3, 2);
  wall([MILL.x - 9.5, MILL.z - 7], [MILL.x - 9.5, MILL.z + 7.5], 0.75); wall([MILL.x - 9.5, MILL.z - 7], [MILL.x + 3, MILL.z - 9.5], 0.75);
  // Bağ evi: ev kuzeye, avluya ve yola bakar
  const { x, z, y } = FARM; kit.house({ x: x - 7, z: z + 4.4, y, w: 9, d: 7, floors: 2, yaw: Math.PI, seed: 14, wall: 'stoneWall', roof: 'gable', foundation: 2, plain: [] }); kit.pergola({ x: x - 7, y, z: z - 1.2, yaw: 0, w: 6.4, d: 3.2, h: 2.7, vine: true, seed: 3 }); kit.cafeTable({ x: x - 8, y, z: z - 1.2, yaw: 0.2, seed: 8 });
  kit.house({ x: x + 7.6, z: z + 5.4, y, w: 5.6, d: 5, floors: 1, yaw: Math.PI, seed: 31, wall: 'stoneWall', roof: 'gable', foundation: 2, plain: ['back'] }); kit.well({ x: x + 1.4, y, z: z + 5.8, yaw: 0 });
  for (const [dx, dz] of [[4.2, 3.4], [4.9, 2.7], [4, 2.4]]) kit.barrel({ x: x + dx, y, z: z + dz }); for (const [dx, dz, f] of [[9.8, 1.6, '#6b3f73'], [10.3, 0.9, '#6b3f73'], [9.4, 0.6, 0]]) kit.crate({ x: x + dx, y, z: z + dz, yaw: dx, fruit: f }); kit.planter({ x: x - 3, y, z: z + 0.2, yaw: 0 }); kit.pot({ x: x - 11, y, z: z + 0.2 });
  // Zeytin ezme taşı
  { const q = { x: x + 6.4, z: z - 4.6 }; batch.box({ ...q, w: 1.9, d: 1.9, y0: y - 0.4, y1: y + 0.55, yaw: 0.4, mat: 'stoneWall', top: 'rock' }); ground.addBox({ ...q, w: 1.9, d: 1.9, y0: y - 0.4, y1: y + 0.55, yaw: 0.4, mat: 'stone' }); W.log([q.x - 0.55, y + 1.15, q.z - 0.1], [q.x - 0.15, y + 1.15, q.z + 0.05], 0.6, 'rock', '#cfc4ad', 14); W.g.addBox({ x: q.x - 0.35, z: q.z, w: 1.2, d: 0.45, y0: y + 0.55, y1: y + 1.75, yaw: 1.9, mat: 'stone', noTop: true }); W.log([q.x, y + 0.5, q.z], [q.x, y + 1.9, q.z], 0.08, 'wood'); }
  wall([x - 12.6, z - 9.4], [x - 2.8, z - 9.4]); wall([x + 2.8, z - 9.4], [x + 12.6, z - 9.4]); wall([x - 12.6, z - 9.4], [x - 12.6, z + 9]); wall([x + 12.6, z - 9.4], [x + 12.6, z + 9]); kit.sign({ x: x + 3.6, y: terr(x + 3.6, z - 9.9), z: z - 9.9, yaw: Math.PI, w: 1.7, h: 0.42, style: 'trail', text: 'Terrace Farm', bg: '#7c2f34' });
  // Yol tabelaları ve hasat köşeleri
  const R = OLIVES.zeytinYol; for (const [s, text] of [[10, mark('Old Terraces')], [150, mark('Mill')], [300, mark('Mill')]]) { const p = R.point(s, 0, 0), q = R.path.at(s), k = R.half(s) + 1.1; kit.sign({ ...at(q.x - q.tz * k, q.z + q.tx * k), yaw: p.yaw + Math.PI, style: 'trail', w: 1.3, h: 0.36, text, bg: '#8a9a3c' }); }
}
