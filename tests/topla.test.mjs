import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, FACTORY, ITEMS, NEED, PRO_LOADOUT, byId, cheapest, deriveStats, fits, frameOf, missing, partClass, suits, poolOf, needOf, stock, stockMech, withBike, worn } from '../src/data/catalog.js';
import { factoryId, worthOf } from '../src/data/kadro.js';
import { SALES_FROM, saleAt } from '../src/data/market.js';
import { createBus } from '../src/core/events.js';
import { createStore, repairSave } from '../src/game/store.js';
import { packSave, readSave } from '../src/game/savecode.js';
import { nextBike } from '../src/game/missions-data.js';
import { loadoutOf, wearOf } from '../src/net/wear.js';
import { BONE } from '../src/models/bike-spec.js';
import { createBike } from '../src/models/bike.js';
import { lookOf } from '../src/models/bike-kit.js';
import { driveSound } from '../src/models/drive-kit.js';
import { FLEX } from '../src/models/model-material.js';
import { materials } from '../src/models/paint.js';

const bikes = ITEMS.filter(i => i.slot === 'bike'), paid = bikes.filter(b => b.price), sold = paid.filter(b => byId[frameOf(b.id)]), copy = o => JSON.parse(JSON.stringify(o));
const mk = (o = {}) => { const bus = createBus(), ev = [], s = createStore(bus, { storage: null, autosave: 0, now: () => 1e12, ...o }); for (const k of ['equip', 'fit', 'buy', 'gift']) bus.on(k, d => ev.push([k, d.id])); return { s, ev, d: s.data }; };
const needs = needOf, cheap = (b, slot) => ITEMS.filter(i => i.slot === slot && i.price > 0 && fits(i, b)).sort((x, y) => x.price - y.price)[0];
const six = ['speed', 'accel', 'jump', 'air', 'susp', 'agility'], power = l => { const s = deriveStats(l); return six.reduce((a, k) => a + s[k], 0) / 6; }, full = b => withBike(DEFAULT_LOADOUT, b.id), frame = (b, set) => withBike(DEFAULT_LOADOUT, b.id, set, true);
/** En ucuz donanımla binilir hâle gelen kadro. */
const cheapSet = b => Object.fromEntries(needs(b).map(s => [s, cheap(b, s).id]));

test('iki fiyat: kadro kompleden %40 ile %60 arasında, okunaklı; bedava bisikletin kadrosu satılmaz', () => {
  for (const b of sold) { const k = byId[frameOf(b.id)], q = k.price / b.price; assert.ok(q >= 0.4 && q <= 0.6, `${b.id} ${k.price}`); assert.equal(k.price % (k.price < 100 ? 5 : k.price < 1000 ? 10 : 50), 0, b.id); assert.ok(!ITEMS.includes(k)); }
  assert.equal(byId[frameOf('marti')], undefined); assert.ok(sold.length >= paid.length - 4, 'kadrosu satılan ' + sold.length);
  for (const b of paid) { const kit = needs(b).reduce((n, s) => n + cheapest(b, s).price, 0), k = byId[frameOf(b.id)]; if (k) assert.ok(k.price + kit <= b.price * 0.95 + 25, `${b.id} tuzak: ${k.price} + ${kit} / ${b.price}`); else assert.ok(b.price * 0.4 + kit > b.price * 0.95, b.id + ' kadrosu satılabilirdi'); } const order = sold.slice().sort((a, b) => a.price - b.price); assert.ok(byId[frameOf(order.at(-1).id)].price > byId[frameOf(order[0].id)].price);
});

