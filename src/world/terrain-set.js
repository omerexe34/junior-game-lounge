import { ledge } from '../core/math.js';
import { BOUNDS } from './layout.js';
import { bakeGround, knitLayers, layBytes, softenEdges, vertexPaint } from './ground-bake.js';
import { CUTS, rtin } from './rtin.js';
/**
 * Telefon arazisinin bütün ağları ve zemin haritası tek işte. Saf hesaptır, three'ye bağımlı değildir: ayrı bir işçide (crew.js) çalışır,
 * ana iş parçacığı o sırada kasabayı kurar. İşçi açılamazsa aynı işlev ana iş parçacığında çağrılır (lite-terrain.js).
 */
const CELL = 2, MESH = 128, BLOCK = 64, PATCH = 32, TILE = 16, DEEP = -3.4; // hücre sayıları; DEEP: bundan derinde dip çizilmez, deniz orada örtücüdür (lite-sky.js)
/** up, down: yüzeyin üste ve alta kayma payı (m), drop: bütün yüzeyin alçaltılması, soft: normalin alındığı yarıçap (hücre), hem: etek boyu (m). */
const LEVELS = [
  { hem: 0.5, drop: 0, soft: 1 }, { up: 0.015, down: 0.1, drop: 0, soft: 1, hem: 0.7 }, { up: 0.08, down: 0.5, drop: 0.12, soft: 2, hem: 1.6 },
  { up: 0.2, down: 1.2, drop: 0.25, soft: 3, hem: 3 }, { up: 0.4, down: 3, drop: 0.5, soft: 4, hem: 6 }, { up: 0.8, down: 6, drop: 0.9, soft: 6, hem: 10 },
];
/** Kademelerin başladığı uzaklıklar (m); loose: sapma paylarının çarpanı (düşük ayarda görüntü de küçüktür). */
const FROM = { low: { loose: 1.8, at: [0, 16, 45, 94, 160, 260] }, mid: { loose: 1, at: [0, 30, 85, 170, 300, 460] } }, PAINT = 16; // PAINT: orta kademede köşe boyasının sapma payı

/**
 * hm: { x0, z0, cell, nx, nz, data } yükseklikler, map: { W, H, idx } 1 m'lik tür haritası (terrain.js kindMap), kinds: tür başına { layer, tint },
 * avg: katman başına ortalama renk, macro: { size, data } gürültü. Dönen: { W, H, base: zemin haritası (RGBA8), green: otun payı, meshes }.
 * seed: sonuçta ağların yeniden örülebileceği tohum da olsun (regrow): { data, nx, nz, level, paint, cuts }.
 */
export function buildTerrainSet({ hm, map, kinds, avg, macro, level, seed = false }) {
  const bake = bakeGround({ hm, ...map, kinds, avg, macro }), paint = vertexPaint(hm, bake), { nx, nz } = hm, used = seed && new Uint8Array(nx * nz), log = CUTS.log = seed ? [] : null, meshes = grow(hm, paint, level, used); CUTS.log = null;
  softenEdges(bake); const r = { W: bake.W, H: bake.H, base: bake.base, green: bake.green, meshes }; if (!seed) return r;
  for (const a of Object.values(paint)) for (let i = 1, s = a.length / used.length; i < used.length; i++) if (!used[i]) for (let k = 0; k < s; k++) a[i * s + k] = a[(i - 1) * s + k]; // hiçbir ağın uğramadığı köşe solundakini yineler: iyi sıkışır
  const cuts = new Uint8Array(Math.ceil(log.length / 8)); log.forEach((v, i) => { cuts[i >> 3] |= v << (i & 7); }); return { ...r, seed: { data: hm.data, nx, nz, level, paint, cuts } };
}
/** Pişmiş arazi (pismis.js): ağların kendisi değil tohumu saklanır; köşeler ve üçgenler buildTerrainSet'inkiyle birebir, yalnız hata ölçülmeden yeniden örülür. data ana iş parçacığına da gider. */
export function regrow({ W, H, base, green, data, nx, nz, level, paint, cuts }) { CUTS.read = cuts; CUTS.n = 0; const meshes = grow({ data, nx, nz }, paint, level); CUTS.read = null; return { W, H, base, green, data, meshes }; }
function grow(hm, paint, level, used = null) {
  const { at: from, loose } = FROM[level] || FROM.mid, meshes = []; for (let j = 0; j < hm.nz - 1; j += MESH) for (let i = 0; i < hm.nx - 1; i += MESH) { const m = buildMesh(hm, paint, i, j, from, loose, used); if (m) meshes.push(m); } return meshes;
}
/** Kopyalanmadan aktarılacak tamponlar. */
export const terrainBuffers = r => [r.base, r.green, ...(r.data ? [r.data] : []), ...r.meshes.flatMap(m => [m.position, m.normal, m.soft, m.hard, m.lay, m.index])].map(a => a.buffer);

