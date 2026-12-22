import * as THREE from 'three';
/**
 * Durağan geometriyi malzeme + 64 m'lik parça bazında tek ağda toplar (az çizim çağrısı, görüş dışı eleme).
 * Bütün UV'ler METRE cinsindendir: 1 uv = 1 m. Doku ölçeği malzemenin içindedir.
 * Malzeme anahtarları: world/materials.js. Renk: köşe rengi, dokuyu çarpar ('#fff' = değişmez).
 */
const CHUNK = 64;
const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
export class Batch {
  constructor() { this.bins = new Map(); }
  _bin(mat, x, z, noShadow) {
    const k = mat + '|' + Math.floor(x / CHUNK) + '|' + Math.floor(z / CHUNK) + (noShadow ? '|n' : ''); let b = this.bins.get(k);
    if (!b) this.bins.set(k, b = { mat, noShadow, p: [], n: [], u: [], c: [], i: [] }); return b;
  }
  /** Dörtgen: a,b,c,d dışarıdan bakınca saat yönünün TERSİ [x,y,z]. uv verilmezse metre cinsinden üretilir. */
  quad(a, b, c, d, mat, color = '#fff', uv = null, noShadow = false) {
    const B = this._bin(mat, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2, noShadow), o = B.p.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    _n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize();
    const W = Math.hypot(ux, uy, uz), H = Math.hypot(vx, vy, vz), W2 = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
    const o0 = Math.abs(_n.y) > 0.7 ? a[0] : (Math.abs(_n.x) > Math.abs(_n.z) ? a[2] : a[0]), o1 = Math.abs(_n.y) > 0.7 ? a[2] : a[1];
    uv = uv || [o0, o1, o0 + W, o1, o0 + W2, o1 + H, o0, o1 + H];
    B.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) B.n.push(_n.x, _n.y, _n.z); B.u.push(...uv);
    _c.set(color); for (let k = 0; k < 4; k++) B.c.push(_c.r, _c.g, _c.b); B.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** Eksenleri yaw ile dönmüş kutu. y0 taban, y1 tepe. top/side/bottom için ayrı malzeme verilebilir; false = çizme. */
  box({ x, z, w, d, y0, y1, yaw = 0, mat = 'plaster', color = '#fff', top = mat, topColor = color, bottom = false, noShadow = false }) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c], a = w / 2, b = d / 2;
    if (mat) {
      this.quad(P(-a, y0, b), P(a, y0, b), P(a, y1, b), P(-a, y1, b), mat, color, null, noShadow); this.quad(P(a, y0, -b), P(-a, y0, -b), P(-a, y1, -b), P(a, y1, -b), mat, color, null, noShadow);
      this.quad(P(a, y0, b), P(a, y0, -b), P(a, y1, -b), P(a, y1, b), mat, color, null, noShadow); this.quad(P(-a, y0, -b), P(-a, y0, b), P(-a, y1, b), P(-a, y1, -b), mat, color, null, noShadow);
    }
    if (top) this.quad(P(-a, y1, b), P(a, y1, b), P(a, y1, -b), P(-a, y1, -b), top, topColor, null, noShadow);
    if (bottom) this.quad(P(-a, y0, -b), P(a, y0, -b), P(a, y0, b), P(-a, y0, b), bottom === true ? mat : bottom, color, null, noShadow);
  }
  /** Herhangi bir BufferGeometry. matrix: THREE.Matrix4. UV yoksa 0 yazılır. */
  geo(g, mat, matrix, color = '#fff', noShadow = false) {
    const e = matrix.elements, B = this._bin(mat, e[12], e[14], noShadow), o = B.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
    _m3.getNormalMatrix(matrix); _c.set(color);
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(matrix); B.p.push(_v.x, _v.y, _v.z); _n.fromBufferAttribute(N, k).applyMatrix3(_m3).normalize(); B.n.push(_n.x, _n.y, _n.z);
      B.u.push(U ? U.getX(k) : 0, U ? U.getY(k) : 0); C ? B.c.push(_c.r * C.getX(k), _c.g * C.getY(k), _c.b * C.getZ(k)) : B.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) B.i.push(o + g.index.getX(k)); else for (let k = 0; k < P.count; k++) B.i.push(o + k);
  }
  /** Dünya koordinatlı üçgen ağ; ground.addSurface ile aynı dizileri alır. colors isteğe bağlı [r,g,b,...]. */
  surface(positions, indices, uvs, mat, color = '#fff', colors = null) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setIndex(indices); g.computeVertexNormals();
    const T = new THREE.Matrix4(); // parça anahtarı için ilk köşeyi kullan
    const B = this._bin(mat, positions[0], positions[2], false), o = B.p.length / 3; _c.set(color); const N = g.attributes.normal.array;
    for (let k = 0; k < positions.length; k++) { B.p.push(positions[k]); B.n.push(N[k]); } for (const u of uvs) B.u.push(u);
    for (let k = 0; k < positions.length / 3; k++) colors ? B.c.push(_c.r * colors[k * 3], _c.g * colors[k * 3 + 1], _c.b * colors[k * 3 + 2]) : B.c.push(_c.r, _c.g, _c.b);
    for (const i of indices) B.i.push(o + i); void T;
  }
  /** Toplananları sahneye ekler. */
  flush(scene, mats) {
    const root = new THREE.Group(); root.name = 'statik';
    for (const b of this.bins.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
      const m = mats[b.mat]; if (!m) throw new Error('Bilinmeyen malzeme: ' + b.mat);
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = !b.noShadow && !m.transparent; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; root.add(mesh);
    }
    this.bins.clear(); scene.add(root); return root;
  }
}
