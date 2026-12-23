import * as THREE from 'three';
import { SIDES, sideOf, tile } from './lod-tiles.js';
import { flatWrap, writeTangents } from './lite-uber.js';
/**
 * Telefon yolunda durağan yapılar (batch.js): karolu ağlar (lod-tiles.js).
 *  - Yakında: 27 m'lik karolar; her karoda üçgenler kalından inceye dizilidir, uzaklığa göre dizinin yalnız başı çizilir.
 *  - Uzakta: hücrenin tamamı, dört kademede. Duvarlar baktıkları yöne göre dizilidir; arkası dönük olanlar ekran kartına hiç gitmez.
 *  - Hat ve yol şeritleri ızgaradır: uzaklaştıkça sütun ve satır azalır. Seyrek şerit hep asıl yüzeyin ÜSTÜNDE kalır, arazi içinden çıkamaz.
 */
const RULE = { // px: bundan ince görünen parça çizilmez (radyan). near, far, trail: kademelerin başladığı uzaklıklar (m)
  low: { px: 0.0084, near: [0, 11, 25, 43, 76], far: [43, 76, 125, 205], trail: [0, 20, 60, 140] },
  mid: { px: 0.003, near: [0, 14, 30, 55, 95], far: [55, 95, 160, 260], trail: [0, 36, 95, 210] },
};
const PATCH = 27, LIMIT = 65535; // karo boyu (m); 16 bitlik dizinin sınırı
/** Uzaklık bandı olan yüzlerin genişlik yerine taşıdığı imler (batch.band): NEARBY ikinci uzak kademeye dek, FARAWAY ondan sonra çizilir. CLOSE yalnız yakındaki karolarda görünür (ötesini sürüdeki eşi çizer), gölgesi yine düşer. */
export const NEARBY = 1e6, CLOSE = 2e6, FARAWAY = -1;
const grow = (b, P, v) => { for (let k = 0; k < 3; k++) { const q = P[v * 3 + k]; if (q < b[k]) b[k] = q; if (q > b[k + 3]) b[k + 3] = q; } }, empty = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
/** Uzaklık kademesi: w genişliğindeki parçanın hâlâ çizildiği son kademe (-1: hiçbirinde). */
const last = (w, steps, px) => { let k = steps.length - 1; while (k >= 0 && w < steps[k] * px) k--; return k; };

/** Kutuları tek köşe dizisinde toplar. Dönen: { p, n, u, c (renk + katman), i, w }. */
function gather(bins, layers, wrap) {
  let nv = 0, ni = 0; for (const b of bins) { if (wrap.includes(b.mat)) flatWrap(b); nv += b.p.length / 3; ni += b.i.length; }
  const G = { p: new Float32Array(nv * 3), n: new Int8Array(nv * 4), u: new Float32Array(nv * 2), c: new Uint8Array(nv * 4), i: new Uint32Array(ni), w: new Float32Array(ni / 3), nv }; let o = 0, oi = 0;
  for (const b of bins) {
    const n = b.p.length / 3, l = layers[b.mat]; G.p.set(b.p, o * 3); G.u.set(b.u, o * 2); b.at = o; if (b.w.length) G.w.set(b.w, oi / 3);
    for (let i = 0; i < n; i++) { const q = (o + i) * 4; for (let j = 0; j < 3; j++) { G.n[q + j] = Math.round(b.n[i * 3 + j] * 127); G.c[q + j] = Math.min(255, Math.round(Math.sqrt(b.c[i * 3 + j] / 1.5) * 255)); } G.c[q + 3] = l; }
    for (let i = 0; i < b.i.length; i++) G.i[oi + i] = b.i[i] + o; o += n; oi += b.i.length;
  }
  return G;
}

