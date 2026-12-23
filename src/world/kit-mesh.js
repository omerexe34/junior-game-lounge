import * as THREE from 'three';
import * as MAT from './materials.js';
import { SWARM_PARS, swarmRead } from './swarm.js';
import { linear } from './tint.js';
/**
 * Kitin yontma tezgâhı. Sculpt, yerel eksende ilkel şekiller (kutu, silindir, boru, loft...) biriktirir.
 * use(ad) hedef malzemeyi seçer: 'fx' kitin kendi boyalı malzemesidir, diğerleri world/batch.js'e gider.
 */
const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(), _side = new THREE.Vector3();

export function compose(out, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return out.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}
const newBuf = () => ({ p: [], n: [], u: [], c: [], f: [], i: [] });

export class Sculpt {
  constructor() {
    this.bufs = {}; this.base = new THREE.Matrix4(); this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3();
    this.rgb = [1, 1, 1]; this.fx = [0.15, 0, 0, 0]; this.kb = 1; this.kt = 1; this.use('fx').at();
  }
  use(name) { this.buf = this.bufs[name] || (this.bufs[name] = newBuf()); return this; }
  /** Fırça: renk + fx. gloss parlaklık, tint örnek rengiyle çarpılma, glow gece ışıması, sway rüzgâr genliği (m). */
  brush(color, { gloss = 0.15, tint = 0, glow = 0, sway = 0 } = {}) {
    this.rgb = linear(color); this.fx = [gloss, tint, glow, sway]; this.kb = this.kt = 1; return this;
  }
  /** Sonraki kutu/dikdörtgenlerde alttan üste koyuluk geçişi. */
  grad(kb = 1, kt = 1) { this.kb = kb; this.kt = kt; return this; }
  at(...t) { compose(this.m, ...t); this.m.premultiply(this.base); this.nm.getNormalMatrix(this.m); return this; }
  /** fn içindeki bütün at() çağrıları bu çerçeveye göre olur. */
  within(x, y, z, ry, fn) {
    const prev = this.base.clone(); this.base.multiply(compose(new THREE.Matrix4(), x, y, z, ry)); this.at(); fn(this);
    this.base.copy(prev); return this.at();
  }
  /** Geçerli çerçeve + yerel dönüşümün kopyası (örnek yerleştirmek için). */
  frame(...t) { return compose(new THREE.Matrix4(), ...t).premultiply(this.base); }

