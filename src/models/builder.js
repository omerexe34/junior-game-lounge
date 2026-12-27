/**
 * Model birleştirici: paketteki parçaları (pack.js) ve JS'te üretilen ağları tek geometride toplar.
 * Köşe düzeni (24 bayt): position i16x4 (±SCALE m), normal i16x2 (sekizyüzlü), aMix u8x4 (malzeme, gölge, kemik, esneme payı), aUv u16x2 (çıkartma atlası).
 */
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { finish } from '../core/slice.js';

export const SCALE = 1.5;
const Q = 32767 / SCALE, CHUNK = 3000, ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; // CHUNK: bir seferde yazılan köşe
const cl = x => (x < -32767 ? -32767 : x > 32767 ? 32767 : Math.round(x));

/** Birim normali sekizyüzlü kodlar. */
function oct(out, at, x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s;
  if (z < 0) { const a = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1), b = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1); u = a; v = b; }
  out[at] = Math.round(u * 32767); out[at + 1] = Math.round(v * 32767);
}

const grow = (a, n) => { const b = new a.constructor(n); b.set(a); return b; };
/** JS'te üretilen ağ: doldukça iki katına çıkan düz diziler (nv köşe, ni dizin). Yardımcılar yüzleri dışa dönük sarar. */
export class Soup {
  constructor(n = 256) { this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3); this.a = new Float32Array(n); this.uv = new Float32Array(n * 2); this.m = new Uint8Array(n); this.i = new Uint32Array(n * 6); this.w = null; this.nv = this.ni = this.mat = 0; this.ao = 1; }
  fit(n) { this.p = grow(this.p, n * 3); this.n = grow(this.n, n * 3); this.a = grow(this.a, n); this.uv = grow(this.uv, n * 2); this.m = grow(this.m, n); }
  v(x, y, z, nx, ny, nz, ao = 1, u = 0, w = 0) {
    const k = this.nv++, a = k * 3; if (k >= this.m.length) this.fit(k * 2); const { p, n, uv } = this; p[a] = x; p[a + 1] = y; p[a + 2] = z; n[a] = nx; n[a + 1] = ny; n[a + 2] = nz; this.a[k] = ao * this.ao; uv[k * 2] = u; uv[k * 2 + 1] = w; this.m[k] = this.mat; return k;
  }
  tri(a, b, c) { let k = this.ni; if (k + 3 > this.i.length) this.i = grow(this.i, k * 2 + 6); const I = this.i; I[k++] = a; I[k++] = b; I[k++] = c; this.ni = k; }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Fazla yeri bırakır (saklanacak ağlar için). */
  trim() { const { nv, ni } = this; this.p = this.p.slice(0, nv * 3); this.n = this.n.slice(0, nv * 3); this.a = this.a.slice(0, nv); this.uv = this.uv.slice(0, nv * 2); this.m = this.m.slice(0, nv); this.i = this.i.slice(0, ni); return this; }
  /**
   * x ekseni çevresinde torna. prof: [[x, r, nx, nr, ao, u?]...] sıralı noktalar; aynı noktayı iki farklı normalle vermek keskin köşe yapar (null ara koparır).
   * uv(k, a): isteğe bağlı doku (k profil sırası, a 0..1 çevre).
   */
  lathe(prof, seg, { cy = 0, cz = 0, uv = null, a0 = 0 } = {}) {
    const rows = []; for (let s = 0; s <= seg; s++) { const a = a0 + s / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), row = []; for (let k = 0; k < prof.length; k++) { const q = prof[k]; if (!q) { row.push(-1); continue; } const t = uv ? uv(k, s / seg) : null; row.push(this.v(q[0], cy + d * q[1], cz + c * q[1], q[2], d * q[3], c * q[3], q[4] ?? 1, t ? t[0] : 0, t ? t[1] : 0)); } rows.push(row); }
    for (let s = 0; s < seg; s++) for (let k = 0; k + 1 < prof.length; k++) { const A = rows[s], B = rows[s + 1]; if (A[k] < 0 || A[k + 1] < 0) continue; this.face(A[k], B[k], B[k + 1], A[k + 1]); }
  }
  /** Dörtgeni köşe normallerine göre doğru yöne sarar. */
  face(a, b, c, d) {
    const p = this.p, n = this.n, A = a * 3, B = b * 3, C = c * 3, D = d * 3, ux = p[C] - p[A], uy = p[C + 1] - p[A + 1], uz = p[C + 2] - p[A + 2], vx = p[D] - p[B], vy = p[D + 1] - p[B + 1], vz = p[D + 2] - p[B + 2];
    const k = (uy * vz - uz * vy) * (n[A] + n[C]) + (uz * vx - ux * vz) * (n[A + 1] + n[C + 1]) + (ux * vy - uy * vx) * (n[A + 2] + n[C + 2]); if (k >= 0) this.quad(a, b, c, d); else this.quad(a, d, c, b);
  }
  /** Çubuk: a -> b, yarıçap r (uçta r1). sides kenarlı. */
  rod(a, b, r, r1 = r, sides = 6, { caps = false, ao = 1 } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, w = d.map(v => v / L), ref = Math.abs(w[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]; let u = [ref[1] * w[2] - ref[2] * w[1], ref[2] * w[0] - ref[0] * w[2], ref[0] * w[1] - ref[1] * w[0]]; const ul = Math.hypot(...u); u = u.map(v => v / ul); const t = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], A = [], B = [];
    for (let i = 0; i < sides; i++) { const c = Math.cos(i / sides * 6.2831853), s = Math.sin(i / sides * 6.2831853), n = [u[0] * c + t[0] * s, u[1] * c + t[1] * s, u[2] * c + t[2] * s]; A.push(this.v(a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r, ...n, ao)); B.push(this.v(b[0] + n[0] * r1, b[1] + n[1] * r1, b[2] + n[2] * r1, ...n, ao)); }
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.quad(A[i], A[j], B[j], B[i]); }
    if (caps) for (const [c, R, s] of [[a, A, -1], [b, B, 1]]) { const n = w.map(v => v * s), k = R.map(i => this.v(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2], ...n, ao)), m = this.v(...c, ...n, ao); for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; if (s > 0) this.tri(m, k[i], k[j]); else this.tri(m, k[j], k[i]); } }
  }
}

