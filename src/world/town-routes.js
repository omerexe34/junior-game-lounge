import { LEVEL as L, LINES, PATCHES, ROAD, CIRCLES, SIDE, STAIRS, TOP, X0, X1, edgeZ } from './town-plan.js';
import { DELIVERIES, FINALE } from './town-data.js';
import { WALK_POINTS } from './town-walks.js';
/** Görev noktaları, yarış kapıları, altın dişliler, yaya ve araç yolları. Yükseklikler hep gerçek zeminden okunur. */
const PI = Math.PI, S = id => STAIRS.find(s => s.id === id), PLAZA = PATCHES[0].y;

/** Havada asılı dişliler: [x, z, tepeden bakış kotu, y eki]. Merdivenlerin sahanlıkları, dam terasları, iskele. land: merdivenin n. sahanlığı, foot: ayağı. */
const land = (id, n = 0, up = 1) => { const p = S(id)._parts.filter(q => q.kind !== 'flight')[n]; return [p.x, p.z, p.y + 0.6, up]; }, foot = (id, up = 0.9) => { const b = S(id).bottom; return [b.x + Math.sin(b.yaw) * 1.6, b.z + Math.cos(b.yaw) * 1.6, b.y + 0.8, up]; }, head = (id, up = 1.3) => { const s = S(id); return [s.x, s.z + 1, s.y + 0.5, up]; };
const COGS = [
  land('r10'), land('r8'), [-72, -17.1, L[7] + 4, 1.2], land('r4'), land('r2'), land('z10a'), land('z7b'), land('z3b'), head('e10b'), head('e5b'), land('o8', 0, 1.3), land('o6', 0, 1.3),
  foot('y7'), foot('y4'), land('y1'), land('g6'), land('g3'), land('c1', 0, 1.4), [64, -98, L[TOP] + 2, 0.9], [-80, -98, L[TOP] + 2, 0.9], [-62, 186, 4, 0.9], [9, 194, 3, 0.9], [46, 186, 3, 0.9], [-100, 168, 4, 0.9],
];
const ZONES = [
  ['Skygate', 0, -104, 34], ['Skygate', 58, -102, 30], ['Skygate', -58, -102, 32], ['Upper Town', 0, -66, 34], ['Upper Town', 56, -66, 30], ['Upper Town', -60, -66, 34], ['Upper Town', 0, -44, 26], ['Upper Town', 70, -46, 24], ['Upper Town', -76, -44, 26],
  ['Lantern Hill', 0, -16, 28], ['Lantern Hill', 62, -14, 34], ['Lantern Hill', -76, -12, 40], ['The Boulevard', 0, 26, 24], ['The Boulevard', 70, 24, 34], ['The Boulevard', -78, 24, 36], ['Old Town', 0, 62, 30], ['Old Town', 72, 66, 40], ['Old Town', -80, 66, 40],
  ['Clock Square', 0, 106, 20], ['Old Town', 66, 104, 30], ['Old Town', -70, 102, 34], ['The Market', 0, 132, 24], ['The Market', 70, 132, 36], ['The Market', -76, 130, 36], ['The Harbour', 10, 164, 38], ['The Harbour', 80, 162, 36], ['The Harbour', -38, 168, 26], ['Lighthouse Pier', -62, 188, 14], ['The Beach', -100, 166, 32],
];

