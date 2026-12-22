/**
 * Bisiklet için küçük katı modelleme kiti. Bütün parçalar boştaki bisikletin ortak koordinatında modellenir;
 * her köşe tek bir "kemiğe" bağlıdır ve malzeme başına tek çizim çağrısı çıkar.
 * Köşe verisi: konum, normal, renk, pürüz/metal (pbr) ve kemik no; çıkartmalarda (decal) ayrıca uv.
 */
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math.js';

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** Yüzey ön ayarları: [pürüz, metal] */
export const SURF = { steel: [0.3, 0.85], alu: [0.38, 0.75], black: [0.46, 0.25], anod: [0.3, 0.6], rubber: [0.9, 0], plastic: [0.6, 0], chrome: [0.14, 0.95], gloss: [0.22, 0.1], paint: [1, 1] };

class Bucket {
  constructor(uv) { this.p = []; this.n = []; this.c = []; this.r = []; this.b = []; this.b2 = []; this.w = []; this.i = []; this.u = uv ? [] : null; }
  geometry() {
    const g = new THREE.BufferGeometry(), N = this.p.length / 3, A = (name, arr, size) => g.setAttribute(name, new THREE.BufferAttribute(arr, size));
    A('position', new Float32Array(this.p), 3); A('normal', new Float32Array(this.n), 3); A('color', new Float32Array(this.c), 3); A('pbr', new Float32Array(this.r), 2);
    if (this.u) A('uv', new Float32Array(this.u), 2);
    const si = new Uint8Array(N * 4), sw = new Float32Array(N * 4); for (let k = 0; k < N; k++) { si[k * 4] = this.b[k]; si[k * 4 + 1] = this.b2[k]; sw[k * 4] = 1 - this.w[k]; sw[k * 4 + 1] = this.w[k]; }
    A('skinIndex', si, 4); A('skinWeight', sw, 4); g.setIndex(N > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); return g;
  }
}

/** Değişken kesitli süpürme: noktalardan geçen eğri + süperelips kesit anahtarları [t, yarıGenişlik, yarıYükseklik, üs]. */
export class Sweep {
  constructor(pts, sec, { ref = [1, 0, 0] } = {}) {
    this.curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'); this.curve.arcLengthDivisions = pts.length > 2 ? 60 : 1;
    this.sec = typeof sec === 'number' ? [[0, sec, sec, 2]] : sec; this.ref = new THREE.Vector3(...ref); this.P = new THREE.Vector3(); this.T = new THREE.Vector3(); this.S = new THREE.Vector3(); this.U = new THREE.Vector3(); this._t = NaN;
  }
  at(t) {
    if (t === this._t) return this; this._t = t; const q = clamp(t, 0, 1);
    this.curve.getPointAt(q, this.P); this.curve.getTangentAt(q, this.T); if (t !== q) this.P.addScaledVector(this.T, (t - q) * this.curve.getLength());
    this.S.copy(this.ref).addScaledVector(this.T, -this.ref.dot(this.T)).normalize(); this.U.crossVectors(this.T, this.S);
    const s = this.sec; let k = 0; while (k < s.length - 1 && s[k + 1][0] < q) k++;
    const A = s[k], B = s[Math.min(k + 1, s.length - 1)]; let f = B[0] > A[0] ? clamp((q - A[0]) / (B[0] - A[0]), 0, 1) : 0; f = f * f * (3 - 2 * f);
    this.w = lerp(A[1], B[1], f); this.h = lerp(A[2], B[2], f); this.e = 2 / lerp(A[3] || 2, B[3] || 2, f); return this;
  }
  /** Yüzey noktası: a açısı 0 = ref yönü (+x), PI/2 = T x ref. off dışa kaydırma (m). */
  point(t, a, off, out) {
    this.at(t); const c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** this.e * (this.w + off), y = Math.sign(s) * Math.abs(s) ** this.e * (this.h + off);
    return out.copy(this.P).addScaledVector(this.S, x).addScaledVector(this.U, y);
  }
  normal(t, a, out) {
    const e = 1e-3, t0 = Math.max(0, t - 4e-3), t1 = Math.min(1, t + 4e-3);
    this.point(t, a + e, 0, _a).sub(this.point(t, a - e, 0, out)); this.point(t1, a, 0, _b); this.point(t0, a, 0, out); _b.sub(out); return out.crossVectors(_a, _b).normalize();
  }
}

