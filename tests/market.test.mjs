/** Coin dükkânı: indirim takvimi, günlük hediye ve görevler, satın alma fişi. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js'; import { ITEMS, byId, tidy } from '../src/data/catalog.js'; import { GIFTS, PACKS, ROOMS, ROOM_FREE, ROTA, SALES_FROM, STARTER, saleAt, tasksOf } from '../src/data/market.js'; import { createStore, repairSave } from '../src/game/store.js';
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime(), mk = t => { const o = { t }; o.s = createStore(createBus(), { storage: null, now: () => o.t }); return o; };

test('paketler: büyüdükçe Coin ucuzlar, liste artan sıradadır; başlangıç paketi hepsinden kârlıdır', () => {
  for (const k of ['usd', 'tl']) for (let i = 1; i < PACKS.length; i++) assert.ok(PACKS[i].coins / PACKS[i][k] > PACKS[i - 1].coins / PACKS[i - 1][k], PACKS[i].id + ' ' + k);
  const worth = STARTER.coins + STARTER.items.reduce((n, id) => n + byId[id].price, 0); for (const k of ['usd', 'tl']) assert.ok(worth / STARTER[k] > PACKS[0].coins / PACKS[0][k]); assert.equal(worth, 1820); assert.deepEqual(PACKS.map(p => [p.id, p.coins]), [['coins_s', 400], ['coins_m', 1000], ['coins_l', 3000], ['coins_xl', 7500]]); assert.ok(PACKS.every(p => !/\d/.test(p.id)), 'ürün kimliği miktarı söylemez: mağazada değiştirilemez');
});
const BIKES = ITEMS.filter(i => i.slot === 'bike').sort((a, b) => a.price - b.price);
test('bisikletler gerçek fiyat sırasındadır; sekizincisinden sonra 1 Coin 1 dolardır, ilk yedisi gerçeğinden ucuzdur', () => {
  assert.deepEqual(BIKES.map(b => b.id), [...BIKES].sort((a, b) => a.usd - b.usd).map(b => b.id)); assert.equal(new Set(BIKES.map(b => b.price)).size, BIKES.length); assert.equal(BIKES[0].price, 0); assert.equal(BIKES.at(-1).id, 'kackar'); assert.equal(BIKES.at(-1).price, 9500);
  BIKES.forEach((b, i) => { if (i > 7) { assert.equal(b.price % 50, 0, b.id); assert.ok(Math.abs(b.price - b.usd) <= 50, b.id); } else { assert.ok(b.price < b.usd * 0.7, b.id); if (i > 1) assert.ok(b.price / b.usd > BIKES[i - 1].price / BIKES[i - 1].usd, b.id + ' payı bir öncekinden küçük'); } });
});
test('pahalı bisiklet her ucuzdan en az iki değerde 4 puan iyidir; en pahalısının ortalaması en yüksektir', () => {
  const avg = b => Object.values(b.stats).reduce((x, y) => x + y) / 6;
  BIKES.forEach((b, i) => { for (const a of BIKES.slice(0, i)) assert.ok(Object.keys(b.stats).filter(k => b.stats[k] >= a.stats[k] + 4).length >= 2, `${b.id} ${a.id} yanında parasına değmez`); }); const top = BIKES.at(-1); for (const b of BIKES.slice(0, -1)) assert.ok(avg(b) < avg(top), b.id);
});
test('parça ve giysi fiyatları okunaklıdır, en iyileri gerçek dolar fiyatının yakınındadır', () => {
  for (const i of ITEMS) if (i.price && i.slot !== 'bike') { assert.equal(i.price, tidy(i.price), i.id); assert.ok(i.price >= 5 && i.price <= 1200, i.id); } const top = slot => Math.max(...ITEMS.filter(i => i.slot === slot).map(i => i.price)); assert.deepEqual(['fork', 'shock', 'helmet', 'hub', 'grips'].map(top), [1200, 930, 580, 480, 25]); assert.equal(byId.he_ff.price, 120);
  assert.deepEqual([0.2, 7, 62, 97.6, 98, 123, 996, 1024, 6379].map(tidy), [5, 5, 60, 100, 100, 120, 1000, 1000, 6400]);
});
test('ilk indirim 1 Şubat 2027\'den sonradır', () => {
  assert.equal(SALES_FROM, at(2027, 2, 1, 0)); for (const [m, d] of [[1, 2], [1, 3], [1, 9], [1, 30], [1, 31]]) assert.equal(saleAt(at(2027, m, d)), null, `${d}.${m}`); assert.ok(saleAt(at(2027, 2, 6)).big);
  assert.deepEqual(BIKES.filter(b => b.price && !ROTA.includes(b.id)).map(b => b.id), ['kaya', 'yoruk', 'ari'], 'yalnız en ucuz üçü indirime girmez'); assert.equal(new Set(ROTA).size, ROTA.length);
});
test('indirim yalnız hafta sonu: her hafta başka bisiklet, ayın ilk hafta sonu hepsi; bitişi pazar gecesidir', () => {
  assert.equal(saleAt(at(2027, 3, 12)), null); assert.equal(saleAt(at(2027, 3, 15, 0)), null); const a = saleAt(at(2027, 3, 13, 0)), b = saleAt(at(2027, 3, 14, 23)); assert.equal(a.star, b.star); assert.equal(a.end, b.end); assert.equal(a.end, at(2027, 3, 15, 0)); assert.ok(!a.big); assert.equal(a.off(a.star), 0.3); assert.equal(a.off(a.star === 'ida' ? 'ari' : 'ida'), 0);
  const big = saleAt(at(2027, 3, 6)), end = saleAt(at(2027, 3, 7)); assert.ok(big.big && end.big && big.star === end.star); assert.equal(big.off(big.star), 0.4); assert.ok(ITEMS.filter(i => i.slot === 'bike' && i.price).every(i => big.off(i.id) >= 0.25)); assert.equal(big.off('he_ff'), 0);
  assert.ok(saleAt(at(2027, 8, 1)).big === false, 'ayın biri pazarsa cumartesisi önceki aydadır'); const seen = new Set(); for (let w = 0; w < ROTA.length; w++) seen.add(saleAt(at(2027, 3, 13 + 7 * w)).star); assert.equal(seen.size, ROTA.length); for (const id of ROTA) assert.ok(byId[id].price > 0);
});
test('indirimli fiyat satın almada ve kumbarada geçer; indirim bitince eski fiyat döner', () => {
  const o = mk(at(2027, 3, 13)), id = o.s.sale().star, p = byId[id].price; assert.equal(o.s.cost(id), tidy(p * 0.7)); assert.ok(o.s.cost(id) < p); o.s.money(o.s.cost(id) - o.s.data.money); assert.ok(o.s.buy(id).ok); assert.equal(o.s.data.money, 0); o.t = at(2027, 3, 16); for (const b of BIKES) assert.equal(o.s.cost(b.id), b.price);
});
test('günlük hediye: günde bir, kaçan gün sırayı bozmaz, saati geri almak yeniden vermez, yedi günden sonra başa döner', () => {
  const o = mk(at(2027, 1, 5)), { s } = o; assert.equal(s.takeDaily(), GIFTS[0]); assert.equal(s.takeDaily(), 0); o.t = at(2027, 1, 4); assert.equal(s.takeDaily(), 0); o.t = at(2027, 1, 20); assert.equal(s.takeDaily(), GIFTS[1]);
  for (let i = 2; i < 8; i++) { o.t += 864e5; assert.equal(s.takeDaily(), GIFTS[i % 7]); }
});
test('günlük görevler: o günün sürüşünü sayar, bir kez öder, ertesi gün yenilenir', () => {
  const o = mk(at(2027, 1, 5)), { s } = o; s.data.stats.dist = 9e4; const Q = tasksOf(s.tasks() && s.data.market.day); assert.equal(s.takeTask(0), 0); assert.equal(s.tasks()[0].at, 0); s.stat(Q[0].stat, Q[0].n + 5); const w = s.waiting(); assert.ok(s.tasks()[0].done); assert.equal(s.takeTask(0), 20); assert.equal(s.takeTask(0), 0); assert.equal(s.waiting(), w - 1);
  const back = repairSave(JSON.parse(JSON.stringify(s.data))); assert.deepEqual(back.market, s.data.market); o.t += 864e5; assert.ok(s.tasks().every(q => !q.paid && q.at === 0));
  for (const q of [0, 1, 2, 3, 4, 5].flatMap(tasksOf)) assert.ok(q.stat in s.data.stats, q.stat);
});
test('satın alma: aynı fiş bir kez, ilk paket iki kat, başlangıç paketi bir kez ve bir saat süren görür', () => {
  const { s } = mk(at(2027, 1, 5)), m = s.data.money; assert.equal(s.grant('coins_s', ''), 0); assert.equal(s.grant('yok', 'a'), 0); assert.equal(s.grant('coins_s', 'a'), 800); assert.equal(s.grant('coins_s', 'a'), 0); assert.equal(s.grant('coins_m', 'b'), 1000); assert.equal(s.data.money, m + 1800);
  assert.ok(!s.starter()); s.data.stats.time = 4000; assert.ok(s.starter()); assert.equal(s.grant('starter', 'c'), 400); assert.ok(STARTER.items.every(s.owned) && !s.starter()); assert.equal(s.data.loadout.bike, 'taklaci');
});
test('bozuk dükkân kaydı onarılır', () => { for (const market of [null, 5, [], { step: 'x', paid: 'ab', seen: [1], got: NaN }, { step: 99 }]) { const d = repairSave({ v: 4, market }); assert.ok(d.market.step >= 0 && d.market.step < 7 && Array.isArray(d.market.paid) && !d.market.seen.length && d.market.got === 0); } });
test('oda geçişleri: büyüdükçe kişi başı ucuzlar; fişi kayda girer ama Coin vermez', () => {
  for (const k of ['usd', 'tl']) for (let i = 1; i < ROOMS.length; i++) assert.ok(ROOMS[i].seats / ROOMS[i][k] > ROOMS[i - 1].seats / ROOMS[i - 1][k] && ROOMS[i][k] > ROOMS[i - 1][k], ROOMS[i].id + ' ' + k); assert.ok(ROOMS[0].seats > ROOM_FREE);
  const { s } = mk(at(2027, 1, 5)), was = s.data.money; assert.equal(s.grant('room_m', 'f1'), 0); assert.equal(s.data.money, was); assert.deepEqual(s.data.market.seen, ['f1']); assert.equal(s.data.market.bought, 0); assert.equal(s.grant('coins_s', 'f1'), 0, 'aynı fişle Coin alınmaz');
});
