import { clamp, lerp, smooth, noise2, fbm2 } from '../core/math.js';
import { BOUNDS, REGIONS, baseHeight } from './layout.js';
import { FOOT, LINES, SUMMIT } from './mountain-lines.js';
import { PARK, parkLevel } from './mountain-park-plan.js';
import { OLIVES, oliveLevel, terraced } from './mountain-olive-plan.js';
import { mainMesh, isRoad } from './mountain-mesh.js';
/**
 * Dağ, park ve zeytinliğin yükseklik haritası (2 m düğümler, terrain.js ızgarasıyla aynı).
 * Sıra: doğal arazi -> meydan/teras/ocak düzenlemesi -> hatların kazı ve dolgusu -> şeritlerin altına indirme.
 */
const CELL = 2, NX = (BOUNDS.x1 - BOUNDS.x0) / CELL + 1, NZ = (BOUNDS.z1 - BOUNDS.z0) / CELL + 1;
export const PLAZA = { x: 0, z: -166, y: FOOT, r: 13 };
const MATS = ['', 'trail', 'dirt', 'gravel', 'rock', 'grass'];
const SLALOM = [PARK.kucuk, PARK.kucuk2];
const zones = [
  { id: 'mountain', x0: -300, x1: 300, z0: -560, z1: -136 },
  { id: 'park', x0: 136, x1: 314, z0: -134, z1: 48 },
  { id: 'olives', x0: -310, x1: -150, z0: -134, z1: 180 },
];
const inside = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
let cached = null;
export function mountainField() { return cached ||= build(); }
const allTrails = () => [...Object.values(LINES), ...Object.values(PARK), ...Object.values(OLIVES)];
/** Pişmiş dünyadan (pismis.js) gelen malzeme ızgarası: yükseklikler zemin haritasındadır, burada yalnız sürerken sorulanlar durur. */
export function seedField(M) { cached = { H: null, M, D: null, F: null, trails: allTrails(), zones, meshes: [], cliffs: [] }; }

