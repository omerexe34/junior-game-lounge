import * as THREE from 'three';
import { Pile, once } from '../core/release.js';
import { STEPS, LodSet, pixelOf, sortByWidth, triWidths } from './lod.js';
import { tiledMeshes, wovenMeshes } from './lite-batch.js';
import { keep } from './pismis.js';
import { CLOSE, FARAWAY, FULL, MIDDLE, NEARBY } from './weave.js';
import { phonePath } from './materials.js';
import { linear, tint8 } from './tint.js';
/**
 * Durağan geometriyi 64 m'lik parçalarda toplar (az çizim çağrısı, görüş dışı eleme). Doku dizisindeki bütün malzemeler
 * tek ağa iner (materials.js 'uber': katman numarası köşe renginin alfasında); cam ve ışıyan yüzey gibi özel olanlar ayrı kalır.
 * Ayrıntı kademeleri: lod.js. Köşe 28 bayttır (konum f32x3, normal i8x4, uv f32x2, renk+katman u8x4).
 * Toplanan köşeler tipli kutularda durur (core/release.js Pile): normal ×127 tam sayı, ötekiler f32. flush() kutuları boşaltır, Batch bir daha kullanılmaz.
 * Bütün UV'ler METRE cinsindendir: 1 uv = 1 m. Doku ölçeği malzemenin içindedir.
 * Malzeme anahtarları: world/materials.js. Renk: köşe rengi, dokuyu çarpar ('#fff' = değişmez).
 */