export class Mesher {
  /** k: eğri yüzey bölme çarpanı (ayrıntı ayarı). */
  constructor(k = 0.72) { this.k = k; this.paint = new Bucket(); this.part = new Bucket(); this.decal = new Bucket(true); this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.flip = false; this.bone = 0; this.bone2 = 0; this.bw = 0; this.stack = []; this.col('#888', 'black'); }
  /** Renk + yüzey seç. surf 'paint' ise boya malzemesine gider. */
  col(hex, surf = 'black') { _c.set(hex); this.r = _c.r; this.g = _c.g; this.bl = _c.b; this.t = surf === 'paint' ? this.paint : this.part; const s = Array.isArray(surf) ? surf : SURF[surf]; this.ro = s[0]; this.me = s[1]; return this; }
  on(bone) { this.bone = bone; return this; }
  _set() { this.nm.getNormalMatrix(this.m); this.flip = this.m.determinant() < 0; }
  /** Yerel dönüşüm altında çalış. */
  at(matrix, fn) { this.stack.push(this.m.clone()); this.m.multiply(matrix); this._set(); fn(); this.m.copy(this.stack.pop()); this._set(); return this; }
  /** fn(yan) iki kez: +1 sol, -1 sağ (x aynalı). */
  both(fn) { fn(1); this.at(new THREE.Matrix4().makeScale(-1, 1, 1), () => fn(-1)); return this; }
  v(p, n, u, w) {
    const t = this.t, k = t.p.length / 3; _p.copy(p).applyMatrix4(this.m); _n.copy(n).applyMatrix3(this.nm).normalize();
    t.p.push(_p.x, _p.y, _p.z); t.n.push(_n.x, _n.y, _n.z); t.c.push(this.r, this.g, this.bl); t.r.push(this.ro, this.me); t.b.push(this.bone); t.b2.push(this.bone2); t.w.push(this.bw); if (t.u) t.u.push(u, w); return k;
  }
  f(a, b, c) { this.flip ? this.t.i.push(a, c, b) : this.t.i.push(a, b, c); }
  q(a, b, c, d) { this.f(a, b, c); this.f(a, c, d); }

