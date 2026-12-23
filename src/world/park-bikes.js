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
function open() {
  if (K) return K; const b = fromBase64(data), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), raw = inflate(b.subarray(4 + n), J.size); K = {};
  const wide = (at, n, T) => { const r = new T(n); let v = 0; for (let k = 0; k < n; k++) { v = v + (raw[at + k] | raw[at + n + k] << 8); r[k] = v; } return r; };
  for (const { id, mats, lods, ...pose } of J.bikes) K[id] = { ...pose, mats: mats.map(([hex, gloss, tint]) => { _c.set(hex); return { rgb: [_c.r, _c.g, _c.b], fx: [tint ? PAINT.gloss : gloss, tint, 0, 0], tint }; }), lods: lods.map(l => {
    const n = l.nv * 3, p = new Int16Array(n); for (let k = 0, v = 0; k < n; k++) { if (k % l.nv === 0) v = 0; v += raw[l.p + k] | raw[l.p + n + k] << 8; p[k] = v; } // sütun sütun farklar
    return { nv: l.nv, p, n: new Int8Array(raw.buffer, raw.byteOffset + l.n, n), m: raw.subarray(l.m, l.m + l.nv), i: wide(l.i, l.ni, Uint16Array) };
  }) };
  return K;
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
