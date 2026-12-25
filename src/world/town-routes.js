import { LINES, ROAD, CIRCLES, X0, X1 } from './town-plan.js';
import { DELIVERIES, FINALE } from './town-data.js';
import { WALK_POINTS } from './town-walks.js';
/** Görev noktaları, yarış kapıları, simitler, yaya ve araç yolları. Yükseklikler hep gerçek zeminden okunur. */
const PI = Math.PI;

/** [x, z, tepeden bakış kotu, y eki, not]. Kot, dam ile sokak arasında seçim yapmak içindir. */
const SIMIT = [
  [26, -88.4, 52, 0.9], [34, -86.8, 52, 1.7], [-108, -76, 50, 0.9], [-108, -62, 46, 0.9], [35, -64.5, 46, 0.9], [-24, -78.5, 50, 3.4],
  [-98, -34, 41, 0.9], [28.2, -37, 41, 1.3], [-93.6, 6, 36, 0.9], [-27, 5, 36, 0.9], [50, -2.5, 36, 2.6], [16, 74.5, 24, 1.5],
  [-62, 38, 30, 0.9], [100, 44, 28, 0.9], [-88, 71, 22, 0.9], [44, 108, 17, 0.9], [44, 119, 14, 1.2], [-22, 97, 16, 0.9],
  [-62, 148, 10, 0.9], [-62, 160.6, 7, 0.9], [-62, 186, 4, 0.9], [9, 194, 3, 0.9], [46, 186, 3, 0.9], [-116, 148, 4, 0.9],
];
const ZONES = [
  ['Yukarı Mahalle', 0, -98, 42], ['Yukarı Mahalle', 70, -98, 40], ['Yukarı Mahalle', -75, -100, 40], ['Kör Hasan Mahallesi', -95, -60, 30], ['Kör Hasan Mahallesi', 10, -60, 34], ['İmam Yokuşu', 45, -60, 26],
  ['Bağ Sokağı', 10, -22, 30], ['Bağ Sokağı', 80, -28, 36], ['Bağ Sokağı', -80, -18, 34], ['Çınaraltı Meydanı', 4, 16, 30], ['Nalbantlar', -80, 15, 34], ['Çınaraltı Meydanı', 60, 12, 26],
  ['Kahveler', 0, 50, 28], ['Kahveler', 70, 54, 34], ['Zeytinciler', -80, 47, 36], ['Saatli Meydan', 18, 86, 26], ['Saatli Meydan', 72, 88, 32], ['Saman Pazarı', -40, 86, 34], ['Dalyan Mahallesi', -95, 88, 28],
  ['Çarşı', 0, 122, 34], ['Çarşı', 62, 118, 32], ['Çarşı', -70, 124, 40], ['Kordon', 10, 162, 36], ['Kordon', 78, 158, 36], ['Liman', -40, 170, 30], ['Mendirek', -62, 188, 14], ['Kumsal', -95, 166, 30],
];