  /** Süpürme gövdesi. nt boyuna, na çevresel bölme. caps: uçları kapat (dome>0 bombeli). to: t'nin [a,b] aralığında ikinci kemiğe geçiş {bone,a,b}. */
  sweep(s, nt = 12, na = 12, { caps = true, t0 = 0, t1 = 1, dome = 0, to = null } = {}) {
    const P = new THREE.Vector3(), N = new THREE.Vector3(); let prev = null; nt = Math.max(1, Math.round(nt * this.k)); na = Math.max(5, Math.round(na * this.k));
    for (let i = 0; i <= nt; i++) {
      const t = lerp(t0, t1, i / nt), row = []; if (to) { this.bone2 = to.bone; this.bw = smooth(to.a, to.b, t); }
      for (let j = 0; j <= na; j++) { const a = (j % na) / na * Math.PI * 2; s.normal(t, a, N); s.point(t, a, 0, P); row.push(this.v(P, N)); }
      if (prev) for (let j = 0; j < na; j++) this.q(prev[j], prev[j + 1], row[j + 1], row[j]); prev = row;
    }
    this.bw = 0; if (caps && !to) for (const e of [0, 1]) {
      const t = e ? t1 : t0; s.at(t); const T = s.T.clone().multiplyScalar(e ? 1 : -1), C = s.P.clone().addScaledVector(T, dome), c = this.v(C, T), ring = [];
      for (let j = 0; j <= na; j++) { const a = (j % na) / na * Math.PI * 2; s.point(t, a, 0, P); N.copy(P).sub(s.P).normalize().multiplyScalar(dome ? 1 : 0).add(T).normalize(); ring.push(this.v(P, N)); }
      for (let j = 0; j < na; j++) e ? this.f(c, ring[j], ring[j + 1]) : this.f(c, ring[j + 1], ring[j]);
    }
    return this;
  }
  /** İki nokta arası silindir/koni. */
  rod(a, b, r0, r1 = r0, na = 10, caps = true) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
    return this.lathe(caps ? [[0, 0], [r0, 0], [r1, L], [0, L]] : [[r0, 0], [r1, L]], a, d, na);
  }
  /** Dönel gövde. prof: [[r, h],...] eksen boyunca; dış yüzey için h artan sırada. Keskin köşeler ayrılır. */
  lathe(prof, o, dir, na = 16, { a0 = 0, a1 = Math.PI * 2, crease = 0.6 } = {}) {
    na = na <= 6 ? na : Math.max(6, Math.round(na * this.k));
    const T = new THREE.Vector3(...dir).normalize(), ref = Math.abs(T.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0), S = ref.addScaledVector(T, -ref.dot(T)).normalize(), U = new THREE.Vector3().crossVectors(T, S), P = new THREE.Vector3(), N = new THREE.Vector3();
    const n = prof.length, dirs = []; for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dh = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dh) || 1; dirs.push([dh / l, -dr / l]); }
    const ring = (r, h, nr, nh) => { const row = []; for (let j = 0; j <= na; j++) { const a = lerp(a0, a1, j / na), c = Math.cos(a), s = Math.sin(a); P.set(...o).addScaledVector(T, h).addScaledVector(S, c * r).addScaledVector(U, s * r); N.set(0, 0, 0).addScaledVector(S, c * nr).addScaledVector(U, s * nr).addScaledVector(T, nh); row.push(this.v(P, N)); } return row; };
    let start = null;
    for (let i = 0; i < n - 1; i++) {
      const d = dirs[i], A = prof[i], B = prof[i + 1], next = dirs[i + 1], soft = next && Math.acos(clamp(d[0] * next[0] + d[1] * next[1], -1, 1)) < crease;
      const r0 = start || ring(A[0], A[1], d[0], d[1]), r1 = soft ? ring(B[0], B[1], d[0] + next[0], d[1] + next[1]) : ring(B[0], B[1], d[0], d[1]);
      for (let j = 0; j < na; j++) { if (A[0] < 1e-6) this.f(r0[j], r1[j + 1], r1[j]); else if (B[0] < 1e-6) this.f(r0[j], r0[j + 1], r1[j]); else this.q(r0[j], r0[j + 1], r1[j + 1], r1[j]); }
      start = soft ? r1 : null;
    }
    return this;
  }
  /** Düzlem çokgeni kalınlaştırır: xy düzlemindeki dış hat (saat yönü tersi), z0..z1 arası; bevel pah, holes delikler. */
  plate(pts, z0, z1, { holes = [], bevel = 0, back = true, sides = true, holeSides = false } = {}) {
    const V = a => a.map(p => new THREE.Vector2(p[0], p[1])), out = V(pts); if (THREE.ShapeUtils.isClockWise(out)) out.reverse();
    const hs = holes.map(h => { const a = V(h); if (!THREE.ShapeUtils.isClockWise(a)) a.reverse(); return a; }), P = new THREE.Vector3(), N = new THREE.Vector3(), n = out.length;
    const nrm = out.map((p, i) => { const a = out[(i + n - 1) % n], b = out[(i + 1) % n], e = [p.y - a.y, a.x - p.x], g = [b.y - p.y, p.x - b.x], le = Math.hypot(...e) || 1, lg = Math.hypot(...g) || 1, x = e[0] / le + g[0] / lg, y = e[1] / le + g[1] / lg, l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l, a: [e[0] / le, e[1] / le], b: [g[0] / lg, g[1] / lg], sharp: (e[0] * g[0] + e[1] * g[1]) / (le * lg) < 0.75 }; });
    const inset = bevel ? out.map((p, i) => new THREE.Vector2(p.x - nrm[i].x * bevel, p.y - nrm[i].y * bevel)) : out, tri = THREE.ShapeUtils.triangulateShape(inset, hs), all = [...inset, ...hs.flat()];
    for (const e of back ? [1, -1] : [1]) { const id = all.map(p => this.v(P.set(p.x, p.y, e > 0 ? z1 : z0), N.set(0, 0, e))); for (const [a, b, c] of tri) e > 0 ? this.f(id[a], id[b], id[c]) : this.f(id[a], id[c], id[b]); }
    const strip = (A, za, B, zb, nz) => { for (let i = 0; i < n; i++) { const k = (i + 1) % n, ni = nrm[i].sharp ? nrm[i].b : [nrm[i].x, nrm[i].y], nk = nrm[k].sharp ? nrm[k].a : [nrm[k].x, nrm[k].y];
      this.q(this.v(P.set(A[i].x, A[i].y, za), N.set(ni[0], ni[1], nz)), this.v(P.set(A[k].x, A[k].y, za), N.set(nk[0], nk[1], nz)), this.v(P.set(B[k].x, B[k].y, zb), N.set(nk[0], nk[1], nz)), this.v(P.set(B[i].x, B[i].y, zb), N.set(ni[0], ni[1], nz))); } };
    if (sides) { strip(out, z0 + (back ? bevel : 0), out, z1 - bevel, 0); if (bevel) { strip(out, z1 - bevel, inset, z1, 1); if (back) strip(inset, z0, out, z0 + bevel, -1); } }
    if (holeSides) for (const h of hs) for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], nx = b.y - a.y, ny = a.x - b.x; this.q(this.v(P.set(a.x, a.y, z0), N.set(nx, ny, 0)), this.v(P.set(b.x, b.y, z0), N), this.v(P.set(b.x, b.y, z1), N), this.v(P.set(a.x, a.y, z1), N)); }
    return this;
  }
  /** Pahlı kutu: merkez c, boyut s, euler r (isteğe bağlı), köşe yarıçapı. */
  box(c, s, r = null, bevel = 0.0015, round = 0.003) {
    const [w, h, d] = s, k = Math.min(round, w * 0.45, h * 0.45), a = w / 2, b = h / 2, pts = k > 0 ? [[-a + k, -b], [a - k, -b], [a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k]] : [[-a, -b], [a, -b], [a, b], [-a, b]];
    return this.at(new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))), new THREE.Vector3(1, 1, 1)), () => this.plate(pts, -d / 2, d / 2, { bevel: Math.min(bevel, d * 0.4) }));
  }
  /** Altıgen yuvalı cıvata başı: konum + eksen. */
  bolt(p, dir, r = 0.005, h = 0.003) {
this.lathe([[r, 0], [r * 0.92, h], [r * 0.52, h]], p, dir, 8); const k = [this.r, this.g, this.bl]; this.r = this.g = this.bl = 0.012; this.lathe([[r * 0.52, h], [0, h * 0.45]], p, dir, 6); [this.r, this.g, this.bl] = k; return this;
  }
  /**
   * Kaynak dikişi: dal borusunun kesitinden boru ekseni boyunca ilerleyip ana silindire (o, dir, r) çarptığı kapalı eğri üstünde pullu boncuk.
   */
  weld(s, t, sign, cyl, bead = 0.0032, K = 20) {
    const o = new THREE.Vector3(...cyl.o), d = new THREE.Vector3(...cyl.d).normalize(), pts = [], P = new THREE.Vector3(), D = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();
    s.at(t); D.copy(s.T).multiplyScalar(sign);
    for (let k = 0; k < K; k++) {
      s.point(t, k / K * Math.PI * 2, 0, P); e.copy(P).sub(o); e.addScaledVector(d, -e.dot(d)); f.copy(D).addScaledVector(d, -D.dot(d));
      const A = f.dot(f), B = e.dot(f), C = e.dot(e) - cyl.r ** 2, disc = B * B - A * C, x = A < 1e-6 ? 0 : (disc > 0 ? (-B - Math.sqrt(disc)) / A : -B / A); pts.push(P.clone().addScaledVector(D, clamp(x, -0.06, 0.08)));
    }
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / K), T = new THREE.Vector3(), O = new THREE.Vector3(), Q = new THREE.Vector3(), N = new THREE.Vector3(), rows = [], R = 3;
    for (let k = 0; k < K; k++) {
      T.copy(pts[(k + 1) % K]).sub(pts[(k + K - 1) % K]).normalize(); O.copy(pts[k]).sub(c); O.addScaledVector(T, -O.dot(T)).normalize(); Q.crossVectors(T, O); const row = [], rr = bead * (k % 2 ? 1.12 : 0.84);
      for (let j = 0; j <= R; j++) { const a = -1.9 + 3.8 * j / R; N.set(0, 0, 0).addScaledVector(O, Math.cos(a)).addScaledVector(Q, Math.sin(a)); P.copy(pts[k]).addScaledVector(N, rr); row.push(this.v(P, N)); } rows.push(row);
    }
    for (let k = 0; k < K; k++) for (let j = 0; j < R; j++) { const A = rows[k], B = rows[(k + 1) % K]; this.q(A[j], A[j + 1], B[j + 1], B[j]); } return this;
  }
  /** Süpürme yüzeyine çıkartma: u boyunca t0->t1, v boyunca a0->a1; rect atlas bölgesi [u0,v0,u1,v1]. */
  sticker(s, t0, t1, a0, a1, rect, nu = 10, nv = 5, off = 0.0005) {
    const keep = this.t, P = new THREE.Vector3(), N = new THREE.Vector3(), rows = []; this.t = this.decal;
    for (let i = 0; i <= nu; i++) { const row = [], t = lerp(t0, t1, i / nu); for (let j = 0; j <= nv; j++) { const a = lerp(a0, a1, j / nv); s.normal(t, a, N); s.point(t, a, off, P); row.push(this.v(P, N, lerp(rect[0], rect[2], i / nu), lerp(rect[1], rect[3], j / nv))); } rows.push(row); }
    const same = (t1 > t0) === (a1 > a0); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) same ? this.q(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]) : this.q(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
    this.t = keep; return this;
  }
  /** Teker yanağı/jantına halka dilimi çıkartma. x düzleminde, r0 iç r1 dış; side +1 sol yüz. */
  arcSticker(cy, cz, x0, r0, x1, r1, th0, th1, side, rect, nu = 14) {
    const keep = this.t, P = new THREE.Vector3(), N = new THREE.Vector3(side, 0, 0); this.t = this.decal; let prev = null;
    for (let i = 0; i <= nu; i++) {
      const th = lerp(th0, th1, i / nu), c = Math.cos(th), s = Math.sin(th), u = lerp(rect[0], rect[2], i / nu), a = this.v(P.set(x0 * side, cy + c * r0, cz + s * r0), N, u, rect[1]), b = this.v(P.set(x1 * side, cy + c * r1, cz + s * r1), N, u, rect[3]);
      if (prev) (th1 > th0) === (side < 0) ? this.q(prev[0], a, b, prev[1]) : this.q(prev[0], prev[1], b, a); prev = [a, b];
    }
    this.t = keep; return this;
  }
  tris() { return (this.paint.i.length + this.part.i.length + this.decal.i.length) / 3; }
}
