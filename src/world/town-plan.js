import { baseHeight } from './layout.js';
import { clamp, lerp, smooth } from '../core/math.js';
/**
 * Scalara'nın kâğıt üstündeki planı (three bağımsız, saf veri + saf fonksiyon).
 *
 * Şehir denize inen bir merdivendir: on kademe, 440 basamak. Her kademenin güneyi bir istinat duvarıdır (EDGE), duvarın dibinde ya bir
 * merdiven ya bir ev durur; aradaki 8-14 m sokaktır. Böylece bir hattın yarısından çoğu basamaktır ve her sokağın ucu bir kalkıştır.
 *
 *   sütun   W3 Cat Alley   W2 Rooftops   W1 Zipper   C Cascade   E1 Overpass   E2 The Elbows   E3 Garden Steps
 *   kademe  10 Skygate 74.1 · 9-8 Upper Town · 7-6 Lantern Hill · 5 Boulevard 38.4 (tek araba yolu) · 4-3 Old Town · 2 Clock Square · 1 Market · 0 Harbour 2.6
 *
 * Yükseklikler hücre haritasından gelir: 2 m'lik her hücrenin bir kotu vardır, arazi düğümü komşu hücrelerin
 * EN ALÇAĞINA iner; alçalan hücrelerin üstü istinat duvarı kutusuyla örtülür (covers). Böylece duvarlar tam diktir.
 * Şehrin iki yanı tepenin yamacıdır (layout.js): kademeler orada 8 m içinde araziye karışır.
 */
/** Alttan üste her kademenin basamak sayısı; basamak yüksekliği her yerde aynıdır, tekerin altındaki his de. */
export const STEPS = [48, 40, 48, 40, 44, 48, 36, 48, 44, 44], RISE = 0.1625;
export const LEVEL = STEPS.reduce((l, n) => [...l, Math.round((l[l.length - 1] + n * RISE) * 1e4) / 1e4], [2.6]), TOP = STEPS.length;
export const X0 = -124, X1 = 116, QUAY = 176, SLOPE_Z = -106, TOP_Z = -134;
const SEA_FLOOR = -2.6, CELL = 2, GATE_Y = 77;

/** Sütunların doğu sınırı ve kademelerin güney kenarı: EDGE[k][sütun] = z. Kenarlar çift sayı olmalı. */
const COL = [-92, -58, -22, 16, 48, 84, 999];
const EDGE = [null,
  [138, 128, 138, 136, 138, 138, 138], [112, 110, 110, 114, 112, 112, 114], [88, 76, 84, 84, 84, 86, 88], [62, 58, 60, 62, 62, 62, 62], [38, 38, 38, 38, 38, 38, 38],
  [8, 8, 8, 8, 8, 8, 8], [-14, -10, -12, -14, -14, -14, -16], [-38, -38, -38, -40, -40, -40, -38], [-64, -70, -64, -66, -68, -66, -64], [-90, -90, -90, -92, -92, -92, -90]];
export const edgeZ = (k, x) => EDGE[k][COL.findIndex(c => x < c)];
/** Kademenin batı ve doğu ucu: şehir tepede dar, denizde geniştir. */
export const SIDE = [[-124, 116], [-124, 116], [-124, 114], [-122, 112], [-120, 110], [-118, 108], [-116, 104], [-114, 100], [-92, 88], [-88, 82], [-84, 78]];

/** Kademe içindeki özel kotlar. Sınırlar çift sayı olmalı. */
export const PATCHES = [
  { id: 'skygate', x0: -12, x1: 30, z0: -122, z1: -102, y: LEVEL[TOP] + 10 * RISE },
  { id: 'saatBalkonu', x0: -12, x1: -8, z0: 114, z1: 122, y: LEVEL[2] }, // Saat Meydanı'nın çıkması: yan merdiven buradan iner
  { id: 'mendirek', x0: -66, x1: -58, z0: 160, z1: 198, y: LEVEL[0] },
];

