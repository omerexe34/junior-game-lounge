import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, rideTrail, STATS } from './mountain-world.mjs'; import { Trail, flight } from '../src/world/mountain-trail.js'; import { Path } from '../src/world/mountain-path.js'; import { KONT } from '../src/world/mountain-park-plan.js'; import { inBox } from '../src/game/missions.js'; import { LINES } from '../src/world/mountain-lines.js';
const W = makeWorld(), { ground, field, world } = W, START = { ...STATS, speed: 38, accel: 45, jump: 42, air: 45, susp: 25, agility: 60, brake: 40, grip: 40, guard: 5 }, hits = new Map(world.transfers.map(t => [t.id, 0]));
const collect = r => { for (const e of r.ev) if (e.k === 'land' && e.from) for (const t of world.transfers) if (inBox(t.from, e.from) && inBox(t.to, e.pos, 0.9, 1.4)) hits.set(t.id, hits.get(t.id) + 1); };

test('arazi hiçbir şeridin üstüne çıkmaz', () => {
  let worst = -1, where = ''; for (const m of field.meshes) { const { pos, n, rows } = m, gate = m.T.id === 'parkYol' || m.T.id === 'zeytinYol' || m.T.id === 'road'; for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < n; k++) for (const [a, b, c] of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.2, 0.6], [0.05, 0.05, 0.9]]) for (const tri of [[0, n, n + 1], [0, n + 1, 1]]) { const I = tri.map(q => (i * n + k + q) * 3), P = q => a * pos[I[0] + q] + b * pos[I[1] + q] + c * pos[I[2] + q], e = ground.terrainY(P(0), P(2)) - P(1); if (gate && rows[i] < 1.7 && e < 0.05) continue; /* kapıda komşu bölgenin yolu */ if (e > worst) { worst = e; where = `${m.T.id} s=${rows[i].toFixed(1)}`; } } } assert.ok(worst < 0, `${where}: ${worst.toFixed(3)} m`);
});
test('servis yolu eğimi %14 altında, hatlar kapılarda biter', () => {
  const T = LINES.road; let g = 0; for (let s = 2; s < T.length - 2; s += 0.5) g = Math.max(g, Math.abs(T.slope(s, 1))); assert.ok(g <= 0.14, `eğim ${g}`); const a = T.point(0, 0, 0); assert.ok(Math.hypot(a.x, a.z + 135) < 0.1 && Math.abs(a.y - 53) < 0.1);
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
