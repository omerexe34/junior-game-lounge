/** Boru ve hortum: noktalardan geçen yumuşak eğri boyunca değişken yarıçaplı daire kesit. */
import { CatmullRomCurve3, Vector3 } from 'three';
const TAU = Math.PI * 2, V = p => (p.isVector3 ? p.clone() : new Vector3(...p));

/** Eğriyi eşit aralıklı n+1 noktaya böler; çerçeve burulmadan taşınır. -> [{ p, t, u, v }] */
export function frames(points, n, { ref = null, type = 'centripetal' } = {}) {
  const c = new CatmullRomCurve3(points.map(V), false, type), P = c.getSpacedPoints(n), out = []; let u = ref ? V(ref) : null;
  for (let i = 0; i <= n; i++) {
    const t = new Vector3().subVectors(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)]).normalize(); if (!u) u = Math.abs(t.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    u = u.clone().addScaledVector(t, -u.dot(t)).normalize(); out.push({ p: P[i], t, u, v: new Vector3().crossVectors(t, u) });
  }
  return out;
}
/** soup'a boru ekler. r: sayı ya da r(0..1). caps: uçlar kapalı. ao(0..1): isteğe bağlı koyuluk. */
export function tube(s, points, r, { seg = 16, sides = 8, caps = true, ref = null, ao = null, F = null } = {}) {
  F = F || frames(points, seg, { ref }); const n = F.length - 1, rad = typeof r === 'function' ? r : () => r, rows = [], a = new Vector3();
  F.forEach((f, i) => { const k = i / n, R = rad(k), d = i && i < n ? (rad((i + 1) / n) - rad((i - 1) / n)) / (F[i + 1].p.distanceTo(F[i - 1].p) || 1) : 0, row = []; for (let j = 0; j < sides; j++) { const w = j / sides * TAU, c = Math.cos(w), q = Math.sin(w); a.copy(f.u).multiplyScalar(c).addScaledVector(f.v, q); const N = a.clone().addScaledVector(f.t, -d).normalize(); row.push(s.v(f.p.x + a.x * R, f.p.y + a.y * R, f.p.z + a.z * R, N.x, N.y, N.z, ao ? ao(k) : 1)); } rows.push(row); });
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const g = (j + 1) % sides; s.quad(rows[i][j], rows[i][g], rows[i + 1][g], rows[i + 1][j]); }
  if (caps) for (const [f, row, e] of [[F[0], rows[0], -1], [F[n], rows[n], 1]]) { const t = f.t, m = s.v(f.p.x, f.p.y, f.p.z, t.x * e, t.y * e, t.z * e), k = row.map(i => s.v(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2], t.x * e, t.y * e, t.z * e)); for (let j = 0; j < sides; j++) { const g = (j + 1) % sides; if (e > 0) s.tri(m, k[j], k[g]); else s.tri(m, k[g], k[j]); } }
  return F;
}
