import test from 'node:test'; import assert from 'node:assert/strict';
import { rider, PRO_LOADOUT, DEFAULT_LOADOUT } from './feel-world.mjs'; import { createGame, DT } from './feel-bots.mjs';
import { AXIS, FOOT_Z, MACKA_HOUSES, MACKA_ROADS, MACKA_STAIRS, M_RISE, PARTS, STREET, edges, part, surfY } from '../src/world/macka-plan.js'; import { EL, W, insan } from '../dev/harita/macka.mjs'; import { MACKA_TRANSFERS } from '../src/world/macka-data.js';
// Maçka merdiveni: üçlü, tekli, üçlü. Atlayışlar, zincir, yuvarlanarak iniş ve şehirle bağlantısı gerçek çarpışmayla denenir.
const { ground, world } = W, head = t => MACKA_STAIRS.find(s => Math.abs(s.z - t.at[1]) < 0.1);
test('ritim üç, bir, üç; basamaklar alçak ve iki üçlü aynı boyda', () => {
  assert.deepEqual(MACKA_STAIRS.map(s => s._parts.filter(p => p.steps).length), [3, 1, 3]); const [a, , b] = MACKA_STAIRS, boy = s => s.bottom.z - s.z, dus = s => s.y - s.yb;
  assert.ok(Math.abs(boy(a) - boy(b)) < 0.01 && Math.abs(dus(a) - dus(b)) < 0.01); assert.ok(M_RISE <= 0.15); assert.ok(FOOT_Z - STREET.z1 > 215); assert.ok(PARTS.filter(p => /^m\d$/.test(p.id) && !p.steps).every(p => p.len >= 2.6)); assert.ok(PARTS.filter(p => p.id === 'teras').every(p => p.len >= 28)); assert.equal(world.races.find(r => r.id === 'macka').points.length, 6);
});
test('çizilen kot zeminle aynı, arazi tuğlayı delmez', () => {
  for (const p of PARTS) for (let k = 1; k < 8; k++) for (const u of [0, 0.5, 1]) { const z = p.z0 + p.len * k / 8, [a, b] = edges(z), x = a + 0.75 + (b - a - 1.5) * u, h = ground.terrainY(x, z); assert.ok(h < surfY(z) + 0.06, `${x} ${z} ${h}`); }
});
/** Zıpla düğmesi: dudaktan yarım saniye önce basılır, kenarda bırakılır. */
const KEN = MACKA_STAIRS.map(s => s.z), zipla = (z, v) => KEN.some(k => z > k - v * 0.52 && z < k - Math.max(0.25, v * 0.035));
const uc = (t, v, lo) => { const r = rider(ground, lo), z = t.at[1] - v * 0.6; r.ph.place(t.at[0], ground.height(t.at[0], z, surfY(z) + 0.6) + 0.02, z, 0, v); let hit = null; r.run(4, (p, s) => { hit ||= r.ev.find(e => e.k === 'land' && e.airTime > 0.3 && e.pos.z > t.at[1]); return !(hit || r.crash()) || s < 0.1 ? { jump: zipla(p.pos.z, v) } : false; }); return { crash: r.crash(), z: hit && hit.pos.z - t.at[1] }; };
test('merdivenler bomboş: rampa, levha, boya, toplanacak çark yok; kenar çıplak tuğladır', () => {
  assert.ok(MACKA_TRANSFERS.every(t => t.bare && !t.kicker)); assert.ok(world.transfers.filter(t => /^macka/.test(t.id)).every(t => t.bare));
  for (const s of MACKA_STAIRS) { const z1 = s.bottom.z + 6; for (const q of [...world.simit, ...world.seyirci]) assert.ok(Math.abs(q.x - AXIS) > (q.z > s.bottom.z ? 5 : 8) || q.z < s.z - 3 || q.z > z1, `${s.id} ${q.x} ${q.z}`);
    for (let x = AXIS - 4.2; x <= AXIS + 4.2; x += 0.6) for (let z = s.z - 5; z < s.z - 0.1; z += 0.3) assert.ok(Math.abs(ground.height(x, z, surfY(z) + 1.5) - surfY(z)) < 0.05, `${s.id} dudak ${x} ${z}`); }
});
test('hız yeter: üçlü 13-15 m/s ile üç kolu aşar, ikili 10-12 ile üçüncü kola, tekli 7-13 ile dibine iner; kısa düşen de düşmez', () => {
  for (const lo of [DEFAULT_LOADOUT, PRO_LOADOUT]) { for (const id of ['macka1', 'macka3']) { const t = MACKA_TRANSFERS.find(t => t.id === id), L = head(t).bottom.z - head(t).z; for (const v of [9, 10.5, 12, 13.5, 15]) { const r = uc(t, v, lo); assert.ok(!r.crash, `${id} ${v}: ${r.crash}`); if (v > 13) assert.ok(r.z > L - 1.1, `${id} ${v}: ${r.z}`); } }
    const t = MACKA_TRANSFERS.find(t => t.id === 'macka2'); for (const v of [7, 10, 13]) { const r = uc(t, v, lo); assert.ok(!r.crash && r.z > 4, `tekli ${v}: ${r.z}`); } }
});
test('marifet: üçlü tam hız, tam basış ve düz çizgi ister; yardım yaptırmaz, geç basan üçüncü kola iner ve düşmez', () => {
  const pay = (level, lo, n = 14) => { let k = 0, ikili = 0; for (let s = 1; s <= n; s++) { const r = insan(level, lo, s); assert.ok(!r.some(o => o.crash), `${level} ${s}`); k += r.got.filter(id => id === 'macka1' || id === 'macka3').length; ikili += +r.got.some(id => id.startsWith('macka1')); } assert.ok(ikili >= n * 0.7, `${level} ikili ${ikili}`); return k / n / 2; };
  const kolay = pay('kolay', DEFAULT_LOADOUT), normal = pay('normal', DEFAULT_LOADOUT), pro = pay('pro', DEFAULT_LOADOUT); assert.ok(kolay <= 0.2 && normal > 0.1 && normal < 0.55 && pro > normal && pro > 0.45, `${kolay} ${normal} ${pro}`);
});
test('kusursuz zıplayış her bisikletle üç, bir, üç diye uçar ve zincir üç halkadır; hiç zıplamayan usta düşmeden iner', () => {
  for (const bike of ['marti', 'yoruk', 'kartal']) { const r = insan('pro', { ...DEFAULT_LOADOUT, bike }, 1, EL.tam); assert.deepEqual(r.got, ['macka1', 'macka2', 'macka3'], bike); assert.equal(Math.max(...r.log.filter(e => e.k === 'chain' && e.n).map(e => e.n)), 3, bike); }
  const g = createGame(W, { level: 'pro', lo: DEFAULT_LOADOUT }), P = g.P; g.ph.place(AXIS, STREET.y, STREET.z1 - 4, 0, 5); for (let t = 0; t < 45 && P.pos.z < FOOT_Z - 4; t += DT) g.frame({ pedal: true, moveY: 1, steer: Math.max(-1, Math.min(1, (AXIS - P.pos.x) * 0.5 - Math.sin(P.yaw) * 2.5)) }); assert.ok(!g.log.some(e => e.k === 'crash') && P.pos.z > FOOT_Z - 5);
});
test('yollar boş ve kesintisiz: Old Town sokağından yukarıya, meydandan limana', () => {
  const o = {}; for (const { pts } of MACKA_ROADS) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); assert.ok(Math.abs(b.y - a.y) / l < 0.17, `eğim ${a.x} ${a.z}`); for (let k = 0; k <= 4; k++) { const x = a.x + (b.x - a.x) * k / 4, z = a.z + (b.z - a.z) * k / 4, y = a.y + (b.y - a.y) * k / 4; assert.ok(Math.abs(ground.height(x, z, y + 1) - y) < 0.25, `kot ${x} ${z}`); ground.collide(x, z, 1.2, y + 0.45, y + 1.6, o); assert.ok(!o.hit, `engel ${x} ${z}`); } }
  assert.ok(MACKA_HOUSES.length > 1);
});
test('oturanlar bankta, uçuş yolu ve inişler boş', () => {
  const S = world.seyirci.filter(c => c.x > 120 && c.x < 160 && c.z > -50 && Math.abs(c.x - AXIS) < 20); assert.ok(S.length >= 12 && S.length <= 18, `${S.length} kişi`);
  for (const c of S) { assert.ok(Math.abs(c.x - AXIS) > 4, `${c.x} ${c.z}`); assert.ok(Math.abs(ground.height(c.x, c.z, c.y + 0.3) - c.y) < 0.55, `kot ${c.x} ${c.z}`); }
  const o = {}; for (let z = STREET.z1 + 1; z < FOOT_Z - 1; z += 0.5) for (const dx of [z < part('kapi').z1 + 2 ? -2 : -4, 0, 2.6]) { const y = ground.height(AXIS + dx, z, surfY(z) + 1.2); ground.collide(AXIS + dx, z, 0.5, y + 0.7, y + 2, o); assert.ok(!o.hit, `${dx} ${z}`); }
});