  v(x, y, z, nx, ny, nz, u = 0, w = 0, k = 1) {
    const B = this.buf, i = B.p.length / 3, m = this.m.elements, q = this.nm.elements, c = this.rgb, f = this.fx; // vektör nesnesi yok: dünya kurulurken yüz binlerce kez çağrılır
    const a = q[0] * nx + q[3] * ny + q[6] * nz, b = q[1] * nx + q[4] * ny + q[7] * nz, d = q[2] * nx + q[5] * ny + q[8] * nz, l = 1 / (Math.sqrt(a * a + b * b + d * d) || 1);
    B.p.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); B.n.push(a * l, b * l, d * l);
    B.u.push(u, w); B.c.push(c[0] * k, c[1] * k, c[2] * k); B.f.push(f[0], f[1], f[2], f[3]); return i;
  }
  tri(i, j, k) { this.buf.i.push(i, j, k); }
  /** fn'in çizdikleri uzakta tek parça sayılır (tentenin şeritleri): her biri ayrı ayrı incelik sınırına takılıp yarı yolda kaybolmaz. */
  whole(fn) { const B = this.buf, t = B.i.length / 3; fn(); (B.whole ||= []).push([t, B.i.length / 3]); return this; }
  /** a,b,c,d dışarıdan bakınca saat yönünün tersi. */
  quad(a, b, c, d, uv = null, k0 = 1, k1 = k0, k2 = k1, k3 = k0) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    if (_b.lengthSq() < 1e-12) _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const W = _a.length(), H = _b.length(); _d.crossVectors(_a, _b).normalize(); const { x, y, z } = _d;
    uv = uv || [0, 0, W, 0, W, H, 0, H];
    const i = this.v(a[0], a[1], a[2], x, y, z, uv[0], uv[1], k0); this.v(b[0], b[1], b[2], x, y, z, uv[2], uv[3], k1); this.v(c[0], c[1], c[2], x, y, z, uv[4], uv[5], k2); this.v(d[0], d[1], d[2], x, y, z, uv[6], uv[7], k3);
    this.buf.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  tri3(a, b, c, uv = null, k = 1) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); _d.crossVectors(_a, _b).normalize(); const { x, y, z } = _d;
    uv = uv || [a[0], a[1], b[0], b[1], c[0], c[1]];
    const i = this.v(a[0], a[1], a[2], x, y, z, uv[0], uv[1], k); this.v(b[0], b[1], b[2], x, y, z, uv[2], uv[3], k); this.v(c[0], c[1], c[2], x, y, z, uv[4], uv[5], k); this.tri(i, i + 1, i + 2); return this;
  }
  /** +z'ye bakan dikdörtgen; uv = (x, y) metre. */
  rect(x0, x1, y0, y1, z = 0) { return this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, x1, y0, x1, y1, x0, y1], this.kb, this.kb, this.kt, this.kt); }
  /** Eksen hizalı kutu. skip: çizilmeyecek yüzler (f ön +z, k arka, l +x, r -x, t üst, b alt). */
  box(x0, x1, y0, y1, z0, z1, skip = '') {
    const b = this.kb, t = this.kt, no = c => skip.includes(c);
    if (!no('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, x1, y0, x1, y1, x0, y1], b, b, t, t);
    if (!no('k')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [-x1, y0, -x0, y0, -x0, y1, -x1, y1], b, b, t, t);
    if (!no('l')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [-z1, y0, -z0, y0, -z0, y1, -z1, y1], b, b, t, t);
    if (!no('r')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [z0, y0, z1, y0, z1, y1, z0, y1], b, b, t, t);
    if (!no('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0, -z1, x1, -z1, x1, -z0, x0, -z0], t);
    if (!no('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, z0, x1, z0, x1, z1, x0, z1], b * 0.8);
    return this;
  }
  /** İki nokta arasında dikdörtgen kesitli kiriş. */
  beam(ax, ay, az, bx, by, bz, w, h = w, caps = true) {
    _a.set(bx - ax, by - ay, bz - az).normalize(); _up.set(0, 1, 0); if (Math.abs(_a.y) > 0.98) _up.set(0, 0, 1);
    _side.crossVectors(_up, _a).normalize().multiplyScalar(w / 2); _up.crossVectors(_a, _side).normalize().multiplyScalar(h / 2);
    const s = [_side.x, _side.y, _side.z], u = [_up.x, _up.y, _up.z], L = Math.hypot(bx - ax, by - ay, bz - az);
    const P = (e, i, j) => [(e ? bx : ax) + s[0] * i + u[0] * j, (e ? by : ay) + s[1] * i + u[1] * j, (e ? bz : az) + s[2] * i + u[2] * j];
    const R = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let k = 0; k < 4; k++) { const [i, j] = R[k], [m, n] = R[(k + 1) % 4], W = k % 2 ? h : w; this.quad(P(0, i, j), P(1, i, j), P(1, m, n), P(0, m, n), [0, 0, L, 0, L, W, 0, W]); }
    if (caps) { this.quad(P(0, -1, -1), P(0, 1, -1), P(0, 1, 1), P(0, -1, 1)); this.quad(P(1, 1, -1), P(1, -1, -1), P(1, -1, 1), P(1, 1, 1)); }
    return this;
  }
  /** Döner yüzey. prof: [[yarıçap, y], ...] alttan üste. flat: yüzler keskin. */
  lathe(prof, seg = 12, { flat = false, cap0 = false, cap1 = false, a0 = 0, a1 = Math.PI * 2 } = {}) {
    for (let r = 0; r < prof.length - 1; r++) {
      const [r0, y0] = prof[r], [r1, y1] = prof[r + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l, row = [];
      for (let k = 0; k < (flat ? seg : seg + 1); k++) {
        const a = a0 + (a1 - a0) * k / seg, b = a0 + (a1 - a0) * (k + 1) / seg, m = flat ? (a + b) / 2 : a, sa = Math.sin(a), ca = Math.cos(a), sm = Math.sin(m), cm = Math.cos(m);
        const i = this.v(sa * r0, y0, ca * r0, sm * nr, ny, cm * nr, a * Math.max(r0, r1), y0, this.kb); this.v(sa * r1, y1, ca * r1, sm * nr, ny, cm * nr, a * Math.max(r0, r1), y1, this.kt);
        if (flat) { const sb = Math.sin(b), cb = Math.cos(b); this.v(sb * r0, y0, cb * r0, sm * nr, ny, cm * nr, b * r0, y0, this.kb); this.v(sb * r1, y1, cb * r1, sm * nr, ny, cm * nr, b * r0, y1, this.kt); this.tri(i, i + 2, i + 3); this.tri(i, i + 3, i + 1); }
        row.push(i);
      }
      if (!flat) for (let k = 0; k < seg; k++) { const i = row[k], j = row[k + 1]; if (r0 > 1e-5) this.tri(i, j, j + 1); if (r1 > 1e-5) this.tri(i, j + 1, i + 1); }
    }
    const cap = (rad, y, ny) => { const c = this.v(0, y, 0, 0, ny, 0), o = []; for (let k = 0; k <= seg; k++) { const a = a0 + (a1 - a0) * k / seg; o.push(this.v(Math.sin(a) * rad, y, Math.cos(a) * rad, 0, ny, 0, Math.sin(a) * rad, Math.cos(a) * rad)); } for (let k = 0; k < seg; k++) ny > 0 ? this.tri(c, o[k], o[k + 1]) : this.tri(c, o[k + 1], o[k]); };
    if (cap0) cap(prof[0][0], prof[0][1], -1); if (cap1) cap(prof[prof.length - 1][0], prof[prof.length - 1][1], 1); return this;
  }
  cyl(r0, r1, y0, y1, seg = 10, o = {}) { return this.lathe([[r0, y0], [r1, y1]], seg, { cap1: true, ...o }); }
  /** Nokta dizisi boyunca boru. r sayı ya da dizi. */
  tube(pts, r, seg = 6, caps = true) {
    const T = new THREE.Vector3(), N = new THREE.Vector3(), Bn = new THREE.Vector3(), rows = []; let L = 0; N.set(0, 0, 0);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!i) N.set(Math.abs(T.x) < 0.8 ? 1 : 0, 0, Math.abs(T.x) < 0.8 ? 0 : 1); N.addScaledVector(T, -N.dot(T)).normalize(); Bn.crossVectors(T, N);
      const R = Array.isArray(r) ? r[i] : r, row = []; if (i) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      const n = [N.x, N.y, N.z], q = [Bn.x, Bn.y, Bn.z];
      for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), x = n[0] * c + q[0] * s, y = n[1] * c + q[1] * s, z = n[2] * c + q[2] * s; row.push(this.v(pts[i][0] + x * R, pts[i][1] + y * R, pts[i][2] + z * R, x, y, z, t * R, L)); }
      if (caps && (i === 0 || i === pts.length - 1)) { const e = i ? 1 : -1, t = [T.x * e, T.y * e, T.z * e], c0 = this.v(...pts[i], ...t), ring = []; for (let k = 0; k <= seg; k++) { const w = k / seg * Math.PI * 2, c = Math.cos(w) * R, s = Math.sin(w) * R; ring.push(this.v(pts[i][0] + n[0] * c + q[0] * s, pts[i][1] + n[1] * c + q[1] * s, pts[i][2] + n[2] * c + q[2] * s, ...t)); } for (let k = 0; k < seg; k++) i ? this.tri(c0, ring[k], ring[k + 1]) : this.tri(c0, ring[k + 1], ring[k]); }
      rows.push(row);
    }
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < seg; k++) { const a = rows[i][k], b = rows[i][k + 1], c = rows[i + 1][k + 1], d = rows[i + 1][k]; this.tri(a, b, c); this.tri(a, c, d); }
    return this;
  }
  /** Düzlem çokgen (içbükey olabilir). pts [[x,y]]; z düzleminde, front=true ise +z'ye bakar. */
  poly(pts, z = 0, front = true, k = 1) {
    const V = pts.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.isClockWise(V)) { V.reverse(); }
    const o = V.map(p => this.v(p.x, p.y, z, 0, 0, front ? 1 : -1, p.x, p.y, k));
    for (const t of THREE.ShapeUtils.triangulateShape(V, [])) front ? this.tri(o[t[0]], o[t[1]], o[t[2]]) : this.tri(o[t[0]], o[t[2]], o[t[1]]); return this;
  }
  /** Çokgeni z0..z1 arasında kalınlaştırır; yanlar düz yüzlü. */
  extrude(pts, z0, z1, { front = true, back = true } = {}) {
    if (THREE.ShapeUtils.isClockWise(pts.map(p => new THREE.Vector2(p[0], p[1])))) pts = pts.slice().reverse();
    if (front) this.poly(pts, z1, true); if (back) this.poly(pts, z0, false);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.quad([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]); }
    return this;
  }
  /** Yüz listesi (her biri 3-4 nokta). Aralarındaki açı crease'den küçük komşular yumuşak gölgelenir. col(yüz no, nokta) isteğe bağlı fırça. */
  faces(list, crease = 0.7, col = null) {
    const nrm = list.map(f => { _a.set(f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]); const l = f[f.length - 1]; _b.set(l[0] - f[0][0], l[1] - f[0][1], l[2] - f[0][2]); if (_a.lengthSq() < 1e-10) _a.set(f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]); _d.crossVectors(_a, _b); if (f.length > 3) { _a.set(f[2][0] - f[1][0], f[2][1] - f[1][1], f[2][2] - f[1][2]); _b.set(f[3][0] - f[2][0], f[3][1] - f[2][1], f[3][2] - f[2][2]); _d.add(_a.cross(_b)); } return _d.clone().normalize(); });
    const K = p => Math.round(p[0] * 2000) + ',' + Math.round(p[1] * 2000) + ',' + Math.round(p[2] * 2000), map = new Map();
    list.forEach((f, i) => f.forEach(p => { const k = K(p); (map.get(k) || map.set(k, []).get(k)).push(i); })); const cos = Math.cos(crease);
    list.forEach((f, i) => {
      if (col) col(i, f); const o = f.map(p => { _d.set(0, 0, 0); for (const j of new Set(map.get(K(p)))) if (nrm[j].dot(nrm[i]) > cos) _d.add(nrm[j]); return this.v(...p, _d.x, _d.y, _d.z, p[0], p[1]); });
      this.tri(o[0], o[1], o[2]); if (f.length > 3) this.tri(o[0], o[2], o[3]);
    }); return this;
  }
  /** Halka kesitleri birbirine bağlar. rings[i][k] = [x,y,z]; dolanım: ilerleme yönüne bakınca saat yönünde. */
  loft(rings, { closed = true, caps = true, crease = 0.7, col = null } = {}) {
    const F = [], n = rings[0].length;
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < (closed ? n : n - 1); k++) { const j = (k + 1) % n; F.push([rings[i][k], rings[i + 1][k], rings[i + 1][j], rings[i][j]]); }
    if (caps) { const cap = (r, rev) => { const V = rev ? r.slice().reverse() : r, m = V.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]); for (let k = 0; k < n; k++) F.push([m, V[k], V[(k + 1) % n]]); }; cap(rings[0], false); cap(rings[rings.length - 1], true); }
    return this.faces(F, crease, col);
  }
  /** Pürüzlü küre (taç, meyve, kaya). wob: yarıçap oynaması, seed: şekil. */
  blob(rx, ry = rx, rz = rx, { detail = 1, wob = 0, seed = 1, kb = 0.6, kt = 1.05 } = {}) {
    const g = ico(detail), o = [];
    for (const p of g.v) { const w = 1 + wob * (Math.sin(p[0] * 5.1 + seed) * Math.sin(p[1] * 4.3 + seed * 2.3) + Math.sin(p[2] * 6.7 + seed * 1.7) * 0.6); o.push(this.v(p[0] * rx * w, p[1] * ry * w, p[2] * rz * w, p[0] / rx, p[1] / ry, p[2] / rz, p[0], p[1], kb + (kt - kb) * (p[1] * 0.5 + 0.5))); }
    for (const t of g.f) this.tri(o[t[0]], o[t[1]], o[t[2]]); return this;
  }
  /** Tek yaprak: konum + dışa yön; gölge normali dışa bakar, böylece taç yumuşak görünür. */
  leaf(x, y, z, nx, ny, nz, len, wid, ang, k = 1) {
    _d.set(nx, ny, nz).normalize(); _a.set(Math.abs(_d.y) > 0.9 ? 1 : 0, Math.abs(_d.y) > 0.9 ? 0 : 1, 0).cross(_d).normalize(); _b.crossVectors(_d, _a);
    const c = Math.cos(ang), s = Math.sin(ang), ax = _a.x * c + _b.x * s, ay = _a.y * c + _b.y * s, az = _a.z * c + _b.z * s, bx = -_a.x * s + _b.x * c, by = -_a.y * s + _b.y * c, bz = -_a.z * s + _b.z * c, n = [_d.x, _d.y, _d.z];
    const i = this.v(x - ax * len, y - ay * len, z - az * len, ...n, 0, 0, k * 0.8); this.v(x - bx * wid, y - by * wid, z - bz * wid, ...n, 0, 0, k); this.v(x + ax * len, y + ay * len, z + az * len, ...n, 0, 0, k * 1.12); this.v(x + bx * wid, y + by * wid, z + bz * wid, ...n, 0, 0, k);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3); return this;
  }
  /** Zemine yakın köşeleri karartır (temas gölgesi). */
  contact(h = 0.35, k = 0.7) { const B = this.buf; for (let i = 0; i < B.p.length / 3; i++) { const t = Math.min(1, Math.max(0, B.p[i * 3 + 1] / h)), m = k + (1 - k) * t; for (let j = 0; j < 3; j++) B.c[i * 3 + j] *= m; } return this; }
  tris() { let n = 0; for (const k in this.bufs) n += this.bufs[k].i.length / 3; return n; }
}

