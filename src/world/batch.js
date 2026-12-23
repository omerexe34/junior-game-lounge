import * as THREE from 'three';
import { STEPS, LodSet, pixelOf, sortByWidth, triWidths } from './lod.js';
import { tiledMeshes } from './lite-batch.js';
import { CLOSE, FARAWAY, NEARBY } from './weave.js';
import { phonePath } from './materials.js';
import { linear } from './tint.js';
/**
 * Durağan geometriyi 64 m'lik parçalarda toplar (az çizim çağrısı, görüş dışı eleme). Doku dizisindeki bütün malzemeler
 * tek ağa iner (materials.js 'uber': katman numarası köşe renginin alfasında); cam ve ışıyan yüzey gibi özel olanlar ayrı kalır.
 * Ayrıntı kademeleri: lod.js. Köşe 28 bayttır (konum f32x3, normal i8x4, uv f32x2, renk+katman u8x4).
 * Bütün UV'ler METRE cinsindendir: 1 uv = 1 m. Doku ölçeği malzemenin içindedir.
 * Malzeme anahtarları: world/materials.js. Renk: köşe rengi, dokuyu çarpar ('#fff' = değişmez).
 */
const CHUNK = 64, BAND = { cokyakin: CLOSE, yakin: NEARBY, uzak: FARAWAY, hep: 1e5 };
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
/** Özniteliğin düz dizisi; paketlenmiş ya da iç içe olan açılır. */
function plain(a, n) {
  if (!a) return null; if (a.array instanceof Float32Array && a.itemSize === n && !a.isInterleavedBufferAttribute) return a.array;
  const out = new Float64Array(a.count * n); for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) out[k * n + j] = a.getComponent(k, j); return out;
}
/** three'nin computeVertexNormals hesabı, ara nesneler olmadan. */
function vertexNormals(P, I) {
  const N = new Float32Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, cx = P[c] - P[b], cy = P[c + 1] - P[b + 1], cz = P[c + 2] - P[b + 2], ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2], x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  for (let i = 0; i < N.length; i += 3) { const x = N[i], y = N[i + 1], z = N[i + 2], l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); N[i] = x * l; N[i + 1] = y * l; N[i + 2] = z * l; } return N;
}
export class Batch {
  /** cell: parça boyu (m). range: verilirse ağ, kameraya bu uzaklıktan sonra gizlenir. */
  constructor(cell = CHUNK, range = Infinity) {
    this.bins = new Map(); this.quick = new Map(); this.cell = cell; // quick: malzeme → sayı anahtarlı kutular (dörtgen başına yazı birleştirmemek için)
     this.range = range; this.lod = new LodSet(); this.stretch = phonePath() ? 1.7 : 3; // uzun ince çizginin genişliği en çok bu kat sayılır (triWidths)
    this.lit = null; // [x, y, z] verilirse sonraki dörtgenler o yöne bakıyormuş gibi aydınlanır
    this.band = null; // 'yakin' | 'uzak': sonraki yüzler yalnız o yanda çizilir (merdiven basamağı, pencere boşluklu duvar ve uzakta yerlerini tutan sade yüzler), 'hep': incelse de düşmez, 'cokyakin': yalnız yakın karolarda. Yalnız telefon yolu (lite-batch.js)
  }
  _bin(mat, x, z, noShadow, strip = false) {
    const X = Math.floor(x / this.cell), Z = Math.floor(z / this.cell), q = ((X + 4096) * 8192 + Z + 4096) * 4 + (noShadow ? 2 : 0) + (strip ? 1 : 0); let L = this.quick.get(mat); if (!L) this.quick.set(mat, L = new Map()); let b = L.get(q); if (b) return b;
    const cell = X + '|' + Z + (noShadow ? '|n' : '') + (strip ? '|s' : ''); L.set(q, b = { mat, cell, noShadow, strip, p: [], n: [], u: [], c: [], i: [], w: [], far: [], parts: [] }); this.bins.set(mat + '|' + cell, b); return b;
  }
  /** Dörtgen: a,b,c,d dışarıdan bakınca saat yönünün TERSİ [x,y,z]. uv verilmezse metre cinsinden üretilir. */
  quad(a, b, c, d, mat, color = '#fff', uv = null, noShadow = false) {
    const B = this._bin(mat, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2, noShadow), o = B.p.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    _n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize();
    const W = Math.hypot(ux, uy, uz), H = Math.hypot(vx, vy, vz), W2 = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
    const o0 = Math.abs(_n.y) > 0.7 ? a[0] : (Math.abs(_n.x) > Math.abs(_n.z) ? a[2] : a[0]), o1 = Math.abs(_n.y) > 0.7 ? a[2] : a[1];
    uv = uv || [o0, o1, o0 + W, o1, o0 + W2, o1 + H, o0, o1 + H];
    if (this.lit) _n.fromArray(this.lit);
    B.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]); for (let k = 0; k < 4; k++) B.n.push(_n.x, _n.y, _n.z); for (let k = 0; k < 8; k++) B.u.push(uv[k]);
    const t = linear(color); for (let k = 0; k < 4; k++) B.c.push(t[0], t[1], t[2]); B.i.push(o, o + 1, o + 2, o, o + 2, o + 3); const wm = (W + W2) / 2, w = Math.min(wm, H) * Math.min(this.stretch, Math.max(1, Math.max(wm, H) / 0.6)) * (mat === 'step' ? 8 : 1), q = this.band ? BAND[this.band] : w; B.w.push(q, q);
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
    const e = matrix.elements, B = this._bin(mat, e[12], e[14], noShadow), o = B.p.length / 3, i0 = B.i.length, count = g.attributes.position.count, P = plain(g.attributes.position, 3), N = plain(g.attributes.normal, 3), U = plain(g.attributes.uv, 2), C = plain(g.attributes.color, 3);
    const q = _m3.getNormalMatrix(matrix).elements, t = linear(color);
    for (let k = 0; k < count; k++) {
      const j = k * 3, x = P[j], y = P[j + 1], z = P[j + 2], nx = N[j], ny = N[j + 1], nz = N[j + 2], a = q[0] * nx + q[3] * ny + q[6] * nz, b = q[1] * nx + q[4] * ny + q[7] * nz, d = q[2] * nx + q[5] * ny + q[8] * nz, l = 1 / (Math.sqrt(a * a + b * b + d * d) || 1);
      B.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); B.n.push(a * l, b * l, d * l);
      U ? B.u.push(U[k * 2], U[k * 2 + 1]) : B.u.push(0, 0); C ? B.c.push(t[0] * C[j], t[1] * C[j + 1], t[2] * C[j + 2]) : B.c.push(t[0], t[1], t[2]);
    }
    if (g.index) for (let k = 0, I = g.index.array; k < I.length; k++) B.i.push(o + I[k]); else for (let k = 0; k < count; k++) B.i.push(o + k);
    for (const w of triWidths(B.p, i0 ? B.i.slice(i0) : B.i, 1, this.stretch)) B.w.push(this.band ? BAND[this.band] : w);
  }
  /** Dünya koordinatlı üçgen ağ; ground.addSurface ile aynı dizileri alır. colors isteğe bağlı [r,g,b,...]. far: aynı köşelerle uzak sürümün dizinleri. soft: köşe başına [nx,ny,nz,pay], normal bu yöne pay kadar çevrilir. */
  surface(positions, indices, uvs, mat, color = '#fff', colors = null, far = null, soft = null) {
    const B = this._bin(mat, positions[0], positions[2], false, !!far), o = B.p.length / 3, n = positions.length / 3, t = linear(color), N = vertexNormals(new Float32Array(positions), indices);
    if (soft) for (let k = 0; k < n; k++) { const w = soft[k * 4 + 3]; if (w) _n.fromArray(N, k * 3).lerp(_v.fromArray(soft, k * 4), w).normalize().toArray(N, k * 3); }
    for (let k = 0; k < n * 3; k++) { B.p.push(positions[k]); B.n.push(N[k]); } for (let k = 0; k < uvs.length; k++) B.u.push(uvs[k]);
    for (let k = 0; k < n; k++) colors ? B.c.push(t[0] * colors[k * 3], t[1] * colors[k * 3 + 1], t[2] * colors[k * 3 + 2]) : B.c.push(t[0], t[1], t[2]);
    const i0 = B.i.length, f0 = B.far.length; for (const i of indices) B.i.push(o + i);
    if (far) { for (const i of far) B.far.push(o + i); B.parts.push([i0, B.i.length, f0, B.far.length]); } else for (const w of triWidths(positions, indices, 1, this.stretch)) B.w.push(this.band ? BAND[this.band] : w * (mat === 'step' ? 8 : 1));
  }
  /** Toplananları sahneye ekler. quality.level kademe eşiğini belirler. Dönen grubun ready alanı: telefonda ağlar ayrı işçide örülür, çizimden önce beklenir. */
  flush(scene, mats, quality = null) {
    const root = new THREE.Group(), px = pixelOf(quality), groups = new Map(), uber = mats.uber, layers = uber?.userData.layers || {}, phone = uber?.userData.phone, tiled = []; root.name = 'statik';
    for (const b of this.bins.values()) {
      if (!(b.mat in layers) && !mats[b.mat]) throw new Error('Bilinmeyen malzeme: ' + b.mat); if (!b.i.length) continue; if (phone && b.mat in layers) { tiled.push(b); continue; }
      const k = (b.mat in layers ? '*' : b.mat) + '|' + b.cell; let G = groups.get(k); if (!G) groups.set(k, G = []); G.push(b);
    }
    root.ready = tiled.length ? tiledMeshes(root, tiled, { layers, wrap: phone.wrap, level: quality?.level, range: this.range, cell: this.cell, material: uber, scene }) : null; // telefon yolu
    for (const G of groups.values()) {
      const one = G[0].mat in layers, m = one ? uber : mats[G[0].mat]; let nv = 0, ni = 0, nf = 0; for (const b of G) { nv += b.p.length / 3; ni += b.i.length; nf += b.far.length; }
      const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), C = one ? new Uint8Array(nv * 4) : new Float32Array(nv * 3), I = new Uint32Array(ni), F = new Uint32Array(nf), W = new Float32Array(ni / 3); let o = 0, oi = 0, of = 0;
      for (const b of G) {
        const n = b.p.length / 3; P.set(b.p, o * 3); U.set(b.u, o * 2); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) N[(o + i) * 4 + j] = Math.round(b.n[i * 3 + j] * 127);
        if (one) { const l = layers[b.mat]; for (let i = 0; i < n; i++) { const q = (o + i) * 4; for (let j = 0; j < 3; j++) C[q + j] = Math.min(255, Math.round(Math.sqrt(b.c[i * 3 + j] / 1.5) * 255)); C[q + 3] = l; } } else C.set(b.c, o * 3);
        for (let i = 0; i < b.i.length; i++) I[oi + i] = b.i[i] + o; for (let i = 0; i < b.far.length; i++) F[of + i] = b.far[i] + o; if (!b.strip) W.set(b.w, oi / 3); o += n; oi += b.i.length; of += b.far.length;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, one ? 4 : 3, one));
      let ranges; const steps = G[0].strip ? [0, STRIP_FAR] : STEPS;
      if (G[0].strip) { const A = new (nv > 65535 ? Uint32Array : Uint16Array)(ni + nf); A.set(I); A.set(F, ni); g.setIndex(new THREE.BufferAttribute(A, 1)); ranges = [[0, ni], [ni, nf]]; }
      else { const q = sortByWidth(I, W, nv, px); g.setIndex(new THREE.BufferAttribute(q.index, 1)); ranges = q.counts.map(c => [0, c]); }
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = !G[0].noShadow && !m.transparent; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = m.name; root.add(mesh);
      this.lod.add(mesh, ranges, { steps, range: this.range, shadow: G[0].strip ? 0 : 3, farShadow: G[0].strip ? 1 : 6 });
    }
    this.bins.clear(); scene.add(root); return root;
  }
}
/** Hat ve yol şeritleri bu uzaklıktan sonra seyrek ızgaraya geçer (m). */
const STRIP_FAR = 120;