/** Yaya ağı (`radius` duvardan uzaklık): 1 m ızgarada, gerçek çarpışmayla yol bulur; sonra düzleştirir. */
export function createWalker(ground, radius = 0.6, lift = 0.45) {
  const W = X1 - X0 + 1, D = 312, Z0 = -112, free = new Int8Array(W * D), hy = new Float32Array(W * D), c = {}, o = {};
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

/** Yaya güzergâhlarının uğrak noktaları. */
export const WALKS = [
  [[-57, 173], [-20, 172], [30, 172], [96, 172]], [[90, 168], [20, 168], [-10, 154]], [[-110, 124], [-85, 129], [-46, 126], [-8, 126]], [[-2, 121], [20, 122], [36, 126]], [[56, 118], [84, 119], [98, 120], [112, 121]],
  [[2, 86], [18, 94], [34, 88], [36, 78]], [[52, 90], [76, 90], [106, 88]], [[-110, 90], [-100, 94], [-84, 92]], [[-114, 52], [-93, 50], [-78, 57], [-50, 52], [-22, 50]], [[2, 48], [24, 52], [44, 56]],
  [[-10, 6], [-6, 24], [22, 22], [4, 20]], [[-110, 16], [-76, 14], [-52, 20]], [[44, 16], [62, 14], [82, 16]], [[-108, -27], [-86, -24], [-78, -17], [-48, -18], [-20, -14]], [[44, -30], [66, -28], [92, -20]],
  [[-4, -62], [14, -57], [44, -56], [66, -56]], [[-104, -96], [-70, -94], [-46, -96], [-14, -90]], [[46, -90], [80, -94], [108, -96]], [[28, 98], [28, 117], [12, 130], [8, 158]], [[10, -4], [10, 20], [14, 46]],
  [[63, 58], [78, 59], [96, 59], [114, 60]], [[86, -62], [90, -56], [114, -57]],
];

/** Yaya yollarını gerçek zeminde arar. Sonuç town-walks.js'te hazır durur (tools/yaya-yollari.mjs yazar, tests/town.test.mjs denetler). */
export const findWalks = ground => { const w = createWalker(ground); return WALKS.map(p => w.route(p)).filter(p => p.length > 1); };

/** Hat çizgisinden 12-30 m aralıklı yarış kapıları. */
function gates(ground, line, from = 0) {
  const P = line.pts, out = [], put = (x, z, tx, tz) => out.push({ x, z, yaw: Math.atan2(tx, tz), w: 4 }); let since = 1e9;
  for (let i = from; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = i > from ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : 0;
    if (since + l > 30 && out.length && l > 24) { put((a[0] + P[i][0]) / 2, (a[1] + P[i][1]) / 2, P[i][0] - a[0], P[i][1] - a[1]); since = l / 2; } else since += l;
    if (since >= 13.5 || i === P.length - 1) { if (i === P.length - 1 && since < 12) out.pop(); put(P[i][0], P[i][1], b[0] - a[0], b[1] - a[1]); since = 0; }
  }
  let y = 60; for (const g of out) { y = g.y = ground.height(g.x, g.z, y + 0.6); } return out;
}
/** Orta Hat'ın liman merdivenine kadarı ve oradan deniz rampasına ayrılan yol. Ev ve eşya düzeni LINES'tan kurulur, o değişmez. */
const seaward = line => ({ pts: [...line.pts.filter(p => p[1] < FINALE.run[0][1] - 8), ...FINALE.run] });
const times = (line, v) => { let l = 0; for (let i = 1; i < line.pts.length; i++) l += Math.hypot(line.pts[i][0] - line.pts[i - 1][0], line.pts[i][1] - line.pts[i - 1][1]); return { gold: Math.round(l / v), silver: Math.round(l / v * 1.25), bronze: Math.round(l / v * 1.6) }; };

/** Araç turu: Kordon'dan tepeye sağ şerit, tepe cebinde dönüş, aşağı sağ şerit, Kordon cebinde dönüş. */
function carLoop() {
  const mid = ROAD.filter(p => p.x > -41 || p.z < 150).filter(p => p.z > -86), n = mid.length, up = [], down = [], K = 1.65, out = [];
  mid.forEach((p, i) => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l; up.push({ x: p.x - tz * K, y: p.y, z: p.z + tx * K }); down.unshift({ x: p.x + tz * K, y: p.y, z: p.z - tx * K }); });
  const turn = (c, A, B) => { let a = Math.atan2(-(A.z - c.z), A.x - c.x), b = Math.atan2(-(B.z - c.z), B.x - c.x); if (b <= a) b += 2 * PI; const m = Math.ceil((b - a) / 0.5); for (let i = 1; i < m; i++) { const g = a + (b - a) * i / m; out.push({ x: c.x + Math.cos(g) * 5, y: A.y, z: c.z - Math.sin(g) * 5 }); } };
  out.push(...up); turn(CIRCLES[1], up[n - 1], down[0]); out.push(...down); turn(CIRCLES[0], down[n - 1], up[0]); return out;
}

