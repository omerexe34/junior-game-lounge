/**
 * Ekonomi dengesi. Gerçek kataloğu, gerçek store'u ve gerçek ödül formüllerini "sıradan oyuncu"nun dakika dakika oyunuyla
 * çalıştırır. Hedefler: ilk yeni bisiklet ~10 dk, gerçek bir freeride bisikleti (Kartal) ~1 sa, en pahalı bisiklet birkaç saat.
 *
 * Sayılar tests/feel-bots.mjs içindeki casual() botundan ölçüldü (kolay düzey, dört tohum, birer saat): kombo 11.000, sürüş 10.400,
 * yeni transfer 14.500 (30 kadar), taşlar 7.000, bölge 5.300, seviye 2.500, simit 1.700, yarış 1.150 ₺. Bot hiç durmaz, haritaya
 * bakmaz, menüde gezmez; insan oyuncu bunun %60 temposunda varsayıldı:
 *  - Dakikada 105 ₺ sürüş parası, 1,8 kombo (900 puandan 3.200'e çıkar, yorgunluk 0,75), 0,5 transfer tekrarı.
 *  - Yeni transfer ilk 20'de 3 dk'da bir, sonra 6 dk'da bir; dünyadaki gerçek ödüllerle kolaydan zora.
 *  - 12 dk'da bir puan bölgesi, 14 dk'da bir yarış, 20 dk'da bir teslimat, 4,5 dk'da bir altın simit.
 *  - Kilometre taşı ilk saatte 5 dk'da bir, sonra 25 dk'da bir. Kartal'dan sonra gelirin %10'u keyfî parçalara gider.
 */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { ITEMS, byId } from '../src/data/catalog.js';
import { createStore, levelForXp } from '../src/game/store.js';
import * as W from '../src/game/teslim-yol.js';
import * as E from '../src/game/missions-econ.js';
import { SHOPPING, TUTORIAL, milestones } from '../src/game/missions-data.js';

// Dünyadaki transferler: [zorluk, ödül] kolaydan zora. town-data.js ve mountain-data.js ile aynı olduğunu en alttaki test denetler.
const TR = [
  [1, 80], [1, 150], [1, 150], [2, 140], [2, 150], [2, 160], [2, 180], ...Array(6).fill([2, 300]),
  [3, 220], [3, 220], [3, 240], [3, 240], [3, 260], ...Array(8).fill([3, 500]),
  [4, 320], [4, 320], [4, 340], [4, 340], [4, 360], [4, 380], [4, 380], [4, 420], ...Array(10).fill([4, 800]),
  [5, 460], [5, 480], [5, 600], [5, 700], [5, 1200], [5, 1200],
];
const GOLD = [43, 44, 56, 96, 36, 46, 17], NZ = 7; // yarışların altın süreleri (sn), puan bölgesi sayısı
const bikes = ITEMS.filter(i => i.slot === 'bike' && i.price).sort((a, b) => a.price - b.price);
const FIRST = bikes[0].id, FREERIDE = bikes.find(b => b.stats.susp >= 75).id, LAST = bikes.at(-1).id;
const WARDROBE = ['br_h2', 'ti_tan', 'je_korfez', 'pt_dh', 'go_mavi', 'sh_dh', 'br_h4', 'he_dh', 'ar_zirh'].filter(id => byId[id]);
const PLAN = SHOPPING.map(q => q.id).filter(id => id !== LAST); PLAN.splice(PLAN.indexOf(FREERIDE) + 3, 0, ...WARDROBE); PLAN.push(LAST);

