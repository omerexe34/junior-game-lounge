/** İçe aktarılan paket -> bayt. Tek dosyalı sayfada base64 yazısıdır (yeni tarayıcıda yerleşik çözücü kullanılır), uygulamada zaten bayttır (core/crate.js). */
export const fromBase64 = s => { if (typeof s === 'function') s = s(); if (typeof s !== 'string') return s; if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), r = new Uint8Array(b.length); for (let i = 0; i < r.length; i++) r[i] = b.charCodeAt(i); return r; };

/** Ham deflate açıcı (eşzamanlı): model paketleri için. Boyu bilinen çıktı dizisine yazar. */
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Kod boylarından arama tablosu: giriş = ters çevrilmiş kod, değer = simge << 4 | boy. -> [tablo, bit] */
function table(len, n) {
  const cnt = new Uint16Array(16), next = new Uint16Array(16); let max = 1; for (let i = 0; i < n; i++) if (len[i]) { cnt[len[i]]++; if (len[i] > max) max = len[i]; }
  for (let b = 1, c = 0; b < 16; b++) { c = (c + (b > 1 ? cnt[b - 1] : 0)) << 1; next[b] = c; }
  const size = 1 << max, T = new Uint16Array(size); for (let i = 0; i < n; i++) { const l = len[i]; if (!l) continue; let c = next[l]++, r = 0; for (let k = 0; k < l; k++) { r = r << 1 | c & 1; c >>= 1; } for (; r < size; r += 1 << l) T[r] = i << 4 | l; }
  return [T, max];
}
let FIXED = null;

/** src: Uint8Array (ham deflate), size: çıktı boyu (bilinmiyorsa 0: büyüyen dizi). */
export function inflate(src, size = 0) {
  let out = new Uint8Array(size || src.length * 4 + 64), o = 0, p = 0, hold = 0, bits = 0; const end = src.length;
  const need = n => { while (bits < n) { hold |= (p < end ? src[p] : 0) << bits; p++; bits += 8; } }, take = n => { need(n); const v = hold & ((1 << n) - 1); hold >>>= n; bits -= n; return v; };
  const room = n => { if (o + n <= out.length) return; if (size) throw new Error('paket taşması'); const b = new Uint8Array(Math.max(out.length * 2, o + n)); b.set(out); out = b; };
  for (let last = 0; !last;) {
    if (p > end + 8) throw new Error('paket yarım'); last = take(1); const type = take(2);
    if (type === 0) { p -= bits >> 3; hold = 0; bits = 0; /* önden okunan tam baytlar geri verilir */ const n = src[p] | src[p + 1] << 8; p += 4; room(n); out.set(src.subarray(p, p + n), o); o += n; p += n; continue; }
    let lt, lb, dt, db;
    if (type === 1) { if (!FIXED) { const l = new Uint8Array(288).fill(8, 0, 144).fill(9, 144, 256).fill(7, 256, 280).fill(8, 280, 288); FIXED = [table(l, 288), table(new Uint8Array(30).fill(5), 30)]; } [[lt, lb], [dt, db]] = FIXED; }
    else if (type === 2) {
      const nl = take(5) + 257, nd = take(5) + 1, nc = take(4) + 4, cl = new Uint8Array(19); for (let i = 0; i < nc; i++) cl[ORDER[i]] = take(3); const [ct, cb] = table(cl, 19), len = new Uint8Array(nl + nd), cm = (1 << cb) - 1;
      for (let i = 0; i < nl + nd;) { need(cb); const e = ct[hold & cm], s = e >> 4; hold >>>= e & 15; bits -= e & 15; if (s < 16) { len[i++] = s; continue; } let v = 0, r; if (s === 16) { v = len[i - 1]; r = 3 + take(2); } else r = s === 17 ? 3 + take(3) : 11 + take(7); while (r--) len[i++] = v; }
      [lt, lb] = table(len, nl); [dt, db] = table(len.subarray(nl), nd);
    } else throw new Error('paket bozuk');
    const lm = (1 << lb) - 1, dm = (1 << db) - 1;
    for (;;) {
      while (bits < 15) { hold |= (p < end ? src[p] : 0) << bits; p++; bits += 8; } let e = lt[hold & lm]; hold >>>= e & 15; bits -= e & 15; const s = e >> 4;
      if (s < 256) { if (o >= out.length) room(1); out[o++] = s; continue; } if (s === 256) break;
      let n = LB[s - 257]; const x = LX[s - 257]; if (x) n += take(x); while (bits < 15) { hold |= (p < end ? src[p] : 0) << bits; p++; bits += 8; } e = dt[hold & dm]; hold >>>= e & 15; bits -= e & 15; const ds = e >> 4, d = DB[ds] + (DX[ds] ? take(DX[ds]) : 0); if (d > o) throw new Error('paket bozuk');
      if (o + n > out.length) room(n); for (let q = o - d; n--;) out[o++] = out[q++];
    }
  }
  return size && o === out.length ? out : out.subarray(0, o);
}