/** Yapı düğümü. Dönen: { G, parts: [dizin parçaları, kademe sırasıyla], node, shade }. Aralıklar parça içindedir; buildMeshes kaydırır. */
function solidNode(bins, layers, wrap, R, range) {
  const G = gather(bins, layers, wrap), { p, i: I, w } = G, n = w.length, tiles = new Map(), of = new Int32Array(n), cls = new Int8Array(n), side = new Int8Array(n), K = R.near.length, node = { b: empty(), kids: [], at: [], run: [], split: R.far[0], range };
  for (let t = 0; t < n; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az, vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; side[t] = sideOf(x / l, y / l, z / l);
    if (w[t] < 0) { for (const v of [a, b, c]) grow(node.b, p, v); of[t] = -1; continue; } const key = Math.floor((ax * 3 + ux + vx) / 3 / PATCH) * 4096 + Math.floor((az * 3 + uz + vz) / 3 / PATCH); let q = tiles.get(key); if (!q) { tiles.set(key, q = { b: empty(), id: node.kids.length, at: R.near, run: [], n: new Uint32Array(K + 1) }); node.kids.push(q); }
    of[t] = q.id; cls[t] = w[t] === CLOSE ? K - 3 : last(w[t], R.near, R.px); q.n[cls[t]]++; for (const v of [a, b, c]) { grow(q.b, p, v); grow(node.b, p, v); }
  }
  // yakın dizin: karo karo, her karoda kalından inceye
  let s = 0; const near = new Uint32Array(n * 3), at = node.kids.map(q => { const o = new Uint32Array(K); let e = s; for (let k = K - 1; k >= 0; k--) { o[k] = e; e += q.n[k]; q.run[k] = [s * 3, (e - s) * 3]; } s = e; return o; }), copy = (out, o, t) => { out[o * 3] = I[t * 3]; out[o * 3 + 1] = I[t * 3 + 1]; out[o * 3 + 2] = I[t * 3 + 2]; };
  for (let t = 0; t < n; t++) of[t] < 0 ? copy(near, s++, t) : copy(near, at[of[t]][cls[t]]++, t); // uzak yüzler sonda durur: hiçbir karo onları çizmez, köşeleri yine de ağa girer
  const parts = [near]; for (const d of R.far) { // uzak dizinler: aşağı bakan, yukarı bakan, sonra sekiz yön
    const w = G.w.map(v => (v < 0 ? (d < R.far[1] ? 0 : 1e9) : v === CLOSE || (v === NEARBY && d >= R.far[1]) ? 0 : v)), only = [], size = new Uint32Array(SIDES + 2), rank = f => (f === SIDES + 1 ? 0 : f === SIDES ? 1 : f + 2), pos = [0]; for (let t = 0; t < n; t++) if (w[t] >= d * R.px) size[rank(side[t])]++; else if (G.w[t] === CLOSE && d === R.far[0]) only.push(t); for (let k = 0; k < SIDES + 2; k++) pos.push(pos[k] + size[k]);
    const out = new Uint32Array((pos[SIDES + 2] + only.length) * 3), o = pos.slice(); for (let t = 0; t < n; t++) if (w[t] >= d * R.px) copy(out, o[rank(side[t])]++, t); only.forEach((t, i) => copy(out, pos[SIDES + 2] + i, t)); // sondakiler yalnız gölgeye girer
    parts.push(out); node.at.push(d); node.run.push({ d: 0, a: pos[1] * 3, s: pos.slice(2).map(v => v * 3) });
  }
  const whole = k => (parts[k + 1].length ? [[k + 1, 0, parts[k + 1].length]] : []); return { G, parts, node, shade: bins[0].noShadow ? null : { near: whole(0), far: range < Infinity ? [] : whole(2) } };
}