test('komple bisiklet eskisi gibi sürülür: hiçbir değeri oynamaz, alınmış parça yalnız kendi katkısını verir', () => {
  for (const b of bikes) for (const base of [DEFAULT_LOADOUT, PRO_LOADOUT]) {
    const l = withBike(base, b.id), t = worn(l, 'tires'), s = deriveStats(l), q = b.stats, disc = worn(l, 'rotor').add?.brake || 0;
    assert.deepEqual([s.speed, s.accel, s.jump, s.air, s.susp, s.agility, s.brake, s.calm], [q.speed * 0.85 + t.roll * 0.15, q.accel, q.jump, q.air, q.susp, q.agility, worn(l, 'brakes').stop + disc, 0], b.id);
    for (const i of ITEMS) if (i.slot in FACTORY && i.price > 0 && i.add && fits(i, b)) { const v = deriveStats({ ...l, [i.slot]: i.id }), was = i.slot === 'mech' ? stockMech(b) : stock(b, i.slot).add || {}; for (const k of [...six, 'calm']) assert.equal(v[k], s[k] + (i.add[k] || 0) - (was[k] || 0), `${b.id} ${i.id} ${k}`); }
  }
});

test('kadro: parçası zayıfsa zayıf, iyiyse iyi sürülür; en ucuz takım komplesinden iyi değildir, ucuza komplesi kurulmaz', () => {
  for (const b of sold) {
    const set = cheapSet(b), l = frame(b, set), own = deriveStats(full(b)), now = deriveStats(l); for (const k of [...six, 'brake']) assert.ok(now[k] <= own[k] + 1e-9, `${b.id} en ucuz parçalarla ${k} komplesini geçti: ${now[k]} ${own[k]}`); assert.deepEqual(missing(l), []); const cost = byId[frameOf(b.id)].price + Object.values(set).reduce((n, i) => n + byId[i].price, 0); assert.ok(power(l) < power(full(b)) - 1, `${b.id} ${power(l)} ${power(full(b))}`); assert.ok(deriveStats(l).brake < deriveStats(full(b)).brake, b.id);
    if (cost < b.price * 0.75) assert.ok(power(l) < power(full(b)) - 3, `${b.id} çok ucuza: ${cost} ${power(l).toFixed(1)}`);
    for (const slot of needs(b)) { const all = ITEMS.filter(i => i.slot === slot && i.price > 0 && fits(i, b)), dear = all.reduce((x, y) => (y.price > x.price ? y : x)); if (slot !== 'brakes' && dear !== byId[set[slot]]) assert.ok(power(frame(b, { ...set, [slot]: dear.id })) > power(l), `${b.id} ${slot}`); }
    const best = { ...set }; for (const slot in FACTORY) if (!/^paint/.test(slot)) { const t = ITEMS.filter(i => i.slot === slot && i.price > 0 && fits(i, b)).sort((x, y) => power(frame(b, { ...set, [slot]: y.id })) - power(frame(b, { ...set, [slot]: x.id })))[0]; if (t) best[slot] = t.id; } assert.ok(power(frame(b, best)) > power(full(b)), b.id + ' en iyi parçalarla komplesini geçer');
  }
  const dearer = sold.slice().sort((a, b) => a.price - b.price); for (const b of dearer) { const l = frame(b, cheapSet(b)), cost = byId[frameOf(b.id)].price + Object.values(cheapSet(b)).reduce((n, i) => n + byId[i].price, 0), rival = Math.max(...bikes.filter(q => q.price <= cost * 1.15).map(q => power(full(q)))); assert.ok(power(l) < rival + 4, `${b.id} yakın paraya alınan komple bisikletten çok iyi: ${power(l).toFixed(1)} ${rival.toFixed(1)}`); }
});

