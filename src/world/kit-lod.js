/**
 * Eşyaların uzak sürümleri elle yontulmaz, eldeki en sade sürümden türetilir: ekranda bir pikselin altında kalan
 * parçalar atılır, küçük küreler sekiz yüzlüye iner, yaprak kartları seyrelirken büyür. Hacim ve renk korunur.
 */
const emptyLike = () => ({ p: [], n: [], u: [], c: [], f: [], i: [] });
const copyVertex = (B, O, v) => { for (let k = 0; k < 3; k++) { O.p.push(B.p[v * 3 + k]); O.n.push(B.n[v * 3 + k]); O.c.push(B.c[v * 3 + k]); } O.u.push(B.u[v * 2], B.u[v * 2 + 1]); for (let k = 0; k < 4; k++) O.f.push(B.f[v * 4 + k]); return O.p.length / 3 - 1; };

/** Aynı noktayı paylaşan üçgenleri parçalara ayırır: [{ tris:[üçgen no], width, lo, hi }]. */
function parts(B) {
  const n = B.p.length / 3, up = new Int32Array(n), at = new Map(), find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[b] = a; };
  for (let v = 0; v < n; v++) { up[v] = v; const k = Math.round(B.p[v * 3] * 2000) + '|' + Math.round(B.p[v * 3 + 1] * 2000) + '|' + Math.round(B.p[v * 3 + 2] * 2000); if (at.has(k)) join(at.get(k), v); else at.set(k, v); }
  for (let i = 0; i < B.i.length; i += 3) { join(B.i[i], B.i[i + 1]); join(B.i[i], B.i[i + 2]); }
  const out = new Map(); for (let t = 0; t < B.i.length / 3; t++) {
    const r = find(B.i[t * 3]); let q = out.get(r); if (!q) out.set(r, q = { tris: [], area: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); q.tris.push(t); const [a, b, c] = [0, 1, 2].map(k => B.i[t * 3 + k] * 3), P = B.p;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; q.area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) { q.lo[k] = Math.min(q.lo[k], P[v + k]); q.hi[k] = Math.max(q.hi[k], P[v + k]); }
  }
  for (const q of out.values()) q.width = q.area / Math.max(1e-6, Math.hypot(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2])) / 2.5; // kapalı çubukta alan kalınlığın dört katı, tek yüzde bir katı
  return [...out.values()];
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
/** Yaprak tamponu dört köşeli kartlardan oluşur: her step karttan biri kalır ve kapladığı alanı korumak için büyür. */
export function coarsenLeaves(B, step) {
  const O = emptyLike(), k = Math.sqrt(step) * 0.94; for (let v = 0, n = 0; v < B.p.length / 3; v += 4, n++) {
    if (n % step) continue; const o = O.p.length / 3, c = [0, 0, 0]; for (let j = 0; j < 4; j++) for (let a = 0; a < 3; a++) c[a] += B.p[(v + j) * 3 + a] / 4;
    for (let j = 0; j < 4; j++) { const q = copyVertex(B, O, v + j) * 3; for (let a = 0; a < 3; a++) O.p[q + a] = c[a] + (O.p[q + a] - c[a]) * k; } O.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return O;
}
