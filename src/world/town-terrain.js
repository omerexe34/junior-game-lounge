import { clamp, fbm2, lerp, smooth } from '../core/math.js';
import { ROADS, CIRCLES, STAIRS, LINES, X0, X1, QUAY, layoutStair, nodeY, roadDist } from './town-plan.js';
import { planHouses, planGardens, PLAZAS } from './town-houses.js';
/** Bölge planı: arazi düğümleri (nodeY) ve taş döşeme / toprak / ot haritası. */
const Z0 = -135, NX = 286, NZ = 336, NAMES = [null, 'cobble', 'asphalt', 'sand', 'stone', 'dirt'];
let grid = null;
/** Yüzey malzemesi 1 m ızgarada bir kez hesaplanır; oyun sırasında sorgu bedavaya gelir. */
function surfaceGrid() {
  if (grid) return grid; grid = new Uint8Array(NX * NZ);
  const far = new Float32Array(NX * NZ).fill(99); // döşemenin uzandığı yerlere uzaklık
  const stampRect = (x0, z0, x1, z1, pad) => { for (let z = Math.floor(z0 - 9); z <= z1 + 9; z++) for (let x = Math.floor(x0 - 9); x <= x1 + 9; x++) { const i = (z - Z0) * NX + x + 150; if (x < -150 || x > 135 || z < Z0 || z > 200) continue; const d = Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0)) - pad; if (d < far[i]) far[i] = d; } };
  for (const h of planHouses()) stampRect(h.x - h.w / 2, h.z - h.d / 2, h.x + h.w / 2, h.z + h.d / 2, 2.2);
  for (const g of planGardens()) if (g.kind === 'avlu') stampRect(g.x - g.w / 2, g.z - g.d / 2, g.x + g.w / 2, g.z + g.d / 2, 1.4);
  for (const p of PLAZAS) stampRect(p.x0, p.z0, p.x1, p.z1, 1);
  for (const s of STAIRS) { for (const p of layoutStair(s)) stampRect(p.x - 1, p.z - 1, p.x + 1, p.z + 1, 2.4); stampRect(s.x - s.w / 2, s.z - 2, s.x + s.w / 2, s.z, 1.5); }
  for (const l of LINES) for (let i = 1; i < l.pts.length; i++) { const [a, b] = l.pts[i - 1], [c, d] = l.pts[i], n = Math.ceil(Math.hypot(c - a, d - b) / 2); for (let k = 0; k <= n; k++) { const x = a + (c - a) * k / n, z = b + (d - b) * k / n; stampRect(x, z, x, z, l.w + 0.8); } }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = i - 150, z = Z0 + j, town = x >= X0 && x <= X1 && z >= -106 && z <= QUAY; let m = 0;
    if (z > QUAY || (x < -64 && z > lerp(160, 176, smooth(-104, -150, x)) + (fbm2(x * 0.09 + 7, z * 0.09, 3) - 0.5) * 9 * smooth(-66, -76, x))) m = x > -64 ? 4 : 3;
    else if (town) { const n = fbm2(x * 0.11 + 40, z * 0.11, 2), d = far[j * NX + i] + (n - 0.5) * 2.4 + Math.max(0, Math.abs(x + 4) - 70) * 0.03; m = z > 150 || d < (Math.abs(x) < 60 ? 2.6 : 1.6) ? 1 : d < 3 || n > 0.7 ? 5 : 0; }
    const rd = z < 175 && x > -152 ? roadDist(x, z) : 9; if (rd < 1.2 && town) m = 1; if (rd < 0) m = 1;
    if (rd < 0 && (nearAsphalt(x, z))) m = 2; grid[j * NX + i] = m;
  }
  return grid;
}
/** Pişmiş dünya (pismis.js) için: hesaplanmış ızgara ve onu yerine koyan. */
export const townSurface = surfaceGrid, seedSurface = g => { grid = g; };
const nearAsphalt = (x, z) => CIRCLES.some(c => Math.hypot(x - c.x, z - c.z) < c.r) || ROADS[0].pts.some(p => Math.abs(p.x - x) < 4 && Math.abs(p.z - z) < 4 && Math.hypot(p.x - x, p.z - z) < 3.6);

export function plan() {
  const bounds = { x0: -150, x1: 135, z0: -135, z1: 200 }, G = surfaceGrid();
  const at = (x, z) => NAMES[G[clamp(Math.round(z - Z0), 0, NZ - 1) * NX + clamp(Math.round(x + 150), 0, NX - 1)]];
  return { mods: [{ bounds, fn: nodeY }], surfaces: [{ bounds, fn: at }], avoid: [(x, z) => (x > X0 - 3 && x < X1 + 3 && z > -135 && z < 200) || (z > -135 && z < 175 && x > -156 && x < 142 && roadDist(x, z) < 3)] };
}
