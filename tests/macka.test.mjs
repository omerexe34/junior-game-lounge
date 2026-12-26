import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, rider, PRO_LOADOUT, DEFAULT_LOADOUT } from './feel-world.mjs'; import { createGame, DT } from './feel-bots.mjs';
import { AXIS, FOOT_Z, MACKA_HOUSES, MACKA_ROADS, MACKA_STAIRS, M_RISE, PARTS, surfY } from '../src/world/macka-plan.js'; import { MACKA_TRANSFERS } from '../src/world/macka-data.js';
// Maçka merdiveni: üçlü, tekli, üçlü. Atlayışlar, zincir, yuvarlanarak iniş ve şehirle bağlantısı gerçek çarpışmayla denenir.
const W = makeWorld(), { ground, world } = W;
test('ritim üç, bir, üç; basamaklar alçak ve iki üçlü aynı boyda', () => {
  assert.deepEqual(MACKA_STAIRS.map(s => s._parts.filter(p => p.steps).length), [1, 3, 1, 3]); const [, a, , b] = MACKA_STAIRS, boy = s => s.bottom.z - s.z, dus = s => s.y - s.yb;
  assert.ok(Math.abs(boy(a) - boy(b)) < 0.01 && Math.abs(dus(a) - dus(b)) < 0.01); assert.ok(M_RISE <= 0.15); assert.equal(world.races.find(r => r.id === 'macka').points.length, 6);
});
test('çizilen kot zeminle aynı, arazi tuğlayı delmez', () => {
  for (const p of PARTS) for (let k = 1; k < 8; k++) for (const x of [p.x - p.w / 2 + 0.3, p.x, p.x + p.w / 2 - 0.3]) { const z = p.z0 + p.len * k / 8, h = ground.terrainY(x, z); assert.ok(h < surfY(z) + 0.06, `${x} ${z} ${h}`); }
});
/** Kalkışın gerisinden v hızla, pedalsız. */
const uc = (t, v, lo) => { const r = rider(ground, lo), z = t.at[1] - t.kicker.d - 0.9; r.ph.place(t.at[0], ground.height(t.at[0], z, t.y + 1) + 0.02, z, 0, v); let hit = null; r.run(4, (p, s) => { hit ||= r.ev.find(e => e.k === 'land' && e.airTime > 0.3 && e.pos.z > t.at[1]); return !(hit || r.crash()) || s < 0.1; }); return { crash: r.crash(), z: hit && hit.pos.z - t.at[1] }; };
test('üçlüler 11-12 m/s ile son kola ya da iniş yokuşuna düşer, ikililer 8-10 ile üçüncü kola yetişir', () => {
  for (const id of ['macka1', 'macka3']) { const t = MACKA_TRANSFERS.find(t => t.id === id); for (const v of [11, 12]) { const r = uc(t, v, PRO_LOADOUT); assert.ok(!r.crash && r.z > 9.2 && r.z < 18, `${id} ${v}: ${r.z}`); } }
  for (const id of ['macka1b', 'macka3b']) { const r = uc(MACKA_TRANSFERS.find(t => t.id === id), 10, PRO_LOADOUT); assert.ok(!r.crash && r.z > 7.5 && r.z < 13.4, `${id}: ${r.z}`); }
});
const in_ = (level, lo, dx) => { const g = createGame(W, { level, lo }), P = g.P; g.ph.place(AXIS + dx, 17.9, 57, 0, 6); for (let t = 0; t < 25 && P.pos.z < FOOT_Z - 4; t += DT) g.frame({ pedal: true, moveY: 1, steer: Math.max(-1, Math.min(1, (AXIS + dx - P.pos.x) * 0.5 - Math.sin(P.yaw) * 2.5)) }); return { z: P.pos.z, crash: g.log.filter(e => e.k === 'crash').length, hops: g.log.filter(e => e.k === 'transfer').map(e => e.id), chain: Math.max(0, ...g.log.filter(e => e.k === 'chain' && e.phase === 'link').map(e => e.n)) }; };
test('ortadan giden üç, bir, üç diye uçar ve zincir kurar; kenardan giden rampasız iner', () => {
  for (const [level, lo] of [['kolay', DEFAULT_LOADOUT], ['orta', DEFAULT_LOADOUT], ['usta', PRO_LOADOUT]]) { const r = in_(level, lo, 0); assert.deepEqual(r.hops, ['macka1', 'macka2', 'macka3'], level); assert.equal(r.chain, 3, level); assert.equal(r.crash, 0, level); const y = in_(level, lo, 3); assert.ok(!y.crash && y.z > FOOT_Z - 5, level + ' kenardan'); }
});
test('yollar boş ve kesintisiz: Old Town sokağından yukarıya, meydandan limana', () => {
  const o = {}; for (const { pts } of MACKA_ROADS) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); assert.ok(Math.abs(b.y - a.y) / l < 0.17, `eğim ${a.x} ${a.z}`); for (let k = 0; k <= 4; k++) { const x = a.x + (b.x - a.x) * k / 4, z = a.z + (b.z - a.z) * k / 4, y = a.y + (b.y - a.y) * k / 4; assert.ok(Math.abs(ground.height(x, z, y + 1) - y) < 0.25, `kot ${x} ${z}`); ground.collide(x, z, 1.2, y + 0.45, y + 1.6, o); assert.ok(!o.hit, `engel ${x} ${z}`); } }
  assert.ok(MACKA_HOUSES.length > 4);
});