test('fabrika parçası da takılır: ucuz çatal pahalı kadroyu düşürür, pahalısı ucuzunu biraz kaldırır; kendi bisikletinde fabrika parçasının kendisidir', () => {
  const at = (bike, fork) => deriveStats(withBike(DEFAULT_LOADOUT, bike, { fork })).susp; assert.ok(at('kasirga', 'ma_orj.kartal') < byId.kasirga.stats.susp - 5); const up = at('kartal', 'ma_orj.kasirga') - byId.kartal.stats.susp; assert.ok(up > 1 && up <= 6, String(up)); assert.equal(at('kartal', 'ma_orj.kartal'), byId.kartal.stats.susp);
  for (const b of bikes) for (const slot of ['fork', 'shock', 'rims', 'bar', 'grips', 'saddle', 'pedals', 'brakes', 'tires', 'hub', 'mech']) {
    const id = factoryId(b, slot); if (slot === 'shock' && !b.geo.shock || slot === 'mech' && ['sis', 'ari'].includes(b.id)) { assert.equal(id, null); continue; } const it = byId[id]; assert.ok(it?.slot === slot, `${b.id} ${slot} ${id}`); assert.ok(fits(it, b), `${b.id} kendi parçası olmalı: ${id}`); assert.equal(worn(withBike(DEFAULT_LOADOUT, b.id, { [slot]: id }), slot), stock(b, slot));
  }
  for (const b of bikes) for (const q of bikes) for (const slot of ['fork', 'rims']) if (partClass(b) !== partClass(q)) assert.ok(!fits(byId[factoryId(b, slot)], q), `${b.id} ${slot} ${q.id}`); assert.ok(!fits(byId['ri_orj.lodos'], byId.kartal), '29 arka teker 27.5 kadroya girmez'); assert.ok(!suits(byId.br_tel, byId.kartal) && suits(byId.br_tel, byId.keci));
});

test('toplama: eksikken binilmez, sırayla takılır, biten binilir; öteki bisiklet hiç bozulmaz', () => {
  const { s, d, ev } = mk(); s.money(1e5); s.buy('kartal'); s.equip('kartal'); assert.ok(s.buy('kadro.kasirga').ok); assert.deepEqual([s.owned('kasirga'), s.frame('kasirga'), s.mine('kasirga')], [false, true, true]); assert.deepEqual(s.needs('kasirga'), ['fork', 'shock', 'rims', 'brakes']); assert.equal(s.equip('kasirga'), false); assert.equal(s.canBuy('kadro.kasirga').code, 'owned');
  ev.length = 0; assert.ok(s.equip('ma_orj.kartal', 'kasirga')); assert.ok(s.equip('am_orj.kartal', 'kasirga')); assert.deepEqual(ev, [['fit', 'ma_orj.kartal'], ['fit', 'am_orj.kartal']]); assert.deepEqual(s.needs('kasirga'), ['rims', 'brakes']); assert.equal(s.equip('ma_rox38', 'kasirga'), false); assert.equal(s.equip('ma_nordin', 'kasirga'), false, 'olmayan parça takılmaz'); assert.equal(s.equip('br_tel', 'kasirga'), false); assert.equal(s.equip('ri_siyah', 'kasirga'), false); assert.equal(s.equip('ma_orj', 'kasirga'), false, 'kadronun fabrika çatalı yoktur');
  assert.equal(d.loadout.bike, 'kartal'); assert.equal(worn(d.loadout, 'fork').id, 'ma_orj', 'çatal kartalda da durur'); assert.ok(s.equip('ri_orj.kartal', 'kasirga')); assert.ok(s.equip('br_h4', 'kasirga')); assert.deepEqual(s.needs('kasirga'), []); assert.ok(s.equip('kasirga')); assert.equal(d.loadout.frame, 'kadro.kasirga'); assert.deepEqual(['fork', 'brakes', 'tires', 'hub'].map(k => worn(d.loadout, k).id), ['ma_orj.kartal', 'br_h4', 'ti_std', 'hu_18']);
  s.equip('kartal'); assert.ok(!('frame' in d.loadout)); assert.deepEqual(d.builds.kartal, undefined); s.equip('kasirga'); s.buy('ti_spear'); s.equip('ti_spear'); assert.equal(d.builds.kasirga.tires, 'ti_spear'); s.equip('ti_std'); assert.equal(d.builds.kasirga.tires, undefined);
});

