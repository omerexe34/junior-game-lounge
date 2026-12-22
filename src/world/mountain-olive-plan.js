import { smooth, noise2, fbm2 } from '../core/math.js';
import { Path, crossings } from './mountain-path.js';
import { Trail } from './mountain-trail.js';
import { GATES, baseHeight } from './layout.js';
/** Zeytinlik: kademeli teraslar, toprak yol, bağ evi, tepede yel değirmeni ve aralarından inen patika. */
export const MILL = { x: -282, z: -98, y: 52.4, r: 11 }, FARM = { x: -205, z: 74, y: 21, w: 26, d: 20 };
export const TERRACE = 1.5;
/** Duvarlar düz ve temiz köşeli olsun diye kot 14 m'lik x dilimlerinde sabittir. Sınır: kenarlarda ve değirmen tepesinde doğal arazi. */
export const terraced = (x, z) => x > -292 && x < -164 && z > -74 && z < 122;
export function oliveLevel(x, z, y) {
  if (terraced(x, z)) { const xq = (Math.floor(x / 14) + 0.5) * 14, q = (baseHeight(xq, z) + (fbm2(xq * 0.02 + 3, 7.7, 2) - 0.5) * 2.2) / TERRACE; y = Math.floor(q) * TERRACE + 0.2 + noise2(x * 0.08, z * 0.08) * 0.12; }
  const d = Math.hypot(x - MILL.x, z - MILL.z); if (d < MILL.r + 16) y += (MILL.y - y) * (1 - smooth(MILL.r, MILL.r + 16, d));
  const fx = Math.max(0, Math.abs(x - FARM.x) - FARM.w / 2), fz = Math.max(0, Math.abs(z - FARM.z) - FARM.d / 2), f = Math.hypot(fx, fz); if (f < 7) y += (FARM.y - y) * (1 - smooth(1, 7, f)); return y;
}
const road = new Trail(new Path([[-150, 30], [-190, 30, 14], [-226, 14, 20], [-262, 8, 20], [-292, -14, 12], [-280, -40, 14], [-216, -44, 24], [-182, -60, 12], [-190, -82, 12], [-240, -92, 24], [-271, -96]]), { id: 'zeytinYol', w: 4.4, gMin: -0.13, gMax: 0.05, y0: GATES.oliveRoad.y, y1: MILL.y, blur: 16, round: 9, berm: 0.08, noWide: true, crown: 0.025, step: 1.6, wfn: s => 4.4 + 1.6 * (1 - smooth(4, 24, s)) });
const farm = new Trail(new Path([[-196, 29.4], [-204, 40, 10], [-205, 66]]), { id: 'bagYolu', w: 3.4, gMin: -0.02, gMax: 0.2, y0: road.base(46.5), y1: FARM.y, blur: 8, round: 6, berm: 0, noWide: true, step: 1.6 });
/** Değirmenden deniz kenarına inen tek iz patika. */
const patikaPath = new Path([[-282, -86], [-266, -62, 12], [-246, -30, 14], [-252, -8, 14], [-238, 22, 14], [-256, 48, 11], [-232, 76, 11], [-242, 104, 14], [-214, 132, 14], [-208, 160]]);
const cross = crossings(patikaPath, road.path).map(c => ({ s: c.sa, y: road.base(c.sb), r: 2.7 }));
const patika = new Trail(patikaPath, { id: 'patika', cross, w: 2.6, gMin: 0.04, gMax: 0.32, y0: MILL.y, y1: 3.6, blur: 12, round: 5, berm: 0.75, stepA: 2.2, jumps: [
  { key: 'zeytinTable', leg: 0, t: 14, type: 'table', v: 9.5, deg: 12, lz: 9, R: 12, step: 0 }, { key: 'harimDrop', leg: 4, t: 5, type: 'drop', v: 9, deg: 3, H: 1.2, La: 3, run: 3, lz: 6, R: 12, step: 2.8, face: 'wall' }, { key: 'terasGap', leg: 5, t: 9, type: 'gap', v: 8.5, deg: 13, La: 4, lz: 10, R: 12, step: 2.4 }, { leg: 7, t: 14, type: 'table', v: 10, deg: 12, lz: 9, R: 12, step: 2 }, { leg: 8, t: 9, type: 'table', v: 9.5, deg: 11, lz: 8, R: 9, step: 1.6 }] });
export const OLIVES = { zeytinYol: road, bagYolu: farm, patika };
