import { BufferAttribute, BufferGeometry, Color, Sphere, Vector3 } from 'three';
import { clamp, smooth } from '../core/math.js';
import { B, SIDE_N } from './rider-rig.js';

/** Sürücü geometrisinin yapı taşları: uzaklık alanları, eğri yüzey ızgarası, kalınlıklı kabuk, şerit. Yalnızca kurulumda çalışır. */
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ellipsoid = (x, y, z, rx, ry, rz) => { const k = Math.hypot(x / rx, y / ry, z / rz), g = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return g < 1e-9 ? -Math.min(rx, ry, rz) : k * (k - 1) / g; };
/** a->b arasında yarıçapı ra->rb değişen kapsül. */
export function capsule(x, y, z, a, b, ra, rb) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - (ra + (rb - ra) * t);
}
/** İçeriden dışarı ilk yüzey geçişi. */
export function cast(sdf, o, d, max, r0 = 0) {
  let r = r0, p = r0;
  for (let n = 0; n < 60 && r < max; n++) {
    const s = sdf(o.x + d.x * r, o.y + d.y * r, o.z + d.z * r);
    if (s > 0) { let a = p, b = r; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; sdf(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) > 0 ? b = m : a = m; } return (a + b) / 2; }
    p = r; r += Math.max(-s * 0.85, 0.0025);
  }
  return Math.min(r, max);
}
export function gradient(sdf, x, y, z, out, e = 0.004) { return out.set(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)).normalize(); }
/** Doğrusal ara değerli tablo: rows=[[t, a, b...]], artan t. */
export function table(rows, t, out = []) {
  let i = 0; while (i < rows.length - 2 && t > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), s = k * k * (3 - 2 * k) * 0.5 + k * 0.5;
  for (let n = 1; n < a.length; n++) out[n - 1] = a[n] + (b[n] - a[n]) * s; return out;
}
const cc = new Map();
/** '#hex' -> doğrusal [r,g,b]; mul ile koyulaştır. */
export function rgb(hex, mul = 1) { const k = hex + mul; let c = cc.get(k); if (!c) { const q = new Color(hex); cc.set(k, c = [q.r * mul, q.g * mul, q.b * mul]); } return c; }
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Zincir ağırlığı: nodes=[[t, kemik]...] sıralı; t iki düğüm arasında yumuşak geçer. */
export function chain(nodes, t) {
  if (t <= nodes[0][0]) return [[nodes[0][1], 1]];
  for (let i = 1; i < nodes.length; i++) if (t < nodes[i][0]) { const k = smooth(nodes[i - 1][0], nodes[i][0], t); return [[nodes[i - 1][1], 1 - k], [nodes[i][1], k]]; }
  return [[nodes[nodes.length - 1][1], 1]];
}
/** a ile b ağırlık listelerini k oranında karıştır. */
export function blend(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b; const m = new Map();
  for (const [i, w] of a) m.set(i, (m.get(i) || 0) + w * (1 - k)); for (const [i, w] of b) m.set(i, (m.get(i) || 0) + w * k); return [...m];
}