test('elindekilerle tek dokunuş: her boşluğa uyan en iyisi gider, ikinci dokunuş bir şey değiştirmez', () => {
  const { s, d } = mk(); s.money(1e5); for (const id of ['kartal', 'lodos', 'kadro.kasirga', 'ma_nordin', 'el_kor']) assert.ok(s.buy(id).ok, id); const put = s.fitBest('kasirga'); assert.ok(put.includes('fork') && put.includes('shock') && put.includes('brakes') && put.includes('rims')); assert.deepEqual(s.needs('kasirga'), []); assert.equal(d.builds.kasirga.fork, 'ma_nordin'); assert.equal(d.builds.kasirga.shock, 'am_orj.lodos'); assert.equal(d.builds.kasirga.rims, 'ri_orj.kartal', '29 arka teker girmez'); assert.deepEqual(s.fitBest('kasirga'), []);
  const e = mk(); e.s.money(1e5); e.s.buy('kadro.firtina'); assert.deepEqual(e.s.fitBest('firtina').filter(k => NEED.includes(k)), [], 'başlangıç bisikletinin parçaları iniş kadrosuna olmaz'); e.s.buy('kadro.cakal'); e.s.fitBest('cakal'); assert.deepEqual(e.s.needs('cakal'), ['fork', 'rims'], 'ilk bisikletin freni olur, çatalı ve tekeri olmaz');
});

test('kompleye çevirme: toplam hiçbir gün komplesinden pahalı, tek seferden ucuz değildir; takılanlar kalır, boş yuvalar fabrikanınki olur', () => {
  const D = 864e5, week = Array.from({ length: 400 }, (_, i) => SALES_FROM + i * D + 3600e3 * 12), offs = [...new Set(week.map(ms => { const q = saleAt(ms); return q ? q.off('kasirga') : 0; }))]; assert.ok(offs.length >= 3);
  for (const b of sold) {
    const days = [1e12, ...offs.concat(0.4, 0.3, 0.25).map(o => week.find(ms => saleAt(ms)?.off(b.id) === o)).filter(Boolean)], once = days.map(ms => mk({ now: () => ms }).s.cost(b.id)), least = Math.min(...once);
    for (const x of days) for (const y of days) { let now = x; const { s, d } = mk({ now: () => now }); s.money(1e6); const from = d.money; assert.ok(s.buy(frameOf(b.id)).ok); now = y; assert.ok(s.buy(b.id).ok); const sum = from - d.money; assert.ok(sum <= b.price && sum >= least, `${b.id} ${sum} ${once}`); if (x === y) assert.equal(sum, once[days.indexOf(x)]); assert.deepEqual([s.owned(b.id), s.frame(b.id)], [true, false]); assert.equal(s.canBuy(b.id).code, 'owned'); assert.equal(s.canBuy(frameOf(b.id)).code, 'owned'); }
  }
  const { s, d } = mk(); s.money(1e5); s.buy('kartal'); s.buy('kadro.kasirga'); s.buy('ma_nordin'); s.equip('ma_nordin', 'kasirga'); s.fitBest('kasirga'); s.equip('ma_nordin', 'kasirga'); assert.ok(s.equip('kasirga')); const weak = power(d.loadout); s.buy('kasirga'); assert.equal(d.loadout.fork, 'ma_nordin'); assert.ok(!('frame' in d.loadout)); assert.equal(worn(d.loadout, 'tires').id, 'ti_spear_sari'); assert.ok(power(d.loadout) > weak); assert.deepEqual(repairSave(copy(d)), d);
});