/** Yaya ağı (`radius` duvardan uzaklık): 1 m ızgarada, gerçek çarpışmayla yol bulur; sonra düzleştirir. */
export function createWalker(ground, radius = 0.6, lift = 0.45) {
  const W = X1 - X0 + 1, D = 322, Z0 = -122, free = new Int8Array(W * D), hy = new Float32Array(W * D), c = {}, o = {};
  // Hücre yüzeyi: en alttaki sokak kotu (dam ve tente değil)
  const cell = i => { if (free[i]) return free[i] > 0; const x = X0 + i % W, z = Z0 + Math.floor(i / W); let y = ground.terrainY(x, z); for (let k = 0; k < 12; k++) { const n = ground.height(x, z, y + 0.72, o); if (n <= y + 1e-4) break; y = n; } const top = coverTop(x, z, y); if (top !== null) y = top; hy[i] = y; ground.collide(x, z, radius, y + lift, y + 1.7, c); free[i] = c.hit || y < 1.1 ? -1 : 1; return free[i] > 0; };
  /** Üstünde yürünen dolgu (teras kenarı, merdiven, rampa): kemer, tente ve çatıların altına inerek aranır. */
  const coverTop = (x, z, y) => { let top = y + 14; for (let k = 0; k < 10; k++) { const t = ground.height(x, z, top, o); if (t <= y || !o.solid) return null; if (o.solid.tag === 'yol') return t; top = Math.min(t, (o.solid.y0 ?? t) + 0.01) - 0.02; } return null; };
  const idx = (x, z) => (Math.round(z) - Z0) * W + Math.round(x) - X0;
  /** Komşu hücreye adım: merdiven basamak basamak çıkılır, tek basamakta 40 cm'yi aşan tarh ve duvarcık çıkılmaz (yaya da çıkamaz, life-walkers.js). */
  const step = (i, j) => { let y = hy[i]; if (Math.abs(hy[j] - y) < 0.4) return true; const x = X0 + i % W, z = Z0 + Math.floor(i / W), dx = X0 + j % W - x, dz = Z0 + Math.floor(j / W) - z; for (let k = 1; k <= 8; k++) { const h = ground.height(x + dx * k / 8, z + dz * k / 8, y + 0.72, o); if (Math.abs(h - y) > 0.4) return false; y = h; } return true; };
  const near = p => { for (let r = 0; r < 7; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r) { const i = idx(p[0] + a, p[1] + b); if (cell(i)) return i; } return -1; };
  // A* defterleri düz dizidir ve bütün aramalar paylaşır: açılışta on binlerce küçük nesne kurulmasın. Yığın: hk öncelik, hv hücre
  const cost = new Float64Array(W * D), from = new Int32Array(W * D), DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], hk = [], hv = [];
  const swap = (a, b) => { const k = hk[a], v = hv[a]; hk[a] = hk[b]; hv[a] = hv[b]; hk[b] = k; hv[b] = v; };
  function route(a, b) {
    const s = near(a), g = near(b); if (s < 0 || g < 0) return null; const gx = g % W, gz = Math.floor(g / W), h = i => Math.hypot(i % W - gx, Math.floor(i / W) - gz);
    cost.fill(1e9); from.fill(-1); cost[s] = 0; hk.length = hv.length = 0; hk.push(0); hv.push(s);
    while (hk.length) {
      const top = hk[0], i = hv[0], lk = hk.pop(), lv = hv.pop(), N = hk.length; if (N) { hk[0] = lk; hv[0] = lv; for (let q = 0; ;) { let m = q, l = 2 * q + 1; if (l < N && hk[l] < hk[m]) m = l; if (++l < N && hk[l] < hk[m]) m = l; if (m === q) break; swap(q, m); q = m; } }
      if (i === g) { const out = []; for (let p = i; p >= 0; p = from[p]) out.push({ x: X0 + p % W, y: hy[p], z: Z0 + Math.floor(p / W) }); return out.reverse(); }
      const ci = cost[i], ix = i % W, iz = Math.floor(i / W); if (top > ci + h(i) + 1e-3) continue;
      for (let d = 0; d < 8; d++) {
        const dx = DX[d], dz = DZ[d], x = ix + dx, z = iz + dz, len = d < 4 ? 1 : Math.SQRT2; if (x < 0 || x >= W || z < 0 || z >= D) continue; const j = z * W + x; if (!cell(j) || Math.abs(hy[j] - hy[i]) > 0.62 * len) continue;
        if (d > 3 && !(cell(i + dx) && cell(i + dz * W)) || !step(i, j)) continue; const n = ci + len + Math.abs(hy[j] - hy[i]);
        if (n < cost[j]) { cost[j] = n; from[j] = i; hk.push(n + h(j)); hv.push(j); for (let k = hk.length - 1; k;) { const p = (k - 1) >> 1; if (hk[p] <= hk[k]) break; swap(p, k); k = p; } }
      }
    }
    return null;
  }
  /** Görüş hattı düz ve eğimi doğrusal olan ara noktaları atar. */
  function straighten(p) {
    const out = [p[0]]; let i = 0;
    while (i < p.length - 1) {
      let j = Math.min(p.length - 1, i + 24);
      for (; j > i + 1; j--) { const a = p[i], b = p[j], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2); let ok = true; for (let k = 1; ok && k < n; k++) { const t = k / n, q = idx(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t); if (!cell(q) || Math.abs(hy[q] - a.y - (b.y - a.y) * t) > 0.3) ok = false; } if (ok) break; }
      out.push(p[j]); i = j;
    }
    return out;
  }
  return { route: pts => { const out = []; for (let i = 1; i < pts.length; i++) { const r = route(pts[i - 1], pts[i]); if (!r) continue; const s = straighten(r); out.push(...(out.length ? s.slice(1) : s)); } return out; }, cell, idx, hy, W, D, Z0 };
}