/** Telefondaki paletin yeri (lite-model.js MATS). Ekleri çok olan bisiklet sığmazsa göze aynı görünen iki malzeme sırayla birleşir: [düşen, yerine geçen]. */
export const ROOM = 48, LIKE = [['pad', 'plastic'], ['rubber', 'dark'], ['post', 'ano'], ['alloy', 'steel'], ['cassette', 'chain'], ['plate', 'steel'], ['label', 'printO']];
/** Paketten gelen parçanın, üç köşesi de `but` içinde kalan üçgenleri atılmış dizini. */
function without({ u16, raw, nv, idx, s, o }, but) { const w = raw.length / nv >> 1, hit = i => but(u16[i * w + 1] * s + o[1], u16[i * w + 2] * s + o[2], u16[i * w] * s + o[0]), r = []; for (let i = 0; i < idx.length; i += 3) if (!(hit(idx[i]) && hit(idx[i + 1]) && hit(idx[i + 2]))) r.push(idx[i], idx[i + 1], idx[i + 2]); return new idx.constructor(r); }

export class Builder {
  /** mats: malzeme adları (paket sırası); pour()'dan sonra yalnız kullanılanlar kalır. */
  constructor(mats) { this.mats = [...mats]; this.id = Object.fromEntries(mats.map((m, i) => [m, i])); this.list = []; this.parts = []; this.nv = 0; this.ni = 0; this.dark = -1; }
  /** Paketin kendi malzemesi (ortak listede olmayan) sona eklenir. */
  own(name) { return this.id[name] ?? (this.id[name] = this.mats.push(name) - 1); }
  /** Bundan sonra eklenen parçalar ekrana değil yalnız gölge haritasına çizilir (kaba sürüm). */
  shadow() { this.dark = this.ni; return this; }
  /** Bundan sonra eklenenler hangi parça yuvasınındır (geometry.userData.parts: [yuva, ilk dizin]). Dükkân resmi parçayı bununla tek başına çeker. */
  of(slot) { this.parts.push([slot, this.ni]); return this.sub(slot); }
  /** Aynı yuvanın içinde ayrıca gizlenebilen küme. hide: çizilmeyenler (toplanan kadroda eksik parça ve ona bağlı olanlar). */
  sub(key) { this.off = !!this.hide?.has(key); return this; }
  /**
   * Paketten parça. m: Matrix4 (dönme + öteleme + ölçek ya da ayna), swap: {malzeme: yeni malzeme}, uv(x, y, z, nx, malzemenin paketteki adı) -> [u, v] | null, warp(y): parçanın kendi çerçevesinde boyunu esnetir, but(y, z, x): üç köşesi de burada olan üçgen çizilmez
   */
  part(pack, name, level, { m = null, bone = 0, swap = null, uv = null, warp = null, but = null } = {}) {
    if (this.off) return this; let g = pack.get(name, level); if (!g) return this; if (but) g = { ...g, idx: without(g, but) }; const map = new Uint8Array(256); pack.mats.forEach((k, i) => { map[i] = this.own((swap && swap[k]) || k); }); this.list.push({ g, m, bone, map, names: pack.mats, uv, warp }); this.nv += g.nv; this.ni += g.idx.length; return this;
  }
  soup(s, { m = null, bone = 0 } = {}) { if (s.ni && !this.off) { this.list.push({ s, m, bone }); this.nv += s.nv; this.ni += s.ni; } return this; }
  /** Hiçbir köşenin kullanmadığı malzeme listeden düşer: paletteki yerler kadronun, çatalın, frenin gerçekten taşıdıklarına kalır. */
  squeeze() {
    const used = new Uint8Array(256), scan = (n, at) => { const u = new Uint8Array(256); for (let k = 0; k < n; k++) u[at(k)] = 1; return [...u.keys()].filter(i => u[i]); };
    for (const { g, s, map } of this.list) { if (s) for (const i of scan(s.nv, k => s.m[k])) used[i] = 1; else for (const i of g.used ||= scan(g.nv, k => g.raw[k * 12 + 6])) used[map[i]] = 1; }
    const all = this.mats, to = {}; let n = used.reduce((a, b) => a + b, 0); for (const [a, b] of LIKE) { const i = this.id[a], j = this.id[b]; if (n > ROOM && used[i] && used[j]) { used[i] = 0; to[i] = j; n--; } }
    this.at = new Uint8Array(256); this.mats = all.filter((n, i) => used[i]); this.mats.forEach((n, i) => { this.at[all.indexOf(n)] = i; }); for (const i in to) this.at[i] = this.at[to[i]];
  }
  get tris() { return this.ni / 3; }
  /** Bir girdinin [k0, k1) köşelerini base'ten başlayarak dizilere yazar. */
  write(out, { g, s, m, bone, map, names, uv, warp }, k0, k1, base) {
    const { P, N, M, T } = out, { at } = this, [a0, a1, a2, , a4, a5, a6, , a8, a9, a10, , a12, a13, a14] = m ? m.elements : ONE, inv = m ? 1 / Math.hypot(a0, a1, a2) : 1, w8 = s ? s.w : null; let r2 = out.r2;
    const u16 = g?.u16, i16 = g?.i16, raw = g?.raw, S = g ? g.s : 1, ox = g ? g.o[0] : 0, oy = g ? g.o[1] : 0, oz = g ? g.o[2] : 0, sp = s?.p, sn = s?.n, sm = s?.m, sa = s?.a, su = s?.uv;
    for (let k = k0, v = base + k0; k < k1; k++, v++) {
      let X, Y, Z, a, b, c, mat, ao, u = 0, w = 0; const v2 = v * 2, v4 = v * 4;
      if (g) {
        const h = k * 6, r = k * 12; X = ox + u16[h] * S; Y = oy + u16[h + 1] * S; Z = oz + u16[h + 2] * S; if (warp) Y = warp(Y); mat = map[raw[r + 6]]; ao = raw[r + 7]; a = i16[h + 4] / 32767; b = i16[h + 5] / 32767; c = 1 - Math.abs(a) - Math.abs(b); if (c < 0) { a += a >= 0 ? c : -c; b += b >= 0 ? c : -c; }
      } else { const h = k * 3; X = sp[h]; Y = sp[h + 1]; Z = sp[h + 2]; a = sn[h]; b = sn[h + 1]; c = sn[h + 2]; mat = sm[k]; ao = sa[k] * 255 + 0.5; u = su[k * 2]; w = su[k * 2 + 1]; }
      const x = a0 * X + a4 * Y + a8 * Z + a12, y = a1 * X + a5 * Y + a9 * Z + a13, z = a2 * X + a6 * Y + a10 * Z + a14, nx = (a0 * a + a4 * b + a8 * c) * inv;
      if (uv) { const t = uv(x, y, z, nx, names[raw[k * 12 + 6]]); if (t) { u = t[0]; w = t[1]; } }
      P[v4] = cl(x * Q); P[v4 + 1] = cl(y * Q); P[v4 + 2] = cl(z * Q); oct(N, v2, nx, (a1 * a + a5 * b + a9 * c) * inv, (a2 * a + a6 * b + a10 * c) * inv);
      M[v4] = at[mat]; M[v4 + 1] = ao; M[v4 + 2] = bone; if (w8) M[v4 + 3] = w8[k] || 0; T[v2] = u <= 0 ? 0 : u >= 1 ? 65535 : u * 65535; T[v2 + 1] = w <= 0 ? 0 : w >= 1 ? 65535 : w * 65535; const d = x * x + y * y + z * z; if (d > r2) r2 = d;
    }
    out.r2 = r2;
  }
  /** Üreteç (core/slice.js): köşeleri öbek öbek yazar, arada durabilir. Dönüş: BufferGeometry. */
  *pour() {
    this.squeeze(); const { nv, ni } = this, P = new Int16Array(nv * 4), N = new Int16Array(nv * 2), M = new Uint8Array(nv * 4), T = new Uint16Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), out = { P, N, M, T, r2: 0 }; let v = 0, i = 0, since = 0;
    for (const q of this.list) {
      const { g, s, m } = q, n = g ? g.nv : s.nv, src = g ? g.idx : s.i, ns = g ? src.length : s.ni, flip = m ? m.determinant() < 0 : false;
      for (let k = 0; k < n; k += CHUNK) { const e = Math.min(n, k + CHUNK); this.write(out, q, k, e, v); if ((since += e - k) >= CHUNK) { since = 0; yield; } }
      if (flip) for (let k = 0; k < ns; k += 3) { I[i++] = v + src[k]; I[i++] = v + src[k + 2]; I[i++] = v + src[k + 1]; } else for (let k = 0; k < ns; k++) I[i++] = v + src[k];
      v += n;
    }
    const geo = new BufferGeometry(), r2 = out.r2; geo.setAttribute('position', new BufferAttribute(P, 4, true)); geo.setAttribute('normal', new BufferAttribute(N, 2, true)); geo.setAttribute('aMix', new BufferAttribute(M, 4, false)); geo.setAttribute('aUv', new BufferAttribute(T, 2, true)); geo.setIndex(new BufferAttribute(I, 1)); geo.boundingSphere = new Sphere(new Vector3(), Math.sqrt(r2) + 0.3); geo.userData.main = this.dark < 0 ? ni : this.dark; geo.userData.parts = this.parts; geo.setDrawRange(0, geo.userData.main); return geo;
  }
  geometry() { return finish(this.pour()); }
}