test('kadroyu almadan önce tutarı bilinir; kompleye çevirince fabrikanınkinden zayıf parça üstünde kalmaz', () => {
  const { s, d } = mk(), b = byId.cakal; s.money(1e5); let q = s.bill('cakal'); assert.deepEqual([q.have, q.lack], [['brakes'], ['fork', 'rims']]); assert.equal(q.total, s.cost(frameOf('cakal')) + cheapest(b, 'fork').price + cheapest(b, 'rims').price); assert.equal(q.dear, false);
  s.buy('ma_carnival'); s.buy('ri_gumus'); q = s.bill('cakal'); assert.deepEqual(q.lack, []); assert.equal(q.total, s.cost(frameOf('cakal'))); s.buy(frameOf('cakal')); s.fitBest('cakal'); assert.ok(s.equip('cakal')); assert.equal(worn(d.loadout, 'brakes').id, 'br_tel'); s.buy('cakal'); assert.equal(worn(d.loadout, 'brakes'), stock(b, 'brakes')); assert.equal(d.loadout.fork, 'ma_carnival'); assert.ok(s.owned('ri_gumus'));
  s.buy('kartal'); s.equip('kartal'); s.equip('br_tel'); assert.equal(d.loadout.brakes, FACTORY.brakes, 'telli fren iniş bisikletine takılmaz'); const e = mk(); e.s.money(1e5); e.d.stats.time = 1e6; assert.ok(e.s.starter()); e.s.buy('kadro.taklaci'); assert.ok(!e.s.starter(), 'kadrosu olana aynı bisikletin paketi satılmaz');
});

test('hediye ve başlangıç paketi komple bisiklet verir, kadrosu olan kaybetmez; sınırsız para kasayı eksiltmez', () => {
  const { s, d } = mk(); s.money(5000); s.buy('kadro.taklaci'); s.equip('ma_carnival', 'taklaci'); assert.ok(s.gift('taklaci')); assert.deepEqual([s.owned('taklaci'), s.frame('taklaci')], [true, false]); assert.equal(s.gift('taklaci'), false); assert.deepEqual(s.needs('taklaci'), []); assert.ok(s.equip('taklaci'));
  const r = mk({ bol: true }), was = r.d.money; assert.ok(r.s.buy('kadro.ida').ok); assert.ok(r.s.buy('ida').ok); assert.equal(r.d.money, was); assert.ok(nextBike({ owned: ['marti', 'kadro.kartal'] }).price > byId.kartal.price);
});

test('kayıt: kadro ve ödünç parçalar gider gelir; bozuk, olmayan ve eksik olan onarılır; eski kayıt değişmez', () => {
  const { s, d } = mk(); s.money(1e5); for (const id of ['kartal', 'kadro.kasirga', 'kadro.kackar']) s.buy(id); s.fitBest('kasirga'); s.equip('kasirga'); assert.deepEqual(repairSave(copy(d)), d); const code = packSave(d); assert.match(code, /^JF3\./); const back = readSave(code); for (const k of ['owned', 'builds', 'loadout', 'money']) assert.deepEqual(back[k], d[k], k); const o = mk(); o.s.adopt(back); assert.equal(o.d.loadout.frame, 'kadro.kasirga'); o.s.reset(); assert.ok(!('frame' in o.d.loadout));
  const bad = repairSave({ v: 6, owned: ['kadro.kasirga', 'ma_orj.ida', 'kadro.yok'], loadout: { bike: 'kasirga', fork: 'ma_orj.ida' }, builds: { kasirga: { fork: 'ma_orj.ida', brakes: 'br_tel', rims: 'ri_orj.marti', grips: 'el_orj.marti', shock: 7 } } }); assert.equal(bad.loadout.bike, 'marti'); assert.ok(!bad.owned.includes('ma_orj.ida')); assert.deepEqual(bad.builds, { kasirga: { grips: 'el_orj.marti' } }); assert.deepEqual(repairSave({ v: 6, owned: ['kasirga', 'kadro.kasirga'] }).owned.filter(i => /kasirga/.test(i)), ['kasirga']);
  const old = { v: 4, owned: ['kartal', 'ma_nordin'], loadout: { ...DEFAULT_LOADOUT, bike: 'kartal', fork: 'ma_nordin' }, builds: { kartal: { fork: 'ma_nordin' } }, money: 77 }, n = repairSave(old); assert.deepEqual([n.money, n.loadout, n.builds], [77, { ...old.loadout }, old.builds]); assert.match(packSave(n), /^JF2\./); assert.deepEqual(readSave(packSave(n)).builds, old.builds);
});