/** 256 m'lik bir ağ: { position, normal, soft, hard, lay, index, blocks (karo ağacı), shade }; hepsi derin denizse null. */
function buildMesh(hm, paint, ci, cj, from, loose, used) {
  const { nx, nz, data } = hm, { soft, hard, share, lay, own, wide } = paint, P = [], N = [], V = [], I = [], fine = [];
  const clampI = i => (i < 0 ? 0 : i >= nx ? nx - 1 : i), clampJ = j => (j < 0 ? 0 : j >= nz ? nz - 1 : j), slot = (i, j) => clampJ(j) * nx + clampI(i), at = (i, j) => data[slot(i, j)]; // haritanın dışına taşan karo kenardaki yüksekliği sürdürür (orası hep derin deniz)
  const put = (i, j, y, r, f) => {
    P.push(BOUNDS.x0 + i * CELL, y, BOUNDS.z0 + j * CELL); const m = at(i, j), dx = ledge(at(i - r, j), m, at(i + r, j)), dz = ledge(at(i, j - r), m, at(i, j + r)), l = 127 / Math.hypot(dx, 2 * r * CELL, dz);
    N.push(Math.round(dx * l), Math.round(2 * r * CELL * l), Math.round(dz * l), 0); V.push(slot(i, j)); if (used) used[slot(i, j)] = 1; fine.push(f); return V.length - 1;
  };
  const S = MESH + 1, grid = new Int32Array(S * S).fill(-1), top = (i, j) => { const k = (j - cj) * S + i - ci; return grid[k] < 0 ? (grid[k] = put(i, j, at(i, j), 1, 1)) : grid[k]; }; // ilk iki kademe aynı köşeleri paylaşır

  /** Bir karonun bir kademesi: üçgenler + dört kenarda aşağı sarkan etek (komşu karo başka kademedeyse çatlak görünmez). */
  function piece(i0, j0, n, k) {
    const a0 = I.length, L = LEVELS[k], own2 = new Map(), used = [0, 1, 2, 3].map(() => new Uint8Array(n + 1));
    const vert = k < 2 ? top : (i, j) => { const q = (j - j0) * (n + 1) + i - i0; let v = own2.get(q); if (v === undefined) own2.set(q, v = put(i, j, at(i, j) - L.drop * loose, L.soft, 0)); return v; };
    const mark = (x, y) => { if (y === 0) used[0][x] = 1; if (y === n) used[1][x] = 1; if (x === 0) used[2][y] = 1; if (x === n) used[3][y] = 1; };
    const emit = (ax, ay, bx, by, cx, cy) => {
      if (at(i0 + ax, j0 + ay) < DEEP && at(i0 + bx, j0 + by) < DEEP && at(i0 + cx, j0 + cy) < DEEP) return;
      I.push(vert(i0 + ax, j0 + ay), vert(i0 + bx, j0 + by), vert(i0 + cx, j0 + cy)); mark(ax, ay); mark(bx, by); mark(cx, cy);
    };
    k === 0 ? exact(i0, j0, n, emit) : k === 2 ? turned(n, (x, y) => bow(i0 + x, j0 + y) > L.drop * loose, rough(i0, j0, L), emit) : rtin(n, k === 1 ? near(i0, j0, L) : rough(i0, j0, L), emit); // 2. kademe yakın güneş haritasında gölge düşürür: zeminin üstüne çıkan ters köşegen yarma diplerine koyu üçgen basardı
    const hem = (list, x, y, flip) => { let t = -1, q0 = -1; for (let s = 0; s <= n; s++) { if (!list[s]) continue; const i = i0 + (x < 0 ? s : x), j = j0 + (y < 0 ? s : y), c = vert(i, j), q = put(i, j, at(i, j) - L.drop * loose - L.hem, L.soft, k < 2 ? 1 : 0); if (t >= 0) flip ? I.push(t, c, q0, c, q, q0) : I.push(t, q0, c, c, q0, q); t = c; q0 = q; } };
    if (I.length > a0) { hem(used[0], -1, 0, true); hem(used[1], -1, n, false); hem(used[2], 0, -1, false); hem(used[3], n, -1, true); } return [a0, I.length - a0];
  }
  const rough = (i0, j0, { up, down }) => (ax, ay, bx, by, mx, my) => { const d = (at(i0 + ax, j0 + ay) + at(i0 + bx, j0 + by)) / 2 - at(i0 + mx, j0 + my); return (d > 0 ? d / up : -d / down) / loose; };
  /** Orta kademe: yükseklik ve köşe boyası birlikte tutulur (döşeme ayrıntısı burada hâlâ okunur). */
  const near = (i0, j0, L) => {
    const h = rough(i0, j0, L); return (ax, ay, bx, by, mx, my) => {
      const a = slot(i0 + ax, j0 + ay), b = slot(i0 + bx, j0 + by), m = slot(i0 + mx, j0 + my); if (lay[a] !== lay[m] || lay[b] !== lay[m] || ((share[a] | share[b] | share[m]) && (own[a] !== own[m] || own[b] !== own[m]))) return 9;
      let e = Math.abs(share[a] + share[b] - 2 * share[m]); for (let k = 0; k < 3; k++) { if (share[m] < 250) e = Math.max(e, Math.abs(soft[a * 3 + k] + soft[b * 3 + k] - 2 * soft[m * 3 + k])); if (share[m] > 5) e = Math.max(e, Math.abs(hard[a * 3 + k] + hard[b * 3 + k] - 2 * hard[m * 3 + k])); }
      return Math.max(e / PAINT / 2 / loose, h(ax, ay, bx, by, mx, my));
    };
  };
  /** Karenin ters köşegeni çarpışma ağınınkinden ne kadar yukarıdan geçer (m). */
  const bow = (i, j) => (at(i, j) + at(i + 1, j + 1) - at(i + 1, j) - at(i, j + 1)) / 2;
  /** rtin; yalnız bent(x, y) diyen kare en inceye dek bölünür ve köşegeni çarpışma ağınınkiyle aynı yönde durur. */
  function turned(n, bent, cost, emit) {
    const half = new Set(), is = (x, y) => x >= 0 && y >= 0 && x < n && y < n && bent(x, y);
    rtin(n, (ax, ay, bx, by, mx, my) => (Math.abs(ax - bx) + Math.abs(ay - by) === 2 && (ax === bx || ay === by) && (is(mx - 1, my - 1) || is(mx, my - 1) || is(mx - 1, my) || is(mx, my)) ? 2 : cost(ax, ay, bx, by, mx, my)), (ax, ay, bx, by, cx, cy) => {
      const i = Math.min(ax, bx, cx), j = Math.min(ay, by, cy); if (Math.abs(ax - bx) !== 1 || Math.abs(ay - by) !== 1 || ((i + j) & 1) || !is(i, j)) return emit(ax, ay, bx, by, cx, cy);
      const q = j * n + i; half.has(q) ? emit(i, j, i, j + 1, i + 1, j) : emit(i, j + 1, i + 1, j + 1, i + 1, j); half.add(q);
    });
  }
  /** İlk kademe: çarpışmayla birebir. Yalnız düzlemi, boyası ve ışığı hiç değişmeyen kareler birleşir (teraslar, meydanlar). */
  function exact(i0, j0, n, emit) {
    const slope = (x, y, k) => { const i = i0 + x, j = j0 + y, m = at(i, j), dx = ledge(at(i - 1, j), m, at(i + 1, j)), dz = ledge(at(i, j - 1), m, at(i, j + 1)); return (k ? dz : dx) / Math.hypot(dx, 2 * CELL, dz); };
    const same = (ax, ay, bx, by, mx, my) => {
      const a = slot(i0 + ax, j0 + ay), b = slot(i0 + bx, j0 + by), m = slot(i0 + mx, j0 + my); if (Math.abs(data[a] + data[b] - 2 * data[m]) > 4e-4 || lay[a] !== lay[m] || lay[b] !== lay[m] || own[a] !== own[m] || own[b] !== own[m] || wide[a] !== wide[m] || wide[b] !== wide[m] || Math.abs(share[a] + share[b] - 2 * share[m]) > 24) return false;
      for (let k = 0; k < 3; k++) if (Math.abs(soft[a * 3 + k] + soft[b * 3 + k] - 2 * soft[m * 3 + k]) > 24 || Math.abs(hard[a * 3 + k] + hard[b * 3 + k] - 2 * hard[m * 3 + k]) > 24) return false;
      for (let k = 0; k < 2; k++) if (Math.abs(slope(ax, ay, k) + slope(bx, by, k) - 2 * slope(mx, my, k)) > 0.02) return false; return true;
    };
    turned(n, (x, y) => Math.abs(bow(i0 + x, j0 + y)) > 2e-4, (ax, ay, bx, by, mx, my) => (same(ax, ay, bx, by, mx, my) ? 0 : 2), emit);
  }

  // ---- ağaç: 128 m'lik düğüm → 64 m → 32 m. Kademeler dizinde art arda durur ki yan yana görünen karolar tek aralıkta birleşsin
  const box = (i0, j0, n) => { let lo = 1e9, hi = -1e9; for (let j = j0; j <= j0 + n; j++) for (let i = i0; i <= i0 + n; i++) { const y = at(i, j); if (y < lo) lo = y; if (y > hi) hi = y; } return [BOUNDS.x0 + i0 * CELL, Math.max(lo - 1, DEEP - 2), BOUNDS.z0 + j0 * CELL, BOUNDS.x0 + (i0 + n) * CELL, hi, BOUNDS.z0 + (j0 + n) * CELL]; };
  const quads = (i0, j0, size, n, f) => { for (let j = j0; j < j0 + size; j += n) for (let i = i0; i < i0 + size; i += n) if (i < nx - 1 && j < nz - 1) f({ i, j, b: box(i, j, n), run: [], at: [], kids: [] }); }, blocks = [];
  quads(ci, cj, MESH, BLOCK, b => { if (b.b[4] < DEEP) return; blocks.push(b); quads(b.i, b.j, BLOCK, PATCH, p => { if (p.b[4] < DEEP) return; b.kids.push(p); quads(p.i, p.j, PATCH, TILE, t => { if (t.b[4] >= DEEP) p.kids.push(t); }); }); }); if (!blocks.length) return null;
  const patches = blocks.flatMap(b => b.kids), tiles = patches.flatMap(p => p.kids), pass = (list, n, k) => { for (const q of list) { q.run.push(piece(q.i, q.j, n, k)); q.at.push(from[k]); } };
  pass(tiles, TILE, 0); pass(tiles, TILE, 1); const count = I.length; pass(patches, PATCH, 2); pass(blocks, BLOCK, 3); pass(blocks, BLOCK, 4); pass(blocks, BLOCK, 5);
  for (const t of tiles) t.kids = null; for (const p of patches) p.split = from[2]; for (const b of blocks) b.split = from[3];

  const known = V.length, [A, B, C, T] = knitLayers(P, N, V, I, count, paint), n = V.length, s = new Uint8Array(n * 4), h = new Uint8Array(n * 4), l = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const v = V[i]; for (let k = 0; k < 3; k++) { s[i * 4 + k] = soft[v * 3 + k]; h[i * 4 + k] = hard[v * 3 + k]; } s[i * 4 + 3] = share[v]; l.set(layBytes(A[i], B[i], C[i], T[i], wide[v], i < known ? fine[i] : 1), i * 4); } // seyrek ağlarda sert katman ayrıntısı kapalıdır (köşeler arası uzak)
  return {
    position: new Float32Array(P), normal: Int8Array.from(N), soft: s, hard: h, lay: l, index: new (n > 65535 ? Uint32Array : Uint16Array)(I), blocks,
    shade: { near: patches.map(q => [q.b, ...q.run[0]]), far: blocks.map(q => [q.b, ...q.run[0]]) },
  };
}