// ---------------------------------------------------------------------------------------------- kot haritası
const NATURAL = { slope: true };
export const levelAt = (x, z) => { for (let k = TOP; k > 0; k--) if (z < edgeZ(k, x)) return k; return 0; };
/** Kademelerin üstünde mi? pad: kenardan içeri (+) ya da dışarı (-) pay. */
export const inTown = (x, z, pad = 0) => { const s = SIDE[levelAt(x, z)]; return x > s[0] + pad && x < s[1] - pad && z > SLOPE_Z + pad && z < QUAY - pad; };
/** Hücre kotu: sayı ya da 'doğal' işlevli bölge. */
function cellLevel(cx, cz) {
  for (const p of PATCHES) if (cx > p.x0 && cx < p.x1 && cz > p.z0 && cz < p.z1) return p.y;
  if (cz < SLOPE_Z) return NATURAL;
  if (cz > QUAY) return cx > -58 ? SEA_FLOOR : NATURAL;
  if (cx < -66 && cz > 160) return NATURAL;
  const k = levelAt(cx, cz); return cx > SIDE[k][0] && cx < SIDE[k][1] ? LEVEL[k] : NATURAL;
}
/** Kotu sabit olmayan yerler: tepe yamacı, batıdaki kumsal, kademelerin iki ucu. */
function naturalY(x, z) {
  if (z <= SLOPE_Z) return lerp(LEVEL[TOP], GATE_Y, (SLOPE_Z - z) / (SLOPE_Z + 135));
  if (z > 160 && x < -58) return lerp(LEVEL[0], baseHeight(x, z), smooth(160, 172, z));
  return flank(x, z);
}
/** Kademenin ucu: basamaklı kot 8 m içinde tepenin yamacına karışır. */
function flank(x, z) {
  const k = levelAt(x, z), out = Math.max(SIDE[k][0] - x, x - SIDE[k][1], 0);
  return lerp(LEVEL[k], baseHeight(x, z), smooth(0, 8, out));
}
function terraceNode(x, z) {
  let y = Infinity;
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) { const l = cellLevel(x + dx, z + dz); y = Math.min(y, l === NATURAL ? naturalY(x, z) : l); }
  return y;
}
const line = (x0, z0, x1, z1) => t => [lerp(x0, x1, t), lerp(z0, z1, t)];
const bez = (a, b, c) => t => [0, 1].map(i => (1 - t) ** 2 * a[i] + 2 * t * (1 - t) * b[i] + t * t * c[i]);
/** Yolların ekseni [x, z]; kotları roadY verir. */
const curve = segs => { const out = []; for (const [f, n] of segs) for (let i = out.length ? 1 : 0; i <= n; i++) out.push(f(i / n)); return out; };
const BOULEVARD = curve([[line(-104, 33.6, 96, 33.6), 50], [bez([96, 33.6], [115, 33.6], [119, 14]), 9], [line(119, 14, 121, -22), 9], [bez([121, -22], [122, -45], [130, -45]), 8], [line(130, -45, 135, -45), 2]]);
const OLIVE = curve([[line(-106, 82, -114, 82), 2], [bez([-114, 82], [-126, 81], [-132, 64]), 8], [line(-132, 64, -138, 42), 6], [bez([-138, 42], [-141, 30], [-148, 30]), 6], [line(-148, 30, -150, 30), 1]]);
/** Şehrin dışına çıkan yol parçası: arazi yolun altında tam onun kotuna gelir. Kot ilk flat metrede y0'dır, sonra eşit değişir. */
const spur = (half, pts, from, y0, y1, flat = 0) => { const P = pts.slice(from); let l = 0; const at = P.map((p, i) => (l += i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0)); return { half, pts: P.map(([x, z], i) => [x, z, lerp(y0, y1, Math.max(0, at[i] - flat) / (l - flat))]) }; };
/** Bulvar yamacı dolanıp bike parka, eski mahallenin sokağı zeytinliğe, tepedeki yol dağa çıkar. */
const SPURS = [spur(5, BOULEVARD, 50, LEVEL[5], 38, 18), spur(5, OLIVE, 0, LEVEL[3], 25), { half: 6, pts: [[0, -122, 75.725], [0, -135, GATE_Y]] }];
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
  let y; if (z < SLOPE_Z) { const out = Math.max(SIDE[TOP][0] - x, x - SIDE[TOP][1], 0); y = lerp(terraceNode(clamp(x, SIDE[TOP][0], SIDE[TOP][1]), z), base, smooth(0, 14, out)); }
  else if (x > X1) y = lerp(z > QUAY ? SEA_FLOOR : terraceNode(X1, z), base, smooth(X1, 134, x));
  else y = terraceNode(x, z);
  for (const s of SPURS) { const n = nearLine(s.pts, x, z); if (n.d < s.half + 6 && !(z > SLOPE_Z && x > SIDE[levelAt(x, z)][0] && x < SIDE[levelAt(x, z)][1])) y = lerp(n.y, y, smooth(s.half, s.half + 6, n.d)); }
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
const PI = Math.PI, trace = pts => pts.map(([x, z]) => ({ x, z, y: roadY(x, z) }));
/** Yol kotu: düzlükte kademe, bağlantılarda SPURS. */
export function roadY(x, z) {
  let b = { d: 1e9 }; for (const s of SPURS) { const n = nearLine(s.pts, x, z); if (n.d < b.d) b = n; } if (b.d < 6) return b.y;
  const l = cellLevel(clamp(x, X0 + 1, X1 - 1), z); return l === NATURAL ? naturalY(x, z) : l;
}
/** Bulvar: şehrin tek araba yolu. Bütün hatlar onu keser; doğuda yamacı dolanıp bike parka gider. */
export const ROAD = trace(BOULEVARD), OLIVE_ROAD = trace(OLIVE), TOP_ROAD = trace(curve([[line(0, -122, 0, -135), 4]]));
export const ROADS = [{ pts: ROAD, w: 6.4, mat: 'asphalt' }, { pts: OLIVE_ROAD, w: 5, mat: 'cobble' }, { pts: TOP_ROAD, w: 6, mat: 'cobble' }];
export const CIRCLES = [{ x: -110, z: 31, r: 6.4 }, { x: 104, z: 31, r: 6.4 }]; // bulvarın iki ucunda dönüş cebi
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
 * roll: sahanlığında sokağın üstünden uçuran rampa olan merdivende tekerlek üstünde inenin şeridi, eksenden kaçış (m, + sol).
 * street: sokaktan inen merdiven kendi kademesinin üst kenarında başlar (st); serbest duran merdivenin (blok, dam merdiveni) y'si ayrıca yazılır.
 */
