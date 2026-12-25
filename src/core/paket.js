/**
 * Sayı paketi: içinde tipli diziler olan bir veri ağacının sıkışmaya uygun bayt hâli. Kodlama derlerken (tools/pisir.mjs), açma ayrı işçide yapılır (world/pismis.js);
 * ne three'ye ne tarayıcıya bağımlıdır. Bir parça: [yazının boyu u32][yazı: { t: ağaç, dizilerin yerinde { $: sıra }, JSON'a sığmayan sayıların yerinde { $: 'Infinity' }, a: dizi başlıkları }][dizilerin baytları].
 * Dizi başlığı [tür, adet, s, f, yol, w, z]. s: kayıt başına sayı (konumda 3), f: kesirli sayının katı (değer = tam sayı / f; 0: bit bit aynı), w: sayı başına bayt, z: işaret en alt bitte.
 * yol 0 olduğu gibi, 1 bir önceki kaydın aynı sayısından farkı, 2 o ana dek görülen en büyük sıraya uzaklığı (üçgen dizini), 3 yinelenen kayıtların sözlüğü (sıraları u16, ardından yalnız yeni kayıtlar). Kaydın her sayısının her baytı ayrı düzleme yazılır:
 * benzer baytlar yan yana gelir, deflate onları bulur.
 */
const TYPES = [Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array];

/** Diziyi [başlık, baytlar] yapar. */
export function pack(a, { s = 1, f = 0, way = 0 } = {}) {
  const type = TYPES.indexOf(a.constructor), n = a.length, R = n / s; if (type < 0 || R % 1) throw new Error('paketlenemez: ' + a.constructor.name + ' ' + n + '/' + s);
  if (way === 3) {
    const seen = new Map(), at = new Uint16Array(R), fresh = []; for (let r = 0; r < R; r++) { let k = ''; for (let c = 0; c < s; c++) k += a[r * s + c] + ','; const n = fresh.length / s, old = seen.get(k); if (old !== undefined && n - old < 65536) at[r] = n - old; else { seen.set(k, n); for (let c = 0; c < s; c++) fresh.push(a[r * s + c]); } }
    const [h, b] = pack(TYPES[type].from(fresh), { s }), [j, g] = pack(at), out = new Uint8Array(g.length + b.length); out.set(g); out.set(b, g.length); return [[type, n, s, 0, 3, out.length / n, 0, j, h], out];
  }
  if (!f && type < 2) { // bit bit
    const w = a.BYTES_PER_ELEMENT, u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), out = new Uint8Array(u.length); for (let c = 0, o = 0; c < s; c++) for (let b = 0; b < w; b++) for (let r = 0; r < R; r++) out[o++] = u[(r * s + c) * w + b]; return [[type, n, s, 0, 0, w, 0], out];
  }
  const v = new Float64Array(n), byte = a.BYTES_PER_ELEMENT === 1, q = i => (f ? Math.round(a[i] * f) : a[i]); let top = 0, high = 0, z = 0;
  for (let i = 0; i < n; i++) {
    let c = way === 2 ? high - q(i) : way && i >= s ? q(i) - q(i - s) : q(i); if (way === 2) { if (c < 0) throw new Error('dizin sıçradı'); if (!c) high++; } if (byte) c &= 255; if (c < 0) z = 1; v[i] = c;
  }
  if (z) for (let i = 0; i < n; i++) v[i] = v[i] >= 0 ? v[i] * 2 : -v[i] * 2 - 1; for (let i = 0; i < n; i++) if (v[i] > top) top = v[i]; if (!(top <= 4294967295)) throw new Error('sığmadı: ' + top);
  const w = top < 256 ? 1 : top < 65536 ? 2 : top < 16777216 ? 3 : 4, out = new Uint8Array(n * w); for (let c = 0, o = 0; c < s; c++) for (let b = 0; b < w; b++) { const k = 256 ** b; for (let r = 0; r < R; r++) out[o++] = Math.floor(v[r * s + c] / k) & 255; }
  return [[type, n, s, f, way, w, z], out];
}

