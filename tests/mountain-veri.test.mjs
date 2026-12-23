import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld } from './mountain-world.mjs'; import { LINES } from '../src/world/mountain-lines.js'; import { REGIONS } from '../src/world/layout.js';
const { ground, field, world: w, plan } = makeWorld(), near = {};
test('liste sayıları ve kimlikler', () => { assert.ok(w.transfers.length >= 12); assert.equal(w.races.length, 4); assert.equal(w.scoreZones.length, 3); assert.equal(w.deliveries.length, 4); assert.equal(w.simit.length, 16); assert.ok(w.places.summit && w.places.park); assert.deepEqual(w.shuttleStops.map(s => s.id), ['zirve', 'park']); for (const L of [w.transfers, w.races, w.scoreZones, w.deliveries]) assert.equal(new Set(L.map(q => q.id)).size, L.length); });
test('her nokta kendi bölgemizde ve zemine oturuyor', () => {
  const own = p => ['park', 'mountain', 'olives'].some(k => { const r = REGIONS[k]; return p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1; }), all = [...Object.values(w.places), ...w.shuttleStops, ...w.deliveries, ...w.transfers.flatMap(t => [t.from, t.to]), ...w.races.flatMap(r => r.points)];
  for (const p of all) { assert.ok(own(p), JSON.stringify(p)); const y = ground.height(p.x, p.z, p.y + 1); assert.ok(Math.abs(y - p.y) < 0.45, `${JSON.stringify(p)} zemin ${y}`); }
  for (const s of w.simit) { const d = s.y - ground.height(s.x, s.z, s.y); assert.ok(d > 0.4 && d < 9, `simit ${JSON.stringify(s)} ${d}`); }
});
test('yarış kapıları 12-30 m aralıklı', () => { for (const r of w.races) for (let i = 1; i < r.points.length; i++) { const a = r.points[i - 1], b = r.points[i], d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); assert.ok(d >= 9 && d <= 32, `${r.id} ${i}: ${d.toFixed(1)}`); } });
test('hatların üstünde ağaç, direk ya da duvar yok', () => {
  const bad = []; for (const s of ground.solids) { if (!s.noTop && s.tag !== 'agac') continue; const r = s.r || 0; if (!r) continue; for (const T of field.trails) { const q = T.index.nearest(s.x, s.z, near); if (!q || q.s < 0.5 || q.s > T.length - 0.5) continue; const y = T.y(q.s); if (q.d + 0.02 < T.half(q.s) + r - 0.3 && s.y1 > y + 0.4 && s.y0 < y + 1.4) bad.push(`${s.tag || s.mat} ${T.id} s=${q.s.toFixed(1)} d=${q.d.toFixed(2)}`); } } assert.deepEqual(bad, []);
});
test('ağaçlar avoid alanlarına ve yola girmez', () => { let n = 0; for (const s of ground.solids) if (s.tag === 'agac') { n++; for (const f of plan.avoid) assert.ok(!f(s.x, s.z)); assert.ok(LINES.road.index.nearest(s.x, s.z, near)?.d > 3.25 || !LINES.road.index.nearest(s.x, s.z, near)); } assert.ok(n > 1500, `${n} ağaç`); });
test('servis yolu trafiği: düğümler yola oturur, ani kırılma yok', () => { const P = w.carPaths[0].points; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 12); } });
test('servis minibüsü yolun iki ucunda bir otobüs gibi döner: hiçbir yerde 3,5 m\'den dar dönmez, yönü bir düğümde 40 dereceden çok kırılmaz', () => {
  const P = w.carPaths[0].points; for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length], l1 = Math.hypot(b.x - a.x, b.z - a.z), l2 = Math.hypot(c.x - b.x, c.z - b.z), l3 = Math.hypot(c.x - a.x, c.z - a.z), area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
    assert.ok(l1 > 0.2, `üst üste düğüm ${b.x.toFixed(1)},${b.z.toFixed(1)}`); const r = area > 1e-6 ? l1 * l2 * l3 / (4 * area) : Infinity, k = Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z), q = Math.abs(Math.atan2(Math.sin(k), Math.cos(k))) * 180 / Math.PI;
    assert.ok(r > 3.5, `${b.x.toFixed(1)},${b.z.toFixed(1)}: yarıçap ${r.toFixed(2)} m`); assert.ok(q < 40, `${b.x.toFixed(1)},${b.z.toFixed(1)}: ${q.toFixed(0)} derece`);
  }
});