const CHUNK = 64, BAND = { cokyakin: CLOSE, yakin: NEARBY, tam: FULL, orta: MIDDLE, uzak: FARAWAY, hep: 1e5 };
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
    this.band = null; // 'yakin' | 'uzak': sonraki yüzler yalnız o yanda çizilir (merdiven basamağı, pencere boşluklu duvar ve uzakta yerlerini tutan sade yüzler), 'hep': incelse de düşmez, 'cokyakin': yalnız yakın karolarda, 'tam' + 'orta': yakınlık bandının ayrıntılı ve sade yarısı (weave.js)
    this.bands = !!phonePath(); // bantları yalnız telefon yolu (lite-batch.js) bilir: ötekinde yüzler tek hâliyle çizilir
  }
  _bin(mat, x, z, noShadow, strip = false) {
    const X = Math.floor(x / this.cell), Z = Math.floor(z / this.cell), q = ((X + 4096) * 8192 + Z + 4096) * 4 + (noShadow ? 2 : 0) + (strip ? 1 : 0); let L = this.quick.get(mat); if (!L) this.quick.set(mat, L = new Map()); let b = L.get(q); if (b) return b;
    const cell = X + '|' + Z + (noShadow ? '|n' : '') + (strip ? '|s' : ''); L.set(q, b = { mat, cell, noShadow, strip, p: new Pile(Float32Array), n: new Pile(Int8Array), u: new Pile(Float32Array), c: new Pile(Float32Array), i: new Pile(Uint32Array), w: new Pile(Float32Array), far: new Pile(Uint32Array), parts: [] }); this.bins.set(mat + '|' + cell, b); return b;
  }
  /** Dörtgen: a,b,c,d dışarıdan bakınca saat yönünün TERSİ [x,y,z]. uv verilmezse metre cinsinden üretilir. tones: köşe başına doğrusal [r, g, b] (12 sayı), color'ın yerine geçer. */
  quad(a, b, c, d, mat, color = '#fff', uv = null, noShadow = false, tones = null) {
    const B = this._bin(mat, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2, noShadow), o = B.p.n / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    _n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize();
    const W = Math.hypot(ux, uy, uz), H = Math.hypot(vx, vy, vz), W2 = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
    const o0 = Math.abs(_n.y) > 0.7 ? a[0] : (Math.abs(_n.x) > Math.abs(_n.z) ? a[2] : a[0]), o1 = Math.abs(_n.y) > 0.7 ? a[2] : a[1];
    uv = uv || [o0, o1, o0 + W, o1, o0 + W2, o1 + H, o0, o1 + H];
    if (this.lit) _n.fromArray(this.lit);
    const t = linear(color), p0 = B.p.add(12), n0 = B.n.add(12), c0 = B.c.add(12), i0 = B.i.add(6), P = B.p.a, N = B.n.a, C = B.c.a, I = B.i.a, x = Math.round(_n.x * 127), y = Math.round(_n.y * 127), z = Math.round(_n.z * 127);
    for (let k = 0; k < 3; k++) { P[p0 + k] = a[k]; P[p0 + 3 + k] = b[k]; P[p0 + 6 + k] = c[k]; P[p0 + 9 + k] = d[k]; } B.u.put(uv);
    for (let k = 0; k < 12; k += 3) { N[n0 + k] = x; N[n0 + k + 1] = y; N[n0 + k + 2] = z; if (tones) { C[c0 + k] = tones[k]; C[c0 + k + 1] = tones[k + 1]; C[c0 + k + 2] = tones[k + 2]; } else { C[c0 + k] = t[0]; C[c0 + k + 1] = t[1]; C[c0 + k + 2] = t[2]; } }
    I[i0] = I[i0 + 3] = o; I[i0 + 1] = o + 1; I[i0 + 2] = I[i0 + 4] = o + 2; I[i0 + 5] = o + 3; const wm = (W + W2) / 2, w = Math.min(wm, H) * Math.min(this.stretch, Math.max(1, Math.max(wm, H) / 0.6)) * (mat === 'step' ? 8 : 1), w0 = B.w.add(2); B.w.a[w0] = B.w.a[w0 + 1] = this.band ? BAND[this.band] : w;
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
    const e = matrix.elements, B = this._bin(mat, e[12], e[14], noShadow), o = B.p.n / 3, count = g.attributes.position.count, p0 = B.p.add(count * 3), n0 = B.n.add(count * 3), u0 = B.u.add(count * 2), c0 = B.c.add(count * 3), BP = B.p.a, BN = B.n.a, BU = B.u.a, BC = B.c.a, P = plain(g.attributes.position, 3), N = plain(g.attributes.normal, 3), U = plain(g.attributes.uv, 2), C = plain(g.attributes.color, 3);
    const q = _m3.getNormalMatrix(matrix).elements, t = linear(color);
    for (let k = 0; k < count; k++) {
      const j = k * 3, x = P[j], y = P[j + 1], z = P[j + 2], nx = N[j], ny = N[j + 1], nz = N[j + 2], a = q[0] * nx + q[3] * ny + q[6] * nz, b = q[1] * nx + q[4] * ny + q[7] * nz, d = q[2] * nx + q[5] * ny + q[8] * nz, l = 1 / (Math.sqrt(a * a + b * b + d * d) || 1);
      BP[p0 + j] = e[0] * x + e[4] * y + e[8] * z + e[12]; BP[p0 + j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; BP[p0 + j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; BN[n0 + j] = Math.round(a * l * 127); BN[n0 + j + 1] = Math.round(b * l * 127); BN[n0 + j + 2] = Math.round(d * l * 127);
      if (U) { BU[u0 + k * 2] = U[k * 2]; BU[u0 + k * 2 + 1] = U[k * 2 + 1]; } for (let q = 0; q < 3; q++) BC[c0 + j + q] = C ? t[q] * C[j + q] : t[q];
    }
    const I = g.index?.array, ni = I ? I.length : count, i0 = B.i.add(ni), BI = B.i.a; for (let k = 0; k < ni; k++) BI[i0 + k] = o + (I ? I[k] : k); this._widths(B, BP, BI.subarray(i0, i0 + ni));
  }
  /** Üçgen genişliklerini (lod.js) kutuya ekler; band seçiliyse onun imini. k: çarpan. */
  _widths(B, pos, idx, k = 1) { const n = idx.length / 3, o = B.w.add(n), W = B.w.a; if (this.band) return void W.fill(BAND[this.band], o, o + n); const w = triWidths(pos, idx, 1, this.stretch); for (let i = 0; i < n; i++) W[o + i] = w[i] * k; }
  /** Dünya koordinatlı üçgen ağ; ground.addSurface ile aynı dizileri alır. colors isteğe bağlı [r,g,b,...]. far: aynı köşelerle uzak sürümün dizinleri. soft: köşe başına [nx,ny,nz,pay], normal bu yöne pay kadar çevrilir. */
  surface(positions, indices, uvs, mat, color = '#fff', colors = null, far = null, soft = null) {
    const B = this._bin(mat, positions[0], positions[2], false, !!far), o = B.p.n / 3, n = positions.length / 3, t = linear(color), N = vertexNormals(new Float32Array(positions), indices);
    if (soft) for (let k = 0; k < n; k++) { const w = soft[k * 4 + 3]; if (w) _n.fromArray(N, k * 3).lerp(_v.fromArray(soft, k * 4), w).normalize().toArray(N, k * 3); }
    const n0 = B.n.add(n * 3), c0 = B.c.add(n * 3), BN = B.n.a, BC = B.c.a, add = (pile, list) => { const at = pile.add(list.length), a = pile.a; for (let k = 0; k < list.length; k++) a[at + k] = o + list[k]; return at; }; B.p.put(positions); B.u.put(uvs);
    for (let k = 0; k < n * 3; k++) { BN[n0 + k] = Math.round(N[k] * 127); BC[c0 + k] = colors ? t[k % 3] * colors[k] : t[k % 3]; }
    const i0 = add(B.i, indices); if (far) { const f0 = add(B.far, far); B.parts.push([i0, B.i.n, f0, B.far.n]); } else this._widths(B, positions, indices, mat === 'step' ? 8 : 1);
  }
  /**
   * Toplananları sahneye ekler. quality.level kademe eşiğini belirler. Dönen grubun ready alanı: telefonda ağlar ayrı işçide örülür, çizimden önce beklenir.
   * name: sahnedeki ve pişmiş dünyadaki (pismis.js) adı. hot: o paket; verilirse ağlar hazırdır, Batch'e hiçbir şey konmamıştır.
   */
  flush(scene, mats, quality = null, name = 'statik', hot = null) {
    const root = new THREE.Group(), px = pixelOf(quality), groups = new Map(), uber = mats.uber, layers = uber?.userData.layers || {}, phone = uber?.userData.phone, tiled = []; root.name = name; root.ready = null;
    if (hot) { for (const q of hot['ek-' + name]) this._mesh(root, q, mats); wovenMeshes(root, hot['yapi-' + name] || [], uber, scene); scene.add(root); return root; }
    for (const b of this.bins.values()) {
      if (!(b.mat in layers) && !mats[b.mat]) throw new Error('Bilinmeyen malzeme: ' + b.mat); if (!b.i.n) continue; if (phone && b.mat in layers) { tiled.push(b); continue; }
      const k = (b.mat in layers ? '*' : b.mat) + '|' + b.cell; let G = groups.get(k); if (!G) groups.set(k, G = []); G.push(b);
    }
    if (tiled.length) root.ready = tiledMeshes(root, tiled, { layers, wrap: phone.wrap, level: quality?.level, range: this.range, cell: this.cell, material: uber, scene, label: 'yapi-' + name }); const plain = []; // telefon yolu
    for (const G of groups.values()) {
      const one = G[0].mat in layers; let nv = 0, ni = 0, nf = 0; for (const b of G) { nv += b.p.n / 3; ni += b.i.n; nf += b.far.n; }
      const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), C = one ? new Uint8Array(nv * 4) : new Float32Array(nv * 3), I = new Uint32Array(ni), F = new Uint32Array(nf), W = new Float32Array(ni / 3); let o = 0, oi = 0, of = 0;
      for (const b of G) {
        const n = b.p.n / 3, bn = b.n.a, bc = b.c.a, bi = b.i.a, bf = b.far.a, l = one ? layers[b.mat] : 0; P.set(b.p.all, o * 3); U.set(b.u.all, o * 2); if (!one) C.set(b.c.all, o * 3);
        for (let i = 0; i < n; i++) { const q = (o + i) * 4; for (let j = 0; j < 3; j++) { N[q + j] = bn[i * 3 + j]; if (one) C[q + j] = tint8(bc[i * 3 + j]); } if (one) C[q + 3] = l; }
        for (let i = 0; i < b.i.n; i++) I[oi + i] = bi[i] + o; for (let i = 0; i < b.far.n; i++) F[of + i] = bf[i] + o; if (!b.strip) W.set(b.w.all, oi / 3); o += n; oi += b.i.n; of += b.far.n; for (const k of ['p', 'n', 'u', 'c', 'i', 'w', 'far']) b[k].free();
      }
      const q = { mat: one ? null : G[0].mat, noShadow: G[0].noShadow, strip: G[0].strip, position: P, normal: N, uv: U, color: C };
      if (q.strip) { const A = q.index = new (nv > 65535 ? Uint32Array : Uint16Array)(ni + nf); A.set(I); A.set(F, ni); q.ranges = [[0, ni], [ni, nf]]; } else { const w = sortByWidth(I, W, nv, px); q.index = w.index; q.ranges = w.counts.map(c => [0, c]); }
      plain.push(q);
    }
    for (const q of keep('ek-' + name, plain)) this._mesh(root, q, mats);
    this.bins.clear(); this.quick.clear(); scene.add(root); return root; // ikisi de aynı kutuları tutar: biri kalsa 50 MB çöpe gitmezdi
  }
  /** Karolu olmayan ağ (cam, ışıyan yüzey; masaüstünde hepsi). mat null: doku dizisinin ortak malzemesi. */
  _mesh(root, { mat, noShadow, strip, position, normal, uv, color, index, ranges }, mats) {
    const g = new THREE.BufferGeometry(), m = mat ? mats[mat] : mats.uber; for (const [k, a, n, unit] of [['position', position, 3], ['normal', normal, 4, true], ['uv', uv, 2], ['color', color, mat ? 3 : 4, !mat]]) g.setAttribute(k, new THREE.BufferAttribute(a, n, !!unit)); g.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = !noShadow && !m.transparent; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = m.name; root.add(mesh);
    once(g); this.lod.add(mesh, ranges, { steps: strip ? [0, STRIP_FAR] : STEPS, range: this.range, shadow: strip ? 0 : 3, farShadow: strip ? 1 : 6 });
  }
}
/** Hat ve yol şeritleri bu uzaklıktan sonra seyrek ızgaraya geçer (m). */
const STRIP_FAR = 120;