/** Şerit parçasının ızgarası; batch.surface'a verilen dizinlerden çıkarılır: { full: satırdaki köşe, rows, cols: uzakta kalan sütunlar }. Izgara değilse null. */
export function gridOf(near, far) {
  const v0 = near[0], full = near[1] - v0; let top = 0; for (const v of near) if (v > top) top = v; const rows = (top - v0 + 1) / full; if (!(full > 1) || !Number.isInteger(rows) || near.length !== (rows - 1) * (full - 1) * 6 || !far.length) return null;
  const cols = [far[0] - v0]; for (let o = 0; o < far.length && far[o] - v0 === cols[cols.length - 1]; o += 6) cols.push(far[o + 5] - v0); return cols[cols.length - 1] === full - 1 ? { v0, full, rows, cols } : null;
}
/** Izgaranın seyrek hâli: yüzey asıl satırların en çok up üstünde, down altında, side yanında kalır. bare: etek sütunları da atılır. */
export function thin(P, g, { up, down, side, bare }) {
  const { v0, full, rows } = g, skirted = g.cols.length > 3, cols = bare ? [g.cols[skirted ? 1 : 0], g.cols[g.cols.length - (skirted ? 2 : 1)]] : g.cols, out = [], y = (r, c, k) => P[(v0 + r * full + c) * 3 + k];
  const fits = (a, b) => { for (let i = a + 1; i < b; i++) for (let q = 0; q < cols.length; q++) { const c = cols[q], t = (i - a) / (b - a), d = y(a, c, 1) + (y(b, c, 1) - y(a, c, 1)) * t - y(i, c, 1), hem = skirted && !bare && (q === 0 || q === cols.length - 1); if (d > (hem ? 0.25 : up) || (!hem && d < -down) || Math.hypot(y(a, c, 0) + (y(b, c, 0) - y(a, c, 0)) * t - y(i, c, 0), y(a, c, 2) + (y(b, c, 2) - y(a, c, 2)) * t - y(i, c, 2)) > side) return false; } return true; };
  for (let a = 0; a < rows - 1;) { let b = a + 1; while (b + 1 < rows && b - a < 48 && fits(a, b + 1)) b++; const p = v0 + a * full, q = v0 + b * full; for (let k = 0; k + 1 < cols.length; k++) out.push(p + cols[k], q + cols[k], q + cols[k + 1], p + cols[k], q + cols[k + 1], p + cols[k + 1]); a = b; } return out;
}
const THIN = [{ up: 0.08, down: 0.03, side: 0.12 }, { up: 0.35, down: 0.04, side: 0.35 }, { up: 0.8, down: 0.1, side: 1, bare: true }];
/** Şerit düğümü: her surface() parçası bir karodur. */
function stripNode(bins, layers, wrap, R, range) {
  const G = gather(bins, layers, wrap), node = { b: empty(), kids: [], at: [R.trail[2], R.trail[3]], run: [], split: R.trail[2], range }, lists = [[], [], [], []];
  for (const b of bins) for (const [i0, i1, f0, f1] of b.parts) {
    const near = b.i.slice(i0, i1).map(v => v + b.at), far = b.far.slice(f0, f1).map(v => v + b.at), g = gridOf(near, far), q = { b: empty(), at: R.trail.slice(0, 3), run: [] }; for (const v of near) { grow(q.b, G.p, v); grow(node.b, G.p, v); }
    [near, ...(g ? THIN.map(o => thin(G.p, g, o)) : [far, far, far])].forEach((l, k) => { if (k < 3) q.run.push([lists[k].length, l.length]); for (const v of l) lists[k].push(v); }); node.kids.push(q);
  }
  const parts = lists.map(l => Uint32Array.from(l)); node.run = [[0, parts[2].length], [0, parts[3].length]]; return { G, parts, node, shade: { near: node.kids.map(q => [0, ...q.run[0], q.b]), far: range < Infinity ? [] : [[2, 0, parts[2].length]] }, strip: true }; // yakın gölgeyi asıl yüzey atar: seyreği üstte kaldığından kendine gölge düşürürdü
}

/**
 * Doku dizisindeki bütün kutuları karolu ağlara çevirir. bins: Batch kutuları. Komşu hücreler, 16 bitlik dizine sığdıkça tek ağda toplanır.
 * o: { layers, wrap, level, range, cell, material, scene }
 */
