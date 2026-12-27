/**
 * Model paketi okuyucusu (yazan: tools/models/jf/pak.py, biçim orada anlatılır). Paket açılırken yalnız başlık okunur; bir ayrıntı düzeyinin
 * kanalları o düzey ilk istendiğinde açılır, parçalar tek tek çözülür ve free() çağrılana dek önbellekte durur.
 */
import { decodeTriangles } from './meshopt.js';
import { inflate } from './inflate.js';
const STRIDE = 12, SOFT = 24, WINDOW = 32; // konum u16x3, malzeme u8, gölge u8, normal (sekizyüzlü) i16x2; derili parçada ayrıca uv u16x2, kemik u8x4, ağırlık u8x3, dalga u8
const IDX = 0, PLO = 1, PHI = 2, NLO = 3, NHI = 4, AO = 5, MAT = 6, ULO = 7, UHI = 8, SKIN = 9, ALO = 10, AHI = 11, ANO = 12, TWIN = 13;
const PER = [0, 3, 3, 2, 2, 1, 1, 2, 2, 8, 3, 3, 2, 2]; // kanal başına köşe baytı (7-9 yalnız derili, 10-12 her ikinci biçim için, 13 ikiz köşeler)

/** Her köşenin tahmin komşuları: a, b (üçgendeki önceki köşeler) ve q (aynı kenarı paylaşan önceki üçgenin karşı köşesi); yoksa -1. */
function links(idx, nv) {
  const L = new Int32Array(nv * 3); let next = 0;
  for (let t = 0; t < idx.length; t += 3) for (let c = 0; c < 3; c++) {
    const v = idx[t + c]; if (v !== next) continue; let a = idx[t + (c + 1) % 3], b = idx[t + (c + 2) % 3], q = -1; if (a >= next) a = -1; if (b >= next) b = -1;
    if (a >= 0 && b >= 0) for (let r = t - 3, e = Math.max(0, t - 3 * WINDOW); r >= e; r -= 3) { const x = idx[r], y = idx[r + 1], z = idx[r + 2]; if ((x === a || y === a || z === a) && (x === b || y === b || z === b)) { q = x !== a && x !== b ? x : y !== a && y !== b ? y : z; break; } }
    L[v * 3] = a >= 0 ? a : b >= 0 ? b : v - 1; L[v * 3 + 1] = a >= 0 ? b : -1; L[v * 3 + 2] = q; next++;
  }
  return L;
}

