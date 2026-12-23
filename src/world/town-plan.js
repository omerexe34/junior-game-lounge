import { baseHeight } from './layout.js';
import { clamp, lerp, smooth } from '../core/math.js';
/**
 * Kasabanın kâğıt üstündeki planı (three bağımsız, saf veri + saf fonksiyon).
 *
 *   kuzey (dağ)   z=-135 ┌ tepe kapısı (0, 53)
 *     7 Yukarı Mahalle  48.1  ───── R7 ─────      Sekiz teras; her kademe 6.5 m (40 basamak).
 *     6 Kör Hasan       41.6  ───── R6 ─────      Güney kenarları EDGE tablosunda.
 *     5 Bağ Sokağı      35.1        ───── R5 ──   Araba yolu, duvar diplerindeki %13'lük
 *     4 Çınaraltı       28.6        ───── R4 ──   yedi rampayla (RAMPS) zikzak çizerek çıkar.
 *     3 Kahveler        22.1  ───── R3 ─────      Merdivenler (STAIRS) dört iniş hattını kurar:
 *     2 Saatli Meydan   15.6  ───── R2 ─────      A orta, B batı, C doğu, D rampaları yaran hat.
 *     1 Çarşı            9.1          ─── R1 ──
 *     0 Kordon           2.6  rıhtım z=176, deniz
 *
 * Yükseklikler hücre haritasından gelir: 2 m'lik her hücrenin bir kotu vardır, arazi düğümü komşu hücrelerin
 * EN ALÇAĞINA iner; alçalan hücrelerin üstü istinat duvarı kutusuyla örtülür (covers). Böylece duvarlar tam diktir.
 */
export const LEVEL = [2.6, 9.1, 15.6, 22.1, 28.6, 35.1, 41.6, 48.1];
export const X0 = -124, X1 = 116, QUAY = 176, SLOPE_Z = -98, TOP_Z = -134;
const SEA_FLOOR = -2.6, CELL = 2;

/** Terasların güney kenarı: [bu x'e kadar, z]. */
const EDGE = [null,
  [[50, 140], [999, 132]], [[-50, 108], [999, 100]], [[-10, 64], [999, 72]], [[86, 30], [999, 38]],
  [[36, 0], [999, -8]], [[-60, -36], [96, -44], [999, -52]], [[-12, -84], [999, -76]]];
export const edgeZ = (k, x) => { for (const [to, z] of EDGE[k]) if (x < to) return z; return 0; };

/** Araba yolu rampaları: düşük uç xLow, yüksek uç xHigh; alt terasın üstünde, duvara bitişik 8 m'lik gövde. */
export const RAMPS = [
  { k: 1, xLow: 100, xHigh: 50, z0: 132 }, { k: 2, xLow: 0, xHigh: -50, z0: 100 }, { k: 3, xLow: -60, xHigh: -10, z0: 64 },
  { k: 4, xLow: 36, xHigh: 86, z0: 30 }, { k: 5, xLow: 86, xHigh: 36, z0: -8 }, { k: 6, xLow: -10, xHigh: -60, z0: -44 }, { k: 7, xLow: -62, xHigh: -12, z0: -84 },
].map(r => ({ ...r, z1: r.z0 + 8, yLow: LEVEL[r.k - 1], yHigh: LEVEL[r.k] }));
export const rampY = (r, x) => r.yLow + clamp((x - r.xLow) / (r.xHigh - r.xLow), 0, 1) * (r.yHigh - r.yLow);
const onRamp = (x, z) => RAMPS.find(r => z >= r.z0 && z <= r.z1 && x >= Math.min(r.xLow, r.xHigh) && x <= Math.max(r.xLow, r.xHigh));
const R = Object.fromEntries(RAMPS.map(r => [r.k, r])), RY = (k, x) => rampY(R[k], x);

