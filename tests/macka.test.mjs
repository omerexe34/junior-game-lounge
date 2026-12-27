import test from 'node:test'; import assert from 'node:assert/strict';
import { rider, PRO_LOADOUT, DEFAULT_LOADOUT } from './feel-world.mjs'; import { createGame, DT } from './feel-bots.mjs';
import { AXIS, FOOT_Z, MACKA_HOUSES, MACKA_ROADS, MACKA_STAIRS, M_RISE, M_RUN, PARTS, STREET, edges, ic, part, surfY } from '../src/world/macka-plan.js'; import { EL, W, insan } from '../dev/harita/macka.mjs'; import { MACKA_TRANSFERS } from '../src/world/macka-data.js'; import { ITEMS } from '../src/data/catalog.js'; import { createHints } from '../src/game/assist-hint.js'; import { createBus } from '../src/core/events.js';
// Maçka merdiveni: üç, iki, üç kol. Atlayışlar, zincir, yuvarlanarak iniş ve şehirle bağlantısı gerçek çarpışmayla denenir.
const { ground, world } = W, head = t => MACKA_STAIRS.find(s => Math.abs(s.z - t.at[1]) < 0.1);
test('ritim üç, iki, üç; basamak sayısı, ölçüsü ve en fotoğraflardan ölçülenle aynı', () => {
  assert.deepEqual(MACKA_STAIRS.map(s => s._parts.filter(p => p.steps).map(p => p.steps)), [[7, 10, 10], [10, 10], [11, 11, 8]]); assert.deepEqual([M_RISE, M_RUN], [0.15, 0.36]); assert.ok(Math.abs(Math.atan(M_RISE / M_RUN) * 57.3 - 22.6) < 0.2);
  assert.ok(FOOT_Z - STREET.z1 > 215); assert.ok(PARTS.filter(p => /^m\d$/.test(p.id) && !p.steps).every(p => p.len >= 1.2 && p.len < 2.1)); assert.ok(PARTS.filter(p => p.id === 'teras').every(p => p.len >= 28)); assert.equal(world.races.find(r => r.id === 'macka').points.length, 6);
  for (const s of MACKA_STAIRS) { const [a, b] = ic(s.z + 1), [c, d] = ic(s.z - 12); assert.ok(Math.abs(b - a - (s.id === 'm2' ? 7 : 6)) < 0.01 && d - c > b - a + 1.5, `${s.id} en ${b - a} ${d - c}`); }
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
    for (let x = AXIS - 2.7; x <= AXIS + 2.7; x += 0.6) for (let z = s.z - 5; z < s.z - 0.1; z += 0.3) assert.ok(Math.abs(ground.height(x, z, surfY(z) + 1.5) - surfY(z)) < 0.05, `${s.id} dudak ${x} ${z}`); }
});
const UCLU = ['macka1', 'macka3'], bin = (level, lo, bas, n = 16) => Array.from({ length: n }, (_, k) => insan(level, lo, k + 1, EL[level], bas)), kac = (A, f) => A.filter(r => r.got.some(f)).length / A.length;
test('hız yeter: üçlüyü 9-15 m/s ile deneyen kısa da düşse kopmaz, 13 üstü aşar; ikili 9 ile dibine, tek kol 6 ile sahanlığa iner', () => {
  for (const lo of [DEFAULT_LOADOUT, PRO_LOADOUT]) { for (const id of UCLU) { const t = MACKA_TRANSFERS.find(t => t.id === id), L = head(t).bottom.z - head(t).z; for (const v of [9, 10.5, 12, 13.5, 15]) { const r = uc(t, v, lo); assert.ok(!r.crash, `${id} ${v}: ${r.crash}`); if (v > 13) assert.ok(r.z > L - 1.1, `${id} ${v}: ${r.z}`); } }
    const t = MACKA_TRANSFERS.find(t => t.id === 'macka2a'), L = head(t).bottom.z - head(t).z; for (const v of [6, 8, 10, 12]) { const r = uc(t, v, lo); assert.ok(!r.crash && r.z > (v < 9 ? 3.4 : L - 1.1), `ikili ${v}: ${r.z}`); } }
});
test('marifet: üçlü kolayda çok az, normalde bazen, ustada çoğu kez olur; ortadaki ikili birkaç denemede gelir; kimse düşmez', () => {
  const o = {}; for (const level of ['kolay', 'normal', 'pro']) { const A = bin(level, DEFAULT_LOADOUT, undefined, 24); assert.ok(!A.some(r => r.some(q => q.crash)), level); o[level] = [UCLU.reduce((s, id) => s + kac(A, g => g === id), 0) / 2, kac(A, g => g === 'macka2a')]; assert.ok(kac(A, g => g.startsWith('macka1')) > 0.65, `${level} iki kol`); }
  const { kolay: k, normal: n, pro: p } = o, s = JSON.stringify(o); assert.ok(k[0] < 0.15 && n[0] > 0.1 && n[0] < 0.4 && p[0] > 0.4 && p[0] < 0.88, s); assert.ok(k[1] > 0.2 && k[1] < 0.6 && n[1] > 0.55 && p[1] > 0.7, s);
});
test('kısa basış üçlüyü hiçbir düzeyde geçmez, iki kolu aşar; basılı tutulan kusursuz zıplayış her bisiklette ve her düzeyde geçer', () => {
  for (const level of ['kolay', 'normal', 'pro']) assert.equal(kac(bin(level, DEFAULT_LOADOUT, ['kisa', 'kisa', 'kisa'], 10), g => UCLU.includes(g)), 0, level);
  for (const b of ITEMS.filter(p => p.slot === 'bike')) for (const level of ['kolay', 'normal', 'pro']) { const lo = { ...DEFAULT_LOADOUT, bike: b.id }, r = insan(level, lo, 1, EL.tam, ['uzun', 'uzun', 'uzun']), k = insan(level, lo, 1, EL.tam, ['kisa', 'kisa', 'kisa']); assert.deepEqual(r.got, ['macka1', 'macka2a', 'macka3'], `${b.id} ${level}`); assert.ok(!k.got.some(g => UCLU.includes(g)), `${b.id} ${level} kısa ${k.got}`); }
});
test('üçlüyü iki kez kısa bırakana bir kez söylenir: zıplayı daha uzun tut', () => {
  const t = MACKA_TRANSFERS.find(t => t.id === 'macka1'), L = { t, id: t.id, lipX: AXIS, lipZ: t.at[1], lipY: surfY(t.at[1]), dirX: 0, dirZ: 1 }, bus = createBus(), store = { data: { done: {} }, touch() {} }, P = { pos: { x: AXIS, y: L.lipY + 0.4, z: L.lipZ - 0.2 }, vel: { x: 0, y: 0, z: 11 }, speed: 11 }, H = createHints({ player: P, bus, lines: { cur: null, s: 0, transfers: [L] }, store }), said = []; H.level = 'normal';
  for (let k = 0; k < 5; k++) { bus.emit('jump', {}); bus.emit('land', {}); let o = null; for (let i = 0; i < 1200; i++) { const h = H.update(1 / 60, 0); if (h && h.text !== o) said.push([k, h.text]); o = h?.text; } } assert.deepEqual(said, [[1, 'Hold jump longer for the triple']]);
});
test('basılı tutmanın dolusu düğmede okunur: üçlünün dudağına koşarken her düzeyde yerde dolar, bırakınca kalkar; başka yerde kolay basınca zıplar', () => {
  const dene = (level, z0, t0, t1) => { const g = createGame(W, { level, lo: DEFAULT_LOADOUT }), P = g.P; let most = 0, kalk = null; g.ph.place(AXIS, surfY(z0) + 0.02, z0, 0, 10); for (let t = 0; t < t1 + 0.3; t += DT) { g.frame({ pedal: true, moveY: 1, jump: t > t0 && t < t1 }); if (!P.airborne) most = Math.max(most, P.charge); if (kalk === null && P.lift.t < 0.1) kalk = t; } return [most, kalk]; }, m1 = MACKA_STAIRS[0].z;
  for (const level of ['kolay', 'normal', 'pro']) { const [most, kalk] = dene(level, m1 - 9.5, 0.2, 0.8); assert.ok(most > 0.98 && kalk > 0.75, `${level} ${most} ${kalk}`); }
  const [most, kalk] = dene('kolay', part('teras').z0 + 4, 0.2, 0.8); assert.ok(most === 0 && kalk < 0.35, `düz yol ${most} ${kalk}`);
});
test('kusursuz sürüşte zincir üç halkadır; hiç zıplamayan usta düşmeden iner', () => {
  for (const bike of ['marti', 'kartal']) assert.equal(Math.max(...insan('pro', { ...DEFAULT_LOADOUT, bike }, 1, EL.tam).log.filter(e => e.k === 'chain' && e.n).map(e => e.n)), 3, bike);
  const g = createGame(W, { level: 'pro', lo: DEFAULT_LOADOUT }), P = g.P; g.ph.place(AXIS, STREET.y, STREET.z1 - 4, 0, 5); for (let t = 0; t < 45 && P.pos.z < FOOT_Z - 4; t += DT) g.frame({ pedal: true, moveY: 1, steer: Math.max(-1, Math.min(1, (AXIS - P.pos.x) * 0.5 - Math.sin(P.yaw) * 2.5)) }); assert.ok(!g.log.some(e => e.k === 'crash') && P.pos.z > FOOT_Z - 5);
});
test('yollar boş ve kesintisiz: Old Town sokağından yukarıya, meydandan limana', () => {
  const o = {}; for (const { pts } of MACKA_ROADS) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); assert.ok(Math.abs(b.y - a.y) / l < 0.17, `eğim ${a.x} ${a.z}`); for (let k = 0; k <= 4; k++) { const x = a.x + (b.x - a.x) * k / 4, z = a.z + (b.z - a.z) * k / 4, y = a.y + (b.y - a.y) * k / 4; assert.ok(Math.abs(ground.height(x, z, y + 1) - y) < 0.25, `kot ${x} ${z}`); ground.collide(x, z, 1.2, y + 0.45, y + 1.6, o); assert.ok(!o.hit, `engel ${x} ${z}`); } }
  assert.ok(MACKA_HOUSES.length > 1);
});
test('oturanlar bankta, uçuş yolu ve inişler boş', () => {
  const S = world.seyirci.filter(c => c.x > 120 && c.x < 160 && c.z > -50 && Math.abs(c.x - AXIS) < 20); assert.ok(S.length >= 12 && S.length <= 20, `${S.length} kişi`);
  for (const c of S) { assert.ok(Math.abs(c.x - AXIS) > 3.4, `${c.x} ${c.z}`); assert.ok(Math.abs(ground.height(c.x, c.z, c.y + 0.3) - c.y) < 0.55, `kot ${c.x} ${c.z}`); }
  const o = {}; for (let z = STREET.z1 + 1; z < FOOT_Z - 1; z += 0.5) for (const dx of [z < part('kapi').z1 + 2 ? -2 : -2.7, 0, 2.6]) { const y = ground.height(AXIS + dx, z, surfY(z) + 1.2); ground.collide(AXIS + dx, z, 0.5, y + 0.7, y + 2, o); assert.ok(!o.hit, `${dx} ${z}`); }
});
