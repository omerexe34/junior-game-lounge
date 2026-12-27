/**
 * Sürücü birleştirici: derili paket parçalarını (tools/models/gear) kuşanıma göre iki ağda toplar: kumaş (forma + pantolon atlası) ve takım (ten, kask, koruma, ayakkabı).
 * Köşe düzeni (28 bayt): position i16x4 (±SCALE m), normal i16x2, aMix u8x4 (malzeme, gölge, dalga, -), uv u16x2, skinIndex u8x4, skinWeight u8x4.
 * Kumaş ağında ayrıca ayakta duruş biçimi: aDur i16x4 (konum farkı, ±DUR m), aDurN i8x4 (normal). Kumaşın teğeti (kırışık haritasının yatay ekseni) boş duran
 * iki yere yazılır: aMix.w ve position.w, sekizyüzlü iki sayı; position.w'nin eksi işareti uv'nin aynalı olduğunu söyler. Telefonun kumaşı (lite-model.js) okur.
 */
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { smooth } from '../core/math.js';
import { finish } from '../core/slice.js';

export const SCALE = 2, DUR = 32767 * 2e-5;
const Q = 32767 / SCALE, CHUNK = 3000; // bir seferde yazılan köşe
const ORTULU = { 'ten:cloth': 'forma:cloth' }; // tenin giysi altında kalan yeri giysinin rengindedir (govde.py, ortulu)

/** Parçadan yalnız üçgenlerin kullandığı köşeleri alır: siperliğin ucu için bütün kaskın köşeleri belleğe girmesin. */
function trim(g) {
  const to = new Map(), idx = g.idx.map(v => (to.has(v) || to.set(v, to.size), to.get(v))), raw = new Uint8Array(to.size * 24); for (const [v, k] of to) raw.set(g.raw.subarray(v * 24, v * 24 + 24), k * 24);
  return { ...g, idx, nv: to.size, raw, u16: new Uint16Array(raw.buffer), i16: new Int16Array(raw.buffer) };
}