const icoCache = [];
function ico(d) {
  if (icoCache[d]) return icoCache[d]; const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < d; s++) { const m = new Map(), mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!m.has(k)) { m.set(k, v.length); v.push(unit([v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]])); } return m.get(k); }; f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
  return (icoCache[d] = { v, f });
}
function unit(p) { const l = Math.hypot(...p); return p.map(q => q / l); }

/** Sculpt tamponunu batch.geo'nun beklediği geometriye çevirir (doğrusal köşe rengi, metre uv). */
export function toBatchGeometry(B) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); g.setIndex(B.i); return g;
}
/** fx malzemesi için sıkıştırılmış geometri (köşe başına 24 bayt). Renk karekök olarak saklanır. */
export function toFxGeometry(B, uv = false) {
  const n = B.p.length / 3, N = new Int8Array(n * 4), C = new Uint8Array(n * 4), F = new Uint8Array(n * 4), b = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { N[i * 4 + j] = Math.round(B.n[i * 3 + j] * 127); C[i * 4 + j] = b(Math.sqrt(B.c[i * 3 + j])); } C[i * 4 + 3] = 255; for (let j = 0; j < 4; j++) F[i * 4 + j] = b(B.f[i * 4 + j]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aFx', new THREE.BufferAttribute(F, 4, true));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(B.i) : new Uint16Array(B.i), 1)); return g;
}
/** src tamponunu matrisle dönüştürüp dst'ye ekler. */
export function appendBuf(dst, src, matrix) {
  const o = dst.p.length / 3, t = dst.i.length / 3, m3 = new THREE.Matrix3().getNormalMatrix(matrix); if (src.whole) (dst.whole ||= []).push(...src.whole.map(([a, b]) => [a + t, b + t]));
  const m = matrix.elements, q = m3.elements, { p, n, c, f, i: I } = src, { p: P, n: N, c: C, f: F, i: J } = dst;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], nx = n[i], ny = n[i + 1], nz = n[i + 2], a = q[0] * nx + q[3] * ny + q[6] * nz, b = q[1] * nx + q[4] * ny + q[7] * nz, d = q[2] * nx + q[5] * ny + q[8] * nz, l = 1 / (Math.sqrt(a * a + b * b + d * d) || 1);
    P.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); N.push(a * l, b * l, d * l); C.push(c[i], c[i + 1], c[i + 2]);
  }
  for (let i = 0; i < f.length; i++) F.push(f[i]); for (let i = 0; i < I.length; i++) J.push(I[i] + o);
}
export { newBuf };

