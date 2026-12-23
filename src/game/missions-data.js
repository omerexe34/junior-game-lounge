import { ITEMS, byId } from '../data/catalog.js';

/**
 * Öğretici: beş kısa adım. `c` missions.js'in tuttuğu sayaçlardır ve baştan beri birikir: ileri bir adımı erken yapan onu beklemez.
 * text klavye, touchText dokunmatik, padText kendi pedallayan dokunmatik düzen. gift: adım bitince (atlansa da) gelen hediyenin yuvası.
 */
export const TUTORIAL = [
  {
    id: 'sur', title: 'Sür ve dön', text: 'W ile sür, A ve D ile dön.', touchText: 'Bisiklet kendi gider. Sol başparmağınla dön.', padText: 'Pedala basılı tut, sol başparmağınla dön.',
    p: c => Math.min(c.dist / 15, c.turn / 0.6), reward: 100, gift: 'gloves',
  },
  { id: 'zipla', title: 'Zıpla', text: 'Boşluk tuşunu basılı tut, bırak.', touchText: 'Zıpla düğmesini basılı tut, bırak.', p: c => c.hops, reward: 150 },
  {
    id: 'hareket', title: 'Havada hareket', text: 'Zıpla, havadayken J, K ya da L tuşuna bas.', touchText: 'Zıpla, havadayken Hareket düğmesine bas.',
    padText: 'Zıpla, havadayken bir hareket düğmesine bas.', p: c => c.tricks, reward: 200,
  },
  { id: 'merdiven', title: 'Merdivenden in', text: 'Yerdeki oku izle, aşağı sal.', touchText: 'Yerdeki oku izle, aşağı sal.', p: c => c.stairs / 1.5, reward: 200, at: 'stairs' },
  { id: 'transfer', title: 'Boşluğu atla', text: 'Tebeşir okuna sür, karşıya uç.', touchText: 'Tebeşir okuna sür, karşıya uç.', p: c => c.transfers, reward: 350, at: 'transfer', gift: 'helmet' },
];

/** Koşula uyan en ucuz parça. Katalog değişse de öğretici hediyeleri ve alışveriş sırası bozulmaz. */
const cheapest = (slot, f = () => true) => ITEMS.filter(i => i.slot === slot && i.price > 0 && f(i)).sort((a, b) => a.price - b.price)[0] || null;
/** Hediyeler: en ucuz eldiven, en ucuz gerçek kask. */
export const GIFTS = { gloves: cheapest('gloves', i => i.style !== 'none'), helmet: cheapest('helmet', i => i.style !== 'none' && i.guard > 0) };

/** Alışveriş sırası: hemen yeni bir bisiklet, sonra koruma, sonra büyük bisikletler. has(d): bu işi gören bir parça zaten alınmış mı. */
const has = (slot, f) => d => d.owned.some(id => byId[id]?.slot === slot && f(byId[id]));
const want = (slot, f) => { const it = cheapest(slot, f); return it && { id: it.id, has: has(slot, f) }; };
const bike = (f, it = cheapest('bike', f)) => it && { id: it.id, has: has('bike', i => i.price >= it.price) };
const big = i => i.stats.susp >= 75, top = ITEMS.filter(i => i.slot === 'bike').reduce((a, b) => (b.price > a.price ? b : a));
export const SHOPPING = [
  bike(), want('helmet', i => i.style === 'full'), bike(big), want('armor', i => i.guard >= 20), want('pads', i => i.guard >= 12), bike(i => big(i) && i.stats.speed >= 80), bike(null, top),
].filter((q, i, a) => q && a.findIndex(o => o?.id === q.id) === i);