/** tempo: 1 sıradan oyuncu. at: alım dakikaları, lv: seviye dakikaları, src: kaynak kaynak gelir. */
function simulate(tempo = 1, hours = 14) {
  const bus = createBus(), s = createStore(bus, { storage: null }), at = {}, lv = {}, src = {}; let min = 0;
  const pay = (k, m, x) => { src[k] = (src[k] || 0) + m; s.money(Math.round(at[FREERIDE] && k !== 'seviye' ? m * 0.9 : m)); if (x) s.xp(Math.round(x)); };
  bus.on('level', e => { lv[e.level] = min; pay('seviye', E.levelGift(e.level), 0); });
  const every = n => { const k = n / tempo; return Math.floor(min / k) > Math.floor((min - 1) / k); };
  const stones = milestones({ transfers: TR.length, races: GOLD.length, zones: NZ, simit: 40 }).map(m => m.money).sort((a, b) => a - b);
  const best = (run, steps) => steps[Math.min(steps.length - 1, run)];
  let tr = 0, race = 0, zone = 0, simit = 0, stone = 0, step = 0;
  for (min = 1; min <= hours * 60; min++) {
    const score = (900 + 2300 * Math.min(1, min / 420)) * Math.min(1.3, tempo);
    pay('kombo', 1.8 * tempo * E.comboPay(score, 0.75), 1.8 * tempo * E.comboXp(score, 0.75));
    pay('sürüş', 105 * tempo, 105 * tempo / 7);
    if (step < TUTORIAL.length) pay('öğretici', TUTORIAL[step++].reward, 10);
    if (tr < TR.length && every(tr < 20 ? 3 : 6)) { const [d, r] = TR[tr++]; pay('yeni transfer', E.transferBase({ difficulty: d, reward: r }), E.transferXp(d, 0)); }
    if (tr && every(2)) { const [d, r] = TR[Math.floor(tr / 2)]; pay('tekrar transfer', E.transferPay(E.transferBase({ difficulty: d, reward: r }), 1 + Math.floor(min / 40)), E.transferXp(d, 1)); }
    if (every(14)) {
      const run = Math.floor(race / GOLD.length), m = [1, 1, 2, 2, 2, 3], scale = E.raceScale({ times: { gold: GOLD[race++ % GOLD.length] } });
      const p = E.medalPay(E.RACE_PAY, best(run, m), run ? best(run - 1, m) : 0, run, scale); pay('yarış', p.money, p.xp);
    }
    if (every(12)) { const run = Math.floor(zone++ / NZ), m = [2, 2, 3], p = E.medalPay(E.ZONE_PAY, best(run, m), run ? best(run - 1, m) : 0, run); pay('bölge', p.money, p.xp); }
    if (every(20)) pay('teslimat', 400, 55);
    if (every(4.5) && simit < 40) pay('altın simit', E.simitPay(++simit, 40), E.SIMIT_PAY.xp);
    if (every(min < 60 ? 5 : 25) && stone < stones.length - 2) pay('kilometre taşı', stones[stone++], 60);
    while (PLAN.length > Object.keys(at).length) { const id = PLAN[Object.keys(at).length]; if (!s.owned(id) && !s.buy(id).ok) break; at[id] = min; } // bisikletle gelen parça ayrıca alınmaz
  }
  return { at, lv, src, data: s.data };
}

