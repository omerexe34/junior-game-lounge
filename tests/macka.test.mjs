import test from 'node:test'; import assert from 'node:assert/strict';
import { rider, PRO_LOADOUT, DEFAULT_LOADOUT } from './feel-world.mjs'; import { createGame, DT } from './feel-bots.mjs';
import { AXIS, FOOT_Z, MACKA_HOUSES, MACKA_ROADS, MACKA_STAIRS, M_RISE, M_RUN, PARTS, STREET, edges, ic, part, surfY } from '../src/world/macka-plan.js'; import { EL, W, insan } from '../dev/harita/macka.mjs'; import { MACKA_TRANSFERS } from '../src/world/macka-data.js'; import { ITEMS } from '../src/data/catalog.js'; import { createHints } from '../src/game/assist-hint.js'; import { createBus } from '../src/core/events.js'; import { repairSave } from '../src/game/store.js'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
// Maçka merdiveni: üç, iki, üç kol. Atlayışlar, zincir, yuvarlanarak iniş ve şehirle bağlantısı gerçek çarpışmayla denenir.
const { ground, world } = W, head = t => MACKA_STAIRS.find(s => Math.abs(s.z - t.at[1]) < 0.1);
test('ritim üç, iki, üç; basamak sayısı, ölçüsü ve en fotoğraflardan ölçülenle aynı', () => {
  assert.deepEqual(MACKA_STAIRS.map(s => s._parts.filter(p => p.steps).map(p => p.steps)), [[7, 10, 10], [10, 10], [11, 11, 8]]); assert.deepEqual([M_RISE, M_RUN], [0.15, 0.36]); assert.ok(Math.abs(Math.atan(M_RISE / M_RUN) * 57.3 - 22.6) < 0.2);
  assert.ok(FOOT_Z - STREET.z1 > 215); assert.ok(PARTS.filter(p => /^m\d$/.test(p.id) && !p.steps).every(p => p.len >= 1.2 && p.len < 2.1)); assert.ok(PARTS.every((p, i) => p.id !== 'teras' || p.len + PARTS[i + 1].len >= 28.9), 'teras, ucundaki düzlükle'); assert.equal(world.races.find(r => r.id === 'macka').points.length, 6);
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
const USTA = { hop: 5, transfer: 5, landing: 5, tricks: 5 };
/** Tek atlayış: merdivenin 26 m gerisinden düz ya da der kadar çapraz gelir, hold sn önce basar, kenardan kay sn sonra bırakır. g: havada yer çekimi çarpanının en çoğu. */
function tek(level, no, { der = 0, kay = 0, hold = 0.62, lo = DEFAULT_LOADOUT, skill = null, v = no === 2 ? 12.5 : 11.6 } = {}) {
  const st = MACKA_STAIRS[no], g = createGame(W, { level, lo, skill }), P = g.P, a = der / 57.2958, z0 = st.z - 26, x0 = AXIS - Math.tan(a) * 26; g.ph.place(x0, surfY(z0) + 0.02, z0, a, v); let gm = 1;
  for (let t = 0; t < 7 && P.pos.z < st.bottom.z + 10; t += DT) { const due = (st.z - P.pos.z) / Math.max(1, P.speed), line = x0 + Math.tan(a) * (P.pos.z - z0); g.frame({ pedal: true, moveY: 1, jump: hold > 0 && due < hold && due > -kay, steer: Math.max(-1, Math.min(1, (line - P.pos.x) * 0.5 - Math.sin(P.yaw - a) * 2.5)) }); if (P.airborne) gm = Math.max(gm, P.aim.g); }
  const L = g.log.filter(e => e.k === 'land' && e.airTime > 0.25 && e.pos.z > st.z).at(0); return { got: g.log.filter(e => e.k === 'transfer').map(e => e.id), z: L ? L.pos.z - st.z : 0, air: L?.airTime || 0, jumps: g.count.jump || 0, crash: g.log.some(e => e.k === 'crash'), g: gm };
}
const UCLU = ['macka1', 'macka3'], bin = (level, lo, bas, n = 16) => Array.from({ length: n }, (_, k) => insan(level, lo, k + 1, EL[level], bas)), kac = (A, f) => A.filter(r => r.got.some(f)).length / A.length;
test('hız yeter: üçlüyü 9-15 m/s ile deneyen kısa da düşse kopmaz, 13 üstü aşar; ikili 9 ile dibine, tek kol 6 ile sahanlığa iner', () => {
  for (const lo of [DEFAULT_LOADOUT, PRO_LOADOUT]) { for (const id of UCLU) { const t = MACKA_TRANSFERS.find(t => t.id === id), L = head(t).bottom.z - head(t).z; for (const v of [9, 10.5, 12, 13.5, 15]) { const r = uc(t, v, lo); assert.ok(!r.crash, `${id} ${v}: ${r.crash}`); if (v > 13) assert.ok(r.z > L - 1.1, `${id} ${v}: ${r.z}`); } }
    const t = MACKA_TRANSFERS.find(t => t.id === 'macka2a'), L = head(t).bottom.z - head(t).z; for (const v of [6, 8, 10, 12]) { const r = uc(t, v, lo); assert.ok(!r.crash && r.z > (v < 9 ? 3.4 : L - 1.1), `ikili ${v}: ${r.z}`); } }
});
// Oran sayan sınama telefonun 144 karesiyle de koşar (KARE=144 olan ikinci süreç); sınırlar oyuncunun istediği orandır, sınama kızarırsa yerin ölçüsü değişir (macka-plan.js AYAR)
test('marifet: üçlü kolayda çok az, normalde bazen, ustada çoğu kez olur; ortadaki ikili birkaç denemede gelir; kimse düşmez; 144 karede de', async () => {
  const other = process.env.KARE ? null : promisify(execFile)(process.execPath, ['--import', './tools/node-assets.mjs', '--test', '--test-reporter', 'tap', '--test-name-pattern', '^marifet', 'tests/macka.test.mjs'], { env: { ...process.env, KARE: '144', NODE_TEST_CONTEXT: undefined } });
  const o = {}; for (const level of ['kolay', 'normal', 'pro']) { const A = bin(level, DEFAULT_LOADOUT, undefined, 40); assert.ok(!A.some(r => r.some(q => q.crash)), level); o[level] = [UCLU.reduce((s, id) => s + kac(A, g => g === id), 0) / 2, kac(A, g => g === 'macka2a')]; assert.ok(kac(A, g => g.startsWith('macka1')) > 0.75, `${level} iki kol`); }
  const { kolay: k, normal: n, pro: p } = o, s = JSON.stringify(o); assert.ok(k[0] < 0.15 && n[0] > 0.1 && n[0] < 0.4 && p[0] > 0.45 && p[0] < 0.75, s); assert.ok(k[1] > 0.2 && k[1] < 0.6 && n[1] > 0.55 && p[1] > 0.8, s);
  if (other) assert.match((await other).stdout, /pass 1\b/);
});
test('kısa basış üçlüyü hiçbir düzeyde geçmez, en iyi bisiklette bütün becerilerle de; basılı tutulan kusursuz zıplayış her bisiklette ve her düzeyde geçer', () => {
  for (const level of ['kolay', 'normal', 'pro']) { assert.equal(kac(bin(level, DEFAULT_LOADOUT, ['kisa', 'kisa', 'kisa'], 10), g => UCLU.includes(g)), 0, level); const r = tek(level, 0, { lo: PRO_LOADOUT, hold: 0.1, skill: USTA }); assert.ok(!r.got.includes('macka1'), level); }
  for (const b of ITEMS.filter(p => p.slot === 'bike')) for (const level of ['kolay', 'normal', 'pro']) { const lo = { ...DEFAULT_LOADOUT, bike: b.id }, r = insan(level, lo, 1, EL.tam, ['uzun', 'uzun', 'uzun']), k = insan(level, lo, 1, EL.tam, ['kisa', 'kisa', 'kisa']); assert.deepEqual(r.got, ['macka1', 'macka2a', 'macka3'], `${b.id} ${level}`); assert.ok(!k.got.some(g => UCLU.includes(g)), `${b.id} ${level} kısa ${k.got}`); }
});
test('elden zıplanan kenar: uçuşa hiç karışılmaz; 8 derece çapraz dolu basış da geçer, basmayan hiç uçmaz, kolayda bir dokunuş ikiliye yetmez', () => {
  for (const level of ['kolay', 'normal', 'pro']) {
    const z = []; for (const der of [0, 1.5, 3, 5, 8]) { const r = tek(level, 0, { der }); assert.ok(r.got.includes('macka1') && r.g === 1, `${level} ${der} derece: ${r.got} ${r.z} yer çekimi ${r.g}`); z.push(r.z); } assert.ok(Math.max(...z) - Math.min(...z) < 0.6, `${level} ${z}`);
    for (const no of [0, 1, 2]) { const r = tek(level, no, { hold: 0 }); assert.deepEqual([r.got, r.jumps], [[], 0], `${level} m${no + 1} basmadan`); }
    assert.ok(!tek(level, 1, { hold: 0.1 }).got.includes('macka2a'), `${level} 0,1 sn`);
  }
  const az = tek('pro', 0, { hold: 0.3 }).z, iyi = tek('pro', 0, { hold: 0.3, lo: PRO_LOADOUT }).z, cok = tek('pro', 0, { lo: PRO_LOADOUT }).z; assert.ok(iyi > az + 0.8 && cok > iyi + 1.2, `basış ve bisiklet boyu belirler ${az} ${iyi} ${cok}`);
});
test('geç bırakılan dolu basış: 0-0,35 sn her düzeyde, ilk ve en iyi bisiklette bir kez zıplatır, düşürmez, boyu birden kesilmez (bir sahanlıktan çok kısalmaz)', () => {
  for (const level of ['kolay', 'normal', 'pro']) for (const lo of [DEFAULT_LOADOUT, PRO_LOADOUT]) for (const no of [0, 2]) { let once = 0; for (let kay = 0; kay <= 0.351; kay += 0.01) { const r = tek(level, no, { kay, lo }), s = `${level} ${lo.bike} m${no + 1} ${kay.toFixed(2)}`; assert.ok(!r.crash && r.jumps === 1 && r.air > 0.3, `${s}: ${r.jumps} zıplayış, ${r.air} sn`); if (kay < 0.12) { assert.ok(once - r.z < 2.4, `${s}: ${once} -> ${r.z}`); once = r.z; } } }
});
test('üçlüyü kısa düşene gerçek neden söylenir: basış, bırakılan yer, hız; hiç zıplamayana zıplamak; aynı neden ikincide, ömürde bir kez, ustaya hiç', () => {
  const t = MACKA_TRANSFERS.find(t => t.id === 'macka1'), L = { t: { ...t, from: { w: t.w } }, id: t.id, lipX: AXIS, lipZ: t.at[1], lipY: surfY(t.at[1]), dirX: 0, dirZ: 1 };
  const soyle = (level, k, d, basma) => { const bus = createBus(), store = { data: { done: {} }, touch() {} }, P = { pos: { x: AXIS, y: L.lipY, z: L.lipZ + d }, vel: { x: 0, y: 0, z: 11 }, speed: 11, charge: 0, lift: { t: 9 } }, H = createHints({ player: P, bus, lines: { cur: null, s: 0, transfers: [L] }, store }), said = []; H.level = level;
    for (let i = 0; i < 5; i++) { if (basma) bus.emit('stairs', { phase: 'in', v: 11 }); else { bus.emit('jump', { k }); bus.emit('land', {}); } let o = null; for (let j = 0; j < 1200; j++) { const h = H.update(1 / 60, 0); if (h && h.text !== o) said.push([i, h.text]); o = h?.text; } } return said; };
  assert.deepEqual(soyle('kolay', 0.5, 0), [[1, 'Hold jump longer for the triple']]); for (const d of [1.2, -1.2]) assert.deepEqual(soyle('normal', 1, d), [[1, 'Let go of jump right at the edge']]);
  assert.deepEqual(soyle('normal', 1, 0.2), [[1, 'More speed for the triple']]); assert.deepEqual(soyle('kolay', 0, 0.3, true), [[1, 'Hold jump, let go at the edge']]); assert.deepEqual(soyle('pro', 0.5, 0), []);
});
test('eski kayıt: tekli macka2b olur, ortadaki ikili ilk ödülünü verir, eski yolun derecesi ve hayaleti silinir, madalya kalır', () => {
  const d = repairSave({ v: 4, money: 100, done: { macka1: 3, macka2: 14, macka2b: 2, 'md:macka': 1 }, best: { macka: 22.4, dam: 30 }, ghosts: { macka: { o: [0, 0, 0], d: 'AAAA', n: 1 }, dam: { o: [0, 0, 0], d: 'AAAA', n: 1 } } });
  assert.deepEqual([d.v, d.money, d.done, d.best, Object.keys(d.ghosts)], [6, 100, { macka1: 3, macka2b: 16, 'md:macka': 1 }, { dam: 30 }, ['dam']]); assert.deepEqual(repairSave({ v: 5, best: { macka: 21 }, done: { macka2a: 1 } }).best, { macka: 21 });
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
