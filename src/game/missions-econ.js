import { clamp, rng } from '../core/math.js';
import { STOPS, WAYS } from './teslim-yol.js';

/**
 * Ekonominin tamamı: saf fonksiyonlar, durum yok. Denge hesabı tests/missions-economy.test.mjs içinde.
 * Birim: 1 Coin 1 dolardır (docs/devir/gorev-ekonomi.md). Bütün ödüller tam sayıdır; bir Coin etmeyen kazanç ya hiç ödenmez ya da sürüşün kavanozunda birikir (missions-ride.js), 0 hiçbir yerde yazmaz.
 * İlke: YENİ bir şey yapmak (yeni transfer, daha iyi madalya) iyi öder, aynısını tekrarlamak hızla azalır.
 */
export const MEDALS = ['', 'bronze', 'silver', 'gold'];
/** Hat: ilk iniş, sonraki inişler, bir üst madalya başına prim. xp: madalyaya göre, tekrarda çeyreği. */
export const LINE_PAY = { first: 15, again: 3, medal: 3, xp: [60, 90, 150, 240] };
/** Puan bölgesi ve tek teker yolu. again: tekrarın hesaplandığı taban. */
export const ZONE_PAY = { money: [0, 4, 6, 10], again: [0, 3.5, 6, 9.5], xp: [0, 60, 110, 170] };
export const SIMIT_PAY = { each: 1, xp: 25, all: 10 };

/** Bir inişin en iyi kombosu -> para: 4.000, 16.000 ve 30.000 puanda birer Coin. Kombo inişe tat katar, gelir kapısı olmaz. */
const COMBO_STEPS = [4000, 16000, 30000];
export const comboPay = (score, fatigue = 1) => COMBO_STEPS.filter(s => score * fatigue >= s).length;
export const comboXp = (score, fatigue = 1) => Math.round(Math.min(40, Math.max(0, score) / 50) * fatigue);
/** Aynı köşede art arda kombo: n = son 4 dakikada 25 m içinde bankalanan kombo sayısı. */
export const comboFatigue = n => Math.max(0.3, 1 - 0.12 * n);

/** Yapılmış transferin n. tekrarı: tam sayı değildir, sürüşün kavanozuna damlar. Tabanın önce %30'u, sonra %20, %15 ... en az %5. */
const TRANSFER_AGAIN = [0, 0.8, 1.5, 2.5, 4, 6];
export const transferAgain = (difficulty, n) => TRANSFER_AGAIN[clamp(difficulty || 1, 1, 5)] * Math.max(0.05, 0.3 / (1 + 0.5 * (n - 1)));
export const transferXp = (difficulty, n) => (n === 0 ? 45 : 6) * difficulty;
/** Transferin ilk inişte bir kez ödenen ödülü yalnız zorluğundan gelir; hat inerken yoldan toplandığı için hattın ödülünün yanında küçüktür. Arayüz de ödülü buradan okur. */
export const TRANSFER_PAY = [0, 1, 2, 3, 4, 6];
export const transferBase = t => TRANSFER_PAY[clamp(t.difficulty || 1, 1, 5)];
/** Merdivenden merdivene zincirin bütün ödülü; n halka sayısı. Her üçüncü halka bir Coin, en çok üç. */
export const stairPay = n => Math.min(3, Math.floor(n / 3));

/** Hattın ödülü. prev: önceki en iyi madalya, runs: daha önce kaç kez inildi, gold: altın süresi (uzun hattın tekrarı daha çok öder). -> { base, bonus, money, xp } */
export function linePay(medal, prev, runs, gold = 50) {
  const base = runs ? Math.max(LINE_PAY.again, Math.round(LINE_PAY.again * gold / 50)) : LINE_PAY.first, up = Math.max(0, medal - prev), bonus = LINE_PAY.medal * up;
  return { base, bonus, money: base + bonus, xp: Math.round(LINE_PAY.xp[medal] * (runs && !up ? 0.25 : 1)) };
}
/**
 * Puan bölgesinin madalya ödülü. prev: önceki en iyi madalya (0-3), runs: daha önce kaç kez bitirildi.
 * Madalya yükselirse aradaki farkı öder (bronz+gümüş+altın toplamı = tek seferde altın), yoksa azalan tekrar payı, en az 1.
 */
export function medalPay(table, medal, prev, runs) {
  if (medal > prev) { const f = k => (prev ? table[k][medal] - table[k][prev] : table[k][medal]); return { money: f('money'), xp: f('xp') }; }
  const k = Math.max(0.06, 0.25 / (1 + 0.35 * Math.max(0, runs - 1)));
  return { money: medal && Math.max(1, Math.round(table.again[medal] * k)), xp: Math.round(table.xp[medal] * k) };
}
/** Yardım düzeyine göre madalya eşiği çarpanları: süreler uzar, puanlar düşer. Yarış altını hep aynı altın; kolayda zincir kopmadığı için bölge altını biraz yükselir. */
export const EASE = {
  kolay: { race: { gold: 1, silver: 1.12, bronze: 1.5 }, zone: { gold: 1.3, silver: 0.8, bronze: 0.55 } },
  normal: { race: { gold: 1, silver: 1.05, bronze: 1.15 }, zone: { gold: 1, silver: 0.95, bronze: 0.8 } },
  pro: { race: { gold: 1, silver: 1, bronze: 1 }, zone: { gold: 1, silver: 1, bronze: 1 } },
};
export const raceMedal = (times, t) => (t <= times.gold ? 3 : t <= times.silver ? 2 : t <= times.bronze ? 1 : 0);
export const zoneMedal = (target, s) => (s >= target.gold ? 3 : s >= target.silver ? 2 : s >= target.bronze ? 1 : 0);