/** Yaya güzergâhlarının uğrak noktaları: her kademede sokağın iki yarısı, bir de geçitlerden inip çıkanlar. */
const street = (k, ...xs) => xs.map(x => [x, edgeZ(k, x) - 3]), via = id => { const s = S(id), b = s.bottom; return [[s.x, s.z - 2], [Math.round(b.x), Math.round(b.z + 2)]]; };
export const WALKS = [
  ...L.slice(1).flatMap((_, i) => { const k = i + 1, [a, b] = SIDE[k]; return k === 5 ? [[[-96, 28], [-60, 28], [-14, 27]], [[18, 28], [52, 28], [86, 28]]] : [street(k, a + 10, (a - 12) / 2, -12), street(k, 14, (b + 14) / 2, b - 8)]; }),
  [[-57, 173], [-20, 172], [30, 172], [96, 172]], [[90, 162], [40, 161], [-22, 162]], via('s9w26'), via('s8e24'), via('s4w54'), via('s3w26'), via('s2e24'), via('s1w54'),
];

/** Yaya yollarını gerçek zeminde arar. Sonuç town-walks.js'te hazır durur (tools/yaya-yollari.mjs yazar, tests/town.test.mjs denetler). */
export const findWalks = ground => { const w = createWalker(ground, 0.68); return WALKS.map(p => w.route(p)).filter(p => p.length > 1); };

/**
 * Yarış çizgisi hattın merdivenlerinden geçer ama iyi sürücü köşeyi keser, Cascade'de merdivenden sağdaki ahşap köprüye atlar. Kapı iyi sürücünün geçtiği yerde durur: yoksa en güzel iniş ceza yerdi.
 * Sıra: [x, z, yön] (dev/rakip.mjs'in inişlerinden ölçüldü). Cascade'in kapıları iki yolu da alacak kadar geniş ve ikisinin arasındadır.
 */
