/**
 * Model paketi okuyucusu (yazan: tools/models/jf/bake.py). Paket açılırken yalnız başlık okunur;
 * bir parçanın bir ayrıntı düzeyi ilk istendiğinde açılır ve önbellekte tutulur.
 */
import { decodeTriangles, decodeVertices } from './meshopt.js';
const STRIDE = 12, SOFT = 24; // konum u16x3, malzeme u8, gölge u8, normal (sekizyüzlü) i16x2; derili parçada ayrıca uv u16x2, kemik u8x4, ağırlık u8x3, dalga u8

export class Pack {
  constructor(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (dv.getUint32(0, true) !== 0x314d464a) throw new Error('model paketi bozuk'); // "JFM1"
    const n = dv.getUint32(4, true), J = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))); let at = 8 + n; this.bytes = bytes; this.mats = J.mats; this.meta = J.meta; this.parts = {}; this.cache = new Map();
    for (const name in J.parts) { const p = J.parts[name]; this.parts[name] = { o: p.o, s: p.s, soft: !!p.x, alt: p.alt || [], levels: p.l.map(l => { if (!l) return null; const r = { nv: l[0], v: at, vl: l[1], ni: l[2], i: at + l[1], il: l[3], alt: [] }; at += l[1] + l[3]; for (let k = 4; k < l.length; k++) { r.alt.push([at, l[k]]); at += l[k]; } return r; }) }; }
  }
  has(name) { return name in this.parts; }
  /** -> { raw: Uint8Array (12 ya da derili parçada 24 bayt/köşe), idx, nv, o, s } ya da null (o düzeyde parça yok). */
  get(name, level) {
    const p = this.parts[name]; if (!p) throw new Error('modelde parça yok: ' + name); const l = p.levels[Math.min(level, p.levels.length - 1)]; if (!l) return null;
    const key = name + ':' + level; let r = this.cache.get(key); if (r) return r;
    const st = p.soft ? SOFT : STRIDE, raw = decodeVertices(new Uint8Array(l.nv * st), l.nv, st, this.bytes.subarray(l.v, l.v + l.vl)), idx = decodeTriangles(new Uint32Array(l.ni), l.ni, this.bytes.subarray(l.i, l.i + l.il));
    r = { raw, idx, nv: l.nv, o: p.o, s: p.s, u16: new Uint16Array(raw.buffer), i16: new Int16Array(raw.buffer) }; this.cache.set(key, r); return r;
  }
  /** Derili parçanın başka kuşanımdaki biçimi: { d: Int16Array (konum farkı, 0.02 mm), n: Int8Array (normal) } 8 bayt/köşe; yoksa null. */
  alt(name, level, id) {
    const p = this.parts[name], k = p ? p.alt.indexOf(id) : -1, l = p && p.levels[Math.min(level, p.levels.length - 1)]; if (k < 0 || !l) return null; const key = name + ':' + level + ':' + id; let r = this.cache.get(key); if (r) return r;
    const [at, n] = l.alt[k], raw = decodeVertices(new Uint8Array(l.nv * 8), l.nv, 8, this.bytes.subarray(at, at + n)); r = { d: new Int16Array(raw.buffer), n: new Int8Array(raw.buffer) }; this.cache.set(key, r); return r;
  }
  /** Birleştirilen modelden sonra çözülmüş ara veriyi bırakır. */
  free() { this.cache.clear(); }
}
