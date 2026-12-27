/**
 * Ekonomi dengesi. Gerçek kataloğu, gerçek store'u ve gerçek ödül formüllerini "sıradan oyuncu"nun hat hat, dakika dakika oyunuyla
 * çalıştırır. 1 Coin 1 dolardır. Hedefler: ilk yeni bisiklet dört hatta, tam yüz kask yarım saatte; gerçek bir freeride bisikleti (Kartal) dokuz saat, öğütlenen sırayla en
 * pahalı bisiklet yetmiş saat kadar, dükkânın tamamı beş altı yüz saat sürer (docs/devir/gorev-ekonomi.md). Günlük hediye, günlük görev ve indirim hesapta yoktur.
 *
 * Hız tests/feel-bots.mjs içindeki casual() botundan ölçüldü (kolay düzey, dört tohum, birer saat; ölçüm eski birimledir, 100 ₺ bugünkü 1 Coin; toplam 57.000 ₺): saatte 49 kart; ilk
 * inişler 10.500, tekrar inişler 15.000, transfer 7.400, zincir 4.100, kombo 6.300, madalya 4.100, taşlar 5.200, seviye 3.500, sürüş 700,
 * simit 600 ₺. Bot hiç durmaz, haritaya bakmaz, menüde gezmez; insan oyuncu bunun %60 temposunda varsayıldı:
 *  - İki dakikada bir hat; önce hepsi birer kez, sonra sırayla. Her turda madalyalar biraz iyileşir. Hattın en iyi kombosu 8.000 puandan 25.000'e çıkar.
 *  - Yeni transfer ilk 20'de 3 dk'da bir, sonra 6 dk'da bir, kolaydan zora; hat başına bir eskisi (parası sürüşün kavanozuna damlar), hat başına dört halkalı bir zincir.
 *  - 15 dk'da bir puan bölgesi, 20 dk'da bir teslimat, 5 dk'da bir altın simit, 5 dk'da bir (ilk saatten sonra 25) kilometre taşı.
 */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { ITEMS, byId } from '../src/data/catalog.js';
import { START_MONEY, createStore, levelForXp } from '../src/game/store.js';
import * as W from '../src/game/teslim-yol.js';
import * as E from '../src/game/missions-econ.js';
import { SKILLS, PRICE, TOP } from '../src/data/skills.js';
import { SHOPPING, milestones } from '../src/game/missions-data.js';

// Dünyadaki transferlerin zorlukları, kolaydan zora. Dünyayla aynı olduğunu en alttaki test denetler.
const TR = [[1, 4], [2, 17], [3, 32], [4, 26], [5, 6]].flatMap(([d, n]) => Array(n).fill(d));
const GOLD = [31, 17, 36, 56, 96, 40, 46], NZ = 7; // hatların altın süreleri (sn, önerilen sırayla), puan bölgesi sayısı
const bikes = ITEMS.filter(i => i.slot === 'bike' && i.price).sort((a, b) => a.price - b.price);
const FIRST = bikes[0].id, FREERIDE = bikes.find(b => b.stats.susp >= 75).id, LAST = bikes.at(-1).id;
const PLAN = SHOPPING.map(q => q.id), REST = ITEMS.filter(i => i.price && !PLAN.includes(i.id)).sort((a, b) => a.price - b.price).map(i => i.id); // önce öğütlenen sıra, sonra dükkânda ne varsa ucuzdan pahalıya

