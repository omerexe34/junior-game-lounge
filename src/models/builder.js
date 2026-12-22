/**
 * Model birleştirici: paketteki parçaları (pack.js) ve JS'te üretilen ağları tek geometride toplar.
 * Köşe düzeni (24 bayt): position i16x4 (±SCALE m), normal i16x2 (sekizyüzlü), aMix u8x4 (malzeme, gölge, kemik, esneme payı), aUv u16x2 (çıkartma atlası).
 */
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';

export const SCALE = 1.5;
const Q = 32767 / SCALE;

/** Birim normali sekizyüzlü kodlar. */
function oct(out, at, x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s;
  if (z < 0) { const a = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1), b = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1); u = a; v = b; }
  out[at] = Math.round(u * 32767); out[at + 1] = Math.round(v * 32767);
}

/** JS'te üretilen ağ: düz diziler. Yardımcılar yüzleri dışa dönük sarar. */
export class Soup {
  constructor() { this.p = []; this.n = []; this.m = []; this.a = []; this.t = []; this.uv = []; this.i = []; this.mat = 0; this.ao = 1; }
  v(x, y, z, nx, ny, nz, ao = 1, u = 0, w = 0) { const k = this.m.length; this.p.push(x, y, z); this.n.push(nx, ny, nz); this.m.push(this.mat); this.a.push(ao * this.ao); this.uv.push(u, w); return k; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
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

export class Builder {
  /** mats: malzeme adları (paket sırası). */
  constructor(mats) { this.mats = mats; this.id = Object.fromEntries(mats.map((m, i) => [m, i])); this.list = []; this.nv = 0; this.ni = 0; this.dark = -1; }
  /** Bundan sonra eklenen parçalar ekrana değil yalnız gölge haritasına çizilir (kaba sürüm). */
  shadow() { this.dark = this.ni; return this; }
  /**
   * Paketten parça. m: Matrix4 (dönme + öteleme + ölçek ya da ayna), swap: {malzeme: yeni malzeme}, uv(x, y, z, nx, malzeme) -> [u, v] | null
   */
  part(pack, name, level, { m = null, bone = 0, swap = null, uv = null } = {}) {
    const g = pack.get(name, level); if (!g) return this; const map = new Uint8Array(256); pack.mats.forEach((k, i) => { map[i] = this.id[(swap && swap[k]) || k] ?? 0; }); this.list.push({ g, m, bone, map, uv }); this.nv += g.nv; this.ni += g.idx.length; return this;
  }
  soup(s, { m = null, bone = 0 } = {}) { if (s.i.length) { this.list.push({ s, m, bone }); this.nv += s.m.length; this.ni += s.i.length; } return this; }
  get tris() { return this.ni / 3; }
  geometry() {
    const { nv, ni } = this, P = new Int16Array(nv * 4), N = new Int16Array(nv * 2), M = new Uint8Array(nv * 4), T = new Uint16Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, i = 0, r2 = 0; const cl = x => (x < -32767 ? -32767 : x > 32767 ? 32767 : Math.round(x));
    for (const { g, s, m, bone, map, uv } of this.list) {
      const e = m ? m.elements : null, flip = m ? m.determinant() < 0 : false, inv = e ? 1 / Math.hypot(e[0], e[1], e[2]) : 1, n = g ? g.nv : s.m.length, base = v;
      for (let k = 0; k < n; k++, v++) {
        let x, y, z, nx, ny, nz, mat, ao, u = 0, w = 0;
        if (g) {
          const h = k * 6; x = g.o[0] + g.u16[h] * g.s; y = g.o[1] + g.u16[h + 1] * g.s; z = g.o[2] + g.u16[h + 2] * g.s; mat = map[g.raw[k * 12 + 6]]; ao = g.raw[k * 12 + 7]; nx = g.i16[h + 4] / 32767; ny = g.i16[h + 5] / 32767; nz = 1 - Math.abs(nx) - Math.abs(ny); const t = nz < 0 ? -nz : 0; nx += nx >= 0 ? -t : t; ny += ny >= 0 ? -t : t;
        } else { const h = k * 3; x = s.p[h]; y = s.p[h + 1]; z = s.p[h + 2]; nx = s.n[h]; ny = s.n[h + 1]; nz = s.n[h + 2]; mat = s.m[k]; ao = Math.round(s.a[k] * 255); u = s.uv[k * 2]; w = s.uv[k * 2 + 1]; }
        if (e) { const X = x, Y = y, Z = z; x = e[0] * X + e[4] * Y + e[8] * Z + e[12]; y = e[1] * X + e[5] * Y + e[9] * Z + e[13]; z = e[2] * X + e[6] * Y + e[10] * Z + e[14]; const a = nx, b = ny, c = nz; nx = (e[0] * a + e[4] * b + e[8] * c) * inv; ny = (e[1] * a + e[5] * b + e[9] * c) * inv; nz = (e[2] * a + e[6] * b + e[10] * c) * inv; }
        if (uv) { const t = uv(x, y, z, nx, this.mats[mat]); if (t) { u = t[0]; w = t[1]; } }
        P[v * 4] = cl(x * Q); P[v * 4 + 1] = cl(y * Q); P[v * 4 + 2] = cl(z * Q); oct(N, v * 2, nx, ny, nz); M[v * 4] = mat; M[v * 4 + 1] = ao; M[v * 4 + 2] = bone; if (s && s.w) M[v * 4 + 3] = s.w[k] || 0; T[v * 2] = Math.max(0, Math.min(1, u)) * 65535; T[v * 2 + 1] = Math.max(0, Math.min(1, w)) * 65535; const d = x * x + y * y + z * z; if (d > r2) r2 = d;
      }
      const src = g ? g.idx : s.i; if (flip) for (let k = 0; k < src.length; k += 3) { I[i++] = base + src[k]; I[i++] = base + src[k + 2]; I[i++] = base + src[k + 1]; } else for (let k = 0; k < src.length; k++) I[i++] = base + src[k];
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(P, 4, true)); geo.setAttribute('normal', new BufferAttribute(N, 2, true)); geo.setAttribute('aMix', new BufferAttribute(M, 4, false)); geo.setAttribute('aUv', new BufferAttribute(T, 2, true)); geo.setIndex(new BufferAttribute(I, 1)); geo.boundingSphere = new Sphere(new Vector3(), Math.sqrt(r2) + 0.3); geo.userData.main = this.dark < 0 ? ni : this.dark; geo.setDrawRange(0, geo.userData.main); return geo;
  }
}