/** Rüzgâr: aFx.w metre cinsinden genliktir; gölge geçişi de aynı kodu kullanır. at: köşenin evresini belirleyen konum. */
const sway = (fx, at, out) => `if (${fx} > 0.0) {
    vec3 kitP = ${at}; float kitW = sin(uKitTime * 2.6 + kitP.x * 3.1 + kitP.y * 1.3 + kitP.z * 2.3) + 0.45 * sin(uKitTime * 4.3 + kitP.x * 5.2 - kitP.y * 2.1);
    ${out}.z += kitW * ${fx} * 0.7; ${out}.x += kitW * ${fx} * 0.18;
  }`;
const SWAY = `#include <begin_vertex>
  ${sway('aFx.w', 'position', 'transformed')}`;
/** Sürü ağında (swarm.js) köşe veri dokusundan okunur; öteki malzeme kodu aynıdır. */
const swarmVertex = (code, leaf, shade) => code.replace('#include <common>', '#include <common>\n' + SWARM_PARS)
  .replace('#include <uv_vertex>', swarmRead(leaf, !shade) + (leaf ? '\n  vMapUv = (mapTransform * vec3(swUv, 1.0)).xy;' : ''))
  .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = swNrm;')
  .replace('#include <begin_vertex>', `${sway('swFx.w', 'swPos + swAt', 'swPos')}\n  vec3 transformed = swTurn(swQ, swPos) + swAt;`);
