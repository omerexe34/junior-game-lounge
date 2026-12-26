import test from 'node:test';
import assert from 'node:assert/strict';
import { STAIRS, layoutStair } from '../src/world/town-plan.js';
import { BLACK, KARO, ORT, dressOf, isBlack, slices } from '../src/world/town-dress.js';
import { STEP, makeTexture } from '../src/world/textures.js';
import { FARAWAY, FULL, MIDDLE, weave } from '../src/world/weave.js';
import { buildHeadless } from '../dev/town-headless.mjs';
const lin = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const mean = (t, a, b) => { const S = t.size, m = [0, 0, 0]; let n = 0; for (let y = Math.round(a * S); y < Math.round(b * S); y++) for (let x = 0; x < S; x++, n++) for (let k = 0; k < 3; k++) m[k] += lin(t.albedo[(y * S + x) * 4 + k]); return m.map(v => v / n); };
const steps = s => layoutStair(s).reduce((n, p) => n + (p.steps || 0), 0), shape = s => { const n = steps(s); return { n, a: s.w / 2, at: j => ({ j, n, t: j / (n - 1), a: s.w / 2, h: n * 0.1625 }) }; };

test('istenen renk çıkar: bant ve karo ortalamaları dokununkiyle aynı', () => {
  const same = (name, a, b) => a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < 0.03, `${name}: ${a.map(v => v.toFixed(3))} / ${b}`)), T = {}; for (const k of ['step', 'glaze', 'plaster', 'slab', 'brick', 'fan', 'marble', 'cobble', 'stoneWall']) T[k] = makeTexture(k, 256);
  for (const k in ORT) if (k !== 'paint') same(k, STEP[k] ? mean(T.step, ...STEP[k]) : mean(T[k], 0, 1), ORT[k]); KARO.forEach((c, r) => same('karo ' + r, mean(T.glaze, r / 8, (r + 1) / 8), c));
});
test('her merdivenin kendi giysisi var, desen basamağı boşluksuz kaplar', () => {
  const seen = new Map(); for (const s of STAIRS) {
    const d = dressOf(s), { n, a, at } = shape(s); let sign = '', pieces = 0;
    for (let j = 0; j < n; j++) for (const f of [d.paint, d.top]) {
      const L = f?.tile ? [[-a, a, f.tile(j)]] : f ? slices(f, a, at(j)) : [[-a, a, null]]; assert.equal(L[0][0], -a, s.id); assert.ok(Math.abs(L.at(-1)[1] - a) < 1e-9, s.id); L.forEach((p, i) => { assert.ok(p[1] > p[0], `${s.id} ${j}: boş dilim`); if (i) assert.equal(p[0], L[i - 1][1], `${s.id} ${j}: dilimler arasında boşluk`); }); pieces += L.length; sign += L.map(p => p[2]).join() + ';';
    }
    assert.ok(pieces / n < 34, `${s.id}: basamak başına ${(pieces / n).toFixed(1)} dilim`); if (/^[zgy]|b$/.test(s.id)) continue; const o = seen.get(sign); assert.ok(!o, `${s.id} ile ${o} aynı`); seen.set(sign, s.id); // ikizler, bahçe, kedi sokağı ve iniş blokları kendi ailesinin işaretini taşır
  }
});
test('piyano: siyah tuş ene göre kısadır, dizilişi klavyeninkidir', () => {
  const s = STAIRS.find(s => s.id === 'c2'), d = dressOf(s), { n, a, at } = shape(s); assert.equal(Array.from({ length: 12 }, (_, j) => +isBlack(j)).join(''), '010100101010');
  for (let j = 0; j < n; j++) { const L = slices(d.paint, a, at(j)); assert.equal(L.length, isBlack(j) ? 2 : 1); if (isBlack(j)) assert.ok(Math.abs(L[0][1] - BLACK * a) < 0.02); }
});

/** Merdivenin bant bant üst yüzleri. */
const tops = (batch, band) => { const out = []; for (const b of batch.bins.values()) if (['step', 'paint'].includes(b.mat)) { const P = b.p.all, N = b.n.all, I = b.i.all, W = b.w.all; for (let t = 0; t < W.length; t++) if (W[t] === band && N[I[t * 3] * 3 + 1] > 120) out.push([0, 1, 2].map(k => { const v = I[t * 3 + k] * 3; return [P[v], P[v + 1], P[v + 2]]; })); } return out; };
test('seyrek basamak asıl yüzeyin üstüne çıkmaz, araziye de gömülmez', () => {
  const { batch, ground } = buildHeadless(undefined, { level: 'mid' }), bad = [], n = [];
  for (const band of [MIDDLE, FARAWAY]) { const L = tops(batch, band); n.push(L.length); for (const t of L) for (const [u, v, w] of [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]]) { const [x, y, z] = [0, 1, 2].map(k => t[0][k] * u + t[1][k] * v + t[2][k] * w), g = ground.height(x, z, y + 0.7), low = ground.terrainY(x, z); if (y > g + 0.01) bad.push(`${band} ${x.toFixed(1)},${z.toFixed(1)}: ${(y - g).toFixed(2)} yukarıda`); if (low > y) bad.push(`${band} ${x.toFixed(1)},${z.toFixed(1)}: arazi ${(low - y).toFixed(2)} üstünde`); } }
  assert.ok(n[0] > 2000 && n[1] > 1000 && n[1] < n[0], n.join()); assert.deepEqual(bad.slice(0, 8), []);
});
test('merdivenin üç hâli birbirinin yerini tutar: her uzaklıkta tam biri çizilir', () => {
  const quad = (z, w) => ({ mat: 'a', cell: '0|0', noShadow: false, strip: false, parts: [], p: new Float32Array([0, 0, z, 9, 0, z, 9, 9, z]), n: new Int8Array(9).fill(0).map((_, i) => (i % 3 === 2 ? 127 : 0)), u: new Float32Array(6), c: new Uint8Array(9), i: new Uint32Array([0, 1, 2]), w: new Float32Array([w]), far: new Uint32Array(0) });
  for (const [level, K] of [['mid', 5], ['low', 5]]) {
    const [m] = weave({ bins: [quad(1, FULL), quad(2, MIDDLE), quad(3, FARAWAY), quad(4, 50)], layers: { a: 0 }, wrap: [], level, range: Infinity, cell: 80 }), node = m.nodes[0], see = (...r) => { const z = new Set(); for (let k = 0; k < r.length; k += 2) for (let i = r[k]; i < r[k] + r[k + 1]; i++) z.add(m.position[m.index[i] * 3 + 2]); return [...z].sort().join(''); };
    const near = Array.from({ length: K }, (_, k) => node.kids.map(q => see(...q.run[k])).join('')); assert.deepEqual(near, ['14', '14', '14', '24', '34'], level);
    const far = node.run.map(r => see(r.d, r.s[8] - r.d)); assert.deepEqual(far, ['34', '34', '34'], level); assert.equal(see(m.shade.near[0][1], m.shade.near[0][2]), '34', 'gölgeyi uzak hâl atar: üst yüzü hiçbir basamağın üstüne çıkmaz');
  }
});
