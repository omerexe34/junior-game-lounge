/**
 * Ekonomi dengesi. Gerçek kataloğu, gerçek store'u ve gerçek ödül formüllerini "ortalama oyuncu"nun dakika dakika
 * oyunuyla çalıştırır. Hedefler: ilk full face kask ~10 dk, Kartal FR ~90 dk, İda Karbon 6-8 sa.
 *
 * Varsayımlar (ortalama oyuncu):
 *  - Kombo: dakikada 2 banka (yokuş yukarı dönüşler dahil). Puan 450'den başlar, beceri ve bisikletle 7. saatte ~3.200'e çıkar. Yarısı aynı yörede (yorgunluk 0.75).
 *  - Transfer: dünyadaki 50 tane, gerçek ödülleriyle (80-1.200 ₺), kolaydan zora. Yeni transfer başta 6, sonra 9 dk'da bir; dakikada 0.7 tekrar.
 *  - Alışveriş sırası oyundaki kumbarayla aynı: full face, göğüslük, dizlik, Kartal.
 *  - Kartal'dan sonra gelirin %10'u boya, forma gibi keyfî parçalara gider.
 *  - 11 dk'da bir yarış denemesi (7 yarış, gerçek süre çarpanlarıyla; ilk koşu bronz, üçüncüde gümüş, altıncıda altın), 15 dk'da bir puan bölgesi (7), 12 dk'da bir teslimat, 9 dk'da bir altın simit.
 */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { byId } from '../src/data/catalog.js';
import { createStore, levelForXp } from '../src/game/store.js';
import * as E from '../src/game/missions-econ.js';
import { TUTORIAL, milestones } from '../src/game/missions-data.js';

// Dünyadaki transferler: [zorluk, ödül] kolaydan zora. town-data.js ve mountain-data.js ile aynı olduğunu en alttaki test denetler.
const TR = [[1, 80], [1, 150], [1, 150], [2, 140], [2, 150], [2, 160], [2, 180], ...Array(6).fill([2, 300]), [3, 220], [3, 220], [3, 240], [3, 240], [3, 260], ...Array(9).fill([3, 500]), [4, 320], [4, 320], [4, 340], [4, 340], [4, 360], [4, 380], [4, 380], [4, 420], ...Array(9).fill([4, 800]), [5, 460], [5, 480], [5, 600], [5, 700], [5, 1200], [5, 1200]];
const GOLD = [42, 44, 56, 96, 36, 46, 17], NZ = 7; // yarışların altın süreleri (sn), puan bölgesi sayısı
const PLAN = ['he_ff', 'ar_gogus', 'pa_sert', 'kartal', 'br_h2', 'ti_tan', 'je_korfez', 'pt_dh', 'go_mavi', 'sh_dh', 'br_h4', 'he_dh', 'ar_zirh', 'ida'];
function simulate(skill = 1, hours = 14) {
  const bus = createBus(), s = createStore(bus, { storage: null }), at = {}, lv = {}, src = {}; bus.on('level', e => { lv[e.level] = min; s.money(E.levelGift(e.level)); });
  const pay = (k, m, x) => { src[k] = (src[k] || 0) + m; s.money(at.kartal ? m * 0.9 : m); s.xp(x); }; let min = 0, tr = 0, next = 0, race = 0, zone = 0, simit = 0, goal = 0;
  const ms = milestones({ transfers: TR.length, races: GOLD.length, zones: NZ, simit: 40 }).map(m => m.money).sort((a, b) => a - b);
  for (min = 1; min <= hours * 60; min++) {
    const h = min / 60, grow = Math.min(1, h / 7), score = (450 + 2750 * grow) * skill;
    for (let k = 0; k < 2; k++) pay('kombo', E.comboPay(score, 0.75), E.comboXp(score, 0.75));
    if (min <= 8) pay('öğretici', TUTORIAL[min - 1].reward, 10);
    if (tr < TR.length && min >= next && min > 4) { const [d, reward] = TR[tr]; pay('yeni transfer', E.transferBase({ difficulty: d, reward }), E.transferXp(d, 0)); tr++; next = min + (tr < 12 ? 6 : 9) / skill; }
    if (tr && min % 10 < 7) { const [d, reward] = TR[Math.floor(tr / 2)]; pay('tekrar transfer', E.transferPay(E.transferBase({ difficulty: d, reward }), 1 + Math.floor(min / 40)), E.transferXp(d, 1)); }
    if (min % 11 === 0) { const run = Math.floor(race / GOLD.length), med = [1, 1, 2, 2, 2, 3][Math.min(5, run)], prev = run ? [1, 1, 2, 2, 2, 3][Math.min(5, run - 1)] : 0, p = E.medalPay(E.RACE_PAY, med, prev, run, E.raceScale({ times: { gold: GOLD[race % GOLD.length] } })); pay('yarış', p.money, p.xp); race++; }
    if (min % 15 === 0) { const run = Math.floor(zone / NZ), med = [1, 2, 2, 3][Math.min(3, run)], prev = run ? [1, 2, 2, 3][Math.min(3, run - 1)] : 0, p = E.medalPay(E.ZONE_PAY, med, prev, run); pay('bölge', p.money, p.xp); zone++; }
    if (min % 12 === 0) pay('teslimat', 400, 55);
    if (min % 9 === 0 && simit < 40) { simit++; pay('altın simit', E.simitPay(simit, 40), E.SIMIT_PAY.xp); }
    if (min % 18 === 0 && goal < ms.length - 2) pay('kilometre taşı', ms[goal++], 100);
    while (PLAN.length > Object.keys(at).length) { const id = PLAN[Object.keys(at).length]; if ((id === 'he_ff' && min < 7) || !s.buy(id).ok) break; at[id] = min; } // dükkân öğreticinin 7. adımı
  }
  return { at, lv, src, data: s.data };
}