/** pack'in tersi. u: baytlar, at: başladıkları yer. Dönen: [dizi, okunan bayt]. */
export function unpack([type, n, s, f, way, w, z, codes, fresh], u, at) {
  if (way === 3) { const [k, p] = unpack(codes, u, at), [a, q] = unpack(fresh, u, at + p), out = new TYPES[type](n); for (let r = 0, o = 0, m = 0; r < k.length; r++) { let i = (k[r] ? m - k[r] : m++) * s; for (let c = 0; c < s; c++) out[o++] = a[i++]; } return [out, p + q]; }
  const out = new TYPES[type](n), R = n / s, size = n * w, k = f ? 1 / f : 1;
  if (!f && type < 2) { const b8 = new Uint8Array(out.buffer), step = s * w; for (let j = 0, o = at; j < step; j++) for (let i = j; i < size; i += step) b8[i] = u[o++]; return [out, size]; }
  for (let c = 0; c < s; c++) {
    let p0 = at + c * R * w, p1 = p0 + R, p2 = p1 + R, p3 = p2 + R, acc = 0;
    if (type === 2 || type === 3) { if (way) for (let i = c; i < n; i += s) out[i] = acc = acc + u[p0++] & 255; else for (let i = c; i < n; i += s) out[i] = u[p0++]; continue; }
    for (let i = c; i < n; i += s) {
      let v = u[p0++]; if (w > 1) v |= u[p1++] << 8; if (w > 2) v |= u[p2++] << 16; if (w > 3) v = (v | u[p3++] << 24) >>> 0;
      if (way === 2) { out[i] = acc - v; if (!v) acc++; continue; } if (z) v = v & 1 ? -(v + 1) / 2 : v / 2; if (way) acc = v += acc; out[i] = f ? v * k : v;
    }
  }
  return [out, size];
}

const isArray = v => ArrayBuffer.isView(v) && !(v instanceof DataView);
/** Ağacı parçaya çevirir. how(yol, dizi) → pack ayarı ya da denenecek ayarların listesi; size(baytlar): karşılaştırma ölçüsü (deflate boyu); note(yol, dizi, seçilen ayar, ölçü): döküm için. */
export function encode(tree, how = () => ({}), size = u => u.length, note = null) {
  const heads = [], bodies = []; const walk = (v, path) => {
    if (isArray(v)) { let best = null; for (const o of [how(path, v)].flat()) { let q; try { q = pack(v, o); } catch (e) { if (o.must) throw e; continue; } const k = size(q[1]); if (!best || k < best.k) best = { k, q, o }; } if (!best) best = { q: pack(v) }; note?.(path, v, best.o, best.k); heads.push(best.q[0]); bodies.push(best.q[1]); return { $: heads.length - 1 }; }
    if (Array.isArray(v)) return v.map((q, i) => walk(q, path + '.' + i)); if (typeof v === 'number') return Object.is(v, -0) ? { $: '-0' } : Number.isFinite(v) ? v : { $: String(v) }; if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v !== 'object' || (Object.getPrototypeOf(v) || Object.prototype) !== Object.prototype) throw new Error('pakete giremez: ' + path + ' ' + (v?.constructor?.name || typeof v)); const o = {}; for (const k in v) if (v[k] !== undefined) o[k] = walk(v[k], path ? path + '.' + k : k); return o;
  };
  const text = new TextEncoder().encode(JSON.stringify({ t: walk(tree, ''), a: heads })), out = new Uint8Array(4 + text.length + bodies.reduce((n, b) => n + b.length, 0)); new DataView(out.buffer).setUint32(0, text.length, true); out.set(text, 4);
  let o = 4 + text.length; for (const b of bodies) { out.set(b, o); o += b.length; } return out;
}
export function decode(u) {
  const n = new DataView(u.buffer, u.byteOffset).getUint32(0, true), { t, a } = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))), arrays = []; let at = 4 + n; for (const h of a) { const [v, size] = unpack(h, u, at); arrays.push(v); at += size; }
  const walk = v => { if (!v || typeof v !== 'object') return v; if ('$' in v) return typeof v.$ === 'string' ? Number(v.$) : arrays[v.$]; if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (typeof v[i] === 'object') v[i] = walk(v[i]); return v; } for (const k in v) if (typeof v[k] === 'object') v[k] = walk(v[k]); return v; };
  return { tree: walk(t), arrays };
}
