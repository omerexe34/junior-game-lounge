/** Coin dükkânı: indirim takvimi, günlük hediye ve görevler, satın alma fişi. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js'; import { ITEMS, byId } from '../src/data/catalog.js'; import { GIFTS, PACKS, ROOMS, ROOM_FREE, ROTA, STARTER, saleAt, tasksOf } from '../src/data/market.js'; import { createStore, repairSave } from '../src/game/store.js';
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime(), mk = t => { const o = { t }; o.s = createStore(createBus(), { storage: null, now: () => o.t }); return o; };

test('paketler: büyüdükçe Coin ucuzlar, liste artan sıradadır; başlangıç paketi hepsinden kârlıdır', () => {
  for (const k of ['usd', 'tl']) for (let i = 1; i < PACKS.length; i++) assert.ok(PACKS[i].coins / PACKS[i][k] > PACKS[i - 1].coins / PACKS[i - 1][k], PACKS[i].id + ' ' + k);
  const worth = STARTER.coins + STARTER.items.reduce((n, id) => n + byId[id].price, 0); for (const k of ['usd', 'tl']) assert.ok(worth / STARTER[k] > PACKS[0].coins / PACKS[0][k]);
});
test('bisiklet pahalandıkça güçlenir', () => {
  const L = ITEMS.filter(i => i.slot === 'bike').sort((a, b) => a.price - b.price).map(b => ({ b, g: Math.round(Object.values(b.stats).reduce((x, y) => x + y) / 6) }));
  for (let i = 1; i < L.length; i++) assert.ok(L[i].g >= L[i - 1].g, `${L[i].b.name} ${L[i].g} < ${L[i - 1].b.name} ${L[i - 1].g}`);
});
test('indirim yalnız hafta sonu: her hafta başka bisiklet, ayın ilk hafta sonu hepsi; bitişi pazar gecesidir', () => {
  assert.equal(saleAt(at(2027, 1, 8)), null); assert.equal(saleAt(at(2027, 1, 11, 0)), null); const a = saleAt(at(2027, 1, 9, 0)), b = saleAt(at(2027, 1, 10, 23)); assert.equal(a.star, b.star); assert.equal(a.end, b.end); assert.equal(a.end, at(2027, 1, 11, 0)); assert.ok(!a.big); assert.equal(a.off(a.star), 0.3); assert.equal(a.off(a.star === 'ida' ? 'ari' : 'ida'), 0);
  const big = saleAt(at(2027, 1, 2)), end = saleAt(at(2027, 1, 3)); assert.ok(big.big && end.big && big.star === end.star); assert.equal(big.off(big.star), 0.4); assert.ok(ITEMS.filter(i => i.slot === 'bike' && i.price).every(i => big.off(i.id) >= 0.25)); assert.equal(big.off('he_ff'), 0);
  assert.ok(saleAt(at(2027, 8, 1)).big === false, 'ayın biri pazarsa cumartesisi önceki aydadır'); const seen = new Set(); for (let w = 0; w < ROTA.length; w++) seen.add(saleAt(at(2027, 1, 9 + 7 * w)).star); assert.equal(seen.size, ROTA.length); for (const id of ROTA) assert.ok(byId[id].price > 0);
});
test('indirimli fiyat satın almada ve kumbarada geçer; indirim bitince eski fiyat döner', () => {
  const o = mk(at(2027, 1, 9)), id = o.s.sale().star, p = byId[id].price; assert.equal(o.s.cost(id), Math.round(p * 0.7 / 100) * 100); o.s.money(o.s.cost(id) - o.s.data.money); assert.ok(o.s.buy(id).ok); assert.equal(o.s.data.money, 0); o.t = at(2027, 1, 12); assert.equal(o.s.cost('ida'), byId.ida.price);
});
test('günlük hediye: günde bir, kaçan gün sırayı bozmaz, saati geri almak yeniden vermez, yedi günden sonra başa döner', () => {
  const o = mk(at(2027, 1, 5)), { s } = o; assert.equal(s.takeDaily(), GIFTS[0]); assert.equal(s.takeDaily(), 0); o.t = at(2027, 1, 4); assert.equal(s.takeDaily(), 0); o.t = at(2027, 1, 20); assert.equal(s.takeDaily(), GIFTS[1]);
  for (let i = 2; i < 8; i++) { o.t += 864e5; assert.equal(s.takeDaily(), GIFTS[i % 7]); }
});
test('günlük görevler: o günün sürüşünü sayar, bir kez öder, ertesi gün yenilenir', () => {
  const o = mk(at(2027, 1, 5)), { s } = o; s.data.stats.dist = 9e4; const Q = tasksOf(s.tasks() && s.data.market.day); assert.equal(s.takeTask(0), 0); assert.equal(s.tasks()[0].at, 0); s.stat(Q[0].stat, Q[0].n + 5); const w = s.waiting(); assert.ok(s.tasks()[0].done); assert.equal(s.takeTask(0), 2000); assert.equal(s.takeTask(0), 0); assert.equal(s.waiting(), w - 1);
  const back = repairSave(JSON.parse(JSON.stringify(s.data))); assert.deepEqual(back.market, s.data.market); o.t += 864e5; assert.ok(s.tasks().every(q => !q.paid && q.at === 0));
  for (const q of [0, 1, 2, 3, 4, 5].flatMap(tasksOf)) assert.ok(q.stat in s.data.stats, q.stat);
});
test('satın alma: aynı fiş bir kez, ilk paket iki kat, başlangıç paketi bir kez ve bir saat süren görür', () => {
  const { s } = mk(at(2027, 1, 5)), m = s.data.money; assert.equal(s.grant('coins_40k', ''), 0); assert.equal(s.grant('yok', 'a'), 0); assert.equal(s.grant('coins_40k', 'a'), 80000); assert.equal(s.grant('coins_40k', 'a'), 0); assert.equal(s.grant('coins_100k', 'b'), 100000); assert.equal(s.data.money, m + 180000);
  assert.ok(!s.starter()); s.data.stats.time = 4000; assert.ok(s.starter()); assert.equal(s.grant('starter', 'c'), 40000); assert.ok(STARTER.items.every(s.owned) && !s.starter()); assert.equal(s.data.loadout.bike, 'sahin');
});
test('bozuk dükkân kaydı onarılır', () => { for (const market of [null, 5, [], { step: 'x', paid: 'ab', seen: [1], got: NaN }, { step: 99 }]) { const d = repairSave({ v: 3, market }); assert.ok(d.market.step >= 0 && d.market.step < 7 && Array.isArray(d.market.paid) && !d.market.seen.length && d.market.got === 0); } });
test('oda geçişleri: büyüdükçe kişi başı ucuzlar; fişi kayda girer ama Coin vermez', () => {
  for (const k of ['usd', 'tl']) for (let i = 1; i < ROOMS.length; i++) assert.ok(ROOMS[i].seats / ROOMS[i][k] > ROOMS[i - 1].seats / ROOMS[i - 1][k] && ROOMS[i][k] > ROOMS[i - 1][k], ROOMS[i].id + ' ' + k); assert.ok(ROOMS[0].seats > ROOM_FREE);
  const { s } = mk(at(2027, 1, 5)), was = s.data.money; assert.equal(s.grant('room_m', 'f1'), 0); assert.equal(s.data.money, was); assert.deepEqual(s.data.market.seen, ['f1']); assert.equal(s.data.market.bought, 0); assert.equal(s.grant('coins_40k', 'f1'), 0, 'aynı fişle Coin alınmaz');
});
