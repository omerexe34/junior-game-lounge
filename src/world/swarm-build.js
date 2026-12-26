import { Matrix4, Quaternion, Vector3 } from 'three';
import { linear } from './tint.js';
/**
 * Sürünün (swarm.js) saf hesabı: biçimler veri dokusuna kodlanır, eşyalar hücrelere dizilir. Ayrı iş parçacığında da çalışır (kit-gather.js).
 * type / fixed / add ile doldurulur, pack() düz dizilere döker; sonuç swarm.js take() ile çizilir hâle gelir.
 */
export const PIECE = 24;
export const VERTS = PIECE * 3, TEX_W = 1024, WORDS = 8, MAX_LEVELS = 8; const CELL = 32;
/** Köşe konumu 0.5 mm adımla 16 bit (±16 m), ölçek 0.004 adımla 10 bit, salınım 1 mm adımla 8 bit. */
export const POS = 2000, SCALE = 250, SWAY = 1000;
const byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)), F = new Float32Array(1), FU = new Uint32Array(F.buffer), bits = v => { F[0] = v; return FU[0]; };
const snorm = v => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff;
const _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), M4 = new Matrix4();
/** encode'un köşe defteri: ortak köşe bir kez kodlanır, ötekiler kopyadır. MARK: köşenin son kodlandığı çağrı, SLOT: yazıldığı yer. */
let MARK = new Int32Array(0), SLOT = MARK, call = 0;

/** pack() sonrası sürünün taşıdığı veriler: işçiden ana iş parçacığına bunlar gelir. */
export const FIELDS = ['n', 'pieces', 'types', 'cells', 'at', 'kind', 'x', 'y', 'z', 'r', 'rec', 'face', 'from2', 'first', 'many', 'last', 'end', 'cast', 'front', 'data'];

export class SwarmBuild {
  constructor() { this.chunks = []; this.pieces = 0; this.types = []; this.items = []; this.n = 0; }

  /** Bir biçimin bir kademesini (Sculpt tamponu) parçalara böler. idx: üçgen dizini; konumlar (ox, oy, oz) merkezine göre, k katı küçük yazılır. */
  encode(B, leaf, idx = B.i, ox = 0, oy = 0, oz = 0, k1 = 1) {
    const tris = idx.length / 3, count = Math.ceil(tris / PIECE), n = count * VERTS, D = new Uint32Array(n * 4), first = this.pieces, q = POS / k1, last = idx.length - 1;
    if (MARK.length < B.p.length / 3) { MARK = new Int32Array(B.p.length); SLOT = new Int32Array(B.p.length); call = 0; } call++;
    for (let k = 0; k < n; k++) {
      const v = idx[k < last ? k : last], a = v * 3, f = v * 4, o = k * 4; // artan köşeler son köşeye yığılır: alansız üçgen, çizilmez
      if (MARK[v] === call) { const was = SLOT[v]; D[o] = D[was]; D[o + 1] = D[was + 1]; D[o + 2] = D[was + 2]; D[o + 3] = D[was + 3]; continue; } MARK[v] = call; SLOT[v] = o;
      const px = Math.round((B.p[a] - ox) * q) + 32768, py = Math.round((B.p[a + 1] - oy) * q) + 32768, pz = Math.round((B.p[a + 2] - oz) * q) + 32768;
      if (px < 0 || py < 0 || pz < 0 || px > 65535 || py > 65535 || pz > 65535) throw new Error('Sürüye sığmayan biçim: köşe merkezinden çok uzak');
      let nx = B.n[a], ny = B.n[a + 1], nz = B.n[a + 2]; const s = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1; nx /= s; ny /= s; // normal: sekizyüzlü açılımı
      if (nz < 0) { const t = nx; nx = (1 - Math.abs(ny)) * (t >= 0 ? 1 : -1); ny = (1 - Math.abs(t)) * (ny >= 0 ? 1 : -1); }
      D[o] = px | (py << 16); D[o + 1] = pz | (byte(nx * 0.5 + 0.5) << 16) | (byte(ny * 0.5 + 0.5) << 24);
      D[o + 2] = byte(Math.sqrt(B.c[a])) | (byte(Math.sqrt(B.c[a + 1])) << 8) | (byte(Math.sqrt(B.c[a + 2])) << 16) | (byte(B.f[f]) << 24);
      const sway = Math.min(255, Math.round(B.f[f + 3] * SWAY)); // yaprakta gece ışıması yoktur, yerini doku konumu alır (0, 1, 2)
      D[o + 3] = byte(B.f[f + 1]) | (sway << 8) | (leaf ? (Math.round(B.u[v * 2] * 64) << 16) | (Math.round(B.u[v * 2 + 1] * 64) << 24) : byte(B.f[f + 2]) << 16);
    }
    this.chunks.push(D); this.pieces += count; return { first, count };
  }

