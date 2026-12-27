// Aktarıcı değiştirme: her takım her uyduğu bisiklette zinciriyle, makarasıyla, rublesiyle yerine oturur; yere, lastiğe değmez; kayıtta ve internette taşınır.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, FACTORY, ITEMS, byId, choices, deriveStats, fits, partClass, stockMech, whyNot, worn } from '../src/data/catalog.js';
import { repairSave } from '../src/game/store.js';
import { BONE, PITCH, makeLinkState, makeSpec, solveLink } from '../src/models/bike-spec.js';
import { createBike } from '../src/models/bike.js';
import { SCALE } from '../src/models/builder.js';
import { DRIVES, STOCK_DRIVE, driveSound, mechPackName } from '../src/models/drive-kit.js';
import { stockName } from '../src/models/bike-kit.js';
import { ChainPath, jockeys, swingAt, swingOf } from '../src/models/flex.js';
import { MATS } from '../src/models/lite-model.js';
import { FLEX } from '../src/models/model-material.js';
import { pack } from '../src/models/packs.js';
import { createRide } from '../src/audio/ride.js';
import { wearOf } from '../src/net/wear.js';
import { readWear } from '../server/src/rooms.js';

const bikes = ITEMS.filter(i => i.slot === 'bike'), mechs = ITEMS.filter(i => i.slot === 'mech' && i.model), K = SCALE / 32767, show = (...a) => process.env.SHOW && console.log(...a);
const build = (bike, set, level = 'low') => createBike({ ...DEFAULT_LOADOUT, ...FACTORY, bike: bike.id, ...set }, { quality: { level } });
/** Verilen kemiğin üçgen köşeleri, o anki pozda. */
function* corners(b, bones) {
  const g = b.group.children[0].geometry, p = g.attributes.position.array, m = g.attributes.aMix.array, I = g.index.array; for (let i = 0; i < g.userData.main; i++) { const v = I[i], q = m[v * 4 + 2]; if (q >= FLEX.wrap || !bones.includes(q)) continue; const e = b.bones[q].elements, x = p[v * 4] * K, y = p[v * 4 + 1] * K, z = p[v * 4 + 2] * K; yield [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; }
}

test('takımların ölçüsü paketle birdir, her parçanın dört düzeyi vardır ve uzakta hafiftir', () => {
  const P = pack('aktarici'); for (const [id, d] of Object.entries(DRIVES)) {
    if (d.mech && mechPackName(d.mech) === 'aktarici') { assert.deepEqual(P.meta[d.mech].jock, d.jock, id); assert.deepEqual(P.meta[d.mech].teeth, d.teeth, id); assert.deepEqual(P.meta[d.mech].pivot, d.pivot, id); }
    const parts = [...(d.mech ? [[pack(mechPackName(d.mech)), d.mech + '.body'], [pack(mechPackName(d.mech)), d.mech + '.cage']] : []), [pack('drive').has(d.cass) ? pack('drive') : P, d.cass], ...(d.pod ? [[P, 'pod']] : [])];
    for (const [q, n] of parts) { assert.ok(q.has(n), `${n} yok`); const T = [0, 1, 2, 3].map(L => q.get(n, L).idx.length / 3); show(n.padEnd(14), T.join(' ')); assert.ok(T[0] >= T[1] && T[1] >= T[2] && T[2] >= T[3] && T[3] > 0, `${n} ${T}`); if (q === P) assert.ok(T[1] <= 6500 && T[2] <= 1600 && T[3] <= 420, `${n} ${T}`); }
  }
  for (const m of mechs) { if (m.print) assert.ok(P.has(`${DRIVES[m.model].mech}.${m.print}`), m.id + ' yazısı'); assert.ok(m.hush >= 0 || m.model === 'sade9'); }
});

test('uyum: iniş bisikletine on iki vites, dirt kadroya aktarıcı girmez; dişli kutulu bisiklette değişmez; her bisiklette adı vardır', () => {
  const kinds = b => [...new Set(choices(b, 'mech').slice(1).map(i => i.model))];
  for (const b of bikes) { const k = kinds(b), dh = partClass(b) === 'dh', o = makeSpec(b); show(b.id.padEnd(8), stockName(b, 'mech').padEnd(24), k.join(' ')); assert.ok(stockName(b, 'mech') && stockName(b, 'chain'), b.id); if (b.id === 'sis') { assert.equal(k.length, 0); continue; } assert.ok(k.length >= 3, b.id); if (dh) assert.ok(k.every(m => /saynt|gxdh|gergi/.test(m)), b.id); if (o.hub < 0.07) assert.ok(k.every(m => /^tek/.test(m)), b.id); else assert.ok(!k.some(m => /^tek/.test(m)), b.id); }
  for (const id in STOCK_DRIVE) { const o = makeSpec(byId[id]), d = DRIVES[STOCK_DRIVE[id]], r = [d.jock[0], d.jock[1]].map((p, i) => Math.hypot(o['jock' + i][0] - o.axleR[0] - p[0], o['jock' + i][1] - o.axleR[1] - p[1])); assert.ok(Math.max(...r) < 0.0006, `${id}: zincir makaranın ${(Math.max(...r) * 1000).toFixed(1)} mm yanından geçer`); }
});

test('zincir her takımda bütün yol boyunca dişlere oturur: adım 12,7 mm, bakla sayısı çift', () => {
  let lo = 9, hi = 0; for (const i of bikes) for (const m of choices(i, 'mech').filter((m, k, l) => l.findIndex(j => j.model === m.model) === k)) {
    const b = build(i, { mech: m.id }), o = b.spec, C = new ChainPath(o), s = makeLinkState(), from = o.fs ? 10 : 0; assert.equal(C.N % 2, 0);
    for (let k = 0; k <= from; k++) { const cR = from ? k / from : 0, ax = o.fs ? (solveLink(o, cR, s), s.axle) : o.axleR; let J, Kj; if (o.jock0) { J = [0, 0]; Kj = [0, 0]; jockeys(o, s, swingAt(swingOf(o), cR), J, Kj); } C.update(k, ax, J, Kj); const q = C.info[1] / PITCH; lo = Math.min(lo, q); hi = Math.max(hi, q); assert.ok(q > 0.985 && q < 1.03, `${i.id} ${m.id} ${cR}: ${q.toFixed(3)}`); }
    b.dispose();
  } show('zincir adımı', lo.toFixed(3), hi.toFixed(3));
});

test('teker yukarı çıkarken zincir uzamaz: kafes öne açılır, geriye katlanmaz', () => {
  for (const b of bikes) { const S = swingOf(makeSpec(b)); show(b.id, [...S].map(a => (a * 57.3).toFixed(0)).join(' ')); for (let i = 1; i < S.length; i++) assert.ok(S[i] < 0.03 && S[i] > -0.901, `${b.id} ${i}: ${S[i]}`); }
});

test('aktarıcı tam sıkışmada yere ve lastiğe değmez, dişler makaranın ortasındadır, malzemeler palete sığar', () => {
  for (const i of bikes) for (const m of choices(i, 'mech')) {
    const b = build(i, { mech: m.id, chain: 'zi_petrol' }), o = b.spec, n = b.mats.length; assert.ok(n <= MATS, `${i.id} ${m.id} ${n} malzeme`); if (!o.jock0) { b.dispose(); continue; } let low = 9, side = 9;
    for (const c of [0, 0.5, 1]) { b.update({ steer: 0, crank: 0, wheelF: 0, wheelR: 0, compF: c, compR: c }); const g = -c * 0.98 * 0 + Math.min(b.points.axleR.y - o.Rr, 0); for (const [x, y] of corners(b, [BONE.cage])) { low = Math.min(low, y - (b.points.axleR.y - o.Rr)); side = Math.min(side, -x); } assert.ok(Number.isFinite(g)); }
    show(i.id.padEnd(8), m.id.padEnd(18), 'yere', (low * 1000).toFixed(0), 'orta düzleme', (side * 1000).toFixed(0), n); assert.ok(low > 0.04, `${i.id} ${m.id} yere ${(low * 1000).toFixed(0)} mm`); assert.ok(side > 0.037, `${i.id} ${m.id} tekere ${(side * 1000).toFixed(0)} mm`); b.dispose();
  }
});

test('rengi değişen aynı ağdır; değişen takım ağı yeniler', () => {
  const b = build(byId.firtina, { mech: 'ak_saynt' }), g = () => b.group.children[0].geometry, wear = set => { b.apply({ ...DEFAULT_LOADOUT, ...FACTORY, bike: 'firtina', ...set }); return g(); }, first = g();
  assert.equal(wear({ mech: 'ak_saynt', chain: 'zi_altin' }), first); assert.notEqual(wear({ mech: 'ak_saynt_gumus' }), first, 'koyu baskı'); const xo = wear({ mech: 'ak_xodh' }); assert.notEqual(xo, first); assert.equal(wear({ mech: 'ak_xodh_kirmizi' }), xo); assert.notEqual(wear({ mech: 'ak_saynt', chain: 'zi_petrol' }), first); b.dispose();
});

test('ses: kavramalı aktarıcı zinciri susturur, tek dişlide vites sesi yoktur', () => {
  const s = (bike, mech) => driveSound(byId[bike], worn({ ...DEFAULT_LOADOUT, bike, mech }, 'mech')); assert.ok(s('kartal', 'ak_saynt').hush > s('kartal', 'ak_orj').hush); assert.equal(s('kartal', 'ak_saynt').gears, 7); assert.equal(s('kartal', 'ak_gergi').gears, 1); assert.equal(s('keci', 'ak_orj').gears, 1); assert.equal(s('marti', 'ak_orj').gears, 12); assert.equal(s('kaya', 'ak_orj').gears, 1); assert.equal(s('sis', 'ak_orj').gears, 1);
});

test('sayılar mantıklı: düşük takım üst takımın yokuşunu geçemez, tek vitesin bedeli vardır, pahalısı ucuzundan geri kalmaz', () => {
  const stat = (b, mech) => deriveStats({ ...DEFAULT_LOADOUT, ...FACTORY, bike: b.id, mech }), rank = d => (d.pod ? 13 : d.bare ? 1 : d.cogs.length), stockOf = b => DRIVES[STOCK_DRIVE[b.id] || 'saynt'];
  for (const b of bikes) { const own = b.id === 'kaya' || !STOCK_DRIVE[b.id] && b.id !== 'ari' ? 1 : rank(stockOf(b)), base = stat(b, 'ak_orj'); assert.equal(base.accel, b.stats.accel, b.id); for (const m of choices(b, 'mech').slice(1)) { const s = stat(b, m.id), r = rank(DRIVES[m.model]); if (r < own) assert.ok(s.accel <= base.accel, `${b.id} ${m.id}: ${base.accel} -> ${s.accel}`); if (m.model === 'gergi') assert.ok(s.accel <= base.accel - 3, `${b.id} tek vitesin bedeli`); for (const k in s) assert.ok(Number.isFinite(s[k])); } }
  for (const b of bikes) for (const m of choices(b, 'mech').slice(1)) for (const q of choices(b, 'mech').slice(1)) if (rank(DRIVES[q.model]) < rank(DRIVES[m.model]) && rank(DRIVES[m.model]) > 1 && rank(DRIVES[q.model]) < 9 && rank(DRIVES[m.model]) >= 12) assert.ok((q.add.accel || 0) < m.add.accel, `${q.id} ${m.id}`); // yedi vites on ikinin altındadır
  const v = m => [m.add.accel || 0, m.add.agility || 0, m.add.speed || 0, m.hush || 0]; for (const b of bikes) { const l = choices(b, 'mech').slice(1); for (const m of l) for (const q of l) if (q.name !== m.name && q.price < m.price) assert.ok(v(m).some((x, i) => x > v(q)[i]), `${b.id}: ${m.id} ${q.id} yanında boşuna pahalı`); }
  for (const b of bikes) assert.ok(stockMech(b).hush > 0);
});

test('olmayan takımın sözü nedenini söyler: bindiğin bisikletin sınıfı "olur" diye yazmaz', () => {
  for (const b of bikes) for (const i of ITEMS) if (i.fits && i.slot !== 'bike' && !fits(i, b) && !(i.slot === 'shock' && !b.geo.shock)) assert.ok(whyNot(i, b) || !i.fits.includes(partClass(b)), `${b.id} ${i.id}`);
  assert.equal(whyNot(byId.ak_telsiz, byId.marti), 'old'); assert.ok(!fits(byId.ak_xxo, byId.sahin) && fits(byId.ak_xxo, byId.kartal)); assert.equal(whyNot(byId.ak_saynt, byId.sis), 'box'); assert.equal(whyNot(byId.ak_gergi, byId.kaya), 'one'); assert.equal(whyNot(byId.ak_xxo, byId.kartal), null); assert.equal(whyNot(byId.am_nordin, byId.devran), 'size');
});

test('vites sesi seyrektir: dalgalanan hızda susar, hızlanırken birkaç dişli tek seferde geçer, düğme sesi değildir', () => {
  const node = () => new Proxy(function () {}, { get: (t, k) => (k === 'value' ? 0 : k === Symbol.toPrimitive ? () => 0 : node()), apply: () => node(), set: () => true });
  const run = (gears, speed, sec) => { const at = [], F = [], M = { ctx: { currentTime: 0, sampleRate: 48000, createOscillator: node, createBiquadFilter: node, createGain: node }, hush: 0, loop: () => ({ set() {} }), tone: f => { F.push(f); return { set() {} }; }, node: () => node(), bus: { ride: node() }, hit: (b, n) => { assert.notEqual(n, 'tik'); if (n === 'vites') at.push(t); } }; let t = 0;
    const r = createRide(M, () => byId.marti, { drive: () => ({ hush: 0.5, gears }) }); F.forEach(f => f(node())); const P = { mode: 'ride', grounded: true, airborne: false, pedaling: true, crank: 0, speed: 0, vel: { x: 0, y: 0, z: 0 }, mat: 'asphalt', pitch: 0, lean: 0, manual: 0 }; for (; t < sec; t += 1 / 60) { P.speed = P.vel.z = speed(t); P.crank += P.speed / 60; r.update(1 / 60, P, true); } return at; };
  for (const g of [7, 12]) { assert.equal(run(g, t => 8 + 1.2 * Math.sin(t * 2.1), 20).length, 0, 'dalgalanma'); const up = run(g, t => Math.min(12, t * 2.4), 12); show(g, up.map(q => q.toFixed(1)).join(' ')); assert.ok(up.length >= 1 && up.length <= 4); for (let i = 1; i < up.length; i++) assert.ok(up[i] - up[i - 1] >= 2.9); } assert.equal(run(1, t => t, 12).length, 0);
});

test('kayıt ve internet: takılan aktarıcı saklanır, uymayan düşer, odadakilere gider', () => {
  const save = (bike, mech) => repairSave({ v: 4, owned: [bike, mech, 'zi_altin'], loadout: { bike }, builds: { [bike]: { mech, chain: 'zi_altin' } } }).loadout; assert.equal(save('kartal', 'ak_saynt').mech, 'ak_saynt'); assert.equal(save('kartal', 'ak_saynt').chain, 'zi_altin'); assert.equal(save('kartal', 'ak_xxo').mech, 'ak_orj', 'on iki vites DH göbeğine girmez'); assert.equal(repairSave({ v: 4, owned: ['kartal'], loadout: { bike: 'kartal' } }).loadout.mech, 'ak_orj', 'eski kayıt');
  const w = wearOf({ loadout: { ...DEFAULT_LOADOUT, bike: 'poyraz', mech: 'ak_xxo_altin', chain: 'zi_petrol' } }); assert.equal(w.mech, 'ak_xxo_altin'); if (readWear) assert.deepEqual(readWear(w).mech, w.mech); assert.equal(worn({ ...DEFAULT_LOADOUT, ...w }, 'mech').id, 'ak_xxo_altin'); assert.ok(!fits(byId.ak_xxo, byId.keci));
});