/**
 * Kitin malzemesi: köşe rengi + aFx (parlaklık, boyanabilirlik, gece ışıması, rüzgâr). leafMap verilirse yaprak kartı sürümü olur.
 * swarm: durağan ağ yerine sürü ağı (swarm.js) çizer; { uSwarm, uReach } uniformlarıdır.
 * Sis, dünya malzemeleriyle aynı ufuk rengine karışır (materials.js GLSL_HORIZON + SHARED).
 */
export function createFxMaterial(uniforms, leafMap = null, swarm = null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), sh = MAT.SHARED, world = !!(MAT.GLSL_HORIZON && sh); m.name = leafMap ? 'kitYaprak' : 'kitFx';
  if (leafMap) { m.map = leafMap; m.alphaTest = 0.42; m.side = THREE.DoubleSide; } if (world) m.defines = { ...m.defines, JF_WORLD: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, swarm, world ? { uHorizon: sh.uHorizon, uGlow: sh.uGlow, uGlowK: sh.uGlowK, uSunFlat: sh.uSunFlat, uLamps: sh.uLamps, uHeightBox: sh.uHeightBox, uNight: sh.uNight, uBeam: sh.uBeam, uBeamD: sh.uBeamD } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${swarm ? '' : 'attribute vec4 aFx; '}varying vec4 vFx; varying vec3 vJfW; uniform float uKitTime;`)
      .replace('#include <color_vertex>', swarm ? 'vFx = swFx; vColor = vec4(mix(swRgb, swRgb * swTint, swFx.y), 1.0);' : 'vFx = aFx; vColor = vec4(color.rgb * color.rgb, 1.0);')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vJfW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.vertexShader = swarm ? swarmVertex(s.vertexShader, !!leafMap, false) : s.vertexShader.replace('#include <begin_vertex>', SWAY);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec3 vJfW; uniform float uKitGlow;\n' + (world ? MAT.GLSL_HORIZON + MAT.GLSL_BEAM_IN + 'uniform sampler2D uLamps; uniform vec4 uHeightBox; uniform float uNight;\n' : ''))
      .replace('#include <roughnessmap_fragment>', leafMap ? 'float roughnessFactor = 0.8;' : 'float roughnessFactor = mix(0.95, 0.12, vFx.x);')
      .replace('#include <emissivemap_fragment>', `{ float kl = dot(vColor.rgb, vec3(0.3, 0.6, 0.1)); totalEmissiveRadiance += mix(vColor.rgb, vec3(1.7, 0.74, 0.22) * kl, 0.88) * vFx.z * uKitGlow; } // içeriden vuran ampul sarısı` + (world ? `
      if (uNight > 0.01) { // sokak lambasının sıcak havuzu eşyaya ve yaprağa da düşer (bkz. materials.js)
        vec4 kq = texture2D(uLamps, (vJfW.xz - uHeightBox.xy) * uHeightBox.zw); float kh = kq.g * 200.0 - vJfW.y;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(2.0, 1.08, 0.42) * kq.r * uNight * smoothstep(9.5, 2.0, kh) * smoothstep(-1.6, 0.2, kh) * 0.75;
        if (uBeam.w > 0.0) totalEmissiveRadiance += diffuseColor.rgb * bikeBeam(vJfW, uBeam, uBeamD);
      }` : ''));
    if (leafMap) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal *= faceDirection;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 kpx = vMapUv * vec2(textureSize(map, 0)), kdx = dFdx(kpx), kdy = dFdy(kpx); diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + max(0.0, 0.5 * log2(max(dot(kdx, kdx), dot(kdy, kdy)))) * 0.28)); }`);
  };
  m.customProgramCacheKey = () => 'kitFx4' + (leafMap ? 'L' : '') + (swarm ? 'S' : '') + (world ? 'W' : ''); return m;
}
/** Sürünün gölge geçişi: salınan bez ve yaprak kendi gölgesinden ayrılmasın. */
export function createFxDepth(uniforms, leafMap, swarm) {
  const m = new THREE.MeshDepthMaterial(leafMap ? { map: leafMap, alphaTest: 0.42 } : {});
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms, swarm); s.vertexShader = swarmVertex(s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uKitTime;'), !!leafMap, true); };
  m.customProgramCacheKey = () => 'kitDepth3' + (leafMap ? 'L' : ''); return m;
}
/** Gece katsayısı 0..1 (environment.js yazar). */
export const nightK = () => MAT.SHARED?.uNight?.value ?? 0;
/** Tekil ağlar (tabelalar) için dünya sisiyle uyumlu malzeme. */
export const worldWrap = (m, o) => (MAT.worldMaterial ? MAT.worldMaterial(m, o) : m);
