import { byId } from '../data/catalog.js';
import { lira } from './store.js';

const FIRST = `Önce kafanı koru: ${byId.he_ff.name}, ${lira(byId.he_ff.price)}. Yetmiyorsa biraz sürüp gel.`;

/**
 * Başlangıç öğretici zinciri. `c` missions.js'in tuttuğu sayaçlardır ve baştan beri birikir:
 * oyuncu ileri bir adımı erken yaparsa sırası gelince kendiliğinden geçer.
 */
export const TUTORIAL = [
  { id: 'pedal', title: 'Pedala asıl', text: 'W tuşuna basılı tut ve biraz hız al.', touchText: 'Pedal düğmesine basılı tut ve biraz hız al.', p: c => c.pedal / 2.5, reward: 40 },
  { id: 'fren', title: 'Frene dokun', text: 'S ile fren yap; hızını ayarlayan düşmez.', touchText: 'Fren düğmesine bas; hızını ayarlayan düşmez.', p: c => c.brake / 0.7, reward: 40 },
  { id: 'merdiven', title: 'Merdivenden in', text: 'Merdivenden aşağı sal, gidonu düz tut.', touchText: 'Merdivenden aşağı sal, gidonu düz tut.', p: c => c.stairs / 1.5, reward: 60, at: 'stairs' },
  { id: 'zipla', title: 'Zıpla', text: 'Boşluk tuşunu basılı tutup bırak, bisiklet havalansın.', touchText: 'Zıpla düğmesini basılı tutup bırak, bisiklet havalansın.', p: c => c.hops, reward: 60 },
  { id: 'hareket', title: 'Havada hareket yap', text: 'Yüksekten zıpla, havadayken L ile superman yap ve inmeden bırak.', touchText: 'Yüksekten zıpla, havadayken bir hareket düğmesine bas ve inmeden bırak.', p: c => c.tricks, reward: 100 },
  { id: 'transfer', title: 'İlk transferin', text: 'Yerdeki tebeşir okunu hızla geç ve boşluğun karşısına in.', touchText: 'Yerdeki tebeşir okunu hızla geç ve boşluğun karşısına in.', p: c => c.transfers, reward: 250, at: 'transfer' },
  { id: 'takla', title: 'Geri takla at', text: 'Zıplayıp boşluğa çık, havada S tuşuna basılı tut. İnmeden bırak.', touchText: 'Zıplayıp boşluğa çık, havada sol başparmağını aşağı çek. İnmeden bırak.', p: c => c.flips, reward: 200, at: 'transfer' },
  { id: 'dukkan', title: 'Dükkâna uğra', text: 'Bisikletçinin önüne sür, E ile içeri gir.', touchText: 'Bisikletçinin önüne sür, çıkan düğmeyle içeri gir.', p: c => c.shop, reward: 200, at: 'shop' },
  { id: 'parca', title: 'Bir parça al', text: FIRST, touchText: FIRST, p: c => c.bought, reward: 200, at: 'shop' },
];

/** Alışveriş sırası: önce koruma, sonra büyük bisikletler. has(d): bu işi gören bir parça zaten alınmış mı. */
const has = (slot, f) => d => d.owned.some(id => byId[id]?.slot === slot && f(byId[id]));
export const SHOPPING = [
  { id: 'he_ff', has: has('helmet', i => i.style === 'full') }, { id: 'ar_gogus', has: has('armor', i => i.guard >= 20) }, { id: 'pa_sert', has: has('pads', i => i.guard >= 12) },
  ...['kartal', 'firtina', 'ida'].map(id => ({ id, has: has('bike', i => i.price >= byId[id].price) })),
];

const guard = d => byId[d.loadout.helmet].style === 'full' && byId[d.loadout.armor].guard > 0 && byId[d.loadout.pads].guard > 0;
const st = k => d => d.stats[k] || 0;
const M = (id, name, desc, goal, value, money, xp) => ({ id: 'ms_' + id, name, desc, goal, value, money, xp });
/** Kilometre taşları. value(data, sayım) hedefe ulaşınca bir kez ödenir. n: missions.js'in çıkardığı görev sayıları. */
export const milestones = n => [
  M('yol5', 'Isınma turu', 'Toplam 5 km sür.', 5000, st('dist'), 250, 40),
  M('yol42', 'Maraton', 'Toplam 42 km sür.', 42000, st('dist'), 1200, 150),
  M('hiz55', 'Rüzgâr kesiği', 'Saatte 55 kilometreyi gör.', 55, st('topSpeed'), 400, 60),
  M('hava15', 'Ayaklar yerden kesildi', '1,5 saniye havada kal.', 1.5, st('air'), 300, 50),
  M('hava25', 'Martılarla göz göze', '2,5 saniye havada kal.', 2.5, st('air'), 900, 120),
  M('dusus6', 'Çatıdan indi', '6 metre aşağıya in ve ayakta kal.', 6, st('drop'), 600, 90),
  M('kombo1', 'Zincir tuttu', 'Tek komboda 1.000 puan topla.', 1000, st('combo'), 200, 40),
  M('kombo5', 'Mahalle duydu', 'Tek komboda 5.000 puan topla.', 5000, st('combo'), 700, 110),
  M('kombo15', 'Körfez duydu', 'Tek komboda 15.000 puan topla.', 15000, st('combo'), 1200, 220),
  M('kusursuz50', 'Pamuk gibi', '50 kusursuz iniş yap.', 50, st('perfect'), 600, 90),
  ...(n.transfers >= 5 ? [M('transfer5', 'Komşu damı', '5 farklı transfer yap.', 5, (d, c) => c.transfers, 500, 80)] : []),
  ...(n.transfers >= 15 ? [M('transfer15', 'Dam bekçisi', '15 farklı transfer yap.', 15, (d, c) => c.transfers, 1500, 200)] : []),
  ...(n.transfers ? [M('transferhepsi', 'Kasabanın haritası', 'Bütün transferleri tamamla.', n.transfers, (d, c) => c.transfers, 4000, 500)] : []),
  M('zincir4', 'Durmak yok', 'Dört farklı transferi art arda bağla.', 4, st('chain'), 1000, 140),
  ...(n.races >= 3 ? [M('altin3', 'Üç altın', 'Üç yarışta altın al.', 3, (d, c) => c.raceGold, 1200, 180)] : []),
  ...(n.races ? [M('yarishepsi', 'Bütün taklar', 'Her yarışta madalya al.', n.races, (d, c) => c.raceMedals, 1500, 250)] : []),
  ...(n.zones ? [M('bolgehepsi', 'Her köşede iz', 'Her puan bölgesinde madalya al.', n.zones, (d, c) => c.zoneMedals, 1200, 200)] : []),
  M('teslim5', 'Simitçinin sağ kolu', '5 teslimat tamamla.', 5, st('deliveries'), 400, 70),
  M('teslim25', 'Sıcak servis', '25 teslimat tamamla.', 25, st('deliveries'), 1200, 200),
  ...(n.simit >= 10 ? [M('simit10', 'Susam izi', '10 altın simit bul.', 10, (d, c) => c.simit, 300, 60)] : []),
  M('zirh', 'Tepeden tırnağa', 'Full face kask, göğüslük ve dizliği birlikte tak.', 1, d => +guard(d), 500, 80),
  M('kadro', 'Yeni at', 'Martı 26 dışında bir bisiklet al.', 1, d => +d.owned.some(id => byId[id]?.slot === 'bike' && id !== 'marti'), 500, 100),
  M('kemik25', 'Sağlam kemik', '25 kez düş, 26. kez kalk.', 25, st('crashes'), 250, 50),
];