test('ortalama oyuncu: ilk alım, Kartal, İda hedef aralığında', () => {
  const { at, lv, src } = simulate(); console.log('# alım (dk):', JSON.stringify(at)); console.log('# seviye (dk):', JSON.stringify(lv)); console.log('# kaynaklar (14 sa ₺):', JSON.stringify(src));
  assert.ok(at.he_ff >= 7 && at.he_ff <= 11, 'ilk full face ' + at.he_ff); assert.ok(at.ar_gogus <= 30, 'göğüslük ' + at.ar_gogus); assert.ok(at.kartal >= 80 && at.kartal <= 100, 'Kartal ' + at.kartal); assert.ok(at.ida >= 360 && at.ida <= 480, 'İda ' + at.ida);
  assert.ok(lv[5] <= at.kartal && lv[5] > 45, 'Kartal kilidi paradan önce açılmalı ' + lv[5]); assert.ok(lv[10] <= at.ida, 'İda kilidi ' + lv[10]); const tot = Object.values(src).reduce((a, b) => a + b); for (const k in src) assert.ok(src[k] / tot < 0.6, 'tek kaynak baskın: ' + k);
});
test('usta ve acemi de makul: usta 2 kattan hızlı değil', () => { const a = simulate(1), b = simulate(1.8), c = simulate(0.65); assert.ok(b.at.ida > a.at.ida * 0.45, String(b.at.ida)); assert.ok(c.at.kartal < 190, String(c.at.kartal)); });
test('aynı şeyi tekrarlamak hiçbir zaman ortalama oyundan iyi değil', () => {
  const avg = 24000 / 90; // Kartal hızı, ₺/dk
  let m = 0; for (let n = 1; n <= 40; n++) m += E.transferPay(1200, n); assert.ok(m / 40 * 1.5 < avg, 'en pahalı transferi dakikada 1.5 kez');
  m = 0; for (let n = 1; n <= 20; n++) m += E.medalPay(E.RACE_PAY, 3, 3, n).money; assert.ok(m / 20 < avg, 'altın yarışı dakikada bir'); assert.ok(3 * E.comboPay(900, E.comboFatigue(20)) < avg * 0.5);
});
test('formül sınırları', () => {
  assert.equal(E.comboPay(-5), 0); assert.equal(E.comboPay(800), 80); assert.ok(E.comboPay(20000) < 500); for (let s = 0; s < 20000; s += 100) assert.ok(E.comboPay(s + 100) >= E.comboPay(s)); assert.equal(E.transferPay(500, 0), 500); assert.ok(E.transferPay(500, 999) === 25); assert.equal(E.chainPay(3, 1), 0); assert.equal(E.chainPay(3, 99), E.chainPay(3, 6));
  assert.equal(E.raceMedal({ gold: 1, silver: 2, bronze: 3 }, 2), 2); assert.equal(E.zoneMedal({ gold: 3, silver: 2, bronze: 1 }, 0.5), 0); assert.ok(levelForXp(0) === 1); for (const id of PLAN) assert.ok(byId[id]);
  const pts = Array.from({ length: 6 }, (_, i) => ({ x: 80 + i * 30, y: i * 4, z: 0 })); for (let s = 0; s < 60; s++) { const p = E.planDelivery({ x: 0, y: 0, z: 0 }, pts, s); assert.ok(p.stops.length >= 1 && p.stops.length <= 3 && new Set(p.stops).size === p.stops.length); assert.ok(p.limit > 25 && p.limit < 400); const full = E.deliveryPay(p, p.stops.map(() => 4), p.limit), low = E.deliveryPay(p, p.stops.map(() => 1), 0); assert.ok(full.money > low.money && low.money > 0 && full.money < 1100); }
});
test('denge hesabındaki transfer ve yarış listesi dünyayla aynı', async () => {
  const { buildHeadless } = await import('../dev/town-headless.mjs'), { createKit } = await import('../src/world/kit.js'), { makeWorld } = await import('./mountain-world.mjs'); const a0 = buildHeadless(createKit).town, b0 = makeWorld().world, w = { transfers: [...a0.transfers, ...b0.transfers], races: [...a0.races, ...b0.races], scoreZones: [...a0.scoreZones, ...b0.scoreZones] }; const key = t => t[0] * 1e5 + t[1], a = w.transfers.map(t => [t.difficulty, t.reward]).sort((x, y) => key(x) - key(y));
  assert.deepEqual(a, [...TR].sort((x, y) => key(x) - key(y))); assert.deepEqual(w.races.map(r => r.times.gold).sort(), [...GOLD].sort()); assert.equal(w.scoreZones.length, NZ);
});