test('sıradan oyuncu: ilk bisiklet, freeride bisikleti ve en pahalısı hedef aralığında', () => {
  const { at, lv, src } = simulate();
  console.log('# alım (dk):', JSON.stringify(at)); console.log('# seviye (dk):', JSON.stringify(lv)); console.log('# kaynaklar (14 sa ₺):', JSON.stringify(src));
  assert.ok(at[FIRST] >= 6 && at[FIRST] <= 13, 'ilk bisiklet ' + at[FIRST]); assert.ok(at.he_ff <= 25, 'full face ' + at.he_ff);
  assert.ok(at[FREERIDE] >= 45 && at[FREERIDE] <= 75, 'freeride bisikleti ' + at[FREERIDE]);
  assert.ok(at[LAST] >= 210 && at[LAST] <= 480, 'en pahalı bisiklet ' + at[LAST]);
  const lock = id => byId[id].level || 1; for (const id of [FIRST, FREERIDE, LAST]) assert.ok(lock(id) < 2 || lv[lock(id)] <= at[id], `${id} kilidi paradan önce açılmalı`);
  const tot = Object.values(src).reduce((a, b) => a + b); for (const k in src) assert.ok(src[k] / tot < 0.5, 'tek kaynak baskın: ' + k);
});
test('usta ve acemi de makul: usta 2 kattan hızlı değil, acemi yarım günde kalmaz', () => {
  const a = simulate(1), b = simulate(1.7), c = simulate(0.6);
  assert.ok(b.at[LAST] > a.at[LAST] * 0.45, String(b.at[LAST])); assert.ok(c.at[FIRST] <= 22, String(c.at[FIRST])); assert.ok(c.at[FREERIDE] < 140, String(c.at[FREERIDE]));
});
test('aynı şeyi tekrarlamak hiçbir zaman ortalama oyundan iyi değil', () => {
  const avg = byId[FREERIDE].price / 60; // freeride bisikletine giden hız, ₺/dk
  let m = 0; for (let n = 1; n <= 40; n++) m += E.transferPay(1200, n); assert.ok(m / 40 * 1.5 < avg, 'en pahalı transferi dakikada 1.5 kez');
  m = 0; for (let n = 1; n <= 20; n++) m += E.medalPay(E.RACE_PAY, 3, 3, n).money; assert.ok(m / 20 < avg, 'altın yarışı dakikada bir'); assert.ok(3 * E.comboPay(900, E.comboFatigue(20)) < avg * 0.5);
});
test('formül sınırları', () => {
  assert.equal(E.comboPay(-5), 0); assert.equal(E.comboPay(800), 80); assert.ok(E.comboPay(20000) < 500); for (let s = 0; s < 20000; s += 100) assert.ok(E.comboPay(s + 100) >= E.comboPay(s)); assert.equal(E.transferPay(500, 0), 500); assert.ok(E.transferPay(500, 999) === 25); assert.equal(E.chainPay(3, 1), 0); assert.equal(E.chainPay(3, 99), E.chainPay(3, 6));
  assert.equal(E.raceMedal({ gold: 1, silver: 2, bronze: 3 }, 2), 2); assert.equal(E.zoneMedal({ gold: 3, silver: 2, bronze: 1 }, 0.5), 0); assert.ok(levelForXp(0) === 1); for (const id of PLAN) assert.ok(byId[id]);
  const D = W.STOPS.map((id, i) => ({ id, x: i * 60, y: 0, z: 0 })), lim = l => E.planDelivery(D[2], D, 0, l).limit; assert.ok(lim('kolay') > lim('normal') && lim('normal') > lim('pro')); assert.ok(Math.abs(E.rideTime({ ...D[0], y: 0 }, { ...D[1], y: 10 }) - (W.WAYS[0][1] / 5.5 + 10)) < 1e-9);
  const pts = Array.from({ length: 6 }, (_, i) => ({ x: 80 + i * 30, y: i * 4, z: 0 })); for (let s = 0; s < 60; s++) { const p = E.planDelivery({ x: 0, y: 0, z: 0 }, pts, s); assert.ok(p.stops.length >= 1 && p.stops.length <= 3 && new Set(p.stops).size === p.stops.length); assert.ok(p.limit > 25 && p.limit < 400); const full = E.deliveryPay(p, p.stops.map(() => 4), p.limit), low = E.deliveryPay(p, p.stops.map(() => 1), 0); assert.ok(full.money > low.money && low.money > 0 && full.money < 1100); }
});
test('denge hesabındaki transfer ve yarış listesi dünyayla aynı', async () => {
  const { buildHeadless } = await import('../dev/town-headless.mjs'), { createKit } = await import('../src/world/kit.js'), { makeWorld } = await import('./mountain-world.mjs'); const a0 = buildHeadless(createKit).town, b0 = makeWorld().world, w = { transfers: [...a0.transfers, ...b0.transfers], races: [...a0.races, ...b0.races], scoreZones: [...a0.scoreZones, ...b0.scoreZones] }; const key = t => t[0] * 1e5 + t[1], a = w.transfers.map(t => [t.difficulty, t.reward]).sort((x, y) => key(x) - key(y));
  assert.deepEqual(a, [...TR].sort((x, y) => key(x) - key(y))); assert.deepEqual(w.races.map(r => r.times.gold).sort(), [...GOLD].sort()); assert.equal(w.scoreZones.length, NZ);
});
