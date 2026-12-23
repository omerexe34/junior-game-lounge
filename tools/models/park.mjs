/**
 * Dünyada duran bisikletler (askılar, servis minibüsü, dükkân önü): oyunun kendi bisiklet modelinden sade eşyalar türetir.
 *   node --import ./tools/node-assets.mjs tools/models/park.mjs   ->  assets/park.bin (okuyan: src/world/park-bikes.js)
 * Kadro, çatal ve parçalar ikinci ayrıntı düzeyinden sadeleştirilir; tekerler burada yeniden kurulur, çünkü tel ve lastik sadeleşirken bozulur.
 * Biçim: başlık boyu (u32), başlık (JSON), sonra ham deflate. Kademe başına düz diziler: konum i16x3 (0,1 mm), normal i8x3, malzeme u8, dizin u16.
 */
import { writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { MeshoptSimplifier as MS } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { byId } from '../../src/data/catalog.js';
import { assemble } from '../../src/models/bike-build.js';
import { SCALE } from '../../src/models/builder.js';
import { materials } from '../../src/models/paint.js';
import { Color } from 'three';

const BIKES = [
  { id: 'firtina', brakes: 'br_h4', tires: 'ti_dh', rims: 'ri_siyah' }, { id: 'kartal', brakes: 'br_h4', tires: 'ti_tan', rims: 'ri_siyah' },
  { id: 'yoruk', brakes: 'br_h2', tires: 'ti_std', rims: 'ri_siyah' }, { id: 'poyraz', brakes: 'br_h2', tires: 'ti_std', rims: 'ri_gumus' }, { id: 'keci', brakes: 'br_h2', tires: 'ti_dirt', rims: 'ri_siyah' },
];
/** Kademeler: parçalar için üçgen payı, teker dilimi, tel sayısı. */
const LODS = [{ tris: 1800, seg: 24, spokes: 24 }, { tris: 620, seg: 14, spokes: 10 }, { tris: 0, seg: 9, spokes: 0 }]; // sonuncusunda parçalar boru iskelettir
const WHEEL = new Set(['tread', 'wall', 'rim', 'spoke', 'nipple']), GLOSS = m => Math.min(0.95, 1 - m.rough + (m.metal > 0.5 ? 0.1 : 0) + (m.coat || 0) * 0.15);

await MS.ready; const head = { bikes: [] }, blobs = []; let at = 0;
const put = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), r = at; blobs.push(b); at += b.length; return r; };