function build() {
  const H = new Float32Array(NX * NZ).fill(NaN), M = new Uint8Array(NX * NZ), D = new Float32Array(NX * NZ).fill(40), F = new Uint8Array(NX * NZ);
  const trails = allTrails(), near = {}, hits = [];
  const skip = new Map(trails.map(T => { const r = T.parts.filter(p => p.kind === 'none').map(p => [p.s0, p.s1]); return [T, r.length ? s => r.some(q => s > q[0] && s < q[1]) : null]; }));
  const box = trails.map(T => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const x of T.index.xs) { a = Math.min(a, x); b = Math.max(b, x); } for (const z of T.index.zs) { c = Math.min(c, z); d = Math.max(d, z); } return { x0: a - 15, x1: b + 15, z0: c - 15, z1: d + 15 }; });
  for (const zn of zones) for (let z = zn.z0; z <= zn.z1; z += CELL) for (let x = zn.x0; x <= zn.x1; x += CELL) {
    const i = ((z - BOUNDS.z0) / CELL) * NX + (x - BOUNDS.x0) / CELL; if (!Number.isNaN(H[i])) continue;
    let y = baseHeight(x, z), m = 0;
    if (zn.id === 'mountain') {
      const d = Math.hypot(x - SUMMIT.x, z - SUMMIT.z); if (d < 46) y = lerp(SUMMIT.y, y, smooth(SUMMIT.r, 46, d)); if (d < SUMMIT.r - 1) m = 2;
      const e = Math.hypot((x - PLAZA.x) * 0.8, z - PLAZA.z); if (e < 26) y = lerp(PLAZA.y + (PLAZA.z - z) * 0.03, y, smooth(PLAZA.r, 26, e)); if (e < PLAZA.r - 1) m = 3;
    } else if (zn.id === 'park') { if (x >= REGIONS.park.x0) { const n = parkLevel(x, z, y); if (n < y - 1.2) m = noise2(x * 0.11, z * 0.11) > 0.42 ? 2 : 3; y = n; } } else y = oliveLevel(x, z, y);
    hits.length = 0;
    for (let k = 0; k < trails.length; k++) {
      if (!inside(box[k], x, z)) continue; const T = trails[k], q = T.index.nearest(x, z, near, skip.get(T)); if (!q) continue;
      if (!T.path.closed && (q.s <= 0.01 || q.s >= T.length - 0.01)) { const o = T.path.at(q.s), f = Math.abs((x - o.x) * o.tx + (z - o.z) * o.tz); if (f > 5) continue; }
      const hw = T.half(q.s), p = T.partAt(q.s), dd = Math.max(0, q.d - hw); let ys;
      if (p.deck) { ys = T.y(q.s) - p.deck.clear; if (dd < 6) y = Math.min(y, ys + dd * 0.9); } else { ys = T.surf(q.s, q.u) - 0.05; hits.push({ dd, ys, road: isRoad(T), air: p.kind === 'none' }); }
      D[i] = Math.min(D[i], dd);
    }
    // Yakın hat son sözü söyler: kenardan uzaklaştıkça serbest kalan bir yükseklik bandı
    hits.sort((a, b) => b.dd - a.dd); // hatların yamacı 28 dereceyi geçmez: daha dik şevde ot tutmaz, çıplak kayaya döner ve patika ile yamaç ayırt edilmez
    for (const h of hits) { const soft = !h.road && zn.id === 'mountain', n = clamp(y, h.ys - (soft ? 0.5 : 0.62) * h.dd, h.ys + (soft ? 0.54 : 0.8) * h.dd + (h.dd > 0.5 ? 0.1 : 0)); if (Math.abs(n - y) > 0.12) F[i] = 1; y = n; }
    if (hits.length) { let h = hits[hits.length - 1]; if (h.air) h = hits.find(q => q.road && q.dd < 2.5) || h; /* patikanın üstünden uçtuğu servis yolu çakıl kalır */ if (h.dd < 0.2) m = h.road ? 3 : 1; else if (h.road ? h.dd < Math.max(1.6, Math.min(3.8, (h.ys - y) * 0.95 + 0.3) + 0.9) + noise2(x * 0.3, z * 0.3) * 1.8 : h.dd < noise2(x * 0.3, z * 0.3) * 2.2 - 0.9) m = h.road ? 3 : 2; /* patikanın yanı ottur: toprak yalnız yer yer taşar */ }
    if (!m && zn.id === 'mountain' && D[i] > 9 && fbm2(x * 0.03 + 9, z * 0.03, 3) > 0.66) m = 2;
    if (!m && zn.id === 'park' && Math.min(...SLALOM.map(T => { const q = T.index.nearest(x, z, near); return q ? q.d - T.half(q.s) : 40; })) < 1.4 + noise2(x * 0.17, z * 0.17) * 2.6) m = noise2(x * 0.13 + 7, z * 0.13) > 0.36 ? 3 : 2; // ikiz slalom tek bir toprak alandır: iki hattın arası ot tutmaz
    H[i] = y; M[i] = m;
  }
  const f = { H, M, D, F, trails, zones, meshes: [], cliffs: [] };
  // Şeritlerin altında kal: düğümler yalnızca indirilir, bu yüzden tek geçiş yeterlidir
  for (const T of trails) for (const p of T.parts) { if (p.kind === 'none') continue; const m = mainMesh(T, p); f.meshes.push(m); sink(H, m, p.deck ? Math.min(0.3, p.deck.clear) : 0.08); }
  f.cliffs = cliffs(H, F, D);
  // Ocak basamaklarının kırığında çakıl kaplama uzayıp beyaz testere gibi görünüyordu: dik hücreler toprak
  for (let j = (-126 - BOUNDS.z0) / CELL; j < (32 - BOUNDS.z0) / CELL; j++) for (let i = (150 - BOUNDS.x0) / CELL; i < (240 - BOUNDS.x0) / CELL; i++) { const q = j * NX + i; if (M[q] === 3 && D[q] > 0.3) { let a = 1e9, b = -1e9; for (const o of [-NX, -1, 0, 1, NX]) { a = Math.min(a, H[q + o]); b = Math.max(b, H[q + o]); } if (b - a > 1.1) M[q] = 2; } }
  return f;
}
/** Bir noktada arazi y'nin üstüne çıkıyorsa o üçgenin üç düğümünü indirir. */
function press(H, x, z, y) {
  const fx = (x - BOUNDS.x0) / CELL, fz = (z - BOUNDS.z0) / CELL, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, i = iz * NX + ix, up = u + v <= 1, a = up ? i : i + NX + 1, b = i + NX, d = i + 1;
  if (Number.isNaN(H[a] + H[b] + H[d])) return; const t = up ? H[a] + u * (H[d] - H[a]) + v * (H[b] - H[a]) : H[a] + (1 - u) * (H[b] - H[a]) + (1 - v) * (H[d] - H[a]), e = t - y;
  if (e > 0) { H[a] -= e; H[b] -= e; H[d] -= e; }
}
function sink(H, m, margin) {
  const { pos, n, rows } = m;
  for (let i = 0; i < rows.length; i++) for (let k = 0; k < n; k++) {
    const a = (i * n + k) * 3; press(H, pos[a], pos[a + 2], pos[a + 1] - margin);
    if (i + 1 < rows.length) { const b = a + n * 3; press(H, (pos[a] + pos[b]) / 2, (pos[a + 2] + pos[b + 2]) / 2, (pos[a + 1] + pos[b + 1]) / 2 - margin); if (k + 1 < n) press(H, (pos[a] + pos[b + 3]) / 2, (pos[a + 2] + pos[b + 5]) / 2, Math.min(pos[a + 1] + pos[b + 4], pos[a + 4] + pos[b + 1]) / 2 - margin); }
    if (k + 1 < n) press(H, (pos[a] + pos[a + 3]) / 2, (pos[a + 2] + pos[a + 5]) / 2, (pos[a + 1] + pos[a + 4]) / 2 - margin);
  }
}
/** Dik kademeler: dört köşesi 1.1 m'den fazla ayrışan hücreler taş kutuyla örtülür; x boyunca birleştirilir. */
function cliffs(H, F, D) {
  const out = [], areas = [{ kind: 'quarry', x0: 152, x1: 300, z0: -124, z1: 30, min: 1.3 }, { kind: 'terrace', x0: -306, x1: -160, z0: -78, z1: 126, min: 0.8 }];
  for (const A of areas) for (let z = A.z0; z < A.z1; z += CELL) {
    let run = null; const close = () => { if (run) out.push(run); run = null; };
    for (let x = A.x0; x < A.x1; x += CELL) {
      const i = ((z - BOUNDS.z0) / CELL) * NX + (x - BOUNDS.x0) / CELL, a = H[i], b = H[i + 1], c = H[i + NX], d = H[i + NX + 1], hi = Math.max(a, b, c, d), lo = Math.min(a, b, c, d);
      const cut = F[i] || F[i + 1] || F[i + NX] || F[i + NX + 1], bad = (cut && A.kind === 'terrace') || Math.min(D[i], D[i + 1], D[i + NX], D[i + NX + 1]) < (cut ? 0.9 : 1.2) || (A.kind === 'terrace' && !(terraced(x, z) && terraced(x + 2, z + 2)));
      if (bad || hi - lo < A.min) { close(); continue; }
      if (run && Math.abs(run.hi - hi) < (A.kind === 'quarry' ? 0.5 : 0.2) && x + CELL - run.x0 <= (A.kind === 'quarry' ? 8 : 14)) { run.x1 = x + CELL; run.hi = Math.max(run.hi, hi); run.lo = Math.min(run.lo, lo); } else { close(); run = { kind: A.kind, x0: x, x1: x + CELL, z0: z, z1: z + CELL, hi, lo }; }
    }
    close();
  }
  // Tek başına kalan taş küpler havada durur gibi görünür: 12 m'den kısa kopuk öbekler ve doğu artık tepesinin küpleri çizilmez
  const near = (a, b) => b.x0 <= a.x1 && b.x1 >= a.x0 && Math.abs(b.z0 - a.z0) <= CELL, Q = out.filter(c => c.kind === 'quarry' && c.x0 < 280), seen = new Set(), keep = new Set();
  for (const c of Q) { if (seen.has(c)) continue; const g = [c]; seen.add(c); for (const a of g) for (const b of Q) if (!seen.has(b) && near(a, b)) { seen.add(b); g.push(b); } if (g.reduce((n, a) => n + a.x1 - a.x0, 0) >= 12) g.forEach(a => keep.add(a)); }
  return out.filter(c => c.kind !== 'quarry' || keep.has(c));
}
export const fieldIndex = (x, z) => Math.round((z - BOUNDS.z0) / CELL) * NX + Math.round((x - BOUNDS.x0) / CELL);
/** Düğüm yüksekliği; düğüm dışı noktada terrain ile aynı üçgen bölünmesi. */
export function fieldY(x, z) {
  const { H } = mountainField(), fx = clamp((x - BOUNDS.x0) / CELL, 0, NX - 1.001), fz = clamp((z - BOUNDS.z0) / CELL, 0, NZ - 1.001), ix = Math.floor(fx + 1e-6), iz = Math.floor(fz + 1e-6), u = Math.max(0, fx - ix), v = Math.max(0, fz - iz), i = iz * NX + ix;
  const g = (q, dx, dz) => Number.isNaN(H[q]) ? baseHeight(BOUNDS.x0 + (ix + dx) * CELL, BOUNDS.z0 + (iz + dz) * CELL) : H[q], b = g(i + NX, 0, 1), d = g(i + 1, 1, 0);
  if (u + v <= 1) { const a = g(i, 0, 0); return a + u * (d - a) + v * (b - a); } const c = g(i + NX + 1, 1, 1); return c + (1 - u) * (b - c) + (1 - v) * (d - c);
}
export const nearTrail = (x, z) => mountainField().D[fieldIndex(x, z)] ?? 40;
/** world/index.js sözleşmesi. */
export function fieldPlan() {
  const f = mountainField(), own = zones.map(z => ({ x0: z.x0, x1: z.x1, z0: z.z0, z1: z.z1 }));
  return {
    mods: own.map(bounds => ({ bounds, own: (x, z) => f.H[fieldIndex(x, z)], fn: (x, z, y) => { const h = f.H[fieldIndex(x, z)]; return Number.isNaN(h) ? y : h; } })),
    surfaces: own.map(bounds => ({ bounds, fn: (x, z) => MATS[f.M[fieldIndex(x, z)]] || null })),
    avoid: [(x, z) => inside(BOUNDS, x, z) && (f.D[fieldIndex(x, z)] < 1.8 || f.M[fieldIndex(x, z)] === 3)],
  };
}