export const SIMIT_PER_PACK = 4;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** İki nokta arasındaki sürüş yolu (m): yol ağından ölçülmüş tablodan, tabloda yoksa kuş uçuşunun bir buçuk katı. */
function rideLength(a, b) { const i = STOPS.indexOf(a.id), j = STOPS.indexOf(b.id); return i >= 0 && j >= 0 && WAYS[i][j] || flat(a, b) * 1.5; }
/** Okları izleyen acemi bir sürücünün süresi (sn): düzde 5,5 m/s, tırmanılan her metre bir saniye. */
export const rideTime = (a, b) => rideLength(a, b) / 5.5 + Math.max(0, b.y - a.y);
/** Teslimat süresi acemi süresinin bu katıdır. */
const SLACK = { kolay: 1.5, normal: 1.35, pro: 1.05 }, FAR = 100, TOUR = 165; // sn: tek kapının ve bütün yolun en uzunu; teslimat kısa bir iniştir, gezi değil
/**
 * Tohumlu teslimat rotası: çıkıştan aşağıdaki kapılar, yukarıdan aşağıya. Aynı tohum aynı rotayı verir; tohum tamamlanan teslimat sayısıdır,
 * yani iptal edip yeniden almak rotayı değiştirmez. -> {stops:[nokta], legs:[m, kuş uçuşu], limit sn, simit}
 */
export function planDelivery(from, points, seed, level = 'normal') {
  const r = rng(7919 * (seed + 1)); for (let i = 0; i < 3; i++) r();
  const near = points.filter(p => { const d = flat(p, from); return d > 30 && d < 320 && rideTime(from, p) < FAR; }), low = near.filter(p => p.y < from.y - 2), pool = low.length >= 3 ? low : near.length >= 3 ? near : points.filter(p => flat(p, from) > 5);
  const max = Math.min(3, pool.length, seed < 1 ? 1 : seed < 3 ? 2 : 3), n = max ? r.int(1, max) : 0, bag = [...pool], deep = pool.filter(p => p.y < from.y - 25), pick = []; // kapılardan biri hep aşağı mahallede: teslimat bir iniş olsun
  while (pick.length < n) { const q = !pick.length && deep.length ? deep : bag, p = q[Math.floor(r() * q.length)]; pick.push(p); bag.splice(bag.indexOf(p), 1); }
  const stops = [], legs = [], start = points.find(p => flat(p, from) < 5) || from; let at = start, limit = 14;
  const tour = () => [...pick].sort((a, b) => b.y - a.y).reduce(([t, a], p) => [t + rideTime(a, p), p], [0, start])[0]; while (pick.length > 1 && tour() > TOUR) pick.splice(1, 1); // uzayan yolda ara kapı düşer, aşağıdaki kalır
  while (pick.length) { // hep yokuş aşağı: önce en yukarıdaki kapı, aynı kattakilerden yakın olan
    const top = Math.max(...pick.map(p => p.y)) - 2; let b = -1, bt = 1e9; pick.forEach((p, i) => { const s = rideTime(at, p); if (p.y >= top && s < bt) { bt = s; b = i; } });
    const p = pick.splice(b, 1)[0]; stops.push(p); legs.push(flat(p, at)); limit += 8 + bt * (SLACK[level] || SLACK.normal); at = p;
  }
  return { stops, legs, limit: Math.round(limit), simit: n * SIMIT_PER_PACK };
}
/** given[i]: i. müşteriye ulaşan simit. left/limit: artan süre. Bahşiş zamana, temizlik primi hiç düşürmemeye bağlı; hak edilen her biri en az 1 Coin'dir. */
export function deliveryPay(plan, given, left) {
  let base = 0, sold = 0; plan.legs.forEach((d, i) => { base += (0.8 + 0.007 * Math.min(300, d)) * given[i] / SIMIT_PER_PACK; sold += given[i]; });
  const whole = v => (v > 0 ? Math.max(1, Math.round(v)) : 0), tip = whole(base * 0.45 * clamp(left / plan.limit * 1.6, 0, 1)), clean = sold === plan.simit ? whole(base * 0.15) : 0;
  return { money: whole(base) + tip + clean, tip, clean, sold, xp: 15 + 20 * plan.stops.length };
}
/** Altın dişli (kayıttaki ve verideki adı simit): her biri + hepsi bulununca ödül. found: bununla birlikte toplam. */
export const simitPay = (found, total) => SIMIT_PAY.each + (found === total ? SIMIT_PAY.all : 0);
/** Seviye atlayınca gelen sponsor zarfı: seviyenin sayısı kadar. */
export const levelGift = l => l;