  /**
   * Yeni biçim. levels: [{ from: başladığı uzaklık (m), buf (null: bu aralıkta çizilmez) }], end: görünürlük sonu (m), cast: gölge atar mı. Dönen numara add() içindir.
   * front: cepheye takılı, yalnız önünden (+z) görülen eşya; kamera duvarın arkasındayken çizilmez. Değer, duvardan taşan eşyanın payıdır (0 düz, 0.6 klima gibi kutu).
   */
  type(levels, end, { leaf = false, cast = true, name = '', front = -1 } = {}) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const l of levels) if (l.buf) for (let k = 0, p = l.buf.p; k < 3; k++) { let a = lo[k], b = hi[k]; for (let i = k; i < p.length; i += 3) { const v = p[i]; if (v < a) a = v; if (v > b) b = v; } lo[k] = a; hi[k] = b; }
    const c = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), [cx, cy, cz] = c; let r = 0; for (const l of levels) if (l.buf) for (let i = 0, p = l.buf.p; i < p.length; i += 3) { const x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2] - cz, d = x * x + y * y + z * z; if (d > r) r = d; } r = Math.sqrt(r);
    this.types.push({ levels: levels.slice(0, MAX_LEVELS).map(l => ({ from: l.from, ...(l.buf ? this.encode(l.buf, leaf) : { first: 0, count: 0 }) })), name, end, cast, front, c, r }); return this.types.length - 1;
  }
  /**
   * Yerinde duran, tek örnekli biçim (pervaz, tel, korkuluk): köşeler dünya konumundadır. idx kalından inceye dizilidir ve kademeler
   * dizinin kısalan başlarıdır (counts, bkz. lod.js sortByWidth): kademe için ayrı veri tutulmaz. at: hücre merkezi, half: yarı boyu. end: bundan uzakta hiç çizilmez.
   */
  fixed(B, idx, counts, steps, at, half, { cast = true, end = 1e9 } = {}) {
    let r = 0, far = 0; const p = B.p, [ax, ay, az] = at; for (let i = 0; i < idx.length; i++) { const a = idx[i] * 3, x = p[a] - ax, y = p[a + 1] - ay, z = p[a + 2] - az, d = x * x + y * y + z * z; if (d > r) r = d; const m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)); if (m > far) far = m; } r = Math.sqrt(r);
    // uzun üçgen (tek parça küpeşte) hücresinden taşar: konumlar sığacak kadar küçültülüp örnek ölçeğiyle geri büyütülür
    const k = Math.ceil(Math.max(1, far / 16.3) * SCALE) / SCALE, all = this.encode(B, false, idx, at[0], at[1], at[2], k), levels = [], bos = counts.indexOf(0); // bos: hiç üçgeni kalmayan ilk kademe
    counts.forEach((c, i) => { const n = Math.ceil(c / 3 / PIECE); if (n && (!i || n < levels[levels.length - 1].count)) levels.push({ from: i ? steps[i] + half : 0, first: all.first, count: n }); });
    this.types.push({ levels, end: Math.min(end, bos < 0 ? 1e9 : steps[bos] + half), cast, near: true, front: -1, c: [0, 0, 0], r: r / k });
    this.items.push({ type: this.types.length - 1, m: [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, at[0], at[1], at[2], 1], c: [1, 1, 1] });
  }
  /** Örnek ekler; dönen numara move() ile sonradan oynatmak içindir. color: tint payı olan köşelerin boyası. */
  add(type, matrix, color = '#ffffff') { if (matrix.determinant() < 0) throw new Error('Sürüye aynalı örnek eklenemez: ' + (this.types[type]?.name || type)); this.items.push({ type, m: matrix.elements.slice(), c: linear(color) }); return this.items.length - 1; }

  /** Kayıtları bitirir: eşyalar hücrelere dizilir, biçimler tek veri dizisine dökülür. */
  pack() {
    const T = this.types, L = this.items, n = this.n = L.length, order = new Uint32Array(n), cellOf = new Int32Array(n);
    for (let i = 0; i < n; i++) { order[i] = i; cellOf[i] = (Math.floor(L[i].m[12] / CELL) + 512) * 1024 + Math.floor(L[i].m[14] / CELL) + 512; }
    order.sort((a, b) => cellOf[a] - cellOf[b]);
    this.at = new Uint32Array(n); this.kind = new Uint16Array(n);
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n); this.r = new Float32Array(n); this.rec = new Uint32Array(n * WORDS); this.face = new Float32Array(T.some(t => t.front >= 0) ? n * 2 : 0);
    const cells = []; for (let k = 0; k < n; k++) { const i = order[k]; this.at[i] = k; this.kind[k] = L[i].type; this.pose(k, L[i].m, L[i].c); if (!k || cellOf[i] !== cellOf[order[k - 1]]) cells.push(k); } cells.push(n);
    // tür tabloları düz dizide: listeyi kuran döngü nesne aramasın
    this.from2 = new Float32Array(T.length * MAX_LEVELS).fill(Infinity); this.first = new Uint32Array(T.length * MAX_LEVELS); this.many = new Uint16Array(T.length * MAX_LEVELS); this.last = new Uint8Array(T.length); this.end = new Float32Array(T.length); this.cast = new Uint8Array(T.length); this.front = new Float32Array(T.length);
    T.forEach((t, i) => { this.last[i] = t.levels.length - 1; this.end[i] = t.end; this.cast[i] = t.cast ? 1 : 0; this.front[i] = t.front; t.levels.forEach((l, k) => { this.from2[i * MAX_LEVELS + k] = l.from * l.from; this.first[i * MAX_LEVELS + k] = l.first; this.many[i * MAX_LEVELS + k] = l.count; }); });
    this.cells = cells.slice(0, -1).map((a, k) => { // hücrenin kapsayan küresi ve en uzun görünürlüğü
      const b = cells[k + 1], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let end = 0; for (let i = a; i < b; i++) { const p = [this.x[i], this.y[i], this.z[i]]; for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], p[j] - this.r[i]); hi[j] = Math.max(hi[j], p[j] + this.r[i]); } end = Math.max(end, this.end[this.kind[i]]); }
      return { a, b, x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, end, d: 0 };
    });
    const data = this.data = new Uint32Array(TEX_W * Math.max(1, Math.ceil(this.pieces * VERTS / TEX_W)) * 4); let o = 0; for (const D of this.chunks) { data.set(D, o); o += D.length; } this.chunks = this.items = null; return this;
  }
  pose(k, m, c) {
    const t = this.types[this.kind[k]], e = m, R = this.rec, o = k * WORDS; M4.fromArray(e).decompose(_p, _q, _s); const [cx, cy, cz] = t.c;
    this.x[k] = e[0] * cx + e[4] * cy + e[8] * cz + e[12]; this.y[k] = e[1] * cx + e[5] * cy + e[9] * cz + e[13]; this.z[k] = e[2] * cx + e[6] * cy + e[10] * cz + e[14]; this.r[k] = t.r * Math.max(_s.x, _s.y, _s.z); if (t.front >= 0) { const l = Math.hypot(e[8], e[10]) || 1; this.face[k * 2] = e[8] / l; this.face[k * 2 + 1] = e[10] / l; }
    R[o] = bits(_p.x); R[o + 1] = bits(_p.y); R[o + 2] = bits(_p.z); R[o + 4] = snorm(_q.x) | (snorm(_q.y) << 16); R[o + 5] = snorm(_q.z) | (snorm(_q.w) << 16);
    const q = v => Math.max(1, Math.min(1023, Math.round(v * SCALE))); R[o + 6] = q(_s.x) | (q(_s.y) << 10) | (q(_s.z) << 20);
    if (c) R[o + 7] = byte(Math.sqrt(c[0])) | (byte(Math.sqrt(c[1])) << 8) | (byte(Math.sqrt(c[2])) << 16) | ((t.near ? 255 : Math.min(255, Math.round(t.end / 2))) << 24); // 255: sonu yok; yerinde duran pervaz hücresinin ortasına doğru küçülerek kaybolamaz
  }
}