const L = LEVEL, H = n => n * RISE, HALF = PI / 2;
/** Kademe merdiveni: k'nin güney kenarından k-1'in sokağına. */
const st = (id, name, k, x, w, go, o = {}) => ({ id, name, x, z: edgeZ(k, x), w, y: L[k], yb: L[k - 1], go, run: 0.34, ...o });
/** Sokakta ya da damda serbest duran merdiven: z'de n basamak yükseklikten başlar, k kademesinin sokağına iner. */
const free = (id, name, k, x, z, w, n, o = {}) => ({ id, name, x, z, w, y: L[k] + H(n), yb: L[k], go: [n], run: 0.34, ...o });
const N = k => STEPS[k - 1];
/** Yan yana iki merdiven; biri sahanlıkla gecikir, öteki hemen iner: gecikenin sahanlığından ötekine yana atlanır. Her kademede yer değiştirirler. */
const zipper = k => { const late = k % 2 ? 'b' : 'a', mk = q => { const w = 5.4, x = q === 'a' ? -41 : -41 + w, side = q === 'a' ? 'L' : 'R', d = q === late, go = d ? [8, { land: 3.4 }, N(k) - 8] : [N(k)]; return st('z' + k + q, 'Zipper', k, x, w, go, { run: 0.32, open: go.map((_, i) => [i, side]), twin: q === 'a' ? 'b' : 'a' }); }; return [mk('a'), mk('b')]; };
/** Dönen merdiven ve köşesinden düz gidenin indiği merdiven bloğu. e: +1 doğuya, -1 batıya döner. */
const elbow = (k, x, e, n) => [st('e' + k, 'The Elbows', k, x, 4.4, [n, { turn: 90 * e }, N(k) - n], { open: [[1, 'F']] }), free('e' + k + 'b', 'The Elbows', k - 1, x, edgeZ(k, x) + n * 0.34 + 4.4 + 2.4, 6.4, N(k) - n - 6)];
/** Dar sokak merdivenleri: hatlar arasındaki geçitler. */
const alley = (id, k, x) => st(id, 'Side Steps', k, x, 2.8, [Math.floor(N(k) / 2), { land: 1.8 }, Math.ceil(N(k) / 2)], { run: 0.3 });
export const STAIRS = [
  { id: 'skygate', name: 'Skygate Steps', x: 0, z: -102, w: 14, y: L[TOP] + H(10), yb: L[TOP], go: [10], run: 0.34 },
  // C, Cascade: tepeden limana dümdüz geniş merdiven
  ...[10, 9, 8, 7, 6, 5, 4, 3, 2].map(k => st('c' + k, 'The Cascade', k, 0, 14, [N(k)])),
  st('c1', 'The Grand Stairs', 1, 0, 32, [12, { land: 2.6 }, 12, { land: 2.6 }, 24]),
  // W1, Zipper: ikiz merdivenler
  ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].flatMap(zipper),
  // E1, Overpass: her kolun ucunda sokağın üstünde bir sahanlık; sahanlıktan sonraki merdivene boşluk hep 8,6 m
  ...[[10, 4.5], [9, 8.5], [8, 5.2], [7, 5.2], [6, 4.4, 14], [5, 4.5], [4, 4.2], [3, 7.2], [2, 7.9]].map(([k, land, n = 12]) => st('o' + k, 'Overpass', k, 34, 9, [N(k) - n, { land }, n], { roll: -3 })), st('o1', 'Overpass', 1, 34, 9, [24, { land: 2.6 }, 24]),
  // E2, The Elbows: merdiven döner, sen düz gidersin
  ...elbow(10, 58, 1, 14), st('e9', 'The Elbows', 9, 66, 20, [44]), ...elbow(8, 74, -1, 16), st('e7', 'The Elbows', 7, 66, 20, [36]), st('e6', 'The Elbows', 6, 66, 9, [24, { land: 2.4 }, 24]),
  ...elbow(5, 58, 1, 14), st('e4', 'The Elbows', 4, 66, 20, [40]), ...elbow(3, 74, -1, 16), st('e2', 'The Elbows', 2, 66, 20, [40]), st('e1', 'The Elbows', 1, 66, 9, [24, { land: 2.6 }, 24]),
  // W2, Rooftops: damdan sokağın üstünden merdivene; damın yan merdiveni inmek isteyen içindir
  ...[[10, 22], [4, 18], [2, 18]].flatMap(([k, n]) => [st('r' + k, 'Rooftops', k, -72, 9, [n, { land: 7.4 }], { yb: L[k] - H(n), base: L[k - 1], roof: true, open: [[1, 'F'], [1, 'R']] }), { id: 'r' + k + 'y', name: 'Rooftops', x: -76.5, z: edgeZ(k, -72) + n * 0.34 + 5.4, yaw: -HALF, w: 3.2, y: L[k] - H(n), yb: L[k - 1], go: [N(k) - n], run: 0.3 }]),
  st('r9', 'Rooftops', 9, -72, 9, [44]), st('r8', 'Rooftops', 8, -72, 9, [22, { land: 7.2 }], { yb: L[8] - H(22), base: L[7], roof: true, open: [[1, 'F'], [1, 'R']] }), { id: 'r8y', name: 'Rooftops', x: -76.5, z: -25.2, yaw: -HALF, w: 3.2, y: L[8] - H(22), yb: L[7], go: [26], run: 0.3 },
  st('r7', 'Rooftops', 7, -72, 9, [36]), st('r6', 'Rooftops', 6, -72, 8, [48]), st('r5', 'Rooftops', 5, -72, 9, [44]), st('r3', 'Rooftops', 3, -72, 9, [48]), st('r1', 'Rooftops', 1, -72, 9, [24, { land: 2.6 }, 24]),
  // W3, Cat Alley: dar, kıvrık sokak merdivenleri
  st('y7', 'Cat Alley', 7, -104, 3.2, [12, { turn: 28 }, 12, { turn: -50 }, 12], { run: 0.3 }), st('y6', 'Cat Alley', 6, -98, 3.2, [16, { turn: 26 }, 16, { turn: -26 }, 16], { run: 0.3 }), st('y5', 'Cat Alley', 5, -106, 4, [16, { turn: 90 }, 28], { run: 0.3, open: [[1, 'F']] }), // köşesinden düz giden dama iner
  st('y4', 'Cat Alley', 4, -106, 4.4, [27, { turn: 30 }, 13], { run: 0.3 }), st('y3', 'Cat Alley', 3, -102, 3.2, [16, { turn: -28 }, 16, { turn: 28 }, 16], { run: 0.3 }), st('y2', 'Cat Alley', 2, -106, 3.2, [14, { turn: 26 }, 12, { turn: -44 }, 14], { run: 0.3 }), st('y1', 'Cat Alley', 1, -102, 3.2, [24, { land: 2 }, 24], { run: 0.3 }),
  // E3, Garden Steps: her kolun ucunda sahanlık, altında dar bir sokak: sahanlıktan sokağın üstünden sonraki merdivene. Sahanlığın boyu aradaki boşluğu hep aynı (6,2 m) tutar, atlayışlar aynı ritimle gelir
  ...[[7, 6.7], [6, 2.4, 18], [5, 3.8], [4, 7.2], [3, 4.4], [2, 5.2], [1, 2.4, 14]].map(([k, land, n = 5]) => st('g' + k, 'Garden Steps', k, 95, 5, [N(k) - n, { land }, n], k === 6 || k === 1 ? { run: 0.34 } : { run: 0.36, roll: -1.3 })),
  // Saat Meydanı'nın yan merdiveni: istinat duvarı boyunca batıya iner, meydandan üstüne yan atlanır
  { id: 'h2', name: 'Clock Steps', x: -12, z: 118, yaw: -HALF, w: 8, y: L[2], yb: L[1], go: [N(2)], run: 0.34, bare: 'R' },
  // Geçitler
  ...[[10, -54], [9, -26], [8, -54], [7, -26], [6, -54], [5, -26], [4, -54], [3, -26], [2, -54], [10, 24], [9, 44], [8, 24], [7, 44], [6, 24], [5, 44], [4, 24], [3, 44], [2, 24], [9, -84], [7, -84], [5, -86], [3, -86], [1, -54], [1, 108], [3, 108]].map(([k, x]) => alley('s' + k + (x < 0 ? 'w' : 'e') + Math.abs(x), k, x)),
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
/** Merdivenin ekseni: başından 1.5 m önce, dönüşleri ve sonundan 1.5 m sonra. dx: eksenden kaçış (geniş merdiven bir şerit gibi inilir). */
const via = (id, dx) => { const s = STAIRS.find(t => t.id === id); dx ??= s.roll || 0; return [[s.x + dx - Math.sin(s.yaw || 0) * 1.5, s.z - Math.cos(s.yaw || 0) * 1.5], ...s._parts.filter(p => p.kind !== 'flight').map(p => [p.x + dx, p.z]), [s.bottom.x + dx + Math.sin(s.bottom.yaw) * 1.5, s.bottom.z + Math.cos(s.bottom.yaw) * 1.5]]; };
const all = (ids, dx) => ids.split(' ').flatMap(id => via(id, dx));
/** Tepeden rıhtıma kesintisiz, tekeri yerden kesmeden inilebilen hatlar. */
export const LINES = [
  { id: 'A', name: 'The Cascade', w: 2.2, pts: [[0, -108], ...via('skygate'), ...all('c10 c9 c8 c7 c6 c5 c4 c3 c2 c1', 3.6), [0, 172]] }, // ortadaki rampaların solundan
  { id: 'B', name: 'Zipper', w: 1.8, pts: [[0, -108], ...via('skygate'), [-10, -95.6], [-36, -95.4], ...all('z10a z9a z8a z7a z6a z5a z4a z3a z2a z1a'), [-41, 172]] },
  { id: 'C', name: 'Overpass', w: 1.8, pts: [[0, -108], ...via('skygate'), [9, -95.8], [28, -95.6], ...all('o10 o9 o8 o7 o6 o5 o4 o3 o2'), ...via('o1', -3), [31, 172]] },
  { id: 'D', name: 'The Elbows', w: 1.8, pts: [[0, -108], ...via('skygate'), [9, -95.8], [52, -95.6], ...via('e10'), [73, -79], ...via('e9', 4), ...via('e8'), [59, -25], ...via('e7', -5), ...via('e6'), ...via('e5'), [73, 51], ...via('e4', 4), ...via('e3'), [59, 101], ...via('e2', -5), ...via('e1'), [66, 172]] },
];
