/**
 * Sayı paketi: içinde tipli diziler olan bir veri ağacının sıkışmaya uygun bayt hâli. Kodlama derlerken (tools/pisir.mjs), açma ayrı işçide yapılır (world/pismis.js);
 * ne three'ye ne tarayıcıya bağımlıdır. Bir parça: [yazının boyu u32][yazı: { t: ağaç, dizilerin yerinde { $: sıra }, JSON'a sığmayan sayıların yerinde { $: 'Infinity' }, a: dizi başlıkları }][dizilerin baytları].
 *
 * Dizi s sütunlu kayıtlar olarak okunur (konumda 3, renkte 4); sütunlar ve sayıların baytları ayrı ayrı yazılır: benzer baytlar yan yana gelir, deflate onları bulur. Sütunun yolu:
 *   0 olduğu gibi · 1 bir önceki kayıttan farkı · 2 o ana dek görülen en büyük sayıya uzaklığı (üçgen dizini, s = 1) · 4 solu, üstü ve sol üstünden kestirilenle farkı (row kayıtlık satırlar: resim)
 * way bir liste verilirse her sütun için en kısası seçilir. way 3 bütün diziyi yinelenen kayıtların sözlüğüyle yazar (sıraları, ardından yalnız yeni kayıtlar).
 * f: kesirli sayının katı (değer = tam sayı / f); 0 ise ve f -1 verilirse sayılar bit bit aynı kalır (baytları birer sütundur). step: bayt bu adıma yuvarlanır, 0 ve 255 yerinde kalır (adım 3 iken en çok 1 oynar).
 * mix: 0. ve 2. sütun 1. sütundan farkıyla yazılır (kırmızı ve mavi yeşile benzer).
 */
const TYPES = [Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array];
const guess = (l, u, c) => { const lo = l < u ? l : u, hi = l < u ? u : l; return c >= hi ? lo : c <= lo ? hi : l + u - c; };
const same = L => (L.every(v => v === L[0]) ? L[0] : L), join = L => { const out = new Uint8Array(L.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of L) { out.set(b, o); o += b.length; } return out; };

/** Bir sütun: v tam sayılar. Dönen: { way, w: sayı başına bayt, z: işaret en alt bitte, b }. */
function column(v, way, byte, row) {
  const R = v.length, d = new Float64Array(R); let top = 0, high = 0, z = 0;
  for (let i = 0; i < R; i++) {
    let c = way === 2 ? high - v[i] : way === 1 && i ? v[i] - v[i - 1] : way === 4 ? v[i] - guess(i % row ? v[i - 1] : 0, i >= row ? v[i - row] : 0, i % row && i >= row ? v[i - row - 1] : 0) : v[i];
    if (way === 2) { if (c < 0) throw new Error('dizin sıçradı'); if (!c) high++; } if (byte) c &= 255; if (c < 0) z = 1; d[i] = c;
  }
  for (let i = 0; i < R; i++) { if (z) d[i] = d[i] >= 0 ? d[i] * 2 : -d[i] * 2 - 1; if (d[i] > top) top = d[i]; } if (!(top <= 4294967295)) throw new Error('sığmadı: ' + top);
  const w = top < 256 ? 1 : top < 65536 ? 2 : top < 16777216 ? 3 : 4, b = new Uint8Array(R * w); for (let k = 0, o = 0; k < w; k++) { const m = 256 ** k; for (let i = 0; i < R; i++) b[o++] = Math.floor(d[i] / m) & 255; } return { way, w, z, b };
}
/** Diziyi [başlık, baytlar] yapar. size(baytlar): sütunun yolu seçilirken kullanılan ölçü (deflate boyu). */
export function pack(a, { s = 1, f = 0, way = 0, row = 0, mix = 0, step = 1 } = {}, size = u => u.length) {
  const type = TYPES.indexOf(a.constructor), n = a.length, R = n / s; if (type < 0 || R % 1) throw new Error('paketlenemez: ' + a.constructor.name + ' ' + n + '/' + s);
  if (way === 3) {
    const seen = new Map(), at = new Uint16Array(R), fresh = []; for (let r = 0; r < R; r++) { let k = ''; for (let c = 0; c < s; c++) k += a[r * s + c] + ','; const n = fresh.length / s, old = seen.get(k); if (old !== undefined && n - old < 65536) at[r] = n - old; else { seen.set(k, n); for (let c = 0; c < s; c++) fresh.push(a[r * s + c]); } }
    const [j, g] = pack(at, { way: [0, 1] }, size), [h, b] = pack(TYPES[type].from(fresh), { s, f: -1, way: [0, 1] }, size); return [[type, n, s, 0, 3, j, h], join([g, b])];
  }
  if (f < 0 || (!f && type < 2)) { const [h, b] = pack(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), { s: s * a.BYTES_PER_ELEMENT, way, row }, size); return [[type, n, s, -1, h], b]; } // bit bit
  const byte = a.BYTES_PER_ELEMENT === 1; if (!byte && (mix || step > 1 || [way].flat().includes(4))) throw new Error('mix, step ve yol 4 yalnız baytta'); const V = Array.from({ length: s }, (_, c) => { const v = new Float64Array(R); for (let r = 0, i = c; r < R; r++, i += s) v[r] = f ? Math.round(a[i] * f) : step > 1 ? Math.round(a[i] / step) : a[i]; return v; });
  if (mix) for (const c of [0, 2]) for (let r = 0; r < R; r++) V[c][r] = V[c][r] - V[1][r] & 255;
  const C = V.map(v => { let best = null; for (const y of [way].flat()) { const q = column(v, y, byte, row); q.k = size(q.b); if (!best || q.k < best.k) best = q; } return best; });
  const head = [type, n, s, f, same(C.map(q => q.way)), same(C.map(q => q.w)), same(C.map(q => q.z))]; if (row || mix || step > 1) head.push(row, mix, step); return [head, join(C.map(q => q.b))];
}

