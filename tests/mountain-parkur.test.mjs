import test from 'node:test'; import assert from 'node:assert/strict'; import { BufferGeometry, Float32BufferAttribute } from 'three';
import { makeWorld, rideTrail, STATS } from './mountain-world.mjs'; import { Trail, flight } from '../src/world/mountain-trail.js'; import { Path } from '../src/world/mountain-path.js'; import { KONT } from '../src/world/mountain-park-plan.js'; import { inBox } from '../src/game/missions.js'; import { LINES } from '../src/world/mountain-lines.js'; import { finishMesh } from '../src/world/mountain-mesh.js';
const W = makeWorld(), { ground, field, world } = W, START = { ...STATS, speed: 38, accel: 45, jump: 42, air: 45, susp: 25, agility: 60, brake: 40, grip: 40, guard: 5 }, hits = new Map(world.transfers.map(t => [t.id, 0]));
const collect = r => { for (const e of r.ev) if (e.k === 'land' && e.from) for (const t of world.transfers) if (inBox(t.from, e.from) && inBox(t.to, e.pos, 0.9, 1.4)) hits.set(t.id, hits.get(t.id) + 1); };

test('arazi hiçbir şeridin üstüne çıkmaz', () => {
  let worst = -1, where = ''; for (const m of field.meshes) { const { pos, n, rows } = m, gate = m.T.id === 'parkYol' || m.T.id === 'zeytinYol' || m.T.id === 'road'; for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < n; k++) for (const [a, b, c] of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.2, 0.6], [0.05, 0.05, 0.9]]) for (const tri of [[0, n, n + 1], [0, n + 1, 1]]) { const I = tri.map(q => (i * n + k + q) * 3), P = q => a * pos[I[0] + q] + b * pos[I[1] + q] + c * pos[I[2] + q], e = ground.terrainY(P(0), P(2)) - P(1); if (gate && rows[i] < 1.7 && e < 0.05) continue; /* kapıda komşu bölgenin yolu */ if (e > worst) { worst = e; where = `${m.T.id} s=${rows[i].toFixed(1)}`; } } } assert.ok(worst < 0, `${where}: ${worst.toFixed(3)} m`);
});
test('servis yolunun üstüne toprak taşmaz: araçların geçtiği şeritte köprüden başka engel yok', () => {
  const R = LINES.road, o = {}, bad = []; for (let s = 24; s < R.length; s += 1) { R.path.at(s, o); for (let u = -3; u <= 3; u += 0.5) { const x = o.x + o.tz * u, z = o.z - o.tx * u, h = ground.height(x, z, R.y(s) + 2.4) - R.y(s); if (h > 0.25) bad.push(`${s} m (${x.toFixed(0)}, ${z.toFixed(0)}) ${h.toFixed(2)} m`); } }
  assert.deepEqual(bad, []);
});
test('toprak kabuğun açık kenarı havada kalmaz: kesik uçlar, yarma üstündeki etekler ve masa dudakları dik yüzle kapalı; yüz yalnız çizilir, orada basılacak zemin yoktur', () => {
  const near = {}, bad = []; let faces = 0;
  for (const m of field.meshes) {
    const { T, p } = m, V = [], ids = new Map(), E = new Set();
    for (const g of finishMesh(m, (x, z) => ground.terrainY(x, z), field.trails)) {
      const P = g.positions, S = g.solid, q = []; for (let v = 0; v < P.length; v += 3) { const c = [P[v], P[v + 1], P[v + 2]], k = c.map(w => w.toFixed(4)).join(); if (!ids.has(k)) ids.set(k, V.push(c) - 1); q.push(ids.get(k)); if ((P[v] !== S[v] || P[v + 2] !== S[v + 2]) && P[v + 1] > ground.terrainY(P[v], P[v + 2])) { faces++; if (Math.abs(ground.height(P[v], P[v + 2], P[v + 1] + 0.01) - P[v + 1]) < 1e-4) bad.push(`${T.id} (${k}) yüz fiziğe girmiş`); } }
      for (let i = 0; i < g.indices.length; i += 3) { const t = [0, 1, 2].map(k => q[g.indices[i + k]]); if (new Set(t).size === 3) t.forEach((a, k) => { const b = t[(k + 1) % 3]; if (!E.delete(b * 1e6 + a)) E.add(a * 1e6 + b); }); } // iki yüzün ortak kenarı silinir; yüz ters dönükse silinmez. Alansız üçgen sayılmaz
    }
    if (!T.isFlat(p.kind)) for (const e of E) { // kalan: tek yüzün kenarı. 2 cm ötesinde basılacak bir yüzey yoksa altı boştur
      const a = V[Math.floor(e / 1e6)], b = V[e % 1e6], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
      for (let t = 0; t <= 1; t += 0.125) {
        const x = a[0] + dx * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + dz * t; if (y < ground.terrainY(x, z)) continue;
        const { s, u } = T.index.nearest(x, z, near), mid = Math.abs(u) < T.half(s) + 0.02; if (mid && T.jumps.some(j => j.type !== 'table' && Math.min(Math.abs(s - j.sL), Math.abs(s - j.sK)) < 0.5)) continue; // orada kütük, taş ya da tahta yüz var
        const h = y - ground.height(x - dz / l * 0.02, z + dx / l * 0.02, y + 5), lip = T.jumps.some(j => j.type === 'table' && Math.abs(s - j.sL) < 0.05); if (h > (lip ? 0.015 : mid ? 0.05 : 0.1)) bad.push(`${T.id} ${p.kind} (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}) ${h.toFixed(2)} m`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} kusurlu yer`); assert.ok(faces > 100, `yalnız ${faces} yüz köşesi`);
});
test('şeridin her köşesinin normali vardır: uzak ağ, yakın ağda yüzü olmayan köşeye basarsa simsiyah çizilir', () => {
  for (const m of field.meshes) for (const g of finishMesh(m, (x, z) => ground.terrainY(x, z), field.trails)) {
    const q = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(g.positions, 3)).setIndex(g.indices); q.computeVertexNormals(); const N = q.attributes.normal;
    for (let v = 0; v < N.count; v++) assert.ok(N.getX(v) || N.getY(v) || N.getZ(v), `${m.T.id} ${m.p.kind} (${g.positions.slice(v * 3, v * 3 + 3).map(w => w.toFixed(1))})`);
  }
});
test('servis yolu eğimi %14 altında, hatlar kapılarda biter', () => {
  const T = LINES.road; let g = 0; for (let s = 2; s < T.length - 2; s += 0.5) g = Math.max(g, Math.abs(T.slope(s, 1))); assert.ok(g <= 0.14, `eğim ${g}`); const a = T.point(0, 0, 0); assert.ok(Math.hypot(a.x, a.z + 135) < 0.1 && Math.abs(a.y - 77) < 0.1);
  for (const [id, x, z, y] of [['parkYol', 135, -45, 38], ['zeytinYol', -150, 30, 25]]) { const p = field.trails.find(t => t.id === id).point(0, 0, 0); assert.ok(Math.hypot(p.x - x, p.z - z) < 0.1 && Math.abs(p.y - y) < 0.1, id); }
});
test('dağ hatlarında viraj yarıçapı en az 9 m', () => { for (const id of ['cam', 'sarikiz', 'kaz']) for (const c of LINES[id].path.corners) assert.ok(c.r >= 9, `${id} r=${c.r}`); });
test('atlayışlar: tasarım hızının 0.9-1.12 katı iniş yamacına oturur', () => {
  for (const T of field.trails) for (const j of T.jumps) for (const f of [0.9, 1, 1.12]) { let x = 0.3; const v = j.v * f; for (; x < 40; x += 0.05) { const y = j.lipY + flight(x, v, j.tan); if (y <= T.y(j.sL + x)) break; } const vx = v / Math.hypot(1, j.tan), q = j.sL + x, sl = (T.y(q + 0.6) - T.y(q)) / 0.6, n = (vx * sl - (vx * j.tan - 12 * x / vx)) / Math.hypot(1, sl); assert.ok(x > j.xk - 0.35, `${T.id} ${j.key || j.sL.toFixed(0)} x${f}: omza çarptı ${x.toFixed(1)} < ${j.xk.toFixed(1)}`); assert.ok(n < (f > 1 ? 10 : 8.8), `${T.id} ${j.key || j.sL.toFixed(0)} x${f}: darbe ${n.toFixed(1)}`); }
});
for (const T of field.trails) test(`gerçek fizikle baştan sona: ${T.id}`, () => {
  for (const [ad, st] of [['orta', STATS], ['başlangıç', START]]) { const r = rideTrail(ground, T, { stats: st, s1: T.path.closed ? T.length - 4 : undefined }); collect(r); const k = r.ev.find(e => e.k === 'crash' || e.k === 'lost'); assert.ok(r.done, `${ad}: ${r.s.toFixed(0)}/${T.length.toFixed(0)} ${k ? k.k + ' ' + (k.reason || '') : ''}`); }
  if (T.jumps.length) collect(rideTrail(ground, T, { factor: 1.15 }));
});
test('konteynerden konteynere: iki bisiklet de geçer', () => {
  const T = new Trail(new Path([[KONT.x, -109], [KONT.x, -49]]), { id: 'k', w: 2.4, gMin: 0, gMax: 1, y0: ground.height(KONT.x, -108) + 0.1, y1: 35, blur: 1, round: 1, noWide: true, natural: () => 0 });
  for (const st of [STATS, START]) { const r = rideTrail(ground, T, { stats: st }); collect(r); assert.ok(r.done, `${r.s.toFixed(1)} ${JSON.stringify(r.ev.find(e => e.k === 'crash')?.reason)}`); }
});
test('her transfer en az bir sürüşte sayılır', () => { for (const [id, n] of hits) assert.ok(n > 0, id); });