const MOVED = { gecitler: { 4: [59.4, -85.5, 0.5], 8: [72.2, -32.7, -0.5], 9: [59.5, -31.6, -1.4], 11: [63.6, -0.5, 0.12], 13: [59.2, 36.8, -0.25], 17: [72.3, 93.3, -0.5], 18: [59.5, 94.8, -1.35], 20: [62.8, 126.8, 0.2] }, batiHatti: { 2: [-33, -92.8, -0.7], 3: [-39.6, -70.2, -0.3] } };
/** Hat çizgisinden 12-30 m aralıklı yarış kapıları. */
function gates(ground, line, from = 0, id = '') {
  const P = line.pts, out = [], put = (x, z, tx, tz) => out.push({ x, z, yaw: Math.atan2(tx, tz), w: 4 }); let since = 1e9;
  for (let i = from; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = i > from ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : 0;
    if (since + l > 30 && out.length && l > 24) { put((a[0] + P[i][0]) / 2, (a[1] + P[i][1]) / 2, P[i][0] - a[0], P[i][1] - a[1]); since = l / 2; } else since += l;
    if (since >= 13.5 || i === P.length - 1) { if (i === P.length - 1 && since < 12) out.pop(); put(P[i][0], P[i][1], b[0] - a[0], b[1] - a[1]); since = 0; }
  }
  if (id === 'tepedenLimana') out.forEach((g, i) => { if (i && i < out.length - 1) { g.x -= 2; g.w = 5; } }); for (const [i, [x, z, yaw]] of Object.entries(MOVED[id] || {})) Object.assign(out[i], { x, z, yaw });
  let y = PLAZA + 3; for (const g of out) { y = g.y = ground.height(g.x, g.z, y + 0.6); } return out;
}
/** Cascade'in liman merdivenine kadarı ve oradan deniz rampasına ayrılan yol. Ev ve eşya düzeni LINES'tan kurulur, o değişmez. */
const seaward = line => ({ pts: [...line.pts.filter(p => p[1] < FINALE.run[0][1] - 8), ...FINALE.run] });
const times = (line, v) => { let l = 0; for (let i = 1; i < line.pts.length; i++) l += Math.hypot(line.pts[i][0] - line.pts[i - 1][0], line.pts[i][1] - line.pts[i - 1][1]); return { gold: Math.round(l / v), silver: Math.round(l / v * 1.25), bronze: Math.round(l / v * 1.6) }; };

/** Araç turu: bulvarda bir uçtan öbür uca sağ şerit, uçlarda dönüş cebi. */
function carLoop() {
  const mid = ROAD.filter(p => p.z > 33 && p.x > -103 && p.x < 96.5), n = mid.length, up = [], down = [], K = 1.65, out = [];
  mid.forEach((p, i) => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l; up.push({ x: p.x - tz * K, y: p.y, z: p.z + tx * K }); down.unshift({ x: p.x + tz * K, y: p.y, z: p.z - tx * K }); });
  const turn = (c, A, B) => { let a = Math.atan2(-(A.z - c.z), A.x - c.x), b = Math.atan2(-(B.z - c.z), B.x - c.x); if (b <= a) b += 2 * PI; const m = Math.ceil((b - a) / 0.5); for (let i = 1; i < m; i++) { const g = a + (b - a) * i / m; out.push({ x: c.x + Math.cos(g) * 5, y: A.y, z: c.z - Math.sin(g) * 5 }); } };
  out.push(...up); turn(CIRCLES[1], up[n - 1], down[0]); out.push(...down); turn(CIRCLES[0], down[n - 1], up[0]); return out;
}