const guard = d => byId[d.loadout.helmet].style === 'full' && byId[d.loadout.armor].guard > 0 && byId[d.loadout.pads].guard > 0;
const st = k => d => d.stats[k] || 0;
const M = (id, name, desc, won, goal, value, money, xp) => ({ id: 'ms_' + id, name, desc, won, goal, value, money, xp });
/** Kilometre taşları. desc: yapılacak iş, won: yapılınca söylenen. value(data, sayım) hedefe ulaşınca bir kez ödenir. n: missions.js'in çıkardığı görev sayıları. */
export const milestones = n => [
  M('yol1', 'İlk kilometre', 'Toplam 1 km sür.', '1 km sürdün.', 1000, st('dist'), 150, 30),
  M('yol5', 'Isınma turu', 'Toplam 5 km sür.', '5 km sürdün.', 5000, st('dist'), 250, 40),
  M('yol42', 'Maraton', 'Toplam 42 km sür.', '42 km sürdün.', 42000, st('dist'), 1200, 150),
  M('basamak', 'Basamak sayan', 'Merdivenlerden toplam 100 metre in.', 'Merdivenlerden 100 metre indin.', 100, st('stairs'), 400, 60),
  M('hiz55', 'Rüzgâr kesiği', 'Saatte 55 kilometreyi gör.', 'Saatte 55 kilometreyi gördün.', 55, st('topSpeed'), 400, 60),
  M('hava15', 'Ayaklar yerden kesildi', '1,5 saniye havada kal.', '1,5 saniye havada kaldın.', 1.5, st('air'), 300, 50),
  M('hava25', 'Martılarla göz göze', '2,5 saniye havada kal.', '2,5 saniye havada kaldın.', 2.5, st('air'), 900, 120),
  M('dusus6', 'Çatıdan indi', '6 metre aşağıya in ve ayakta kal.', '6 metreden ayakta indin.', 6, st('drop'), 600, 90),
  M('kombo1', 'Zincir tuttu', 'Tek komboda 1.000 puan topla.', 'Tek komboda 1.000 puan topladın.', 1000, st('combo'), 200, 40),
  M('kombo5', 'Mahalle duydu', 'Tek komboda 5.000 puan topla.', 'Tek komboda 5.000 puan topladın.', 5000, st('combo'), 700, 110),
  M('kombo15', 'Körfez duydu', 'Tek komboda 15.000 puan topla.', 'Tek komboda 15.000 puan topladın.', 15000, st('combo'), 1200, 220),
  M('kusursuz50', 'Pamuk gibi', '50 kusursuz iniş yap.', '50 kusursuz iniş yaptın.', 50, st('perfect'), 600, 90),
  ...(n.transfers >= 5 ? [M('transfer5', 'Komşu damı', '5 farklı transfer yap.', '5 farklı transfer yaptın.', 5, (d, c) => c.transfers, 500, 80)] : []),
  ...(n.transfers >= 15 ? [M('transfer15', 'Dam bekçisi', '15 farklı transfer yap.', '15 farklı transfer yaptın.', 15, (d, c) => c.transfers, 1500, 200)] : []),
  ...(n.transfers ? [M('transferhepsi', 'Kasabanın haritası', 'Bütün transferleri tamamla.', 'Bütün transferleri tamamladın.', n.transfers, (d, c) => c.transfers, 4000, 500)] : []),
  M('zincir4', 'Durmak yok', 'Dört farklı transferi art arda bağla.', 'Dört farklı transferi art arda bağladın.', 4, st('chain'), 1000, 140),
  ...(n.races >= 3 ? [M('altin3', 'Üç altın', 'Üç yarışta altın al.', 'Üç yarışta altın aldın.', 3, (d, c) => c.raceGold, 1200, 180)] : []),
  ...(n.races ? [M('yarishepsi', 'Bütün taklar', 'Her yarışta madalya al.', 'Her yarışta madalya aldın.', n.races, (d, c) => c.raceMedals, 1500, 250)] : []),
  ...(n.zones ? [M('bolgehepsi', 'Her köşede iz', 'Her puan bölgesinde madalya al.', 'Her puan bölgesinde madalya aldın.', n.zones, (d, c) => c.zoneMedals, 1200, 200)] : []),
  M('teslim5', 'Simitçinin sağ kolu', '5 teslimat tamamla.', '5 teslimat tamamladın.', 5, st('deliveries'), 400, 70),
  M('teslim25', 'Sıcak servis', '25 teslimat tamamla.', '25 teslimat tamamladın.', 25, st('deliveries'), 1200, 200),
  ...(n.simit >= 10 ? [M('simit10', 'Susam izi', '10 altın simit bul.', '10 altın simit buldun.', 10, (d, c) => c.simit, 300, 60)] : []),
  M('zirh', 'Tepeden tırnağa', 'Full face kask, göğüslük ve dizliği birlikte tak.', 'Full face kask, göğüslük ve dizliği birlikte taktın.', 1, d => +guard(d), 500, 80),
  M('kadro', 'Yeni at', 'Martı dışında bir bisiklet al.', 'Martı dışında bir bisiklet aldın.', 1, d => +d.owned.some(id => byId[id]?.slot === 'bike' && id !== 'marti'), 500, 100),
  M('kemik25', 'Sağlam kemik', '25 kez düş, 26. kez kalk.', '25 kez düştün, yine kalktın.', 25, st('crashes'), 250, 50),
];
