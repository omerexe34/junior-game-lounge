import { mark } from '../i18n/index.js';
import { ITEMS, tidy } from './catalog.js';

/**
 * Coin dükkânı: paketler, indirim takvimi, günlük hediye ve günlük görevler. Saf veri ve fonksiyonlar; oyuncunun durumu store.js'te (data.market).
 * Kurallar (docs/devir/gorev-ekonomi.md): indirimden önce fiyat artmaz, sayaç gerçek bitişi gösterir, kaçırılan gün hiçbir şeyi sıfırlamaz, her bisiklet sürerek de alınır.
 * Paketin kimliği içindeki miktarı söylemez: mağazada bir kez açılan kimlik değişmez, miktar değişebilir.
 */
export const PACKS = [
  { id: 'coins_s', coins: 400, usd: 0.99, tl: 29.99 }, { id: 'coins_m', coins: 1000, usd: 1.99, tl: 59.99 },
  { id: 'coins_l', coins: 3000, usd: 4.99, tl: 129.99 }, { id: 'coins_xl', coins: 7500, usd: 9.99, tl: 249.99 },
];
/**
 * Oda geçişleri: arkadaş odası sahibiyle birlikte ROOM_FREE kişiliktir; daha büyüğünü yalnız odanın sahibi alır, gelenler ödemez. days gün sürer, kendiliğinden yenilenmez; yeniden alınınca günler eklenir.
 * Geçişi oyun değil sunucu verir (server/src/passes.js): kimde ne kadar kaldığı net.account.pass'tedir. Açık şehir bununla ilgisizdir, hep bedavadır.
 */
export const ROOM_FREE = 5;
export const ROOMS = [{ id: 'room_m', seats: 12, days: 30, usd: 0.99, tl: 29.99 }, { id: 'room_l', seats: 30, days: 30, usd: 1.99, tl: 59.99 }, { id: 'room_xl', seats: 100, days: 30, usd: 4.99, tl: 129.99 }];
/** Bir kez alınır, bir saat sürmüş oyuncuya görünür. */
export const STARTER = { id: 'starter', coins: 400, items: ['taklaci', 'he_ff'], usd: 0.99, tl: 19.99, after: 3600 };

/** Yedi günlük hediye; yedinciden sonra baştan. */
export const GIFTS = [10, 15, 20, 25, 30, 40, 50];
export const TASK_PAY = 20;
/** Günün üç görevi, her öbekten biri. stat: store istatistiği, n: bugün o kadar artacak. */
const TASKS = [
  [{ stat: 'dist', n: 2000, name: mark('Ride 2 km') }, { stat: 'stairs', n: 200, name: mark('Ride 200 m of stairs') }],
  [{ stat: 'transfers', n: 5, name: mark('Land 5 transfers') }, { stat: 'perfect', n: 6, name: mark('Land 6 times perfectly') }],
  [{ stat: 'tricks', n: 12, name: mark('Do 12 tricks') }, { stat: 'combos', n: 8, name: mark('Bank 8 combos') }],
];
export const tasksOf = day => TASKS.map((l, i) => l[Math.abs((day * 7 + i * 3) >> i) % l.length]);

const DAY = 864e5;
/** Telefonun kendi takviminde kaçıncı gün. */
export const dayOf = ms => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / DAY);
/** İndirimin gezdiği bisikletler: sıra hep aynıdır, her hafta sonu birine gelir. En ucuz üçü indirimsiz de çabuk alınır. */
export const ROTA = ['kartal', 'sis', 'taklaci', 'devran', 'poyraz', 'kasirga', 'cakal', 'yaman', 'boran', 'firtina', 'keci', 'ida', 'sahin', 'kackar', 'lodos'];
/** İlk indirim bundan sonradır: fiyatlar yeni kuruldu, eskisi hiç geçmemiş bir fiyatın üstüne indirim yazılmaz. Telefonun yerel saatiyle 1 Şubat 2027. */
export const SALES_FROM = new Date(2027, 1, 1).getTime();
const DEAL = 0.3, BIG = { star: 0.4, all: 0.25 };
/** O anki indirim ya da null: { star: bisiklet, big: ayın ilk hafta sonu mu (bütün bisikletler), off(id) → 0..1, end: bittiği an (ms) }. Cumartesi ve pazar sürer. */
export function saleAt(ms) {
  if (ms < SALES_FROM) return null; const day = dayOf(ms), dow = (day + 4) % 7; if (dow && dow !== 6) return null; const sat = dow ? day : day - 1, star = ROTA[((sat + 5) / 7 | 0) % ROTA.length], d = new Date(ms), big = d.getDate() - (dow ? 0 : 1) <= 7 && d.getDate() - (dow ? 0 : 1) > 0;
  return { star, big, end: new Date(d.getFullYear(), d.getMonth(), d.getDate() + (dow ? 2 : 1)).getTime(), off: id => (id === star ? (big ? BIG.star : DEAL) : big && BIKES.has(id) ? BIG.all : 0) };
}
const BIKES = new Set(ITEMS.filter(i => i.slot === 'bike' && i.price).map(i => i.id));
/** Sınırsız para açıkken cüzdanda sayının yerinde duran söz (i18n coins). */
export const ENDLESS = mark('Unlimited');
export const dealPrice = (price, off) => (off ? tidy(price * (1 - off)) : price);