export class Pack {
  constructor(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (dv.getUint32(0, true) !== 0x324d464a) throw new Error('model paketi bozuk'); // "JFM2"
    const n = dv.getUint32(4, true), J = JSON.parse(new TextDecoder().decode(inflate(bytes.subarray(8, 8 + n)))); let at = 8 + n; this.bytes = bytes; this.mats = J.mats; this.meta = J.meta; this.parts = {}; this.cache = new Map(); this.step = J.step; this.nb = J.nb; this.aq = J.aq; this.open = [];
    const V = [], S = [], A = [], I = []; for (const name in J.parts) {
      const p = J.parts[name]; this.parts[name] = { o: p.o, s: p.s, soft: !!p.x, alt: p.alt || [], levels: p.l.map((l, L) => {
        if (!l) return null; const r = { nv: l[0], ni: l[1], i: I[L] || 0, il: l[2], v: V[L] || 0, w: S[L] || 0, a: A[L] || 0 }; I[L] = r.i + r.il; V[L] = r.v + r.nv; S[L] = r.w + (p.x ? r.nv : 0); A[L] = r.a + (p.alt ? r.nv * p.alt.length : 0); return r;
      }) };
    }
    this.lv = J.lv.map((c, L) => c.map((z, k) => { const r = [at, z, k === IDX ? I[L] : PER[k] * (k < ULO || k === TWIN ? V[L] : k < ALO ? S[L] : A[L])]; at += z; return r; }));
  }
  has(name) { return name in this.parts; }
  channels(L) { return this.open[L] || (this.open[L] = this.lv[L].map(([at, z, size]) => (z ? inflate(this.bytes.subarray(at, at + z), size) : new Uint8Array(0)))); }
  /** Bir düzeyin kanallarını tek tek açar (core/slice.js): ilk isteyen kareyi bekletmesin. */
  *warm(level) { const L = Math.min(level, this.lv.length - 1); if (this.open[L]) return; const C = []; for (const [at, z, size] of this.lv[L]) { C.push(z ? inflate(this.bytes.subarray(at, at + z), size) : new Uint8Array(0)); if (z > 4000) yield; } this.open[L] = C; }
  level(name, level) { const p = this.parts[name]; return p ? p.levels[Math.min(level, p.levels.length - 1)] : null; }
  /** -> { raw: Uint8Array (12 ya da derili parçada 24 bayt/köşe), idx, nv, o, s } ya da null (o düzeyde parça yok). */
  get(name, level) {
    const p = this.parts[name]; if (!p) throw new Error('modelde parça yok: ' + name); const l = this.level(name, level); if (!l) return null; const key = name + ':' + level; let r = this.cache.get(key); if (r) return r;
    const L = Math.min(level, p.levels.length - 1), C = this.channels(L), nv = l.nv, st = p.soft ? SOFT : STRIDE, raw = new Uint8Array(nv * st), u16 = new Uint16Array(raw.buffer), i16 = new Int16Array(raw.buffer), w = st >> 1;
    const idx = decodeTriangles(new Uint32Array(l.ni), l.ni, C[IDX].subarray(l.i, l.i + l.il)), K = links(idx, nv), plo = C[PLO], phi = C[PHI], p0 = l.v * 3, nlo = C[NLO], nhi = C[NHI], n0 = l.v * 2, aq = this.aq[L], nq = 32767 / ((1 << (this.nb[L] - 1)) - 1), soft = p.soft, ulo = C[ULO], uhi = C[UHI], k0 = l.w * 2, sk = C[SKIN], s0 = l.w * 8, tw = C[TWIN]?.length ? C[TWIN] : null, t0 = l.v * 2;
    const near = (j, v, a, b, q) => (q >= 0 ? u16[a * w + j] + u16[b * w + j] - u16[q * w + j] : b >= 0 ? (u16[a * w + j] + u16[b * w + j]) >> 1 : a >= 0 ? u16[a * w + j] : 0);
    for (let v = 0; v < nv; v++) {
      const a = K[v * 3], b = K[v * 3 + 1], q = K[v * 3 + 2], h = v * w; for (let c = 0; c < 3; c++) { const e = p0 + c * nv + v, z = plo[e] | phi[e] << 8; u16[h + c] = near(c, v, a, b, q) + (z & 1 ? -(z + 1) / 2 : z / 2); }
      const u = tw ? tw[t0 + v] | tw[t0 + nv + v] << 8 : 0; if (u) for (let c = 0; c < 3; c++) u16[h + c] = u16[h - u * w + c];
      for (let c = 0; c < 2; c++) { const e = n0 + c * nv + v, z = nlo[e] | nhi[e] << 8, m = b >= 0 ? (i16[a * w + 4 + c] + i16[b * w + 4 + c]) >> 1 : a >= 0 ? i16[a * w + 4 + c] : 0; i16[h + 4 + c] = m + (z & 1 ? -(z + 1) / 2 : z / 2); }
      const g = v * st, f = a * st; raw[g + 6] = C[MAT][l.v + v] + (a >= 0 ? raw[f + 6] : 0); raw[g + 7] = C[AO][l.v + v] + (a >= 0 ? raw[f + 7] : 0);
      if (soft) { for (let c = 0; c < 2; c++) { const e = k0 + c * nv + v, z = ulo[e] | uhi[e] << 8; u16[h + 6 + c] = near(6 + c, v, a, b, q) + (z & 1 ? -(z + 1) / 2 : z / 2); } for (let c = 0; c < 8; c++) raw[g + 16 + c] = sk[s0 + c * nv + v] + (a >= 0 ? raw[f + 16 + c] : 0); }
    }
    for (let v = 0; v < nv; v++) { const h = v * w, g = v * st + 7; i16[h + 4] = Math.round(i16[h + 4] * nq); i16[h + 5] = Math.round(i16[h + 5] * nq); raw[g] = Math.min(255, raw[g] * aq); if (soft) { u16[h + 6] <<= 3; u16[h + 7] <<= 3; } }
    r = { raw, idx, nv, o: p.o, s: Math.max(p.s, this.step[L]), u16, i16, K }; this.cache.set(key, r); return r;
  }
  /** Derili parçanın başka kuşanımdaki biçimi: { d: Int16Array (konum farkı, 0.02 mm), n: Int8Array (normal) } 8 bayt/köşe; yoksa null. */
  alt(name, level, id) {
    const p = this.parts[name], k = p ? p.alt.indexOf(id) : -1, l = this.level(name, level); if (k < 0 || !l) return null; const key = name + ':' + level + ':' + id; let r = this.cache.get(key); if (r) return r;
    const C = this.channels(Math.min(level, p.levels.length - 1)), nv = l.nv, K = this.get(name, level).K, d = new Int16Array(nv * 4), n = new Int8Array(d.buffer), v0 = l.a + k * nv, e0 = v0 * 3, f0 = v0 * 2; const mid = (T, w, c, a, b) => (b >= 0 ? (T[a * w + c] + T[b * w + c]) >> 1 : a >= 0 ? T[a * w + c] : 0);
    for (let v = 0; v < nv; v++) { const a = K[v * 3], b = K[v * 3 + 1]; for (let c = 0; c < 3; c++) { const e = e0 + c * nv + v, z = C[ALO][e] | C[AHI][e] << 8; d[v * 4 + c] = mid(d, 4, c, a, b) + (z & 1 ? -(z + 1) / 2 : z / 2); } for (let c = 0; c < 2; c++) n[v * 8 + 6 + c] = mid(n, 8, 6 + c, a, b) + C[ANO][f0 + c * nv + v]; }
    for (let v = 0; v < nv; v++) { for (let c = 0; c < 3; c++) d[v * 4 + c] *= 4; n[v * 8 + 6] *= 2; n[v * 8 + 7] *= 2; } r = { d, n }; this.cache.set(key, r); return r;
  }
  /** Birleştirilen modelden sonra çözülmüş ara veriyi bırakır. */
  free() { this.cache.clear(); this.open.length = 0; }
}
