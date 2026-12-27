import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { ground, okunur, world } from './reklam-dunya.mjs'; import { BEZ, RENK, YAZI, YELKEN_EN, YELKEN_ORTA, bez, reklamCells } from '../src/world/reklam.js'; import { YERLER } from '../src/world/reklam-plan.js';
import { corridors } from '../src/world/town-houses.js'; import { roadDist } from '../src/world/town-plan.js'; import { LINES } from '../src/world/mountain-lines.js'; import { PARK } from '../src/world/mountain-park-plan.js'; import { AXIS, edges } from '../src/world/macka-plan.js';
import { clothAtlas } from '../src/game/markers-art.js'; import { feather, Soup } from '../src/game/cloth.js'; import { raceCloth } from '../src/game/race-cloth.js';
// Oyunun sahibinin kendi uygulamasının pankartları: yalnız yazı, yolun dışında, iki yüzü de okunur, ek çizim yok
const list = world.bezler.filter(b => String(b.c || '').startsWith('rk:')), orta = b => (b.a ? [0, 1, 2].map(i => (b.a[i] + b.b[i]) / 2) : b.at);
/** Pankartın yerdeki noktaları, yarım metrede bir. */
const iz = b => { if (!b.a) return [[b.at[0], b.at[2]]]; const n = Math.ceil(Math.hypot(b.b[0] - b.a[0], b.b[2] - b.a[2]) * 2); return Array.from({ length: n + 1 }, (_, i) => [b.a[0] + (b.b[0] - b.a[0]) * i / n, b.a[2] + (b.b[2] - b.a[2]) * i / n]); };
const yerde = list.filter(b => { const [x, y, z] = orta(b); return y - (b.a ? b.h : 0) - ground.height(x, z, y) < 1.2 && !(b.c === bez('pano1')); });