for (const b of BIKES) {
  const item = byId[b.id], brake = byId[b.brakes], tire = byId[b.tires], rim = byId[b.rims], A = assemble(item, { brake, tire }, 2, { flex: false }), g = A.geometry, o = A.o, M = materials(o, item, {}, { rim, brake, tire });
  const P = g.attributes.position.array, N = g.attributes.normal.array, X = g.attributes.aMix.array, I = g.index.array, names = A.mats, keep = []; for (let i = 0; i < I.length; i += 3) if (!WHEEL.has(names[X[I[i] * 4]])) keep.push(I[i], I[i + 1], I[i + 2]);
  // Tek numaralı köşelerle düz diziler: konum (m), normal, renk (sadeleştiricinin gözettiği nitelikler)
  const remap = new Map(), src = []; for (const v of keep) if (!remap.has(v)) { remap.set(v, src.length); src.push(v); } const idx = Uint32Array.from(keep, v => remap.get(v)), nv = src.length, pos = new Float32Array(nv * 3), att = new Float32Array(nv * 6), mat = new Uint8Array(nv), col = new Color();
  src.forEach((v, k) => {
    for (let c = 0; c < 3; c++) pos[k * 3 + c] = P[v * 4 + c] / 32767 * SCALE; let x = N[v * 2] / 32767, y = N[v * 2 + 1] / 32767, z = 1 - Math.abs(x) - Math.abs(y); const t = z < 0 ? -z : 0; x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; const l = Math.hypot(x, y, z);
    mat[k] = X[v * 4]; col.set((M[names[mat[k]]] || M.dark).color); att.set([x / l, y / l, z / l, Math.sqrt(col.r), Math.sqrt(col.g), Math.sqrt(col.b)], k * 6);
  });
  const lods = LODS.map((L, li) => {
    const [ix, err] = L.tris ? MS.simplifyWithAttributes(idx, pos, 3, att, 6, [0.05, 0.05, 0.05, 0.5, 0.5, 0.5], null, L.tris * 3, 1, ['Prune', 'Permissive']) : [[], 0], p = [], n = [], m = [], q = [], seen = new Map();
    for (const v of ix) { let k = seen.get(v); if (k === undefined) { seen.set(v, k = m.length); for (let c = 0; c < 3; c++) { p.push(pos[v * 3 + c]); n.push(att[v * 6 + c]); } m.push(mat[v]); } q.push(k); }
    const V = (x, y, z, nx, ny, nz, k) => { p.push(x, y, z); n.push(nx, ny, nz); m.push(names.indexOf(k)); return m.length - 1; };
    if (!L.tris) { // uzak sürüm: üç kenarlı borular
      const rod = (a, c, r, k, X = 0, Y = X) => { const d = [Y - X, c[0] - a[0], c[1] - a[1]], l = Math.hypot(...d), f = d.map(v => v / l), u = Math.abs(f[0]) > 0.7 ? [0, 1, 0] : [1, 0, 0], g1 = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], w = []; for (let s = 0; s < 3; s++) { const an = s / 3 * 2 * Math.PI, e = [0, 1, 2].map(j => u[j] * Math.cos(an) + g1[j] * Math.sin(an)); w.push([V(X + e[0] * r, a[0] + e[1] * r, a[1] + e[2] * r, ...e, k), V(Y + e[0] * r, c[0] + e[1] * r, c[1] + e[2] * r, ...e, k)]); } for (let s = 0; s < 3; s++) { const e = w[s], t = w[(s + 1) % 3]; q.push(e[0], t[0], t[1], e[0], t[1], e[1]); } };
      const H = o.head1, C = [o.S0[0] + o.up[0] * o.a2c, o.S0[1] + o.up[1] * o.a2c], S = [o.seat[0] - 0.2, o.seat[1] + 0.03], B = [H[0] + o.up[0] * 0.09, H[1] + o.up[1] * 0.09], bb = o.bb, r = o.axleR;
      rod(bb, C, 0.036, 'paint'); rod(S, H, 0.026, 'paint'); rod(bb, S, 0.026, 'paint'); rod(r, bb, 0.022, 'paint', -0.05, -0.03); rod(r, S, 0.018, 'paint', 0.05, 0.02); rod(S, o.seat, 0.02, 'post'); rod([o.seat[0], o.seat[1] - 0.12], [o.seat[0], o.seat[1] + 0.14], 0.045, 'saddle');
      for (const e of [1, -1]) rod(o.axleF, [B[0] - 0.09, B[1]], 0.026, 'lowers', e * o.legX, e * o.legX); rod(B, B, 0.017, 'bar', -0.39, 0.39); rod([bb[0] - o.crank, bb[1]], [bb[0] + o.crank, bb[1]], 0.02, 'crank', 0.08, -0.08);
    }
    // Tekerler: lastik ve jant kesiti dilim dilim döndürülür; teller iki yüzlü ince şerittir
    for (const [axle, R, hub] of [[o.axleF, o.R, 0.03], [o.axleR, o.Rr, 0.034]]) {
      const w = (tire.width || 0.06) / 2, prof = li === 0 ? [['wall', -w * 0.42, R - w * 1.75], ['wall', -w * 0.98, R - w * 0.85], ['tread', -w * 0.8, R - w * 0.24], ['tread', -w * 0.3, R], ['tread', w * 0.3, R], ['wall', w * 0.8, R - w * 0.24], ['wall', w * 0.98, R - w * 0.85], ['wall', w * 0.42, R - w * 1.75]]
        : li === 1 ? [['wall', -w * 0.5, R - w * 1.75], ['tread', -w, R - w * 0.7], ['tread', -w * 0.35, R], ['wall', w * 0.35, R], ['wall', w, R - w * 0.7], ['wall', w * 0.5, R - w * 1.75]] : [['tread', -w * 0.8, R - w * 1.7], ['tread', 0, R], ['tread', w * 0.8, R - w * 1.7]];
      const rin = R - w * 1.75, rd = 0.021, rims = li < 2 ? [['rim', 0.015, rin], ['rim', 0.011, rin - rd], ['rim', -0.011, rin - rd], ['rim', -0.015, rin]] : [];
      const spin = (S, closed) => {
        for (let k = 0; k + 1 < S.length; k++) { const [, x0, r0] = S[k], [mt, x1, r1] = S[k + 1], dx = x1 - x0, dr = r1 - r0, l = Math.hypot(dx, dr) || 1, nx = -dr / l * closed, nr = dx / l * closed; let was = null;
          for (let s = 0; s <= L.seg; s++) { const a = s / L.seg * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a), e = [V(x0, axle[0] + d * r0, axle[1] + c * r0, nx, d * nr, c * nr, S[k][0] === 'tread' ? 'tread' : mt), V(x1, axle[0] + d * r1, axle[1] + c * r1, nx, d * nr, c * nr, mt)]; if (was) closed > 0 ? q.push(was[0], was[1], e[1], was[0], e[1], e[0]) : q.push(was[0], e[1], was[1], was[0], e[0], e[1]); was = e; } }
      };
      spin(prof, 1); if (rims.length) spin(rims, 1);
      for (let s = 0; s < L.spokes; s++) {
        const a = s / L.spokes * 2 * Math.PI, side = s % 2 ? 1 : -1, off = (s % 4 < 2 ? 1 : -1) * 0.42, t = li ? 0.0022 : 0.0013, y0 = Math.sin(a + off) * 0.024, z0 = Math.cos(a + off) * 0.024, y1 = Math.sin(a) * (rin - rd + 0.002), z1 = Math.cos(a) * (rin - rd + 0.002), dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dy, dz), ty = -dz / l * t, tz = dy / l * t;
        for (const f of [1, -1]) { const e = [[side * hub, y0 - ty, z0 - tz], [side * hub, y0 + ty, z0 + tz], [side * 0.004, y1 + ty, z1 + tz], [side * 0.004, y1 - ty, z1 - tz]].map(v => V(v[0], axle[0] + v[1], axle[1] + v[2], f, 0, 0, 'spoke')); f > 0 ? q.push(e[0], e[2], e[1], e[0], e[3], e[2]) : q.push(e[0], e[1], e[2], e[0], e[2], e[3]); }
      }
    }
    // Zincir ve ön fren hortumu: birer düz şerit yeter
    if (li < 2) for (const [r0, r1] of [[0.058, 0.03], [-0.058, -0.03]]) { const x = -o.chainX, a = [x, o.bb[0] + r0, o.bb[1]], c = [x, o.axleR[0] + r1, o.axleR[1]]; for (const f of [1, -1]) { const e = [[a[0], a[1] - 0.004, a[2]], [a[0], a[1] + 0.004, a[2]], [c[0], c[1] + 0.004, c[2]], [c[0], c[1] - 0.004, c[2]]].map(v => V(...v, f, 0, 0, 'chain')); f < 0 ? q.push(e[0], e[1], e[2], e[0], e[2], e[3]) : q.push(e[0], e[2], e[1], e[0], e[3], e[2]); } }
    // Yüzlerin yönü köşe normaliyle uyuşmalı
    for (let i = 0; i < q.length; i += 3) { const [a, c, d] = [q[i] * 3, q[i + 1] * 3, q[i + 2] * 3], u = [0, 1, 2].map(k => p[c + k] - p[a + k]), v = [0, 1, 2].map(k => p[d + k] - p[a + k]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (f[0] * n[a] + f[1] * n[a + 1] + f[2] * n[a + 2] < 0) { const t = q[i + 1]; q[i + 1] = q[i + 2]; q[i + 2] = t; } }
    const nn = m.length, pp = new Int16Array(nn * 3), no = new Int8Array(nn * 3); for (let c = 0; c < 3; c++) for (let k = 0; k < nn; k++) { pp[c * nn + k] = Math.round(p[k * 3 + c] * 10000); no[c * nn + k] = Math.round(n[k * 3 + c] * 127); } // sütun sütun: daha iyi sıkışır
    for (let c = 2; c >= 0; c--) for (let k = nn - 1; k > 0; k--) pp[c * nn + k] -= pp[c * nn + k - 1]; const qi = Uint16Array.from(q); for (let k = qi.length - 1; k > 0; k--) qi[k] -= qi[k - 1];
    const lo = a => { const b = new Uint8Array(a.buffer), r = new Uint8Array(b.length), h = b.length / 2; for (let k = 0; k < h; k++) { r[k] = b[k * 2]; r[h + k] = b[k * 2 + 1]; } return r; };
    console.log(b.id, li, q.length / 3, 'üçgen', nn, 'köşe', L.tris ? `sapma ${(err * MS.getScale(pos, 3) * 1000).toFixed(1)} mm` : ''); return { nv: nn, ni: q.length, p: put(lo(pp)), n: put(no), m: put(Uint8Array.from(m)), i: put(lo(qi)) };
  });
  const used = names.map(k => { const x = M[k] || M.dark; return [x.color, +GLOSS(x).toFixed(2), k === 'paint' || k === 'weld' ? 1 : 0]; });
  head.bikes.push({ id: b.id, mats: used, lods, seat: o.seat.map(v => +v.toFixed(4)), front: [+o.axleF[0].toFixed(4), +o.axleF[1].toFixed(4), +o.R.toFixed(4)], rear: [+o.axleR[0].toFixed(4), +o.axleR[1].toFixed(4), +o.Rr.toFixed(4)], crown: [+(o.S0[0] + o.up[0] * o.a2c).toFixed(4), +(o.S0[1] + o.up[1] * o.a2c).toFixed(4)] });
}
const raw = new Uint8Array(at); let w = 0; for (const b of blobs) { raw.set(b, w); w += b.length; } head.size = at;
const h = new TextEncoder().encode(JSON.stringify(head)), z = deflateRawSync(raw, { level: 9 }), out = new Uint8Array(4 + h.length + z.length); new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4); out.set(z, 4 + h.length);
writeFileSync(new URL('../../assets/park.bin', import.meta.url), out); console.log('assets/park.bin', (out.length / 1024).toFixed(1), 'KB (ham', (at / 1024).toFixed(1), 'KB)');