const V = () => new Vector3();
const N = V(), U = V(), W = V(), T = V();
export class Builder {
  /** coarse: 0 tam, 1 çevrede yarı, 2 iki yönde yarı ayrıntı (deliksiz büyük ızgaralarda). */
  constructor(coarse = 0) { this.coarse = coarse; this.p = []; this.n = []; this.t = []; this.c = []; this.si = []; this.sw = []; this.i = []; this.side = 0; }
  get tris() { return this.i.length / 3; }
  /** Her şey sol taraf için yazılır; side=1 iken x aynalanır ve sağ kemiklere bağlanır. */
  vert(x, y, z, nx, ny, nz, u, v, c, w) {
    const s = this.side ? -1 : 1, k = this.p.length / 3; this.p.push(x * s, y, z); this.n.push(nx * s, ny, nz); this.t.push(u, v); this.c.push(c[0], c[1], c[2]);
    let a = w.length > 4 ? [...w].sort((q, r) => r[1] - q[1]).slice(0, 4) : w, sum = 0; for (const q of a) sum += q[1];
    for (let j = 0; j < 4; j++) { const q = a[j]; let b = q ? q[0] : 0; if (q && this.side && b >= B.clav && b < B.clav + SIDE_N) b += SIDE_N; this.si.push(b); this.sw.push(q ? q[1] / sum : 0); }
    return k;
  }
  tri(a, b, c) { this.side ? this.i.push(a, c, b) : this.i.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /**
   * (nu+1)x(nv+1) köşeli ızgara. f(i,j) -> {p:Vector3, u,v, c:[r,g,b], w:[[kemik,ağırlık]], n?:Vector3}
   * Dış yüz: u sola, v yukarı giderken bakan taraf (du × dv). flip ters çevirir. closed: u kapalı halka.
   * skip(i,j): hücreyi çizme; 1 tümü, 'a' 'b' 'c' 'd' o köşedeki üçgen kalır (delik köşesi yuvarlansın). rim: {d, c} atlanan hücrelerin ve açık kenarların içe dönen kalınlığı. double: arka yüz de çizilir.
   */
  grid(nu, nv, f, { flip = false, closed = false, skip = null, rim = null, edges = true, inner = null } = {}) {
    if (this.coarse && !skip && !inner?.skip && nu >= 10) {
      const thin = (n, on) => { const a = []; for (let k = 0; k < n; k += on && k > 0 && k < n - 2 ? 2 : 1) a.push(k); a.push(n); return a; }, I = thin(nu, true), J = thin(nv, this.coarse > 1 && nv >= 6), h = f;
      f = (i, j) => h(I[i], J[j]); nu = I.length - 1; nv = J.length - 1;
    }
    const G = [], sg = flip ? -1 : 1, id = (i, j) => j * (nu + 1) + i;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i, j); if (q.n) q.n = q.n.clone(); G.push(q); }
    const at = (i, j) => G[id(closed ? (i + nu) % nu : clamp(i, 0, nu), clamp(j, 0, nv))].p;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const g = G[id(i, j)]; U.copy(at(i + 1, j)).sub(at(i - 1, j)); W.copy(at(i, j + 1)).sub(at(i, j - 1)); N.crossVectors(U, W).multiplyScalar(sg);
      if (N.lengthSq() < 1e-16) { // kutup: çevre halkasının ortalaması
        const q = j === 0 ? 1 : nv - 1; N.set(0, 0, 0);
        for (let k = 0; k < nu; k++) { U.copy(at(k + 1, q)).sub(g.p); W.copy(at(k, q)).sub(g.p); N.add(T.crossVectors(U, W)); }
        N.multiplyScalar(j === 0 ? sg : -sg);
      }
      if (N.lengthSq() < 1e-18) N.set(0, 1, 0); N.normalize(); g.nn = g.n ? g.n.clone() : N.clone();
    }
    const push = (g, off = 0, c = g.c, ns = 1) => this.vert(g.p.x - g.nn.x * off, g.p.y - g.nn.y * off, g.p.z - g.nn.z * off, g.nn.x * ns, g.nn.y * ns, g.nn.z * ns, g.u ?? 0.99, g.v ?? 0.01, c, g.w);
    const o = this.p.length / 3; for (const g of G) push(g);
    const on = (i, j) => { if (closed) i = (i + nu) % nu; return i >= 0 && i < nu && j >= 0 && j < nv && !(skip && solid(skip(i, j))); }, solid = q => q && typeof q !== 'string';
    const keep = { a: [3, 0, 1], b: [0, 1, 2], c: [1, 2, 3], d: [2, 3, 0] };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (on(i, j)) { const a = o + id(i, j), b = o + id(i + 1, j), c = o + id(i + 1, j + 1), d = o + id(i, j + 1), q = skip && skip(i, j); if (q) { const e = keep[q], h = [a, b, c, d]; flip ? this.tri(h[e[0]], h[e[2]], h[e[1]]) : this.tri(h[e[0]], h[e[1]], h[e[2]]); } else flip ? this.quad(a, d, c, b) : this.quad(a, b, c, d); }
    if (inner) { const o2 = this.p.length / 3; for (const g of G) push(g, inner.d, inner.c, -1); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (inner.skip ? !inner.skip(i, j) : on(i, j)) { const a = o2 + id(i, j), b = o2 + id(i + 1, j), c = o2 + id(i + 1, j + 1), d = o2 + id(i, j + 1); flip ? this.quad(a, b, c, d) : this.quad(a, d, c, b); } }
    if (rim) {
      const wall = (g, h, cx) => { // g->h kenarı, dolu hücre solda
        U.copy(h.p).sub(g.p); N.crossVectors(U, g.nn).normalize(); const nx = N.x * sg, ny = N.y * sg, nz = N.z * sg, c = rim.c || cx;
        const q = (e, off) => this.vert(e.p.x - e.nn.x * off, e.p.y - e.nn.y * off, e.p.z - e.nn.z * off, nx, ny, nz, e.u ?? 0.99, e.v ?? 0.01, c, e.w), a = q(g, 0), b = q(g, rim.d), c2 = q(h, rim.d), d = q(h, 0);
        flip ? this.quad(a, d, c2, b) : this.quad(a, b, c2, d);
      };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (on(i, j)) {
        const a = G[id(i, j)], b = G[id(i + 1, j)], c = G[id(i + 1, j + 1)], d = G[id(i, j + 1)], open = (x, y) => !on(x, y) && (edges || (x >= 0 && x < nu && y >= 0 && y < nv));
        const cut = skip && skip(i, j); if (cut) { const h = [a, b, c, d], e = keep[cut]; wall(h[e[2]], h[e[0]], h[e[1]].c); continue; }
        if (open(i, j - 1)) wall(a, b, a.c); if (open(i + 1, j)) wall(b, c, b.c); if (open(i, j + 1)) wall(c, d, c.c); if (open(i - 1, j)) wall(d, a, d.c);
      }
    }
    return this;
  }

  /** Merkez eğrisi boyunca boru. path: [{p, a, b (dik eksenler), ra, rb, c, w}]; caps uçları kapatır. */
  tube(path, nu, { flip = false, caps = [1, 1], u = 0.99, v = 0.01 } = {}) {
    const rows = [...path]; const cap = (q) => ({ ...q, ra: 0, rb: 0 });
    if (caps[0]) rows.unshift(cap(path[0])); if (caps[1]) rows.push(cap(path[path.length - 1]));
    return this.grid(nu, rows.length - 1, (i, j) => { const q = rows[j], t = i / nu * Math.PI * 2, s = Math.sin(t), c = Math.cos(t); return { p: q.p.clone().addScaledVector(q.a, c * q.ra).addScaledVector(q.b, s * q.rb), u, v, c: q.c, w: q.w }; }, { closed: true, flip });
  }
  /** Kutu, köşeleri kırık değil; küçük parçalar (toka, vida) için. m: Vector3 merkez, ax/ay/az yarım eksen vektörleri. */
  box(m, ax, ay, az, c, w, u = 0.99, v = 0.01) {
    const f = (a, b, n) => { const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => { const p = m.clone().add(n).addScaledVector(a, s).addScaledVector(b, t), q = n.clone().normalize(); return this.vert(p.x, p.y, p.z, q.x, q.y, q.z, u, v, c, w); }); this.quad(...k); };
    const g = q => q.clone().negate(); f(ax, ay, az); f(g(ax), ay, g(az)); f(ay, az, ax); f(g(ay), az, g(ax)); f(az, ax, ay); f(g(az), ax, g(ay));
    return this;
  }
  /** Silindir düğme/vida: taban merkezi m, eksen n. */
  disc(m, n, r, h, c, w, seg = 10, uv = [0.99, 0.01]) {
    n = n.clone().normalize(); const a = new Vector3(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize(), b = new Vector3().crossVectors(n, a);
    const row = (d, k) => ({ p: m.clone().addScaledVector(n, d), a, b, ra: r * k, rb: r * k, c, w }); return this.tube([row(0, 1), row(h * 0.7, 1), row(h, 0.82)], seg, { caps: [0, 1], u: uv[0], v: uv[1] });
  }
  geometry() {
    const g = new BufferGeometry(), f = (a, n) => new BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.t, 2)); g.setAttribute('color', f(this.c, 3));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(this.si), 4)); g.setAttribute('skinWeight', f(this.sw, 4));
    g.setIndex(new BufferAttribute(this.p.length / 3 > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.7); return g;
  }
}