/** tempo: 1 sıradan oyuncu. at: alım dakikaları, lv: seviye dakikaları, src: kaynak kaynak gelir, sum: dakika dakika toplam gelir, all: her şeyin alındığı dakika. */
/** Sıradan oyuncunun saatte yaptığı iş (casual() botunun on dakikasından, insanın %60 temposuyla; tek teker ve stoppie varsayımdır: saatte bir iki dakika). */
const WORK = { hop: 440, tricks: 330, landing: 270, transfer: 80, wheelie: 700, stoppie: 110 };
/** skills: 'al' ilk bisikletten sonra parasının yettiği en ucuz basamağı alır, 'bekle' beceriye hiç para vermez; boşsa beceri hesaba girmez. learnt: basamakların tamamlandığı dakikalar. */
function simulate(tempo = 1, hours = 700, skills = '') {
  const bus = createBus(), s = createStore(bus, { storage: null, now: () => 1797000000000 }), at = {}, lv = {}, src = {}, sum = [0]; let min = 0, got = 0, all = 0, jar = 0;
  const small = v => { jar += v; const n = Math.floor(jar + 1e-9); jar -= n; if (n) pay('sürüş', n); };
  const pay = (k, m, x = 0) => { assert.ok(Number.isInteger(m) && m >= 0, `${k} tam sayı değil: ${m}`); src[k] = (src[k] || 0) + m; got += m; s.money(m); if (x) s.xp(Math.round(x)); };
  bus.on('level', e => { lv[e.level] = min; pay('seviye', E.levelGift(e.level)); });
  const every = n => { const k = n / tempo; return Math.floor(min / k) > Math.floor((min - 1) / k); };
  const stones = milestones({ transfers: TR.length, races: GOLD.length, zones: NZ, simit: 40 }).map(m => m.money).sort((a, b) => a - b), best = (run, steps) => steps[Math.min(steps.length - 1, run)];
  let tr = 0, line = 0, zone = 0, simit = 0, stone = 0, paid = 0; const learnt = {}; bus.on('skill', e => { learnt[e.level] = SKILLS.every(k => s.data.skills[k.id] >= e.level) ? min : 0; }); const plan = [...PLAN, ...REST];
  for (min = 1; min <= hours * 60 && !all; min++) {
    if (every(2)) {
      const run = Math.floor(line / GOLD.length), m = [1, 1, 2, 2, 2, 3], p = E.linePay(best(run, m), run ? best(run - 1, m) : 0, run, GOLD[line++ % GOLD.length]), score = (8000 + 17000 * Math.min(1, min / 420)) * Math.min(1.3, tempo);
      pay(run ? 'tekrar iniş' : 'ilk iniş', p.base, p.xp); pay('madalya', p.bonus); pay('kombo', E.comboPay(score), 4 * E.comboXp(score / 3, 0.75)); pay('zincir', E.stairPay(4));
      if (tr) { const d = TR[Math.floor(tr / 2)]; small(E.transferAgain(d, 1 + Math.floor(min / 40))); s.xp(E.transferXp(d, 1)); }
    }
    if (tr < TR.length && every(tr < 20 ? 3 : 6)) { const d = TR[tr++]; pay('transfer', E.transferBase({ difficulty: d }), E.transferXp(d, 0)); }
    if (every(15)) { const run = Math.floor(zone++ / NZ), m = [2, 2, 3], p = E.medalPay(E.ZONE_PAY, best(run, m), run ? best(run - 1, m) : 0, run); pay('bölge', p.money, p.xp); }
    if (every(20)) pay('teslimat', 4, 55); if (every(5) && simit < 40) pay('altın simit', E.simitPay(++simit, 40), E.SIMIT_PAY.xp);
    if (every(min < 60 ? 5 : 25) && stone < stones.length - 2) pay('kilometre taşı', stones[stone++], 60); small(0.07 * tempo); s.xp(Math.round(tempo));
    if (skills) for (const k of SKILLS) s.practise(k.id, WORK[k.id] * tempo / 60);
    if (skills === 'al' && at[FIRST]) for (;;) { const q = SKILLS.map(k => ({ id: k.id, ...s.lesson(k.id) })).filter(q => !q.top).sort((a, b) => a.cost - b.cost)[0]; if (!q || !q.ok) break; paid += q.cost; s.learn(q.id); } if (skills && learnt[TOP]) break;
    while (plan.length) { const id = plan[0]; if (!s.owned(id) && !s.buy(id).ok) break; plan.shift(); at[id] ??= min; } if (!plan.length) all = min; sum.push(got); // bisikletle gelen parça ayrıca alınmaz
  }
  return { at, lv, src, sum, all, learnt, paid, data: s.data };
}

