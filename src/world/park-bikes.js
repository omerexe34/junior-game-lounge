/**
 * Dünyada duran bisikletler: oyunun kendi modellerinden türetilmiş üç kademeli sade eşyalar (yazan: tools/models/park.mjs, assets/park.bin).
 * Kitin yontma tezgâhına (Sculpt) işlenir; boya rengi örnek rengidir, öteki parçalar kendi rengini taşır.
 */
import { Color } from 'three';
import { fromBase64, inflate } from '../models/inflate.js';
import data from '../../assets/park.bin';

export const PARK = ['firtina', 'kartal', 'yoruk', 'poyraz', 'keci'];
/** Askıda duran bisikletlerin boyaları. */
export const PARK_COLORS = ['#c8302a', '#1773b8', '#e9e4d6', '#2f8f83', '#d9a21f', '#2c2e33', '#d9532c'];
let K = null; const PAINT = { gloss: 0.78 }, _c = new Color();
/** Arşivin baytları. İşçiye işle birlikte gider (kit-gather.js); işçi feed ile kendi kopyasını kurar. */
let bytes = null; export const archive = () => (bytes ||= fromBase64(data)), feed = b => { bytes = b; };
function open() {
  if (K) return K; const b = archive(), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), raw = inflate(b.subarray(4 + n), J.size); K = {};
  const wide = (at, n, T) => { const r = new T(n); let v = 0; for (let k = 0; k < n; k++) { v = v + (raw[at + k] | raw[at + n + k] << 8); r[k] = v; } return r; };
  for (const { id, mats, lods, ...pose } of J.bikes) K[id] = { ...pose, mats: mats.map(([hex, gloss, tint]) => { _c.set(hex); return { rgb: [_c.r, _c.g, _c.b], fx: [tint ? PAINT.gloss : gloss, tint, 0, 0], tint }; }), lods: lods.map(l => {
    const n = l.nv * 3, p = new Int16Array(n); for (let k = 0, v = 0; k < n; k++) { if (k % l.nv === 0) v = 0; v += raw[l.p + k] | raw[l.p + n + k] << 8; p[k] = v; } // sütun sütun farklar
    return { nv: l.nv, p, n: new Int8Array(raw.buffer, raw.byteOffset + l.n, n), m: raw.subarray(l.m, l.m + l.nv), i: wide(l.i, l.ni, Uint16Array) };
  }) };
  for (const id in K) K[id].lods[2] = closeWheels(K[id]); return K;
}
/**
 * Uzak kademenin tekerleri burada yeniden kurulur: arşivdeki halka içi açık ve jantsızdır, çaprazdan bakınca tekerin yarısı kaybolur, kalanı tel gibi durur.
 * Kesit üçgendir: iki yanak dışarı, jant yüzü içeri bakar; açık yanaklı lastikte koyu taban ayrı şerittir. Yanak ve jant rengi bir üst kademenin aynı yerdeki köşesinden okunur.
 */
function closeWheels({ lods: [, mid, far], mats, front, rear }) {
  const tread = far.m[far.nv - 1], V = [], I = [], id = []; let w = 0;
  for (let v = 0; v < far.nv; v++) { if (far.m[v] === tread) { w = Math.max(w, far.p[v] / 8e3); continue; } id[v] = V.length; V.push([0, 1, 2].map(c => far.p[c * far.nv + v]).concat([0, 1, 2].map(c => far.n[c * far.nv + v]), far.m[v])); }
  for (let k = 0; k < far.i.length; k++) if (far.m[far.i[k]] !== tread) I.push(id[far.i[k]]);
  const at = (x, r) => { let best = 9, m = tread; for (let v = 0; v < mid.nv; v++) { const d = Math.hypot(mid.p[v] / 1e4 - x, Math.hypot(mid.p[mid.nv + v] / 1e4 - front[0], mid.p[2 * mid.nv + v] / 1e4 - front[1]) - r); if (d < best) { best = d; m = mid.m[v]; } } return m; };
  const wall = at(w, front[2] - w * 0.7), rim = at(0.011, front[2] - w * 1.75 - 0.021), tan = mats[wall].rgb[0] > mats[tread].rgb[0] + 0.1, N = 10;
  for (const [y, z, R] of [front, rear]) {
    const r = R - w * 1.75 - 0.02, q = R - w * 0.7, side = k => [[k * w, r, k * 0.9, 0.44, wall], ...(tan ? [[k * w, q, k * 0.9, 0.44, wall], [k * w, q, k * 0.7, 0.7, tread]] : [])];
    const L = [...side(-1), [0, R, 0, 1, tread], ...side(1).reverse(), [w, r, 0, -1, rim], [-w, r, 0, -1, rim]], from = V.length; // kesitin noktaları: [x, yarıçap, normal x, normal r, malzeme]
    for (const [x, d, nx, nr, m] of L) for (let s = 0; s < N; s++) { const a = s / N * 2 * Math.PI, S = Math.sin(a), C = Math.cos(a); V.push([x * 1e4, (y + S * d) * 1e4, (z + C * d) * 1e4, nx * 127, S * nr * 127, C * nr * 127, m]); }
    for (let k = 0; k + 1 < L.length; k++) if (L[k][0] !== L[k + 1][0] || L[k][1] !== L[k + 1][1]) for (let s = 0; s < N; s++) { const a = from + k * N, b = a + N, t = (s + 1) % N; I.push(a + s, b + s, b + t, a + s, b + t, a + t); }
  }
  const n = V.length, col = (T, c) => T.from({ length: n * 3 }, (_, k) => V[k % n][c + Math.floor(k / n)]); return { nv: n, p: col(Int16Array, 0), n: col(Int8Array, 3), m: Uint8Array.from(V, v => v[6]), i: Uint16Array.from(I) };
}
/** Bisikleti geçerli çerçeveye ekler. lod 0 yakın, 1 orta, 2 uzak. color verilirse boya köşeye işlenir, verilmezse örnek rengiyle boyanır. */
export function parkBike(S, id, lod = 0, color = null) {
  const b = open()[id], { nv, p, n, m, i } = b.lods[lod], base = S.buf.p.length / 3; let was = -1; if (color) _c.set(color); const own = color ? [_c.r, _c.g, _c.b] : [1, 1, 1];
  for (let v = 0; v < nv; v++) { if (m[v] !== was) { const q = b.mats[was = m[v]]; S.rgb = q.tint ? own : q.rgb; S.fx = q.tint && color ? [q.fx[0], 0, 0, 0] : q.fx; } S.v(p[v] / 1e4, p[nv + v] / 1e4, p[2 * nv + v] / 1e4, n[v] / 127, n[nv + v] / 127, n[2 * nv + v] / 127); }
  for (let k = 0; k < i.length; k++) S.buf.i.push(base + i[k]); return S;
}
/** Sele burnu H yüksekliğindeki kirişe takılı, ön teker yerde duruş -> { rx: yatma, y, z: modelin kirişe göre yeri }. Koordinatlar [y, z]. */
export function saddlePose(id, H) {
  const { seat, front: [fy, fz, R] } = open()[id], sy = seat[0] - 0.05, sz = seat[1] + 0.075, E = sy - fy, D = fz - sz, a = Math.asin(Math.min(1, (H - R) / Math.hypot(E, D))) - Math.atan2(E, D), c = Math.cos(a), s = Math.sin(a);
  return { rx: a, y: R - fy * c + fz * s, z: -(sy * s + sz * c) };
}
/** Çatal tacından asılı, ön teker yukarıda duruş: taç noktasının model içindeki yeri. */
export const crownOf = id => open()[id].crown;
