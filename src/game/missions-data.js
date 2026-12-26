import { ITEMS, byId } from '../data/catalog.js';

/** Koşula uyan en ucuz parça. Katalog değişse de alışveriş sırası bozulmaz. */
const cheapest = (slot, f = () => true) => ITEMS.filter(i => i.slot === slot && i.price > 0 && f(i)).sort((a, b) => a.price - b.price)[0] || null;
/** İlk inişin hediyesi eldiven, ikincinin hediyesi ilk koruyan kask: sonuç kartında gelir. Başlangıç takımının turuncusudur: takılınca arkadan bakan kamerada da görünür. */
export const GIFTS = [null, byId.gl_kor, byId.he_yarim_kor];

/** Alışveriş sırası: hemen yeni bir bisiklet, sonra koruma, sonra büyük bisikletler. has(d): bu işi gören bir parça zaten alınmış mı. */
const has = (slot, f) => d => d.owned.some(id => byId[id]?.slot === slot && f(byId[id]));
const want = (slot, f) => { const it = cheapest(slot, f); return it && { id: it.id, has: has(slot, f) }; };
const bike = (f, it = cheapest('bike', f)) => it && { id: it.id, has: has('bike', i => i.price >= it.price) };
const big = i => i.stats.susp >= 75, top = ITEMS.filter(i => i.slot === 'bike').reduce((a, b) => (b.price > a.price ? b : a));
export const SHOPPING = [
  bike(), want('helmet', i => i.style === 'full'), bike(big), want('armor', i => i.guard >= 20), want('pads', i => i.guard >= 12), bike(i => big(i) && i.stats.speed >= 80), bike(null, top),
].filter((q, i, a) => q && a.findIndex(o => o?.id === q.id) === i);
/** Sıradaki bisiklet: sahip olunanların en iyisinden bir sonraki. Hepsi alındıysa null. */
export function nextBike(d) { const own = Math.max(...d.owned.map(id => (byId[id]?.slot === 'bike' ? byId[id].price : 0))); return cheapest('bike', i => i.price > own && !d.owned.includes(i.id)); }

const guard = d => byId[d.loadout.helmet].style === 'full' && byId[d.loadout.armor].guard > 0 && byId[d.loadout.pads].guard > 0;
const st = k => d => d.stats[k] || 0;
const M = (id, name, goal, value, money, xp) => ({ id: 'ms_' + id, name, goal, value, money, xp });
/** Hedefler. name hem yapılacak iş hem yapılınca söylenen sözdür. value(data, sayım) hedefe ulaşınca bir kez ödenir. n: missions.js'in çıkardığı görev sayıları. */
export const milestones = n => [
  M('yol1', '1 km yol', 1000, st('dist'), 100, 30),
  M('yol5', '5 km yol', 5000, st('dist'), 200, 40),
  M('yol42', '42 km yol', 42000, st('dist'), 1000, 150),
  M('basamak', 'Merdivenden 100 metre iniş', 100, st('stairs'), 200, 60),
  M('hiz55', '55 km/sa hız', 55, st('topSpeed'), 250, 60),
  M('hava15', '1,5 saniye havada', 1.5, st('air'), 200, 50),
  M('hava25', '2,5 saniye havada', 2.5, st('air'), 600, 120),
  M('dusus6', '6 metreden ayakta iniş', 6, st('drop'), 300, 90),
  M('kombo1', 'Tek komboda 25.000 puan', 25000, st('combo'), 200, 40),
  M('kombo5', 'Tek komboda 100.000 puan', 100000, st('combo'), 500, 110),
  M('kombo15', 'Tek komboda 300.000 puan', 300000, st('combo'), 1000, 220),
  M('kusursuz50', '50 kusursuz iniş', 50, st('perfect'), 400, 90),
  ...(n.transfers >= 5 ? [M('transfer5', '5 farklı transfer', 5, (d, c) => c.transfers, 300, 80)] : []),
  ...(n.transfers >= 15 ? [M('transfer15', '15 farklı transfer', 15, (d, c) => c.transfers, 800, 200)] : []),
  ...(n.transfers ? [M('transferhepsi', 'Bütün transferler', n.transfers, (d, c) => c.transfers, 3000, 500)] : []),
  M('zincir4', 'Art arda 4 transfer', 4, st('chain'), 500, 140),
  ...(n.races >= 3 ? [M('altin3', '3 yarışta altın', 3, (d, c) => c.raceGold, 800, 180)] : []),
  ...(n.races ? [M('yarishepsi', 'Her yarışta madalya', n.races, (d, c) => c.raceMedals, 1000, 250)] : []),
  ...(n.zones ? [M('bolgehepsi', 'Her meydanda madalya', n.zones, (d, c) => c.zoneMedals, 1000, 200)] : []),
  M('teslim5', '5 teslimat', 5, st('deliveries'), 300, 70),
  M('teslim25', '25 teslimat', 25, st('deliveries'), 1000, 200),
  ...(n.simit >= 10 ? [M('simit10', '10 altın simit', 10, (d, c) => c.simit, 300, 60)] : []),
  M('zirh', 'Full face, göğüslük ve dizlik', 1, d => +guard(d), 400, 80),
  M('kadro', 'Yeni bir bisiklet', 1, d => +d.owned.some(id => byId[id]?.slot === 'bike' && id !== 'marti'), 300, 100),
  M('kemik25', '25 düşüş', 25, st('crashes'), 250, 50),
];
