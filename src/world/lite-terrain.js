import * as THREE from 'three';
import { BOUNDS } from './layout.js';
import { bakeGround, groundMaterial, knitLayers, layBytes, vertexPaint } from './lite-ground.js';
import { tile } from './lod-tiles.js';
import { SHARED } from './materials.js';
import { rtin } from './rtin.js';
/**
 * Telefon arazisinin ağları. 256 m'lik her ağ bir karo ağacıdır (lod-tiles.js): oyuncunun çevresinde 32 m'lik karolar çarpışmayla birebirdir;
 * uzaklaştıkça karolar büyür ve seyrekleşir. Seyrek yüzey asıl zeminin üstüne en çok birkaç santim çıkabilir, yollar ve hatlar gömülmez.
 */
const CELL = 2, MESH = 128, BLOCK = 64, PATCH = 32, TILE = 16, DEEP = -3.4; // hücre sayıları; DEEP: bundan derinde dip çizilmez, deniz orada örtücüdür (lite-sky.js)
/** up, down: yüzeyin üste ve alta kayma payı (m), drop: bütün yüzeyin alçaltılması, soft: normalin alındığı yarıçap (hücre), hem: etek boyu (m). */
const LEVELS = [
  { hem: 0.5, drop: 0, soft: 1 }, { up: 0.015, down: 0.1, drop: 0, soft: 1, hem: 0.7 }, { up: 0.08, down: 0.5, drop: 0.12, soft: 2, hem: 1.6 },
  { up: 0.2, down: 1.2, drop: 0.25, soft: 3, hem: 3 }, { up: 0.4, down: 3, drop: 0.5, soft: 4, hem: 6 }, { up: 0.8, down: 6, drop: 0.9, soft: 6, hem: 10 },
];
/** Kademelerin başladığı uzaklıklar (m); loose: sapma paylarının çarpanı (düşük ayarda görüntü de küçüktür). */
const FROM = { low: { loose: 1.8, at: [0, 18, 52, 110, 190, 300] }, mid: { loose: 1, at: [0, 30, 85, 170, 300, 460] } }, PAINT = 16; // PAINT: orta kademede köşe boyasının sapma payı

/** Zemin haritasını ve köşe boyasını pişirir. kinds: tür başına { layer, tint }, map: { W, H, idx } 1 m'lik tür haritası (terrain.js kindMap). */
export function phoneGround({ hm, ground, kinds, map }) {
  const bake = bakeGround({ hm, ...map, kinds, avg: ground.layers.map(l => l.avg), macro: ground.macro });
  return { ink: bake.ink, paint: vertexPaint(hm, bake), material: groundMaterial({ ground, shared: SHARED, bake, box: [BOUNDS.x0, BOUNDS.z0, 1 / (BOUNDS.x1 - BOUNDS.x0), 1 / (BOUNDS.z1 - BOUNDS.z0)] }) };
}

/** Bütün ağları kurar ve root'a ekler. g: phoneGround çıktısı. */
export function phoneTerrain({ hm, g, root, scene, level }) {
  const { at: from, loose } = FROM[level] || FROM.mid; for (let j = 0; j < hm.nz - 1; j += MESH) for (let i = 0; i < hm.nx - 1; i += MESH) { const m = buildMesh(hm, g, i, j, from, loose, scene); if (m) root.add(m); }
}

