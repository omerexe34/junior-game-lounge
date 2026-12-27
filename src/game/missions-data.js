import { ITEMS, byId } from '../data/catalog.js';
import { mark } from '../i18n/index.js';

/** Koşula uyan en ucuz parça. Katalog değişse de alışveriş sırası bozulmaz. */
const cheapest = (slot, f = () => true) => ITEMS.filter(i => i.slot === slot && i.price > 0 && f(i)).sort((a, b) => a.price - b.price)[0] || null;
/** İlk inişin hediyesi eldiven, ikincinin hediyesi başlangıç kaskının turuncusu: sonuç kartında gelir, takılınca arkadan bakan kamerada da görünür. */
export const GIFTS = [null, byId.gl_kor, byId.he_transit_kor];

/** Alışveriş sırası: hemen yeni bir bisiklet, kask, uzun maşalı bir sert kadro, sonra koruma ve büyük bisikletler. has(d): bu işi gören bir parça zaten alınmış mı. */
const has = (slot, f) => d => d.owned.some(id => { const it = byId[byId[id]?.bike || id]; return it?.slot === slot && f(it); }); // yalnız kadrosu alınan bisiklet de sayılır
const want = (slot, f) => { const it = cheapest(slot, f); return it && { id: it.id, has: has(slot, f) }; };
const bike = (f, it = cheapest('bike', f)) => it && { id: it.id, has: has('bike', i => i.price >= it.price) };
const big = i => i.stats.susp >= 75, top = ITEMS.filter(i => i.slot === 'bike').reduce((a, b) => (b.price > a.price ? b : a));
export const SHOPPING = [
  bike(), want('helmet', i => i.style === 'full' && i.guard >= 18), bike(i => i.stats.susp >= 50), bike(big), want('armor', i => i.guard >= 20), want('pads', i => i.guard >= 12), bike(i => big(i) && i.stats.speed >= 80), bike(null, top),
].filter((q, i, a) => q && a.findIndex(o => o?.id === q.id) === i);
/** Sıradaki bisiklet: sahip olunanların en iyisinden bir sonraki. Hepsi alındıysa null. */
export function nextBike(d) { const own = Math.max(...d.owned.map(id => { const it = byId[byId[id]?.bike || id]; return it?.slot === 'bike' ? it.price : 0; })); return cheapest('bike', i => i.price > own); }

const guard = d => byId[d.loadout.helmet].style === 'full' && byId[d.loadout.armor].guard > 0 && byId[d.loadout.pads].guard > 0;
const st = k => d => d.stats[k] || 0;
const M = (id, name, goal, value, money, xp) => ({ id: 'ms_' + id, name, goal, value, money, xp });
/** Hedefler. name hem yapılacak iş hem yapılınca söylenen sözdür. value(data, sayım) hedefe ulaşınca bir kez ödenir. n: missions.js'in çıkardığı görev sayıları. */
export const milestones = n => [
  M('yol1', mark('Ride 1 km'), 1000, st('dist'), 1, 30),
  M('yol5', mark('Ride 5 km'), 5000, st('dist'), 2, 40),
  M('yol42', mark('Ride 42 km'), 42000, st('dist'), 10, 150),
  M('basamak', mark('Go down 100 m on stairs'), 100, st('stairs'), 2, 60),
  M('hiz55', mark('Reach 55 km/h'), 55, st('topSpeed'), 3, 60),
  M('hava15', mark('1.5 seconds in the air'), 1.5, st('air'), 2, 50),
  M('hava25', mark('2.5 seconds in the air'), 2.5, st('air'), 6, 120),
  M('dusus6', mark('Land a 6 metre drop'), 6, st('drop'), 3, 90),
  M('teker10', mark('Wheelie for 10 m'), 10, st('wheelie'), 1, 30),
  M('teker25', mark('Wheelie for 25 m'), 25, st('wheelie'), 2, 50),
  M('teker50', mark('Wheelie for 50 m'), 50, st('wheelie'), 4, 90),
  M('teker100', mark('Wheelie for 100 m'), 100, st('wheelie'), 8, 160),
  M('teker250', mark('Wheelie for 250 m'), 250, st('wheelie'), 20, 350),
  M('stoppie5', mark('Stoppie for 5 m'), 5, st('stoppie'), 2, 40),
  M('stoppie10', mark('Stoppie for 10 m'), 10, st('stoppie'), 4, 90),
  M('stoppie180', mark('Turn around on the front wheel'), 1, st('stoppie180'), 3, 70),
  M('kombo1', mark('25,000 points in one combo'), 25000, st('combo'), 2, 40),
  M('kombo5', mark('100,000 points in one combo'), 100000, st('combo'), 5, 110),
  M('kombo15', mark('300,000 points in one combo'), 300000, st('combo'), 10, 220),
  M('kusursuz50', mark('50 perfect landings'), 50, st('perfect'), 4, 90),
  ...(n.transfers >= 5 ? [M('transfer5', mark('5 different transfers'), 5, (d, c) => c.transfers, 3, 80)] : []),
  ...(n.transfers >= 15 ? [M('transfer15', mark('15 different transfers'), 15, (d, c) => c.transfers, 8, 200)] : []),
  ...(n.transfers ? [M('transferhepsi', mark('Every transfer'), n.transfers, (d, c) => c.transfers, 30, 500)] : []),
  M('zincir8', mark('Stair to stair, 8 in a row'), 8, st('stairRun'), 5, 140),
  ...(n.races >= 3 ? [M('altin3', mark('Gold in 3 races'), 3, (d, c) => c.raceGold, 8, 180)] : []),
  ...(n.races ? [M('yarishepsi', mark('A medal in every race'), n.races, (d, c) => c.raceMedals, 10, 250)] : []),
  ...(n.miles ? [M('milhepsi', mark('A medal on every wheelie mile'), n.miles, (d, c) => c.mileMedals, 6, 120)] : []),
  ...(n.zones ? [M('bolgehepsi', mark('A medal in every trick jam'), n.zones, (d, c) => c.zoneMedals, 10, 200)] : []),
  M('teslim5', mark('5 deliveries'), 5, st('deliveries'), 3, 70),
  M('teslim25', mark('25 deliveries'), 25, st('deliveries'), 10, 200),
  ...(n.simit >= 10 ? [M('simit10', mark('10 gold cogs'), 10, (d, c) => c.simit, 3, 60)] : []),
  M('zirh', mark('Full face helmet, chest and knee guards'), 1, d => +guard(d), 4, 80),
  M('kadro', mark('A new bike'), 1, d => +(!!d.loadout.frame || d.owned.some(id => byId[id]?.slot === 'bike' && id !== 'marti')), 3, 100),
  M('kemik25', mark('25 crashes'), 25, st('crashes'), 3, 50),
];