test('sıradan oyuncu: ilk bisiklet, freeride bisikleti, en pahalısı ve dükkânın tamamı hedef aralığında', () => {
  const { at, lv, src, sum, all } = simulate();
  console.log('# alım (dk):', JSON.stringify(Object.fromEntries(PLAN.map(id => [id, at[id]]))), 'hepsi', (all / 60).toFixed(1), 'sa'); console.log('# seviye (dk):', JSON.stringify(lv)); console.log('# kaynaklar (Coin):', JSON.stringify(src)); console.log('# ilk saat', sum[60], 'Coin');
  assert.ok(sum[60] >= 330 && sum[60] <= 500, 'ilk saat ' + sum[60]); assert.ok(at[FIRST] >= 5 && at[FIRST] <= 10, 'ilk bisiklet ' + at[FIRST]); assert.ok(at.he_ff <= 30, 'tam yüz kask ' + at.he_ff);
  assert.ok(at[FREERIDE] >= 480 && at[FREERIDE] <= 660, 'freeride bisikleti ' + at[FREERIDE]); assert.ok(at[LAST] >= 60 * 60 && at[LAST] <= 80 * 60, 'en pahalı bisiklet ' + at[LAST]); assert.ok(all >= 450 * 60 && all <= 650 * 60, 'bütün dükkân ' + all); assert.equal(LAST, 'kackar'); // dükkân oyuncunun istediği parçalarla büyür; üst sınır yalnız kaçak fiyatı yakalar
  const lock = id => byId[id].level || 1; for (const id of [FIRST, FREERIDE, LAST]) assert.ok(lock(id) < 2 || lv[lock(id)] <= at[id], `${id} kilidi paradan önce açılmalı`);
  const tot = Object.values(src).reduce((a, b) => a + b); for (const k in src) assert.ok(src[k] / tot < 0.6, 'tek kaynak baskın: ' + k);
});
test('ilk hatlar: ilk bisiklet dördüncü inişte alınabilir, ikincide daha alınamaz; ilk inişten sonra kumbara dolmaya başlar', () => {
  let m = START_MONEY; const after = [1, 2, 3, 4].map(n => (m += E.linePay(1, 0, 0, GOLD[n - 1]).money + E.comboPay(6000))); assert.ok(after[0] >= START_MONEY + E.LINE_PAY.first, String(after)); assert.ok(after[3] >= byId[FIRST].price && after[1] < byId[FIRST].price, String(after)); assert.ok(START_MONEY < byId.he_ff.price);
});
test('usta ve acemi de makul: usta 2 kattan hızlı değil, acemi yarım günde kalmaz', () => {
  const a = simulate(1), b = simulate(1.7), c = simulate(0.6);
  assert.ok(b.at[LAST] > a.at[LAST] * 0.45, String(b.at[LAST])); assert.ok(c.at[FIRST] <= 20, String(c.at[FIRST])); assert.ok(c.at[FREERIDE] < 1200, String(c.at[FREERIDE]));
});
test('aynı şeyi tekrarlamak hiçbir zaman ortalama oyundan iyi değil', () => {
  const avg = byId[FREERIDE].price / 550; // freeride bisikletine giden hız, Coin/dk
  let m = 0; for (let n = 1; n <= 40; n++) m += E.transferAgain(5, n); assert.ok(m / 40 * 1.5 < avg, 'en pahalı transferi dakikada 1.5 kez');
  for (const g of GOLD) assert.ok(E.linePay(3, 3, 5, g).money / Math.max(1, (g + 20) / 60) < avg * 0.85, `altın hattı durmadan: ${g} sn`); assert.equal(E.comboPay(8000, E.comboFatigue(20)), 0); assert.ok(3 * E.comboPay(16000, E.comboFatigue(20)) < avg, 'aynı köşede dakikada üç büyük kombo');
});
test('formül sınırları', () => {
  assert.equal(E.comboPay(-5), 0); assert.deepEqual([3999, 4000, 15999, 16000, 30000].map(s => E.comboPay(s)), [0, 1, 1, 2, 3]); assert.equal(E.comboPay(16000, 0.5), 1); assert.equal(E.comboPay(1e6), 3); for (let s = 0; s < 40000; s += 100) assert.ok(E.comboPay(s + 100) >= E.comboPay(s)); for (let d = 1; d <= 5; d++) { assert.ok(E.transferAgain(d, 1) < E.transferBase({ difficulty: d })); for (let n = 1; n < 60; n++) assert.ok(E.transferAgain(d, n) > 0 && E.transferAgain(d, n + 1) <= E.transferAgain(d, n)); }
  assert.deepEqual([1, 2, 3, 5, 6, 9, 99].map(E.stairPay), [0, 0, 1, 1, 2, 3, 3]); assert.deepEqual([1, 10, 39, 40].map(n => E.simitPay(n, 40)), [1, 1, 1, 11]);
  for (const q of milestones({ transfers: 85, races: 7, zones: 7, miles: 2, simit: 40 })) assert.ok(Number.isInteger(q.money) && q.money >= 1 && q.money <= 30, q.id); for (let m = 1; m <= 3; m++) for (let r = 1; r < 90; r += 4) { const p = E.medalPay(E.ZONE_PAY, m, m, r).money; assert.ok(Number.isInteger(p) && p >= 1 && p <= 3, `madalya ${m}, ${r}. tekrar: ${p}`); } for (const g of GOLD) assert.ok(E.linePay(1, 1, 3, g).money >= 3 && E.linePay(1, 1, 3, g).money <= 6);
  assert.equal(E.raceMedal({ gold: 1, silver: 2, bronze: 3 }, 2), 2); assert.equal(E.zoneMedal({ gold: 3, silver: 2, bronze: 1 }, 0.5), 0); assert.ok(levelForXp(0) === 1); for (const id of PLAN) assert.ok(byId[id]);
  const D = W.STOPS.map((id, i) => ({ id, x: i * 60, y: 0, z: 0 })), lim = l => E.planDelivery(D[2], D, 0, l).limit; assert.ok(lim('kolay') > lim('normal') && lim('normal') > lim('pro')); assert.ok(Math.abs(E.rideTime({ ...D[0], y: 0 }, { ...D[1], y: 10 }) - (W.WAYS[0][1] / 5.5 + 10)) < 1e-9);
  const pts = Array.from({ length: 6 }, (_, i) => ({ x: 80 + i * 30, y: i * 4, z: 0 })); for (let s = 0; s < 60; s++) { const p = E.planDelivery({ x: 0, y: 0, z: 0 }, pts, s); assert.ok(p.stops.length >= 1 && p.stops.length <= 3 && new Set(p.stops).size === p.stops.length); assert.ok(p.limit > 25 && p.limit < 400); const full = E.deliveryPay(p, p.stops.map(() => 4), p.limit), low = E.deliveryPay(p, p.stops.map(() => 1), 0); assert.ok(full.money > low.money && low.money > 0 && full.money <= 12, `${full.money} ${low.money}`); for (const q of [full, low]) assert.ok([q.money, q.tip, q.clean].every(Number.isInteger)); assert.ok(full.tip >= 1 && full.clean >= 1 && !low.tip && !low.clean); }
});
test('teslimat hep iniştir: tepedeki simitçiden aşağı, son kapı aşağı mahallede', async () => {
  const { makeWorld } = await import('./feel-world.mjs'), { world } = makeWorld(), from = world.places.simitci; assert.ok(from.y > 45);
  for (let s = 0; s < 40; s++) { const { stops, limit } = E.planDelivery(from, world.deliveries, s, 'kolay'); let y = from.y; for (const d of stops) { assert.ok(d.y < y + 0.6, `${s}. rota yokuş yukarı: ${stops.map(q => q.name)}`); y = d.y; } assert.ok(from.y - y > 25, `${s}. rota kısa: ${stops.map(q => q.name)}`); assert.ok(limit > 60 && limit < 330, limit + ' sn'); }
});
test('denge hesabındaki transfer ve yarış listesi dünyayla aynı', async () => {
  const { buildHeadless } = await import('../dev/town-headless.mjs'), { createKit } = await import('../src/world/kit.js'), { makeWorld } = await import('./mountain-world.mjs'), a = buildHeadless(createKit).town, b = makeWorld().world, all = k => [...a[k], ...b[k]];
  assert.deepEqual(all('transfers').map(t => t.difficulty).sort(), TR); assert.deepEqual(all('races').map(r => r.times.gold).sort((x, y) => x - y), [...GOLD].sort((x, y) => x - y)); assert.equal(all('scoreZones').length, NZ);
});
test('beceriler: ilk basamakların altısı ilk gün alınır, hepsi iki iyi bisiklet eder, hiç para vermeyen de sonuna varır', () => {
  const full = SKILLS.length * PRICE.reduce((a, b) => a + b), good = bikes.find(b => b.price >= 4500).price; assert.ok(full >= good * 1.8 && full <= good * 2.2, `${full} / ${good}`);
  const row = r => `${JSON.stringify(Object.fromEntries(Object.entries(r.learnt).map(([k, v]) => [k, +(v / 60).toFixed(1)])))} sa, ödenen ${r.paid}`;
  for (const tempo of [1, 0.6]) {
    const a = simulate(tempo, 300, 'al'), b = simulate(tempo, 300, 'bekle'); console.log(`# beceri, tempo ${tempo}: alan ${row(a)}; hiç ödemeyen ${row(b)}`);
    assert.ok(a.learnt[1] <= 60, `ilk basamaklar ${a.learnt[1]} dk`); assert.ok(b.paid === 0 && b.learnt[TOP] > 20 * 60 && b.learnt[TOP] < 90 * 60, `bedava yol ${b.learnt[TOP] / 60} sa`); assert.ok(a.learnt[TOP] < b.learnt[TOP] * 0.75, 'para yolu kısaltır'); assert.ok(a.paid < full && a.paid > full * 0.4, String(a.paid));
  }
});