export function routes(ground) {
  const at = (x, z, top = L[TOP] + 20) => ground.height(x, z, top), spot = (x, z, yaw, name, top) => ({ x, y: at(x, z, top), z, yaw, name }), walker = createWalker(ground);
  const A = seaward(LINES[0]), D = LINES[3], B = LINES[1];
  return {
    spawn: { x: 0, y: at(0, -108, PLAZA + 1), z: -108, yaw: 0 },
    places: {
      garage: spot(21, -109.2, PI, 'Garage 48', PLAZA + 1), shop: spot(-14.8, 19.8, PI, 'The Bike Shop', L[5] + 2), shuttle: spot(-15.4, 167.4, PI, 'Cable Car', 4), cafe: spot(38, -98.4, PI, 'Plane Tree Café', L[TOP] + 2),
      simitci: { id: 'simitci', ...spot(25.4, -107.4, PI / 2, 'Parcel Desk', PLAZA + 1) }, // yol hep aşağı: tepede yüklenir, limana doğru dağıtılır
      harbor: spot(8, 171, 0, 'The Harbour', 4), square: spot(-4, 106, 0, 'Clock Square', L[2] + 2), breakwater: spot(-62, 192, 0, 'Lighthouse', 4),
    },
    races: [
      { id: 'tepedenLimana', name: 'Top to Harbour', desc: 'Eleven stairs, then the sea', points: gates(ground, A, 1, 'tepedenLimana'), times: times(A, 9.3), sea: FINALE },
      { id: 'gecitler', name: 'The Elbows', desc: 'Every corner, every street', points: gates(ground, D, 1, 'gecitler'), times: times(D, 7.2) },
      { id: 'batiHatti', name: 'Zipper', desc: 'Twin stairs, all the way down', points: gates(ground, B, 1, 'batiHatti'), times: times(B, 8) },
    ],
    scoreZones: [
      { id: 'cinaralti', name: 'Lantern Hill', x: 0, y: at(0, -18.9, L[7] + 2), z: -18.9, r: 16, target: { bronze: 800, silver: 2000, gold: 4500 } }, { id: 'saatli', name: 'Clock Square', x: -8, y: at(-8, 107.3, L[2] + 2), z: 107.3, r: 16, target: { bronze: 1000, silver: 2500, gold: 5500 } },
      { id: 'kordon', name: 'The Harbour', x: 0, y: at(0, 169, 4), z: 169, r: 18, target: { bronze: 700, silver: 1800, gold: 4000 } }, { id: 'bacanak', name: 'The Rooftops', x: -66, y: at(-66, -14, L[7] + 1), z: -14, r: 18, target: { bronze: 1500, silver: 3500, gold: 7500 } },
    ],
    // Tek teker yolu (game/mile.js): rıhtımın kesintisiz tek düzlüğü; durağın önünden dolanır, tribünle masaların arasından geçer, deniz sağda. İlk 12 m hız payıdır
    miles: [{ id: 'mil_liman', name: 'Harbour Mile', w: 2.6, pts: [[-54, 163.9], [-44, 163.9], [-32, 162.6], [-16, 162.4], [-8, 162.8], [2, 164], [12, 164.7], [18, 165], [23, 165.3], [102, 165.3]].map(([x, z]) => ({ x, y: at(x, z, 4), z })) }],
    deliveries: DELIVERIES.map(([name, x, z], i) => ({ id: 'teslim' + (i + 1), name, x, y: at(x, z), z })),
    simit: COGS.map(([x, z, top, up]) => ({ x, y: at(x, z, top) + up, z })),
    zones: ZONES.map(([name, x, z, r]) => ({ name, x, z, r })),
    walkPaths: WALK_POINTS.map(w => { const out = []; for (let i = 0; i < w.length; i += 2) { const k = walker.idx(w[i], w[i + 1]); walker.cell(k); out.push({ x: w[i], y: walker.hy[k], z: w[i + 1] }); } return out; }), // hazır tablo: aranması açılışta çeyrek saniye sürüyordu
    carPaths: [{ closed: true, points: carLoop() }],
    shuttleStops: [{ id: 'liman', name: 'The Harbour', ...stop(-15.4, 167.4, PI, 4) }, { id: 'meydan', name: 'Clock Square', ...stop(3, 104, 0, L[2] + 2) }, { id: 'carsi', name: 'The Boulevard', ...stop(4, 27.6, 0, L[5] + 2) }, { id: 'cinaralti', name: 'Lantern Hill', ...stop(3, -20, 0, L[7] + 2) }, { id: 'tepe', name: 'Skygate', ...stop(3, -108, 0, PLAZA + 1) }],
  };
  function stop(x, z, yaw, top) { return { x, y: at(x, z, top), z, yaw }; }
}