export function tiledMeshes(bins, { layers, wrap, level, range, cell, material, scene }) {
  const R = RULE[level] || RULE.mid, cells = new Map(), out = []; for (const b of bins) { let c = cells.get(b.cell); if (!c) cells.set(b.cell, c = []); c.push(b); }
  const span = Math.max(1, Math.round(256 / cell)), groups = new Map(); for (const [key, list] of cells) { const [x, z] = key.split('|').map(Number), g = Math.floor(x / span) + '|' + Math.floor(z / span); let L = groups.get(g); if (!L) groups.set(g, L = []); L.push({ list, x, z }); }
  for (const L of groups.values()) {
    let pack = [], nv = 0; const close = () => { if (pack.length) out.push(join(pack, material, scene)); pack = []; nv = 0; };
    for (const c of L.sort((a, b) => a.z - b.z || a.x - b.x)) { const q = (c.list[0].strip ? stripNode : solidNode)(c.list, layers, wrap, R, range); if (nv && nv + q.G.nv > LIMIT) close(); pack.push(q); nv += q.G.nv; } close();
  }
  return out;
}

/** Düğümleri tek ağda birleştirir. Köşeler yakın dizindeki ilk kullanım sırasına girer: karo çizilirken bellekte yan yana dururlar. */
function join(pack, material, scene) {
  let nv = 0, ni = 0; for (const q of pack) { nv += q.G.nv; for (const p of q.parts) ni += p.length; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), C = new Uint8Array(nv * 4), I = new (nv > LIMIT ? Uint32Array : Uint16Array)(ni), shade = { near: [], far: [] }; let ov = 0, first = 0;
  for (const q of pack) {
    const G = q.G, map = new Int32Array(G.nv).fill(-1); q.map = map;
    for (const v of q.parts[0]) if (map[v] < 0) { const o = map[v] = ov++; for (let k = 0; k < 3; k++) P[o * 3 + k] = G.p[v * 3 + k]; for (let k = 0; k < 4; k++) { N[o * 4 + k] = G.n[v * 4 + k]; C[o * 4 + k] = G.c[v * 4 + k]; } U[o * 2] = G.u[v * 2]; U[o * 2 + 1] = G.u[v * 2 + 1]; }
  }
  const most = Math.max(...pack.map(q => q.parts.length)); for (const q of pack) q.at = []; // dizin kademe kademe dizilir: aynı kademedeki komşu parçalar tek aralıkta birleşir
  for (let k = 0; k < most; k++) for (const q of pack) { const p = q.parts[k]; if (!p) continue; q.at[k] = first; for (let i = 0; i < p.length; i++) I[first + i] = q.map[p[i]]; first += p.length; }
  for (const q of pack) {
    const n = q.node, move = (r, o) => (r.length ? [r[0] + o, r[1]] : { d: r.d + o, a: r.a + o, s: r.s.map(v => v + o) }); n.run = n.run.map((r, k) => move(r, q.at[k + (q.strip ? 2 : 1)])); for (const c of n.kids) c.run = c.run.map((r, k) => move(r, q.at[q.strip ? k : 0]));
    if (q.shade) for (const s of ['near', 'far']) for (const [k, a, c, b] of q.shade[s]) shade[s].push([b || n.b, a + q.at[k], c]);
  }
  const all = []; for (const q of pack) all.push(I.subarray(q.at[0], q.at[0] + q.parts[0].length)); for (const i of all) tangents(P, N, U, i); // kabartmanın yönü köşede durur, pikselde türev alınmaz
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = material.name; return tile(m, pack.map(q => q.node), scene, shade);
}
/** Yalnız I'nın değdiği köşelere yazar: düğümler ardışık köşe dilimleridir. */
function tangents(P, N, U, I) { let lo = Infinity, hi = -1; for (const v of I) { if (v < lo) lo = v; if (v > hi) hi = v; } if (hi >= 0) writeTangents(P.subarray(lo * 3, hi * 3 + 3), N.subarray(lo * 4, hi * 4 + 4), U.subarray(lo * 2, hi * 2 + 2), I.map(v => v - lo)); }