/** pack'in tersi. u: baytlar, at: başladıkları yer. Dönen: [dizi, okunan bayt]. */
export function unpack([type, n, s, f, way, w, z, row = 0, mix = 0, step = 1], u, at) {
  if (f === -1) { const [b, size] = unpack(way, u, at); return [new TYPES[type](b.buffer), size]; }
  if (way === 3) { const [k, p] = unpack(w, u, at), [a, q] = unpack(z, u, at + p), out = new TYPES[type](n); for (let r = 0, o = 0, m = 0; r < k.length; r++) { let i = (k[r] ? m - k[r] : m++) * s; for (let c = 0; c < s; c++) out[o++] = a[i++]; } return [out, p + q]; }
  const out = new TYPES[type](n), R = n / s, k = f ? 1 / f : 1, byte = type === 2 || type === 3, of = (v, c) => (typeof v === 'number' ? v : v[c]); let p = at;
  for (let c = 0; c < s; c++) {
    const Y = of(way, c), W = of(w, c), sign = of(z, c); let acc = 0;
    if (byte) { // baytta fark 256'da sarar
      if (Y === 4) { const up = row * s; for (let r = 0, x = 0, i = c; r < R; r++, i += s) { const l = x ? out[i - s] : 0, t = r >= row ? out[i - up] : 0; out[i] = u[p++] + guess(l, t, x && r >= row ? out[i - up - s] : 0); if (++x === row) x = 0; } }
      else if (Y) for (let i = c; i < n; i += s) out[i] = acc = acc + u[p++] & 255; else for (let i = c; i < n; i += s) out[i] = u[p++]; continue;
    }
    let p1 = p + R, p2 = p1 + R, p3 = p2 + R;
    for (let i = c; i < n; i += s) {
      let v = u[p++]; if (W > 1) v |= u[p1++] << 8; if (W > 2) v |= u[p2++] << 16; if (W > 3) v = (v | u[p3++] << 24) >>> 0;
      if (Y === 2) { out[i] = acc - v; if (!v) acc++; continue; } if (sign) v = v & 1 ? -(v + 1) / 2 : v / 2; if (Y) acc = v += acc; out[i] = f ? v * k : v;
    }
    p += R * (W - 1);
  }
  if (mix) for (let i = 0; i < n; i += s) { out[i] += out[i + 1]; out[i + 2] += out[i + 1]; } if (step > 1) for (let i = 0; i < n; i++) { const v = out[i] * step; out[i] = v > 255 ? 255 : v; }
  return [out, p - at];
}

const isArray = v => ArrayBuffer.isView(v) && !(v instanceof DataView);
/** Ağacı parçaya çevirir. how(yol, dizi) → pack ayarı ya da denenecek ayarların listesi; size(baytlar): karşılaştırma ölçüsü (deflate boyu); note(yol, dizi, seçilen ayar, ölçü): döküm için. */
export function encode(tree, how = () => ({}), size = u => u.length, note = null) {
  const heads = [], bodies = []; const walk = (v, path) => {
    if (isArray(v)) { let best = null; for (const o of [how(path, v)].flat()) { let q; try { q = pack(v, o, size); } catch (e) { if (o.must) throw e; continue; } const k = size(q[1]); if (!best || k < best.k) best = { k, q, o }; } if (!best) best = { q: pack(v) }; note?.(path, v, best.o, best.k); heads.push(best.q[0]); bodies.push(best.q[1]); return { $: heads.length - 1 }; }
    if (Array.isArray(v)) return v.map((q, i) => walk(q, path + '.' + i)); if (typeof v === 'number') return Object.is(v, -0) ? { $: '-0' } : Number.isFinite(v) ? v : { $: String(v) }; if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v !== 'object' || (Object.getPrototypeOf(v) || Object.prototype) !== Object.prototype) throw new Error('pakete giremez: ' + path + ' ' + (v?.constructor?.name || typeof v)); const o = {}; for (const k in v) if (v[k] !== undefined) o[k] = walk(v[k], path ? path + '.' + k : k); return o;
  };
  const text = new TextEncoder().encode(JSON.stringify({ t: walk(tree, ''), a: heads })), size4 = new Uint8Array(4); new DataView(size4.buffer).setUint32(0, text.length, true); return join([size4, text, ...bodies]);
}
export function decode(u) {
  const n = new DataView(u.buffer, u.byteOffset).getUint32(0, true), { t, a } = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))), arrays = []; let at = 4 + n; for (const h of a) { const [v, size] = unpack(h, u, at); arrays.push(v); at += size; }
  const walk = v => { if (!v || typeof v !== 'object') return v; if ('$' in v) return typeof v.$ === 'string' ? Number(v.$) : arrays[v.$]; if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (typeof v[i] === 'object') v[i] = walk(v[i]); return v; } for (const k in v) if (typeof v[k] === 'object') v[k] = walk(v[k]); return v; };
  return { tree: walk(t), arrays };
}