/** Teras içindeki özel kotlar (yarıklar, balkonlar, garaj sekisi, mendirek). Sınırlar çift sayı olmalı. */
export const PATCHES = [
  { id: 'garajSekisi', x0: 14, x1: 44, z0: -108, z1: -90, y: 49.725 },
  { id: 'yarik7', x0: -38, x1: -34, z0: -90, z1: -84, y: LEVEL[6] }, { id: 'yarik6', x0: -32, x1: -28, z0: -52, z1: -44, y: LEVEL[5] },
  { id: 'yarik5', x0: 68, x1: 72, z0: -16, z1: -8, y: LEVEL[4] }, { id: 'yarik4', x0: 62, x1: 66, z0: 24, z1: 30, y: LEVEL[3] },
  { id: 'yarik3', x0: -38, x1: -34, z0: 58, z1: 64, y: LEVEL[2] }, { id: 'yarik2', x0: -24, x1: -20, z0: 94, z1: 100, y: LEVEL[1] },
  { id: 'ciftBati', x0: 0, x1: 4, z0: 72, z1: 76, y: LEVEL[3] }, { id: 'ciftDogu', x0: 28, x1: 32, z0: 72, z1: 76, y: LEVEL[3] },
  { id: 'ciftOrta', x0: 10, x1: 22, z0: 72, z1: 78, y: LEVEL[3] - 3.25 },
  { id: 'mendirek', x0: -66, x1: -58, z0: 160, z1: 198, y: LEVEL[0] },
];

// ---------------------------------------------------------------------------------------------- kot haritası
const NATURAL = { slope: true };
/** Hücre kotu: sayı ya da 'doğal' işlevli bölge. */
function cellLevel(cx, cz) {
  for (const p of PATCHES) if (cx > p.x0 && cx < p.x1 && cz > p.z0 && cz < p.z1) return p.y;
  if (cz < SLOPE_Z) return NATURAL;
  if (cz > QUAY) return cx > -58 ? SEA_FLOOR : NATURAL;
  if (cx < -66 && cz > 160) return NATURAL;
  for (let k = 7; k > 0; k--) if (cz < edgeZ(k, cx)) return LEVEL[k];
  return LEVEL[0];
}
/** Kotu sabit olmayan yerler: tepe yamacı ve batıdaki kumsal. */
function naturalY(x, z) {
  if (z < 0) return lerp(LEVEL[7], 53, (SLOPE_Z - z) / (SLOPE_Z + 135));
  return lerp(LEVEL[0], baseHeight(x, z), smooth(160, 172, z));
}
function terraceNode(x, z) {
  let y = Infinity;
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) { const l = cellLevel(clamp(x + dx, X0 + 1, X1 - 1), z + dz); y = Math.min(y, l === NATURAL ? naturalY(x, z) : l); }
  return y;
}
/** Kenar bağlantı yolları: [x,z,y] düğümleri, tam bu yükseklikte geçer. */
const SPURS = [
  { half: 5, pts: [[100, -45, 35.1], [112, -45, 35.1], [135, -45, 38]] },
  { half: 5, pts: [[-112, 59, 22.1], [-122, 53, 22.1], [-132, 43, 23.2], [-142, 34, 24.2], [-150, 30, 25]] },
  { half: 6, pts: [[0, SLOPE_Z, 48.1], [0, -135, 53]] },
];
/** Çok parçalı çizgiye en yakın nokta: {d, y}. */
function nearLine(pts, x, z) {
  let best = 1e9, y = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (d < best) { best = d; y = lerp(a[2], b[2], t); }
  }
  return { d: best, y };
}
/** Arazi düğümü yüksekliği (yalnızca çift koordinatlarda çağrılır, aradaki değerler doğrusal). */
export function nodeY(x, z, base) {
  const side = x > X1 ? smooth(X1, 134, x) : x < X0 ? smooth(X0, -148, x) : 0;
  let y = lerp(terraceNode(x, z), base, side);
  if (z > QUAY && x > X1) y = lerp(SEA_FLOOR, base, side);
  if (side > 0 || z < SLOPE_Z) for (const s of SPURS) { const n = nearLine(s.pts, x, z); if (n.d < s.half + 6) y = lerp(n.y, y, smooth(s.half, s.half + 6, n.d)); }
  return y;
}