test('odada arkadaş toplanan bisikleti görür; eski sürüm tanımadığını kadronun kendi parçası sayar', () => {
  const { s, d } = mk(); s.money(1e5); s.buy('kartal'); s.buy('kadro.kasirga'); s.fitBest('kasirga'); s.equip('kasirga'); s.buy('el_kor'); s.equip('el_kor'); const w = wearOf(d); assert.ok(JSON.stringify(w).length < 1200 && Object.values(w).every(v => /^[\w#.:-]{1,40}$/.test(v)), JSON.stringify(w)); const l = loadoutOf(copy(w)); for (const slot in FACTORY) assert.equal(worn(l, slot).id, worn(d.loadout, slot).id, slot); assert.ok(!('frame' in w));
  const known = Object.fromEntries(Object.entries(w).filter(([, id]) => ITEMS.includes(byId[id]))); assert.equal(known.bike, 'kasirga'); assert.equal(worn(loadoutOf(known), 'fork').id, 'ma_orj');
});

test('başka ekibin yeni yuvası: fabrika parçası olmayan kadroda da sade parçayla durur', () => { for (const b of paid) { const l = frame(b, {}); for (const slot in FACTORY) assert.ok(byId[l[slot]] && worn(l, slot), slot); assert.equal(missing(l).length, needs(b).length); assert.ok(Object.values(deriveStats(l)).every(Number.isFinite)); } assert.deepEqual(missing(DEFAULT_LOADOUT), []); assert.ok(poolOf(['marti']).has('ma_orj.marti')); assert.ok(worthOf(byId.kasirga, 'fork') > worthOf(byId.kartal, 'fork')); });

test('fabrika aktarıcısı da gider: kablosuz takım yokuşu kolaylaştırır, sayısı ve sesi kendi bisikletindeki gibidir', () => {
  const at = l => deriveStats(withBike(DEFAULT_LOADOUT, 'yaman', l)), s = at({}); const up = at({ mech: 'ak_orj.lodos' }); assert.deepEqual(up, s, 'aynı yedi vites hiçbir şey değiştirmez'); assert.equal(deriveStats(withBike(DEFAULT_LOADOUT, 'boran', { mech: 'ak_orj.kackar' })).accel, byId.boran.stats.accel + 4); assert.ok(!fits(byId['ak_orj.kackar'], byId.kartal) && !fits(byId['ak_orj.kartal'], byId.sis));
  assert.deepEqual(driveSound(byId.boran, byId['ak_orj.kackar']), driveSound(byId.kackar, byId.ak_orj)); const b = createBike(withBike(DEFAULT_LOADOUT, 'boran', { mech: 'ak_orj.kackar' }), { quality: { level: 'mid' } }), own = createBike(full(byId.kackar), { quality: { level: 'mid' } }); assert.deepEqual(b.spec.jock0.map(v => +v.toFixed(3)).length, own.spec.jock0.length); b.dispose(); own.dispose();
});

test('frensiz bmx (çatalı kadrosuyla gelir): kadroda yalnız teker eksiktir, freni ve çatalı sorulmaz', () => { const b = { geo: { brakeless: true, shock: false } }; assert.deepEqual(needOf(b), ['rims']); assert.deepEqual(needOf(byId.kartal), NEED); assert.deepEqual(needOf(byId.keci), ['fork', 'rims', 'brakes']); });

test('rasgele oyuncu: ne sırayla alırsa alsın para doğmaz, komplesinden çok ödemez, binilen bisiklet hiç eksik kalmaz, kayıt kendine eşittir', () => {
  let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, pick = a => a[rnd(a.length)], shop = ITEMS.filter(i => i.slot in FACTORY && i.price), days = [1e12, ...Array.from({ length: 60 }, (_, i) => SALES_FROM + i * 864e5)];
  for (let run = 0; run < 60; run++) {
    let now = 1e12; const { s, d } = mk({ now: () => now }), spent = {}; s.money(12000); for (let i = 0; i < 70; i++) {
      const b = pick(bikes), was = d.money, what = rnd(9); if (what < 2) { const id = rnd(2) ? b.id : frameOf(b.id); if (byId[id] && s.buy(id).ok) spent[b.id] = (spent[b.id] || 0) + was - d.money; } else if (what === 2) s.buy(pick(shop).id); else if (what === 3) s.equip(pick([...poolOf(d.owned)]), s.mine(b.id) ? b.id : undefined); else if (what === 4) s.fitBest(s.mine(b.id) ? b.id : undefined); else if (what === 5) s.equip(b.id); else if (what === 6) now = pick(days); else if (what === 7) { if (!rnd(6)) s.gift(b.id); } else s.adopt(readSave(packSave(d)));
      assert.ok(d.money <= was && d.money >= 0, 'para arttı ya da eksiye indi'); assert.deepEqual(missing(d.loadout), []); assert.ok(s.mine(d.loadout.bike)); assert.equal(!!d.loadout.frame, s.frame(d.loadout.bike)); assert.ok(Object.values(deriveStats(d.loadout)).every(v => Number.isFinite(v) && v >= 0));
    }
    for (const id in spent) assert.ok(spent[id] <= byId[id].price, `${id} ${spent[id]}`); assert.deepEqual(copy(repairSave(copy(d))), copy(d));
  }
});

/** Ağın çizilen köşelerinin bağlı olduğu kemikler ve esneyen kablolar. */
const bonesOf = b => { const g = b.group.children[0].geometry, m = g.attributes.aMix.array, s = new Set(); for (let i = 0; i < g.userData.main; i++) s.add(m[g.index.array[i] * 4 + 2]); return s; };
test('tezgâh: çıplak kadroda takılmayan hiçbir şey çizilmez, her adımda yalnız takılan gelir; tamamlanan bisiklet eksiksizdir', () => {
  const quality = { level: 'mid' }, off = { fork: ['steer', 'lowers', 'wheelF', 'leverL', 'leverR'], rims: ['wheelF', 'wheelR', 'crank', 'pedalL', 'pedalR'], shock: ['shockA', 'shockB'] };
  for (const b of sold) {
    const set = cheapSet(b), order = needs(b), put = {}, bike = createBike(frame(b, {}), { quality }), bare = bonesOf(bike); for (const k in off) for (const n of off[k]) assert.ok(!bare.has(BONE[n]), `${b.id} çıplakken ${n}`); assert.ok(![FLEX.chain, FLEX.slide, FLEX.wrap].some(k => bare.has(k)), b.id + ' havada kablo'); assert.ok(bare.has(BONE.frame));
    let tris = bike.tris; for (const slot of order) { put[slot] = set[slot]; bike.apply(frame(b, put)); assert.ok(bike.tris > tris, `${b.id} ${slot} gelmedi`); tris = bike.tris; } bike.dispose();
    const done = createBike(frame(b, set), { quality }), twin = createBike(withBike(DEFAULT_LOADOUT, b.id, { ...set, tires: 'ti_std', hub: 'hu_18' }), { quality }); assert.deepEqual([...bonesOf(done)].sort(), [...bonesOf(twin)].sort(), b.id); assert.equal(done.tris, twin.tris, b.id); done.dispose(); twin.dispose();
  }
});

test('başka bisikletten gelen parça kendi bisikletindeki gibi görünür', () => {
  for (const [from, to] of [['kartal', 'kasirga'], ['kasirga', 'firtina'], ['poyraz', 'devran'], ['keci', 'taklaci'], ['yoruk', 'kaya']]) {
    const look = l => { const b = createBike(l, { quality: { level: 'mid' } }), g = s => lookOf(worn(l, s)), m = materials(b.spec, byId[l.bike], g('paint'), { rim: g('rims'), brake: g('brakes'), tire: g('tires'), second: g('paint2'), fork: g('fork'), shock: g('shock') }), r = [b.spec.forkId, m.lowers.color, m.stanchion.color, m.crown.color]; b.dispose(); return r; };
    assert.deepEqual(look(withBike(DEFAULT_LOADOUT, to, { fork: `ma_orj.${from}` })), look(full(byId[from])), `${from} çatalı ${to} üstünde`);
  }
});