function buildMesh(hm, { paint, material }, ci, cj, from, loose, scene) {
  const { nx, nz, data } = hm, { soft, hard, share, lay, own, wide } = paint, P = [], N = [], V = [], I = [], fine = [];
  const clampI = i => (i < 0 ? 0 : i >= nx ? nx - 1 : i), clampJ = j => (j < 0 ? 0 : j >= nz ? nz - 1 : j), slot = (i, j) => clampJ(j) * nx + clampI(i), at = (i, j) => data[slot(i, j)]; // haritanın dışına taşan karo kenardaki yüksekliği sürdürür (orası hep derin deniz)
  const put = (i, j, y, r, f) => {
    P.push(BOUNDS.x0 + i * CELL, y, BOUNDS.z0 + j * CELL); const dx = at(i - r, j) - at(i + r, j), dz = at(i, j - r) - at(i, j + r), l = 127 / Math.hypot(dx, 2 * r * CELL, dz);
    N.push(Math.round(dx * l), Math.round(2 * r * CELL * l), Math.round(dz * l), 0); V.push(slot(i, j)); fine.push(f); return V.length - 1;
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
    k ? rtin(n, k === 1 ? near(i0, j0, L) : rough(i0, j0, L), emit) : exact(i0, j0, n, emit);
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
  /** İlk kademe: çarpışmayla birebir. Yalnız düzlemi, boyası ve ışığı hiç değişmeyen kareler birleşir (teraslar, meydanlar). */
  function exact(i0, j0, n, emit) {
    const Y = (x, y) => at(i0 + x, j0 + y), bent = (x, y) => x >= 0 && y >= 0 && x < n && y < n && Math.abs(Y(x, y) + Y(x + 1, y + 1) - Y(x + 1, y) - Y(x, y + 1)) > 4e-4, half = new Set();
    const slope = (x, y, k) => { const i = i0 + x, j = j0 + y, dx = at(i - 1, j) - at(i + 1, j), dz = at(i, j - 1) - at(i, j + 1); return (k ? dz : dx) / Math.hypot(dx, 2 * CELL, dz); };
    const same = (ax, ay, bx, by, mx, my) => {
      const a = slot(i0 + ax, j0 + ay), b = slot(i0 + bx, j0 + by), m = slot(i0 + mx, j0 + my); if (Math.abs(data[a] + data[b] - 2 * data[m]) > 4e-4 || lay[a] !== lay[m] || lay[b] !== lay[m] || own[a] !== own[m] || own[b] !== own[m] || wide[a] !== wide[m] || wide[b] !== wide[m] || Math.abs(share[a] + share[b] - 2 * share[m]) > 24) return false;
      for (let k = 0; k < 3; k++) if (Math.abs(soft[a * 3 + k] + soft[b * 3 + k] - 2 * soft[m * 3 + k]) > 24 || Math.abs(hard[a * 3 + k] + hard[b * 3 + k] - 2 * hard[m * 3 + k]) > 24) return false;
      for (let k = 0; k < 2; k++) if (Math.abs(slope(ax, ay, k) + slope(bx, by, k) - 2 * slope(mx, my, k)) > 0.02) return false; return true;
    };
    rtin(n, (ax, ay, bx, by, mx, my) => (!same(ax, ay, bx, by, mx, my) || (Math.abs(ax - bx) + Math.abs(ay - by) === 2 && (ax === bx || ay === by) && (bent(mx - 1, my - 1) || bent(mx, my - 1) || bent(mx - 1, my) || bent(mx, my))) ? 2 : 0), (ax, ay, bx, by, cx, cy) => {
      const i = Math.min(ax, bx, cx), j = Math.min(ay, by, cy); if (Math.abs(ax - bx) === 1 && Math.abs(ay - by) === 1 && !((i + j) & 1) && bent(i, j)) { // bükük karenin köşegeni çarpışma ağıyla aynı yönde olmalı
        const q = j * n + i; half.has(q) ? emit(i, j, i, j + 1, i + 1, j) : emit(i, j + 1, i + 1, j + 1, i + 1, j); half.add(q); return;
      }
      emit(ax, ay, bx, by, cx, cy);
    });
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
  const geo = new THREE.BufferGeometry(); for (const [k, a, normal] of [['normal', Int8Array.from(N), true], ['aSoft', s, true], ['aHard', h, true], ['aLay', l, false]]) geo.setAttribute(k, new THREE.BufferAttribute(a, 4, normal)); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(new THREE.BufferAttribute(new (n > 65535 ? Uint32Array : Uint16Array)(I), 1));
  const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'arazi';
  return tile(m, blocks, scene, { near: patches.map(q => [q.b, ...q.run[0]]), far: blocks.map(q => [q.b, ...q.run[0]]) });
}