/** İstinat duvarı gövdeleri: arazisi alçalmış her sabit kotlu hücreyi örten, birleştirilmiş dikdörtgenler. */
export function covers() {
  const nx = (X1 - X0) / CELL, z0 = SLOPE_Z - 10, nz = (200 - z0) / CELL, grid = new Array(nx * nz).fill(null), out = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * CELL, z = z0 + j * CELL, L = cellLevel(x + 1, z + 1); if (L === NATURAL || L === SEA_FLOOR) continue;
    let lo = Infinity; for (const a of [0, 2]) for (const b of [0, 2]) lo = Math.min(lo, terraceNode(x + a, z + b));
    if (lo < L - 0.03) grid[j * nx + i] = { L, lo };
  }
  const at = (i, j) => (i < nx && j < nz ? grid[j * nx + i] : null);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = at(i, j); if (!c) continue; let w = 1, d = 1, lo = c.lo;
    const same = (a, b) => { const o = at(a, b); return o && o.L === c.L; };
    while (same(i + w, j) && w < 12) w++;
    grow: while (d < 12) { for (let a = 0; a < w; a++) if (!same(i + a, j + d)) break grow; d++; }
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) { lo = Math.min(lo, at(i + a, j + b).lo); grid[(j + b) * nx + i + a] = null; }
    out.push({ x0: X0 + i * CELL, x1: X0 + (i + w) * CELL, z0: z0 + j * CELL, z1: z0 + (j + d) * CELL, y0: lo - 0.6, y1: c.L });
  }
  return out;
}
/** Uçurum kenarları: {x0,z0,x1,z1,y (üst kot), yLow, nx, nz (aşağıya bakan yön)}. Korkuluk ve duvar süsü bundan üretilir. min: kenar sayılan en küçük kot farkı. */
export function cliffs(min = 0.7) {
  const out = [], runs = new Map(), doga = (x, z) => cellLevel(x, z) === NATURAL; // iki yanı da doğal olan eğim kenar değildir
  const val = (x, z) => { const l = cellLevel(x, z); return l === NATURAL ? (z > 0 ? naturalY(x, z) : null) : l; };
  const put = (key, a, e) => { const l = runs.get(key); if (l && Math.abs(l.end - a) < 1e-6 && l.e.y === e.y && Math.abs(l.e.yLow - e.yLow) < 0.05) { l.end = a + CELL; return; } const n = { start: a, end: a + CELL, e }; runs.set(key, n); out.push(n); };
  for (let z = SLOPE_Z - 10; z <= 198; z += CELL) for (let x = X0; x < X1; x += CELL) { // z sabit kenarlar
    const n = val(x + 1, z - 1), s = val(x + 1, z + 1); if (n === null || s === null || Math.abs(n - s) < min || (doga(x + 1, z - 1) && doga(x + 1, z + 1))) continue;
    put('z' + z, x, { axis: 0, c: z, y: Math.max(n, s), yLow: Math.min(n, s), nx: 0, nz: n > s ? 1 : -1 });
  }
  for (let x = X0 + CELL; x < X1; x += CELL) for (let z = SLOPE_Z - 10; z < 198; z += CELL) {
    const w = val(x - 1, z + 1), e = val(x + 1, z + 1); if (w === null || e === null || Math.abs(w - e) < min || (doga(x - 1, z + 1) && doga(x + 1, z + 1))) continue;
    put('x' + x, z, { axis: 1, c: x, y: Math.max(w, e), yLow: Math.min(w, e), nx: w > e ? 1 : -1, nz: 0 });
  }
  return out.map(({ start, end, e }) => (e.axis ? { x0: e.c, x1: e.c, z0: start, z1: end, ...e } : { x0: start, x1: end, z0: e.c, z1: e.c, ...e }));
}