export function routes(ground) {
  const at = (x, z, top = 70) => ground.height(x, z, top), spot = (x, z, yaw, name, top) => ({ x, y: at(x, z, top), z, yaw, name }), walker = createWalker(ground);
  const A = seaward(LINES[0]), D = LINES[3], B = LINES[1];
  return {
    spawn: { x: 26, y: at(26, -96.2, 50.5), z: -96.2, yaw: 0 },
    places: {
      garage: spot(24, -97.6, PI, 'Garaj', 50.5), shop: spot(-10, 120.4, PI, 'Usta Bisiklet', 10), shuttle: spot(26, 167.5, PI, 'Servis Durağı', 4), cafe: spot(-20, 11, PI, 'Çınaraltı Çay Ocağı', 30),
      simitci: { id: 'simitci', ...spot(21.4, -93.4, PI / 2, 'Tepe Simitçisi', 50.5) }, // yol hep aşağı: tepede yüklenir, limana doğru dağıtılır
      harbor: spot(8, 171, 0, 'Liman', 4), square: spot(26, 94, 0, 'Saatli Meydan', 17), breakwater: spot(-62, 192, 0, 'Mendirek', 4),
    },
    races: [
      { id: 'tepedenLimana', name: 'Tepeden Limana', desc: 'Garajdan rıhtıma, Orta Hat. Yedi merdiven, sonunda deniz.', points: gates(ground, A, 1), times: times(A, 7.6), sea: FINALE },
      { id: 'gecitler', name: 'Geçitler Yarışı', desc: 'Rampaları yaran geçitlerden aşağı. Yolu keserken sağına soluna bak.', points: gates(ground, D, 1), times: times(D, 7.2) },
      { id: 'batiHatti', name: 'Kedili Yokuş', desc: 'Dar sokak, kıvrık merdiven, uykulu kediler.', points: gates(ground, B, 2), times: times(B, 6.6) },
    ],
    scoreZones: [
      { id: 'cinaralti', name: 'Çınaraltı Meydanı', x: 14, y: at(14, 23, 30), z: 23, r: 16, target: { bronze: 800, silver: 2000, gold: 4500 } }, { id: 'saatli', name: 'Saatli Meydan', x: 20, y: at(20, 91, 17), z: 91, r: 16, target: { bronze: 1000, silver: 2500, gold: 5500 } },
      { id: 'kordon', name: 'Kordon', x: 0, y: at(0, 169, 4), z: 169, r: 18, target: { bronze: 700, silver: 1800, gold: 4000 } }, { id: 'bacanak', name: 'Hasan\'ın Damları', x: -108, y: at(-108, -62, 46), z: -66, r: 18, target: { bronze: 1500, silver: 3500, gold: 7500 } },
    ],
    deliveries: DELIVERIES.map(([name, x, z], i) => ({ id: 'teslim' + (i + 1), name, x, y: at(x, z), z })),
    simit: SIMIT.map(([x, z, top, up]) => ({ x, y: at(x, z, top) + up, z })),
    zones: ZONES.map(([name, x, z, r]) => ({ name, x, z, r })),
    walkPaths: WALK_POINTS.map(w => { const out = []; for (let i = 0; i < w.length; i += 2) { const k = walker.idx(w[i], w[i + 1]); walker.cell(k); out.push({ x: w[i], y: walker.hy[k], z: w[i + 1] }); } return out; }), // hazır tablo: aranması açılışta çeyrek saniye sürüyordu
    carPaths: [{ closed: true, points: carLoop() }],
    shuttleStops: [{ id: 'liman', name: 'Liman', ...stop(26, 167.5, PI, 4) }, { id: 'meydan', name: 'Saatli Meydan', ...stop(30, 93, 0, 17) }, { id: 'carsi', name: 'Çarşı', ...stop(0, 121, 0, 10) }, { id: 'cinaralti', name: 'Çınaraltı', ...stop(24, 22, 0, 30) }, { id: 'tepe', name: 'Tepe', ...stop(9.5, -97, 0, 50) }],
  };
  function stop(x, z, yaw, top) { return { x, y: at(x, z, top), z, yaw }; }
}
