import { clamp } from '../core/math.js';
/**
 * Plan görünümünde yol: köşe noktaları [x, z, r] yay ile yuvarlanır, böylece viraj yarıçapı tam bilinir.
 * at(s, out) -> {x, z, tx, tz, k}: t ileri birim vektör, k işaretli eğrilik (+ sola).
 * Yana ölçü u: + SOL. Sol birim vektör (tz, -tx).
 */
export class Path {
  constructor(points, { closed = false } = {}) {
    this.pieces = []; this.legs = []; this.length = 0; this.closed = closed; this.corners = [];
    const P = points, n = P.length, T = new Float64Array(n);
    const dir = (a, b) => { const dx = P[b][0] - P[a][0], dz = P[b][1] - P[a][1], l = Math.hypot(dx, dz); return [dx / l, dz / l, l]; };
    const count = closed ? n : n - 1, first = closed ? 0 : 1, last = closed ? n - 1 : n - 2, arcs = new Array(n).fill(null);
    for (let i = first; i <= last; i++) {
      const a = dir((i - 1 + n) % n, i), b = dir(i, (i + 1) % n), cr = a[1] * b[0] - a[0] * b[1], dt = a[0] * b[0] + a[1] * b[1];
      const ang = Math.atan2(cr, dt), r = P[i][2] || 12; if (Math.abs(ang) < 1e-3) continue;
      T[i] = r * Math.tan(Math.abs(ang) / 2); arcs[i] = { ang, r, a, b };
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % n, d = dir(i, j), len = d[2] - T[i] - T[j];
      if (len < -0.01) throw new Error(`Yol: ${i}-${j} parçası virajlara dar (${len.toFixed(1)} m)`);
      const x = P[i][0] + d[0] * T[i], z = P[i][1] + d[1] * T[i];
      this.legs.push({ s0: this.length, s1: this.length + Math.max(0, len), len });
      if (len > 1e-4) this._add({ x, z, tx: d[0], tz: d[1], k: 0, len });
      if (arcs[j]) {
        const A = arcs[j], sg = Math.sign(A.ang); this.corners.push({ s0: this.length, s1: this.length + A.r * Math.abs(A.ang), r: A.r, side: sg });
        this._add({ x: P[j][0] - d[0] * T[j], z: P[j][1] - d[1] * T[j], tx: d[0], tz: d[1], k: sg / A.r, len: A.r * Math.abs(A.ang) });
      }
    }
  }
  _add(p) { p.s = this.length; this.length += p.len; this.pieces.push(p); }
  at(s, o = {}) {
    if (this.closed) s = ((s % this.length) + this.length) % this.length; else s = clamp(s, 0, this.length);
    let lo = 0, hi = this.pieces.length - 1; const P = this.pieces;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m].s <= s) lo = m; else hi = m - 1; }
    const p = P[lo], d = s - p.s; o.k = p.k;
    if (!p.k) { o.x = p.x + p.tx * d; o.z = p.z + p.tz * d; o.tx = p.tx; o.tz = p.tz; return o; }
    // Sola dönüşte yaw = atan2(tx,tz) artar
    const a = p.k * d, c = Math.cos(a), n = Math.sin(a), lx = p.tz, lz = -p.tx, R = 1 / p.k;
    o.tx = p.tx * c + lx * n; o.tz = p.tz * c + lz * n;
    o.x = p.x + R * (p.tx * n + lx * (1 - c)); o.z = p.z + R * (p.tz * n + lz * (1 - c)); return o;
  }
}
/** Bir yolun örnek noktaları için düzgün ızgara indeksi; en yakın noktayı (s, yanal u) verir. */
export class PathIndex {
  constructor(path, reach, step = 1) {
    this.path = path; this.reach = reach; this.cell = Math.max(6, reach); this.map = new Map(); this.step = step;
    this.n = Math.ceil(path.length / step); const o = {}; this.xs = new Float32Array(this.n + 1); this.zs = new Float32Array(this.n + 1);
    for (let i = 0; i <= this.n; i++) {
      path.at(i * path.length / this.n, o); this.xs[i] = o.x; this.zs[i] = o.z;
      const k = this._key(Math.floor(o.x / this.cell), Math.floor(o.z / this.cell)); (this.map.get(k) || this.map.set(k, []).get(k)).push(i);
    }
    this._o = {};
  }
  _key(i, j) { return (i + 512) * 1024 + j + 512; }
  /** out={d,s,u}; menzil dışında null. exclude(s) true dönerse o örnek atlanır. */
  nearest(x, z, out, exclude = null) {
    const ci = Math.floor(x / this.cell), cj = Math.floor(z / this.cell); let best = this.reach * this.reach, bi = -1;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const c = this.map.get(this._key(i, j)); if (!c) continue;
      for (let n = 0; n < c.length; n++) { const q = c[n], dx = x - this.xs[q], dz = z - this.zs[q], d = dx * dx + dz * dz; if (d < best && !(exclude && exclude(q * this.path.length / this.n))) { best = d; bi = q; } }
    }
    if (bi < 0) return null;
    let s = bi * this.path.length / this.n; const o = this._o;
    for (let k = 0; k < 2; k++) { this.path.at(s, o); const f = (x - o.x) * o.tx + (z - o.z) * o.tz; s = s + clamp(f, -1, 1); if (!this.path.closed) s = clamp(s, 0, this.path.length); }
    this.path.at(s, o); out.s = s; out.u = (x - o.x) * o.tz - (z - o.z) * o.tx; out.d = Math.hypot(x - o.x, z - o.z); return out;
  }
}
/** İki yolun plan kesişimleri: [{sa, sb}]. B'nin noktaları arası en çok step'tir: uzaktaki nokta kadar adım atlanır. */
export function crossings(A, B, step = 1) {
  const out = [], a = {}, b = {}, c = {}, nb = Math.ceil(B.length / step), bx = []; for (let i = 0; i <= nb; i++) { B.at(i * step, b); bx.push([b.x, b.z]); }
  for (let s = 0; s < A.length - step; s += step) { A.at(s, a); A.at(s + step, c); const ex = c.x - a.x, ez = c.z - a.z;
    for (let i = 0; i < nb; i++) { const p = bx[i], q = bx[i + 1], far = Math.max(Math.abs(p[0] - a.x), Math.abs(p[1] - a.z)) - 3; if (far > 0) { i += Math.floor(far / step * 0.9); continue; } const fx = q[0] - p[0], fz = q[1] - p[1], det = ex * fz - ez * fx; if (Math.abs(det) < 1e-9) continue; const t = ((p[0] - a.x) * fz - (p[1] - a.z) * fx) / det, u = ((p[0] - a.x) * ez - (p[1] - a.z) * ex) / det; if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push({ sa: s + t * step, sb: (i + u) * step }); } }
  return out;
}