// ---------------------------------------------------------------------------------------------- yollar
const line = (x0, z0, x1, z1) => t => [lerp(x0, x1, t), lerp(z0, z1, t)];
const arc = (cx, cz, r, a0, a1) => t => { const a = lerp(a0, a1, t); return [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; };
const ess = (x0, z0, x1, z1) => t => [lerp(x0, x1, t), lerp(z0, z1, t * t * (3 - 2 * t))];
const PI = Math.PI;
const trace = segs => { const out = []; for (const [f, n] of segs) for (let i = out.length ? 1 : 0; i <= n; i++) out.push(f(i / n)); return out.map(([x, z]) => ({ x, z, y: roadY(x, z) })); };
/** Yol kotu: rampada rampa, düzlükte teras, bağlantılarda SPURS. */
export function roadY(x, z) {
  const r = onRamp(x, z); if (r) return rampY(r, x);
  if (x > 112 || x < -121 || z < SLOPE_Z) { let b = { d: 1e9 }; for (const s of SPURS) { const n = nearLine(s.pts, x, z); if (n.d < b.d) b = n; } if (b.d < 6) return b.y; }
  const l = cellLevel(clamp(x, X0 + 1, X1 - 1), z); return l === NATURAL ? naturalY(x, z) : l;
}
/** Ana yol: Kordon -> yedi rampa -> tepe kapısı. */
export const ROAD = trace([
  [line(-44, 162, 98, 162), 36], [arc(98, 149, 13, 0, PI), 12], [line(98, 136, 50, 136), 14], [ess(50, 136, 0, 104), 16], [line(0, 104, -62, 104), 16],
  [arc(-62, 86, 18, 0, -PI), 16], [line(-62, 68, -10, 68), 14], [ess(-10, 68, 36, 34), 16], [line(36, 34, 86, 34), 14], [arc(86, 15, 19, 0, PI), 16],
  [line(86, -4, 36, -4), 14], [ess(36, -4, -10, -40), 16], [line(-10, -40, -64, -40), 14], [arc(-64, -60, 20, 0, -PI), 16], [line(-64, -80, -12, -80), 14],
  [arc(-12, -92, 12, 0, PI / 2), 8], [line(0, -92, 0, -135), 12]]);
export const PARK_ROAD = trace([[ess(20, -13, 44, -22), 8], [line(44, -22, 84, -22), 10], [ess(84, -22, 112, -45), 10], [line(112, -45, 135, -45), 8]]);
export const OLIVE_ROAD = trace([[ess(-2, 65, -22, 54.4), 6], [line(-22, 54.4, -42, 54.4), 5], [ess(-42, 54.4, -56, 59), 4], [line(-56, 59, -112, 59), 14], [line(-112, 59, -122, 53), 3], [line(-122, 53, -132, 43), 3], [line(-132, 43, -142, 34), 3], [line(-142, 34, -150, 30), 3]]);
export const ROADS = [{ pts: ROAD, w: 6.6, mat: 'asphalt' }, { pts: PARK_ROAD, w: 5.6, mat: 'cobble' }, { pts: OLIVE_ROAD, w: 5.6, mat: 'cobble' }];
export const CIRCLES = [{ x: -50, z: 162, r: 8 }, { x: 0, z: -92, r: 8 }]; // dönüş cepleri
const SEGS = Float64Array.from(ROADS.flatMap(({ pts, w }) => pts.slice(1).flatMap((b, i) => { const a = pts[i], dx = b.x - a.x, dz = b.z - a.z; return [a.x, a.z, dx, dz, 1 / (dx * dx + dz * dz), w / 2]; })));
const segDist = (i, x, z) => { const px = x - SEGS[i], pz = z - SEGS[i + 1], dx = SEGS[i + 2], dz = SEGS[i + 3]; let t = (px * dx + pz * dz) * SEGS[i + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = px - dx * t, qz = pz - dz * t; return Math.sqrt(qx * qx + qz * qz) - SEGS[i + 5]; };
/** 8 m'lik hücrenin herhangi bir noktasına en yakın olabilecek yol parçaları: merkeze en yakın olandan en çok bir köşegen (11,4 m) uzaktakiler. İlk soruda bulunur. */
const near = new Map(), nearSegs = (x, z) => {
  const i = Math.floor(x / 8), j = Math.floor(z / 8), k = i * 65536 + j; let c = near.get(k); if (c) return c; const D = []; let best = 1e9;
  for (let q = 0; q < SEGS.length; q += 6) { const d = segDist(q, i * 8 + 4, j * 8 + 4); D.push(d); if (d < best) best = d; }
  c = []; D.forEach((d, q) => { if (d < best + 11.4) c.push(q * 6); }); near.set(k, c); return c;
};
/** En yakın yol kenarına uzaklık (yolun içinde eksi). Kurulumda yüz binlerce kez sorulur. */
export function roadDist(x, z) {
  let best = 1e9; for (const i of nearSegs(x, z)) { const d = segDist(i, x, z); if (d < best) best = d; }
  for (const c of CIRCLES) best = Math.min(best, Math.hypot(x - c.x, z - c.z) - c.r);
  return best;
}

// ---------------------------------------------------------------------------------------------- merdivenler
/**
 * x,z: üst kenarın ortası; yaw: İNİŞ yönü; y/yb: üst/alt kot; go: sayı = o kadar basamak, {land:m} = sahanlık,
 * {turn:derece} = dönüş sahanlığı (90 kare, diğerleri yuvarlak; + sola). open: korkuluksuz bırakılan [parça, taraf] ('L' sol, 'R' sağ, 'F' ön).
 */
const L = LEVEL;
export const STAIRS = [
  { id: 'garaj', name: 'Garaj Merdiveni', x: 26, z: -90, w: 4, y: 49.725, yb: L[7], go: [10] },
  // A: orta hat
  { id: 'imam', name: 'İmam Yokuşu', x: 26, z: -76, w: 4.6, y: L[7], yb: L[6], go: [18, { land: 4.4 }, 22], open: [[0, 'L'], [1, 'L']] },
  { id: 'ikizA', name: 'İkiz Merdiven (batı)', x: 22, z: -44, w: 3.4, y: L[6], yb: L[5], go: [9, { land: 5 }, 31], open: [[0, 'L'], [1, 'L']] },
  { id: 'ikizB', name: 'İkiz Merdiven (doğu)', x: 27.9, z: -44, w: 6, y: L[6], yb: L[5], go: [40], open: [[0, 'R']] },
  { id: 'cinar', name: 'Çınaraltı Merdiveni', x: 10, z: 0, w: 12, y: L[5], yb: L[4], go: [20, { land: 3 }, 20], run: 0.34 },
  { id: 'cesme', name: 'Çeşme Merdiveni', x: 14, z: 30, w: 4.4, y: L[4], yb: L[3], go: [40] },
  { id: 'saatci', name: 'Saatçi Merdiveni', x: -4, z: 72, w: 3.6, y: L[3], yb: L[2], go: [18, { land: 2 }, 22] },
  { id: 'ciftBati', name: 'Çifte Merdiven (batı kol)', x: 4, z: 74, yaw: PI / 2, w: 4, y: L[3], yb: L[3] - 3.25, go: [20], bare: 'R' },
  { id: 'ciftDogu', name: 'Çifte Merdiven (doğu kol)', x: 28, z: 74, yaw: -PI / 2, w: 4, y: L[3], yb: L[3] - 3.25, go: [20], bare: 'L' },
  { id: 'ciftOrta', name: 'Çifte Merdiven', x: 16, z: 78, w: 10, y: L[3] - 3.25, yb: L[2], go: [20], run: 0.33 },
  { id: 'carsi', name: 'Çarşı Merdiveni', x: 28, z: 100, w: 5, y: L[2], yb: L[1], go: [22, { land: 2.4 }, 18] },
  { id: 'liman', name: 'Büyük Liman Merdiveni', x: 8, z: 140, w: 14, y: L[1], yb: L[0], go: [14, { land: 2.2 }, 13, { land: 2.2 }, 13], run: 0.31 },
  // B: batı hattı
  { id: 'hasan', name: 'Kör Hasan Sokağı', x: -94, z: -84, w: 3, y: L[7], yb: L[6], go: [12, { turn: 28 }, 14, { turn: -50 }, 14] },
  { id: 'dirsek', name: 'Dirsek Merdiven', x: -98, z: -36, w: 3.4, y: L[6], yb: L[5], go: [14, { turn: 90 }, 26], open: [[1, 'F']] },
  { id: 'nalbant', name: 'Nalbant Merdiveni', x: -84, z: 0, w: 6, y: L[5], yb: L[4], go: [40], open: [[0, 'R']] },
  { id: 'kedili', name: 'Kedili Merdiven', x: -92, z: 30, w: 3, y: L[4], yb: L[3], go: [16, { turn: 30 }, 12, { turn: -45 }, 12] },
  { id: 'zeytinci', name: 'Zeytinci Merdiveni', x: -88, z: 64, w: 3.4, y: L[3], yb: L[2], go: [20, { land: 2 }, 20] },
  { id: 'dalyan', name: 'Dalyan Merdiveni', x: -86, z: 108, w: 3.4, y: L[2], yb: L[1], go: [40] },
  { id: 'kumsal', name: 'Kumsal Merdiveni', x: -84, z: 140, w: 3.4, y: L[1], yb: L[0], go: [16, { turn: -30 }, 12, { turn: 30 }, 12] },
  // C: doğu hattı
  { id: 'yel', name: 'Yel Merdiveni', x: 72, z: -76, w: 3.6, y: L[7], yb: L[6], go: [40] },
  { id: 'bag', name: 'Bağ Merdiveni', x: 84, z: -44, w: 3.6, y: L[6], yb: L[5], go: [18, { land: 2 }, 22] },
  { id: 'dolmusUst', name: 'Dolmuş Geçidi', x: 70, z: -16, w: 4, y: L[5], yb: RY(5, 70), go: [27], run: 8 / 27, slot: true },
  { id: 'dolmusAlt', name: 'Dolmuş Geçidi', x: 70, z: 0, w: 4, y: RY(5, 70), yb: L[4], go: [13] },
  { id: 'kaleUst', name: 'Kahve Geçidi', x: 64, z: 24, w: 4, y: L[4], yb: RY(4, 64), go: [18], run: 6 / 18, slot: true },
  { id: 'kaleAlt', name: 'Kahve Geçidi', x: 64, z: 38, w: 4, y: RY(4, 64), yb: L[3], go: [22] },
  { id: 'kale', name: 'Kale Merdiveni', x: 100, z: 38, w: 3.4, y: L[4], yb: L[3], go: [20, { land: 2.2 }, 20] },
  { id: 'terzi', name: 'Terzi Merdiveni', x: 64, z: 72, w: 4, y: L[3], yb: L[2], go: [40] },
  { id: 'bakirci', name: 'Bakırcı Merdiveni', x: 64, z: 100, w: 3.6, y: L[2], yb: L[1], go: [20, { land: 2 }, 20] },
  { id: 'gumruk', name: 'Gümrük Merdiveni', x: 38, z: 140, w: 3.6, y: L[1], yb: L[0], go: [20, { land: 2 }, 20] },
  // D: rampaları yaran hat
  { id: 'degUst', name: 'Değirmen Geçidi', x: -36, z: -90, w: 4, y: L[7], yb: RY(7, -36), go: [19], run: 6 / 19, slot: true },
  { id: 'degAlt', name: 'Değirmen Geçidi', x: -36, z: -76, w: 4, y: RY(7, -36), yb: L[6], go: [21] },
  { id: 'eskiUst', name: 'Eskici Geçidi', x: -30, z: -52, w: 4, y: L[6], yb: RY(6, -30), go: [24], run: 8 / 24, slot: true },
  { id: 'eskiAlt', name: 'Eskici Geçidi', x: -30, z: -36, w: 4, y: RY(6, -30), yb: L[5], go: [16] },
  { id: 'cinarDibi', name: 'Çınardibi Çıkmazı', x: -40, z: 0, w: 3, y: L[5], yb: L[4], go: [14, { turn: -26 }, 12, { turn: 44 }, 14] },
  { id: 'dar', name: 'Dar Merdiven', x: -36, z: 30, w: 3, y: L[4], yb: L[3], go: [20, { land: 2 }, 20] },
  { id: 'samanUst', name: 'Saman Geçidi', x: -36, z: 58, w: 4, y: L[3], yb: RY(3, -36), go: [21], run: 6 / 21, slot: true },
  { id: 'samanAlt', name: 'Saman Geçidi', x: -36, z: 72, w: 4, y: RY(3, -36), yb: L[2], go: [19] },
  { id: 'halatUst', name: 'Halat Geçidi', x: -22, z: 94, w: 4, y: L[2], yb: RY(2, -22), go: [22], run: 6 / 22, slot: true },
  { id: 'halatAlt', name: 'Halat Geçidi', x: -22, z: 108, w: 4, y: RY(2, -22), yb: L[1], go: [18] },
  { id: 'balik', name: 'Balıkhane Merdiveni', x: -36, z: 140, w: 4, y: L[1], yb: L[0], go: [40] },
  // Rampa üstünden atlayışların iniş merdivenleri
  { id: 'ucus7', name: 'Değirmen İnişi', x: -24, z: -76, w: 5, y: RY(7, -24), yb: L[6], go: [30], run: 0.36 },
  { id: 'ucus6', name: 'Dolmuş İnişi', x: -44, z: -36, w: 5, y: RY(6, -44), yb: L[5], go: [27], run: 0.36 },
  { id: 'ucus5', name: 'Yol Üstü İnişi', x: 50, z: 0, w: 5, y: RY(5, 50), yb: L[4], go: [29], run: 0.36 },
  { id: 'ucus4', name: 'Kahveci İnişi', x: 76, z: 38, w: 5, y: RY(4, 76), yb: L[3], go: [32], run: 0.36 },
  { id: 'ucus3', name: 'Samanlık İnişi', x: -22, z: 72, w: 5, y: RY(3, -22), yb: L[2], go: [30], run: 0.36 },
];
/** Merdiven tanımını yerleştirilmiş parçalara açar: flight {x,z,yaw,w,len,yTop,yBot,steps}, land {x,z,yaw,w,len,y}, fan {x,z,c,r,w,y,yaw,yaw1} (yelpaze sahanlık). */
export function layoutStair(s) {
  if (s._parts) return s._parts;
  const total = s.go.reduce((a, p) => a + (typeof p === 'number' ? p : 0), 0), rise = (s.y - s.yb) / total, run = s.run || 0.3, parts = [];
  let x = s.x, z = s.z, yaw = s.yaw || 0, y = s.y; const base = s.base ?? Math.min(s.yb, ...LEVEL.filter(l => l <= s.yb + 0.01).slice(-1));
  const go = d => { x += Math.sin(yaw) * d; z += Math.cos(yaw) * d; };
  for (const p of s.go) {
    if (typeof p === 'number') { const len = p * run; go(len / 2); parts.push({ kind: 'flight', x, z, yaw, w: s.w, len, yTop: y, yBot: y - p * rise, steps: p, rise, run, base }); go(len / 2); y -= p * rise; }
    else if (p.land) { go(p.land / 2); parts.push({ kind: 'land', x, z, yaw, w: s.w, len: p.land, y, base }); go(p.land / 2); }
    else if (Math.abs(p.turn) === 90) { go(s.w / 2); parts.push({ kind: 'land', x, z, yaw, w: s.w, len: s.w, y, base, turn: Math.sign(p.turn) }); yaw += p.turn * PI / 180; go(s.w / 2); }
    else { const c = s.w * 0.42; go(c); const a = yaw; yaw += p.turn * PI / 180; parts.push({ kind: 'fan', x, z, c, w: s.w, r: Math.hypot(c, s.w / 2), y, yaw: a, yaw1: yaw, base }); go(c); }
  }
  s.bottom = { x, z, y, yaw }; s._parts = parts; return parts;
}
for (const s of STAIRS) layoutStair(s);

// ---------------------------------------------------------------------------------------------- iniş hatları
const via = id => { const s = STAIRS.find(t => t.id === id); return [[s.x - Math.sin(s.yaw || 0) * 1.5, s.z - Math.cos(s.yaw || 0) * 1.5], ...s._parts.filter(p => p.kind !== 'flight').map(p => [p.x, p.z]), [s.bottom.x + Math.sin(s.bottom.yaw) * 1.5, s.bottom.z + Math.cos(s.bottom.yaw) * 1.5]]; };
/** Tepeden rıhtıma kesintisiz, tekeri yerden kesmeden inilebilen hatlar. */
export const LINES = [
  { id: 'A', name: 'Orta Hat', w: 1.6, pts: [[26, -96], ...via('garaj'), ...via('imam'), ...via('ikizB'), [28, -16], ...via('cinar'), ...via('cesme'), [-3, 56], ...via('saatci'), [12, 95.4], ...via('carsi'), [12, 128], ...via('liman'), [8, 172]] },
  { id: 'B', name: 'Batı Hattı', w: 1.5, pts: [[0, -95], [-40, -100], [-90, -96], ...via('hasan'), [-94, -48], ...via('dirsek'), [-84, -14], ...via('nalbant'), ...via('kedili'), ...via('zeytinci'), ...via('dalyan'), ...via('kumsal'), [-90, 162]] },
  { id: 'C', name: 'Doğu Hattı', w: 1.6, pts: [[8, -94], [12, -84], [18, -79.4], [66, -79.4], ...via('yel'), [76, -54], ...via('bag'), [78, -24], ...via('dolmusUst'), ...via('dolmusAlt'), ...via('kaleUst'), ...via('kaleAlt'), ...via('terzi'), ...via('bakirci'), [48, 130], ...via('gumruk'), [36, 172]] },
  { id: 'D', name: 'Geçitler Hattı', w: 1.6, pts: [[-2, -96], [-34, -98], ...via('degUst'), ...via('degAlt'), ...via('eskiUst'), ...via('eskiAlt'), ...via('cinarDibi'), ...via('dar'), ...via('samanUst'), ...via('samanAlt'), ...via('halatUst'), ...via('halatAlt'), [-32, 130], ...via('balik'), [-36, 172]] },
];