export class SoftBuilder {
  constructor() { this.mats = []; this.id = {}; this.list = []; this.nv = this.ni = 0; this.dark = -1; this.eyes = 0; }
  /** Bundan sonrakiler yalnız gölge haritasına çizilir. */
  shadow() { this.dark = this.ni; return this; }
  /** Buraya kadarkiler yalnız sürücünün kendi gözünden görünür (rider-own.js). */
  own() { this.eyes = this.ni; return this; }
  mat(name) { return this.id[name] ??= this.mats.push(name) - 1; }
  /** slot: malzeme adlarının önüne gelen takım yuvası ('kask:shell'). alt: başka kuşanımdaki biçim. box: parçanın uv karesinin atlastaki yeri [x, y, g, y] (0..1, sol alt). plain: uv'si metre olan (atlassız) malzeme adları. dur: ayakta duruştaki biçimin adı. flap: rüzgâr payının çarpanı. bone: parça bütünüyle bu kemiğe bağlanır. as: bütün parça bu malzemededir ve göze dönüktür (normali -z): kenar ışığı ve gök onu ağartmaz. fit: kumaşı yer yer bastırır (gear/canta.js fit). tuck: [y0, y1, her zaman, ayakta]: y0'dan y1'e artarak normalin tersine çekilir (m): belin içine giren pantolon formadan çıkmaz. keep(x, y, z, malzeme adı): bağlama uzayında görünen köşeler; hiçbir köşesi görünmeyen üçgen atılır. */
  part(pack, name, level, { slot = '', alt = null, dur = null, box = null, plain = null, keep = null, flap = 1, bone = -1, as = '', fit = null, tuck = null } = {}) {
    let g = pack.has(name) ? pack.get(name, level) : miss(name); if (!g) return this; if (keep) g = { ...g, idx: sift(g, keep, pack.mats) }; if (bone >= 0) g = trim(g); const used = new Uint8Array(256); this.list.push({ g, a: alt && pack.alt(name, level, alt), d: dur && pack.alt(name, level, dur), slot, names: pack.mats, box, plain, used, flap, bone, as, fit: fit && { ...fit, a: fit.alt && pack.alt(name, level, fit.alt), d: fit.dur && dur && pack.alt(name, level, fit.dur) }, tuck }); this.nv += g.nv; this.ni += g.idx.length; return this;
  }
  /** Bir parçanın [k0, k1) köşelerini base'ten başlayarak dizilere yazar. */
  write(out, { g, a, d, box, flap, bone, as, fit, tuck }, map, at, k0, k1, base) {
    const { P, N, M, T, B, W, D, E } = out, { raw, u16, i16, o, s } = g; let v = base + k0;
    for (let k = k0; k < k1; k++, v++) {
      const h = k * 12, c = k * 24; let x = o[0] + u16[h] * s, y = o[1] + u16[h + 1] * s, z = o[2] + u16[h + 2] * s; if (a) { x += a.d[k * 4] * 2e-5; y += a.d[k * 4 + 1] * 2e-5; z += a.d[k * 4 + 2] * 2e-5; N[v * 2] = a.n[k * 8 + 6] * 258; N[v * 2 + 1] = a.n[k * 8 + 7] * 258; } else { N[v * 2] = as ? 32767 : i16[h + 4]; N[v * 2 + 1] = as ? 32767 : i16[h + 5]; }
      const ic = tuck && y > tuck[0] ? smooth(tuck[0], tuck[1], y) : 0; let nx = 0, ny = 0, nz = 0; if (ic) { nx = N[v * 2] / 32767; ny = N[v * 2 + 1] / 32767; nz = 1 - Math.abs(nx) - Math.abs(ny); const t = Math.max(-nz, 0); nx += nx >= 0 ? -t : t; ny += ny >= 0 ? -t : t; const l = ic / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l; x -= nx * tuck[2]; y -= ny * tuck[2]; z -= nz * tuck[2]; }
      if (D) { const p = v * 4; if (d) { for (let j = 0; j < 3; j++) D[p + j] = d.d[k * 4 + j] - (a ? a.d[k * 4 + j] : 0); E[p] = d.n[k * 8 + 6]; E[p + 1] = d.n[k * 8 + 7]; } else { E[p] = N[v * 2] / 258; E[p + 1] = N[v * 2 + 1] / 258; if (ic) { D[p] = -nx * tuck[3] / 2e-5; D[p + 1] = -ny * tuck[3] / 2e-5; D[p + 2] = -nz * tuck[3] / 2e-5; } } }
      if (fit) { // yarı ezilmiş biçim ve kemer; ayaktaki biçim de aynı yoldan geçer
        const q = [x, y, z], w = fit.a ? fit.k(x, y, z) : 0, K = k * 4, L = k * 8, n = [N[v * 2], N[v * 2 + 1]]; if (w) { for (let j = 0; j < 3; j++) q[j] += fit.a.d[K + j] * 2e-5 * w; for (let j = 0; j < 2; j++) { const e = fit.a.n[L + 6 + j] * 258; N[v * 2 + j] = e * n[j] < 0 ? (w > 0.5 ? e : n[j]) : n[j] + (e - n[j]) * w; } } fit.pull?.(q);
        if (D && d) { const p = v * 4, b = [x, y, z]; for (let j = 0; j < 3; j++) b[j] += (D[p + j] + (w && fit.d ? (fit.d.d[K + j] - d.d[K + j]) * w : 0)) * 2e-5; fit.pull?.(b); for (let j = 0; j < 3; j++) D[p + j] = Math.round((b[j] - q[j]) * 5e4); } [x, y, z] = q;
      }
      P[v * 4] = Math.round(x * Q); P[v * 4 + 1] = Math.round(y * Q); P[v * 4 + 2] = Math.round(z * Q); M[v * 4] = map[raw[c + 6]]; M[v * 4 + 1] = as ? 0 : raw[c + 7]; M[v * 4 + 2] = raw[c + 23] * flap; let t = u16[h + 6], w = u16[h + 7]; if (at[raw[c + 6]]) { t = (box[0] + t / 65535 * box[2]) * 65535; w = (box[1] + w / 65535 * box[3]) * 65535; } T[v * 2] = t; T[v * 2 + 1] = w;
      const q = v * 4; B[q] = raw[c + 16]; B[q + 1] = raw[c + 17]; B[q + 2] = raw[c + 18]; B[q + 3] = raw[c + 19]; W[q] = raw[c + 20]; W[q + 1] = raw[c + 21]; W[q + 2] = raw[c + 22]; W[q + 3] = 255 - W[q] - W[q + 1] - W[q + 2]; if (bone >= 0) { B[q] = bone; W[q] = 255; W[q + 1] = W[q + 2] = W[q + 3] = 0; }
    }
  }
  /** Üreteç (core/slice.js): köşeleri öbek öbek yazar, arada durabilir. Dönüş: BufferGeometry. */
  *pour() { // normal iki bileşenlidir (sekizyüzlü); adı 'normal' olmalı: three bu öznitelik yoksa yüzeyi köşeli çizer
    const { nv, ni } = this, P = new Int16Array(nv * 4), N = new Int16Array(nv * 2), M = new Uint8Array(nv * 4), T = new Uint16Array(nv * 2), B = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), morph = this.list.some(l => l.d), D = morph && new Int16Array(nv * 4), E = morph && new Int8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), out = { P, N, M, T, B, W, D, E }; let v = 0, i = 0, since = 0;
    for (const q of this.list) {
      const { g, slot, names, box, plain, used, as } = q, { raw } = g, map = new Uint8Array(256), at = new Uint8Array(256); for (let k = 0; k < g.nv; k++) used[raw[k * 24 + 6]] = 1; names.forEach((n, k) => { if (used[k]) { map[k] = this.mat(as ? slot + as : ORTULU[slot + n] || slot + n); at[k] = box && !as && !plain?.has(n) ? 1 : 0; } });
      for (let k = 0; k < g.nv; k += CHUNK) { const e = Math.min(g.nv, k + CHUNK); this.write(out, q, map, at, k, e, v); if ((since += e - k) >= CHUNK) { since = 0; yield; } }
      for (let k = 0; k < g.idx.length; k++) I[i++] = v + g.idx[k]; v += g.nv;
    }
    if (morph) yield* tangents(out, I);
    const geo = new BufferGeometry(), at = (n, a, s, norm) => geo.setAttribute(n, new BufferAttribute(a, s, norm)); at('position', P, 4, true); at('normal', N, 2, true); at('aMix', M, 4, false); at('uv', T, 2, true); at('skinIndex', B, 4, false); at('skinWeight', W, 4, true); if (morph) { at('aDur', D, 4, true); at('aDurN', E, 4, true); } geo.setIndex(new BufferAttribute(I, 1));
    geo.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.5); geo.userData.main = this.dark < 0 ? ni : this.dark; geo.userData.eyes = this.eyes; geo.setDrawRange(this.eyes, geo.userData.main - this.eyes); return geo;
  }
  geometry() { return finish(this.pour()); }
}
const sift = ({ idx, nv, u16, raw, o, s }, keep, names) => { const at = new Uint8Array(nv), out = []; for (let k = 0; k < nv; k++) at[k] = keep(o[0] + u16[k * 12] * s, o[1] + u16[k * 12 + 1] * s, o[2] + u16[k * 12 + 2] * s, names[raw[k * 24 + 6]]) ? 1 : 0; for (let k = 0; k < idx.length; k += 3) if (at[idx[k]] | at[idx[k + 1]] | at[idx[k + 2]]) out.push(idx[k], idx[k + 1], idx[k + 2]); return out; };
/** Köşe teğetleri: üçgenlerin uv yönlerinin ortalaması, normale dik. */
function* tangents({ P, N, T: U, M }, I) {
  const n = N.length / 2, A = new Float32Array(n * 4), oct = (x, y, z) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; return z >= 0 ? [x, y] : [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; };
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]], u1 = U[b * 2] - U[a * 2], v1 = U[b * 2 + 1] - U[a * 2 + 1], u2 = U[c * 2] - U[a * 2], v2 = U[c * 2 + 1] - U[a * 2 + 1], d = Math.sign(u1 * v2 - u2 * v1), k = v2 * d, m = v1 * d;
    for (const v of [a, b, c]) { for (let j = 0; j < 3; j++) A[v * 4 + j] += (P[b * 4 + j] - P[a * 4 + j]) * k - (P[c * 4 + j] - P[a * 4 + j]) * m; A[v * 4 + 3] += d; } if (i % 6000 === 5997) yield;
  }
  for (let v = 0; v < n; v++) {
    let x = N[v * 2] / 32767, y = N[v * 2 + 1] / 32767, z = 1 - Math.abs(x) - Math.abs(y); const t = Math.max(-z, 0); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; const k = v * 4, s = (A[k] * x + A[k + 1] * y + A[k + 2] * z) / (x * x + y * y + z * z); let a = A[k] - x * s, b = A[k + 1] - y * s, c = A[k + 2] - z * s; if (Math.hypot(a, b, c) < 1e-3 * Math.hypot(A[k], A[k + 1], A[k + 2]) + 1e-6) { a = z; b = 0; c = -x || 1e-3; } // uv'si ezik üçgen: normale dik herhangi bir yön
    const [p, q] = oct(a, b, c); M[k + 3] = Math.max(2, Math.round((p * 0.5 + 0.5) * 255)); P[k + 3] = Math.max(1, Math.round((q * 0.5 + 0.5) * 32767)) * (A[k + 3] < 0 ? -1 : 1);
  }
}
const missed = new Set(), miss = n => { if (!missed.has(n)) { missed.add(n); console.warn('sürücü parçası yok:', n); } return null; };
