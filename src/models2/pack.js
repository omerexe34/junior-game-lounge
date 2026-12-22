/**
 * Model paketi okuyucusu (yazan: tools/models/jf/bake.py). Paket açılırken yalnız başlık okunur;
 * bir parçanın bir ayrıntı düzeyi ilk istendiğinde açılır ve önbellekte tutulur.
 */
import { decodeTriangles, decodeVertices } from './meshopt.js';
const STRIDE = 12; // konum u16x3, malzeme u8, gölge u8, normal (sekizyüzlü) i16x2

export class Pack {
  constructor(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (dv.getUint32(0, true) !== 0x314d464a) throw new Error('model paketi bozuk'); // "JFM1"
    const n = dv.getUint32(4, true), J = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))); let at = 8 + n; this.bytes = bytes; this.mats = J.mats; this.meta = J.meta; this.parts = {}; this.cache = new Map();
    for (const name in J.parts) { const p = J.parts[name]; this.parts[name] = { o: p.o, s: p.s, levels: p.l.map(l => { if (!l) return null; const r = { nv: l[0], v: at, vl: l[1], ni: l[2], i: at + l[1], il: l[3] }; at += l[1] + l[3]; return r; }) }; }
  }
  has(name) { return name in this.parts; }
  /** -> { raw: Uint8Array (12 bayt/köşe), idx, nv, o, s } ya da null (o düzeyde parça yok). */
  get(name, level) {
    const p = this.parts[name]; if (!p) throw new Error('modelde parça yok: ' + name); const l = p.levels[Math.min(level, p.levels.length - 1)]; if (!l) return null;
    const key = name + ':' + level; let r = this.cache.get(key); if (r) return r;
    const raw = decodeVertices(new Uint8Array(l.nv * STRIDE), l.nv, STRIDE, this.bytes.subarray(l.v, l.v + l.vl)), idx = decodeTriangles(new Uint32Array(l.ni), l.ni, this.bytes.subarray(l.i, l.i + l.il));
    r = { raw, idx, nv: l.nv, o: p.o, s: p.s, u16: new Uint16Array(raw.buffer), i16: new Int16Array(raw.buffer) }; this.cache.set(key, r); return r;
  }
  /** Birleştirilen modelden sonra çözülmüş ara veriyi bırakır. */
  free() { this.cache.clear(); }
}