test('yazılar tam: uygulamanın adı ve adresi; logo, resim ve kare kod yok', () => {
  assert.deepEqual(YAZI, { ad: 'FREERIDERX APP', site: 'freeriderx.com', alt: 'iPhone & Android' }); assert.deepEqual(RENK, { mavi: '#0040d0', acik: '#5b8cff', beyaz: '#f8fafc', kara: '#000000' });
  const kod = readFileSync(new URL('../src/world/reklam.js', import.meta.url), 'utf8'); assert.ok(!/drawImage|Path2D|\.(png|webp|svg|jpe?g)|https?:/.test(kod));
});
test('plandaki her satır dünyada yerini bulur; toplam 12-20 yer, iki pankart birbirine 18 m\'den yakın durmaz', () => {
  for (const q of YERLER) assert.equal(list.filter(b => b.c === bez(q.bez)).length >= YERLER.filter(o => o.bez === q.bez).length, true, q.id); assert.ok(list.length >= 12 && list.length <= 20, `${list.length}`);
  list.forEach((a, i) => list.slice(i + 1).forEach(b => { const p = orta(a), q = orta(b); assert.ok(Math.hypot(p[0] - q[0], p[2] - q[2]) > 18, `${a.c} ${p.map(Math.round)} / ${b.c} ${q.map(Math.round)}`); }));
});
test('hiçbiri koridora, yola, hatta ya da Maçka\'nın tuğlasına girmez', () => {
  const K = corridors(), uzak = (l, x, z) => { const dx = l.bx - l.ax, dz = l.bz - l.az, t = Math.max(0, Math.min(1, ((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - l.ax - dx * t, z - l.az - dz * t) - l.r; }, near = {}; assert.ok(yerde.length >= 14);
  for (const b of yerde) for (const [x, z] of iz(b)) {
    const ad = `${b.c} ${x.toFixed(1)},${z.toFixed(1)}`; for (const l of K) assert.ok(uzak(l, x, z) > 0.1, `${ad} ${l.tur} ${l.ad}`); assert.ok(roadDist(x, z) > 0.4, ad + ' yol');
    for (const T of [...Object.values(LINES), ...Object.values(PARK)]) { const q = T.index.nearest(x, z, near); assert.ok(!q || near.d > T.half(near.s) + 0.8, `${ad} ${T.spec?.id}`); }
    if (Math.abs(x - AXIS) < 16 && z > -40 && z < 184) { const [p, q] = edges(z); assert.ok(x < p || x > q, ad); }
  }
});
test('hiçbiri katı cismin içinde değil, seyircinin ve öteki bezlerin üstüne gelmez; yürüyenin yolunu kesmez', () => {
  const hit = {}, oteki = world.bezler.filter(b => !list.includes(b) && b.t !== 'direk' && b.c !== 'white' && b.t !== 'kurdele'); for (const b of yerde) for (const [x, z] of iz(b)) {
    const y = ground.height(x, z, orta(b)[1]), ad = `${b.c} ${x.toFixed(1)},${z.toFixed(1)}`; ground.collide(x, z, 0.12, y + 0.35, y + 1, hit); assert.ok(!hit.hit, ad);
    for (const p of world.seyirci) assert.ok(Math.abs(p.y - y) > 2 || Math.hypot(p.x - x, p.z - z) > 0.4, ad + ' seyirci');
    for (const o of oteki) { const q = orta(o); assert.ok(Math.abs(q[1] - y) > 3.5 || iz(o).every(([a, c]) => Math.hypot(a - x, c - z) > 0.4), `${ad} ${o.c}`); }
    for (const p of world.walkPaths) for (let i = 1; i < p.length; i++) { const [a, c] = [p[i - 1], p[i]], dx = c.x - a.x, dz = c.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); assert.ok(Math.abs(a.y - y) > 2 || Math.hypot(x - a.x - dx * t, z - a.z - dz * t) > 0.3, ad + ' yaya yolu'); }
  }
});
test('her pankart en az bir gerçek hattan 4 metre boyunca bütün okunur: önü açık, ekranın içinde, harfleri yeterince iri', () => {
  const kotu = []; for (const b of list) { const o = okunur(b); if (process.env.YAZ) console.log(b.c.padEnd(11), orta(b).map(v => v.toFixed(1)).join(' '), JSON.stringify(o)); if (o.metre < 4) kotu.push(`${b.c} ${orta(b).map(Math.round)} ${JSON.stringify(o)}`); } assert.deepEqual(kotu, []);
});
test('iki yüzü de soldan sağa okunur; hepsi yarışın tek ağındadır ve birkaç bin üçgendir', () => {
  const art = clothAtlas([{ key: 'finish', style: 'finish', text: 'Finish' }]), sade = world.bezler.filter(b => !list.includes(b)), ucgen = l => raceCloth(l, art, null, 90).mesh.geometry.attributes.position.count; assert.ok(ucgen(world.bezler) - ucgen(sade) < 4000);
  for (const b of list.filter(b => b.a)) {
    const C = art.cells[b.c], g = raceCloth([b], art, null, 90).mesh.geometry, { position: P, uv: U, normal: N } = g.attributes; assert.ok(C, b.c); let yuz = new Set();
    const I = []; for (let i = 0; i < P.count; i++) for (let j = i + 1; j < P.count; j++) if (N.getX(i) === N.getX(j) && N.getZ(i) === N.getZ(j) && Math.abs(P.getY(i) - P.getY(j)) < 0.5 && Math.hypot(P.getX(i) - P.getX(j), P.getZ(i) - P.getZ(j)) > 0.5) I.push([i, j]);
    for (const [i, j] of I) { const sag = [N.getZ(i), -N.getX(i)], d = (P.getX(j) - P.getX(i)) * sag[0] + (P.getZ(j) - P.getZ(i)) * sag[1], u = U.getX(j) - U.getX(i); yuz.add(Math.sign(N.getX(i) || N.getZ(i))); assert.ok(d * u > 0, `${b.c} ters yazı`); } assert.equal(yuz.size, 2, b.c + ' iki yüzlü');
  }
});
test('hücreler atlasın içinde ve birbirinin üstünde değil', () => {
  const Q = Object.entries(BEZ); for (const [k, [x, y, w, h]] of Q) { assert.ok(x >= 0 && x + w <= 1024, k); for (const [m, [a, b, c, d]] of Q) assert.ok(m === k || x + w <= a || a + c <= x || y + h <= b || b + d <= y, `${k} ${m}`); }
  assert.equal(Object.keys(reklamCells(null, 0, () => [0, 0, 1, 1])).length, Q.length);
});
test('yelken bayrakta yazı bezin düz yerindedir: harf boyu baştan sona aynı', () => {
  const S = new Soup(); feather(S, [0, 0, 0, 0], [0, 0, 1, 1], 0, 0, 0, 0, { h: 4.6, seg: 6, side: 4, ns: 2, nt: 7 }); const g = S.geometry(), { position: P, uv: U, normal: N } = g.attributes, I = S.i;
  const x = (u, v) => { for (let k = 0; k < I.length; k += 3) { const [a, b, c] = I.slice(k, k + 3), D = (U.getY(b) - U.getY(c)) * (U.getX(a) - U.getX(c)) + (U.getX(c) - U.getX(b)) * (U.getY(a) - U.getY(c)); if (N.getZ(a) < 0.9 || Math.abs(D) < 1e-9) continue; const p = ((U.getY(b) - U.getY(c)) * (u - U.getX(c)) + (U.getX(c) - U.getX(b)) * (v - U.getY(c))) / D, q = ((U.getY(c) - U.getY(a)) * (u - U.getX(c)) + (U.getX(a) - U.getX(c)) * (v - U.getY(c))) / D; if (p > -1e-6 && q > -1e-6 && p + q < 1 + 1e-6) return P.getX(a) * p + P.getX(b) * q + P.getX(c) * (1 - p - q); } };
  const boy = [-0.5, -0.45, -0.25, 0, 0.25, 0.5].map(k => { const v = 1 - YELKEN_ORTA + YELKEN_EN * k; return x(0.56, v) - x(0.32, v); }), en = Math.max(...boy); assert.ok(en > 0.2 && boy.every(b => b > en * 0.97), boy.map(b => b.toFixed(3)).join());
});
