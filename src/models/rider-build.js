/**
 * Sürücü birleştirici: derili paket parçalarını (tools/models/gear) kuşanıma göre iki ağda toplar: kumaş (forma + pantolon atlası) ve takım (ten, kask, koruma, ayakkabı).
 * Köşe düzeni (28 bayt): position i16x4 (±SCALE m), normal i16x2, aMix u8x4 (malzeme, gölge, dalga, -), uv u16x2, skinIndex u8x4, skinWeight u8x4.
 * Kumaş ağında ayrıca ayakta duruş biçimi: aDur i16x4 (konum farkı, ±DUR m), aDurN i8x4 (normal).
 */
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { finish } from '../core/slice.js';

export const SCALE = 2, DUR = 32767 * 2e-5;
const Q = 32767 / SCALE, CHUNK = 3000; // bir seferde yazılan köşe
const ORTULU = { 'ten:cloth': 'forma:cloth' }; // tenin giysi altında kalan yeri giysinin rengindedir (govde.py, ortulu)

export class SoftBuilder {
  constructor() { this.mats = []; this.id = {}; this.list = []; this.nv = this.ni = 0; this.dark = -1; }
  /** Bundan sonrakiler yalnız gölge haritasına çizilir. */
  shadow() { this.dark = this.ni; return this; }
  mat(name) { return this.id[name] ??= this.mats.push(name) - 1; }
  /** slot: malzeme adlarının önüne gelen takım yuvası ('kask:shell'). alt: başka kuşanımdaki biçim. box: parçanın uv karesinin atlastaki yeri [x, y, g, y] (0..1, sol alt). plain: uv'si metre olan (atlassız) malzeme adları. dur: ayakta duruştaki biçimin adı. flap: rüzgâr payının çarpanı. keep(x, y, z): bağlama uzayında görünen köşeler; hiçbir köşesi görünmeyen üçgen atılır. */
  part(pack, name, level, { slot = '', alt = null, dur = null, box = null, plain = null, keep = null, flap = 1 } = {}) {
    let g = pack.has(name) ? pack.get(name, level) : miss(name); if (!g) return this; if (keep) g = { ...g, idx: sift(g, keep) }; const used = new Uint8Array(256); this.list.push({ g, a: alt && pack.alt(name, level, alt), d: dur && pack.alt(name, level, dur), slot, names: pack.mats, box, plain, used, flap }); this.nv += g.nv; this.ni += g.idx.length; return this;
  }
  /** Bir parçanın [k0, k1) köşelerini base'ten başlayarak dizilere yazar. */
  write(out, { g, a, d, box, flap }, map, at, k0, k1, base) {
    const { P, N, M, T, B, W, D, E } = out, { raw, u16, i16, o, s } = g; let v = base + k0;
    for (let k = k0; k < k1; k++, v++) {
      const h = k * 12, c = k * 24; let x = o[0] + u16[h] * s, y = o[1] + u16[h + 1] * s, z = o[2] + u16[h + 2] * s; if (a) { x += a.d[k * 4] * 2e-5; y += a.d[k * 4 + 1] * 2e-5; z += a.d[k * 4 + 2] * 2e-5; N[v * 2] = a.n[k * 8 + 6] * 258; N[v * 2 + 1] = a.n[k * 8 + 7] * 258; } else { N[v * 2] = i16[h + 4]; N[v * 2 + 1] = i16[h + 5]; }
      if (D) { const p = v * 4; if (d) { for (let j = 0; j < 3; j++) D[p + j] = d.d[k * 4 + j] - (a ? a.d[k * 4 + j] : 0); E[p] = d.n[k * 8 + 6]; E[p + 1] = d.n[k * 8 + 7]; } else { E[p] = N[v * 2] / 258; E[p + 1] = N[v * 2 + 1] / 258; } }
      P[v * 4] = Math.round(x * Q); P[v * 4 + 1] = Math.round(y * Q); P[v * 4 + 2] = Math.round(z * Q); M[v * 4] = map[raw[c + 6]]; M[v * 4 + 1] = raw[c + 7]; M[v * 4 + 2] = raw[c + 23] * flap; let t = u16[h + 6], w = u16[h + 7]; if (at[raw[c + 6]]) { t = (box[0] + t / 65535 * box[2]) * 65535; w = (box[1] + w / 65535 * box[3]) * 65535; } T[v * 2] = t; T[v * 2 + 1] = w;
      const q = v * 4; B[q] = raw[c + 16]; B[q + 1] = raw[c + 17]; B[q + 2] = raw[c + 18]; B[q + 3] = raw[c + 19]; W[q] = raw[c + 20]; W[q + 1] = raw[c + 21]; W[q + 2] = raw[c + 22]; W[q + 3] = 255 - W[q] - W[q + 1] - W[q + 2];
    }
  }
  /** Üreteç (core/slice.js): köşeleri öbek öbek yazar, arada durabilir. Dönüş: BufferGeometry. */
  *pour() { // normal iki bileşenlidir (sekizyüzlü); adı 'normal' olmalı: three bu öznitelik yoksa yüzeyi köşeli çizer
    const { nv, ni } = this, P = new Int16Array(nv * 4), N = new Int16Array(nv * 2), M = new Uint8Array(nv * 4), T = new Uint16Array(nv * 2), B = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), morph = this.list.some(l => l.d), D = morph && new Int16Array(nv * 4), E = morph && new Int8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), out = { P, N, M, T, B, W, D, E }; let v = 0, i = 0, since = 0;
    for (const q of this.list) {
      const { g, slot, names, box, plain, used } = q, { raw } = g, map = new Uint8Array(256), at = new Uint8Array(256); for (let k = 0; k < g.nv; k++) used[raw[k * 24 + 6]] = 1; names.forEach((n, k) => { if (used[k]) { map[k] = this.mat(ORTULU[slot + n] || slot + n); at[k] = box && !plain?.has(n) ? 1 : 0; } });
      for (let k = 0; k < g.nv; k += CHUNK) { const e = Math.min(g.nv, k + CHUNK); this.write(out, q, map, at, k, e, v); if ((since += e - k) >= CHUNK) { since = 0; yield; } }
      for (let k = 0; k < g.idx.length; k++) I[i++] = v + g.idx[k]; v += g.nv;
    }
    const geo = new BufferGeometry(), at = (n, a, s, norm) => geo.setAttribute(n, new BufferAttribute(a, s, norm)); at('position', P, 4, true); at('normal', N, 2, true); at('aMix', M, 4, false); at('uv', T, 2, true); at('skinIndex', B, 4, false); at('skinWeight', W, 4, true); if (morph) { at('aDur', D, 4, true); at('aDurN', E, 4, true); } geo.setIndex(new BufferAttribute(I, 1));
    geo.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.5); geo.userData.main = this.dark < 0 ? ni : this.dark; geo.setDrawRange(0, geo.userData.main); return geo;
  }
  geometry() { return finish(this.pour()); }
}
const sift = ({ idx, nv, u16, o, s }, keep) => { const at = new Uint8Array(nv), out = []; for (let k = 0; k < nv; k++) at[k] = keep(o[0] + u16[k * 12] * s, o[1] + u16[k * 12 + 1] * s, o[2] + u16[k * 12 + 2] * s) ? 1 : 0; for (let k = 0; k < idx.length; k += 3) if (at[idx[k]] | at[idx[k + 1]] | at[idx[k + 2]]) out.push(idx[k], idx[k + 1], idx[k + 2]); return out; };
const missed = new Set(), miss = n => { if (!missed.has(n)) { missed.add(n); console.warn('sürücü parçası yok:', n); } return null; };
