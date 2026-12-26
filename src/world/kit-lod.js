/**
 * Eşyaların uzak sürümleri elle yontulmaz, eldeki en sade sürümden türetilir: ekranda bir pikselin altında kalan
 * parçalar atılır, küçük küreler sekiz yüzlüye iner, yaprak kartları seyrelirken büyür. Hacim ve renk korunur.
 */
const emptyLike = () => ({ p: [], n: [], u: [], c: [], f: [], i: [] });
const copyVertex = (B, O, v) => { for (let k = 0; k < 3; k++) { O.p.push(B.p[v * 3 + k]); O.n.push(B.n[v * 3 + k]); O.c.push(B.c[v * 3 + k]); } O.u.push(B.u[v * 2], B.u[v * 2 + 1]); for (let k = 0; k < 4; k++) O.f.push(B.f[v * 4 + k]); return O.p.length / 3 - 1; };

/** Aynı noktayı paylaşan üçgenleri parçalara ayırır: [{ tris:[üçgen no], width, lo, hi }]. Aynı tampon her kademede yeniden sorulur: sonuç saklanır. */
const known = new WeakMap(), parts = B => { let P = known.get(B); if (!P) known.set(B, P = split(B)); return P; };
const mm = v => Math.round(v * 2000) + 65536; // yarım milimetrelik ızgara, ±32 m
function split(B) {
  const n = B.p.length / 3, up = new Int32Array(n), at = new Map(), find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[b] = a; };
  for (let v = 0; v < n; v++) { up[v] = v; const k = (mm(B.p[v * 3]) * 131072 + mm(B.p[v * 3 + 1])) * 131072 + mm(B.p[v * 3 + 2]), o = at.get(k); if (o !== undefined) join(o, v); else at.set(k, v); }
  for (let i = 0; i < B.i.length; i += 3) { join(B.i[i], B.i[i + 1]); join(B.i[i], B.i[i + 2]); }
  const out = new Map(); for (let t = 0; t < B.i.length / 3; t++) {
    const r = find(B.i[t * 3]); let q = out.get(r); if (!q) out.set(r, q = { tris: [], area: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); q.tris.push(t); const a = B.i[t * 3] * 3, b = B.i[t * 3 + 1] * 3, c = B.i[t * 3 + 2] * 3, P = B.p;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; q.area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) { q.lo[k] = Math.min(q.lo[k], P[v + k]); q.hi[k] = Math.max(q.hi[k], P[v + k]); }
  }
  for (const q of out.values()) q.width = q.area / Math.max(1e-6, Math.hypot(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2])) / 2.5; // kapalı çubukta alan kalınlığın dört katı, tek yüzde bir katı
  return [...out.values()];
}
/** Alansız üçgenleri (koni ucu) atılmış tampon: köşeler ortaktır, yalnız dizin kısalır. */
export function solidOnly(B) {
  const { p, i } = B, out = []; for (let t = 0; t < i.length; t += 3) { const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-9) out.push(i[t], i[t + 1], i[t + 2]); }
  return { ...B, i: out };
}
const OCTA = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]], OCTA_I = [0, 4, 2, 0, 2, 5, 0, 5, 3, 0, 3, 4, 1, 2, 4, 1, 5, 2, 1, 3, 5, 1, 4, 3];
/** Gövde (fx) tamponu. thin: bundan ince parça atılır (m). blobs: 20 üçgenlik küreler sekiz yüzlüye iner. */
export function coarsenSolid(B, thin, blobs) {
  const O = emptyLike(), map = new Map(), all = parts(B), kept = all.filter(q => q.width >= thin); if (!kept.length) kept.push(all.reduce((a, b) => (b.width > a.width ? b : a)));
  for (const q of kept) {
    if (blobs && q.tris.length === 20) {
      const vs = [...new Set(q.tris.flatMap(t => [B.i[t * 3], B.i[t * 3 + 1], B.i[t * 3 + 2]]))], c = [0, 1, 2].map(k => (q.lo[k] + q.hi[k]) / 2), h = [0, 1, 2].map(k => (q.hi[k] - q.lo[k]) / 2 * 1.16), o = O.p.length / 3;
      for (const d of OCTA) { let best = vs[0], bd = -9; for (const v of vs) { const s = d[0] * B.n[v * 3] + d[1] * B.n[v * 3 + 1] + d[2] * B.n[v * 3 + 2]; if (s > bd) { bd = s; best = v; } } const j = copyVertex(B, O, best) * 3; for (let k = 0; k < 3; k++) { O.p[j + k] = c[k] + d[k] * h[k]; O.n[j + k] = d[k]; } }
      for (const i of OCTA_I) O.i.push(o + i); continue;
    }
    for (const t of q.tris) for (let k = 0; k < 3; k++) { const v = B.i[t * 3 + k]; let j = map.get(v); if (j === undefined) map.set(v, j = copyVertex(B, O, v)); O.i.push(j); }
  }
  return O;
}
/** Yaprak tamponu dört köşeli kartlardan oluşur: her step karttan biri kalır ve kapladığı alanı korumak için büyür. Önce çiçek kartları sayılır: çiçeğin payı uzakta da aynı kalır, begonvil yaklaşınca birden pembeleşmez. */
export function coarsenLeaves(B, step) {
  const O = emptyLike(), k = Math.sqrt(step) * 0.94, cards = [], rest = []; for (let v = 0; v < B.p.length / 3; v += 4) (B.u[v * 2] + B.u[v * 2 + 4] > 1 && B.u[v * 2 + 1] + B.u[v * 2 + 5] > 1 ? cards : rest).push(v); cards.push(...rest);
  for (let n = 0; n < cards.length; n += step) {
    const v = cards[n], o = O.p.length / 3, c = [0, 0, 0]; for (let j = 0; j < 4; j++) for (let a = 0; a < 3; a++) c[a] += B.p[(v + j) * 3 + a] / 4;
    for (let j = 0; j < 4; j++) { const q = copyVertex(B, O, v + j) * 3; for (let a = 0; a < 3; a++) O.p[q + a] = c[a] + (O.p[q + a] - c[a]) * k; } O.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return O;
}

/**
 * Çok uzak ağaç: taç küreleri n büyük kümede toplanır (sekiz yüzlü), gövde üç kenarlı kalır, dallar atılır. Yaprak kartları ayrıca
 * seyrelir (coarsenLeaves), ağacın dış çizgisini onlar verir. Taç küresi olmayan bitkide (palmiye) null döner.
 */
export function coarsenTree(B, n) {
  const all = parts(B), balls = all.filter(q => q.tris.length === 20 && q.hi[1] - q.lo[1] > 0.3), rest = all.filter(q => q.tris.length !== 20 && q.tris.length !== 8); if (balls.length < 3) return null;
  const O = emptyLike(), mid = q => [0, 1, 2].map(k => (q.lo[k] + q.hi[k]) / 2), C = balls.map(mid), H = balls.map(q => [0, 1, 2].map(k => (q.hi[k] - q.lo[k]) / 2)), W = H.map(h => h[0] * h[1] * h[2]), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const seeds = [C[0].slice()]; while (seeds.length < n) seeds.push(C.reduce((a, c) => (Math.min(...seeds.map(s => d2(s, c))) > Math.min(...seeds.map(s => d2(s, a))) ? c : a)).slice()); let own = [];
  for (let t = 0; t < 5; t++) { own = C.map(c => seeds.reduce((b, s, i) => (d2(s, c) < d2(seeds[b], c) ? i : b), 0)); seeds.forEach((s, i) => { let w = 0, m = [0, 0, 0]; own.forEach((o, j) => { if (o === i) { w += W[j]; for (let k = 0; k < 3; k++) m[k] += C[j][k] * W[j]; } }); if (w) for (let k = 0; k < 3; k++) s[k] = m[k] / w; }); }
  const paint = (q, dir) => { let best = 0, bd = -9; for (const t of q.tris) for (let k = 0; k < 3; k++) { const v = B.i[t * 3 + k], s = dir[0] * B.n[v * 3] + dir[1] * B.n[v * 3 + 1] + dir[2] * B.n[v * 3 + 2]; if (s > bd) { bd = s; best = v; } } return best; };
  seeds.forEach((s, i) => {
    const mine = balls.filter((_, j) => own[j] === i); if (!mine.length) return; const h = [0, 1, 2].map(k => { let v = 0, w = 0; own.forEach((o, j) => { if (o === i) { v += W[j] * ((C[j][k] - s[k]) ** 2 * 1.9 + H[j][k] ** 2); w += W[j]; } }); return Math.sqrt(v / w) * 1.16; }), o = O.p.length / 3;
    for (const d of OCTA) { const j = copyVertex(B, O, paint(mine[0], d)) * 3; for (let k = 0; k < 3; k++) { O.p[j + k] = s[k] + d[k] * h[k]; O.n[j + k] = d[k]; } } for (const v of OCTA_I) O.i.push(o + v);
  });
  const trunk = rest.filter(q => q.lo[1] < 0.3).reduce((a, q) => (!a || q.area > a.area ? q : a), null);
  if (trunk) { // alt ve üst halkanın ortası ve yarıçapı
    const vs = [...new Set(trunk.tris.flatMap(t => [B.i[t * 3], B.i[t * 3 + 1], B.i[t * 3 + 2]]))], span = trunk.hi[1] - trunk.lo[1], ring = top => { const L = vs.filter(v => (top ? trunk.hi[1] - B.p[v * 3 + 1] : B.p[v * 3 + 1] - trunk.lo[1]) < span * 0.12), c = [0, 0, 0]; for (const v of L) for (let k = 0; k < 3; k++) c[k] += B.p[v * 3 + k] / L.length; return { c, r: Math.max(...L.map(v => Math.hypot(B.p[v * 3] - c[0], B.p[v * 3 + 2] - c[2]))) }; }, a = ring(false), b = ring(true), o = O.p.length / 3;
    for (let k = 0; k < 3; k++) { const t = k / 3 * Math.PI * 2, x = Math.sin(t), z = Math.cos(t); for (const q of [a, b]) { const j = copyVertex(B, O, vs[0]) * 3; O.p[j] = q.c[0] + x * q.r; O.p[j + 1] = q.c[1]; O.p[j + 2] = q.c[2] + z * q.r; O.n[j] = x; O.n[j + 1] = 0; O.n[j + 2] = z; } }
    for (let k = 0; k < 3; k++) { const i = o + k * 2, j = o + (k + 1) % 3 * 2; O.i.push(i, j, j + 1, i, j + 1, i + 1); }
  }
  return O;
}
