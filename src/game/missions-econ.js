import { clamp, rng } from '../core/math.js';
import { STOPS, WAYS } from './teslim-yol.js';

/**
 * Ekonominin tamamı: saf fonksiyonlar, durum yok. Denge hesabı tests/missions-economy.test.mjs içinde.
 * İlke: YENİ bir şey yapmak (yeni transfer, daha iyi madalya) iyi öder, aynısını tekrarlamak hızla azalır.
 */
export const MEDALS = ['', 'bronze', 'silver', 'gold'];
export const MEDAL_NAMES = ['', 'Bronz', 'Gümüş', 'Altın'];
export const RACE_PAY = { money: [100, 450, 800, 1300], xp: [20, 90, 150, 240] };
export const ZONE_PAY = { money: [0, 350, 600, 950], xp: [0, 60, 110, 170] };
export const SIMIT_PAY = { each: 75, xp: 25, tenth: 500, all: 3000 };

/** Bankalanan kombo -> ₺. İlk 800 puan 10'da 1 öder, üstü 100'de 1: kombo hep kazandırır ama tek gelir kapısı olmaz. */
export const comboPay = (score, fatigue = 1) => { const v = Math.max(0, score) / 10; return Math.round((v <= 80 ? v : 80 + (v - 80) * 0.1) * fatigue); };
export const comboXp = (score, fatigue = 1) => Math.round(Math.min(40, Math.max(0, score) / 50) * fatigue);
/** Aynı köşede art arda kombo: n = son 4 dakikada 25 m içinde bankalanan kombo sayısı. */
export const comboFatigue = n => Math.max(0.3, 1 - 0.12 * n);

/** n: bu transfer daha önce kaç kez yapıldı. İlki tam ödül, sonra %30, %20, %15 ... en az %5. */
export const transferPay = (base, n) => Math.round(n === 0 ? base : base * Math.max(0.05, 0.3 / (1 + 0.5 * (n - 1))));
export const transferXp = (difficulty, n) => (n === 0 ? 45 : 6) * difficulty;
/** Zorluğun taban ödülü: dağdaki hatlar da kasabadaki kadar emeğinin karşılığını versin. Arayüz de ödülü buradan okur. */
export const TRANSFER_MIN = [0, 150, 300, 450, 700, 1000];
export const transferBase = t => Math.max(t.reward || 0, TRANSFER_MIN[clamp(t.difficulty || 1, 1, 5)]);
/** Art arda FARKLI transferler; len zincirdeki transfer sayısı (2 ve üstü). */
export const chainPay = (difficulty, len) => (len < 2 ? 0 : 30 * difficulty * Math.min(5, len - 1));

/**
 * Madalya ödülü. prev: önceki en iyi madalya (0-3), runs: daha önce kaç kez bitirildi.
 * Madalya yükselirse aradaki farkı öder (bronz+gümüş+altın toplamı = tek seferde altın), yoksa azalan tekrar payı.
 */
export function medalPay(table, medal, prev, runs, scale = 1) {
  if (medal > prev) { const f = k => (prev ? table[k][medal] - table[k][prev] : table[k][medal]) * scale; return { money: Math.round(f('money')), xp: Math.round(f('xp')) }; }
  const k = Math.max(0.06, 0.25 / (1 + 0.35 * Math.max(0, runs - 1))) * scale;
  return { money: Math.round(table.money[medal] * k), xp: Math.round(table.xp[medal] * k) };
}
/** Uzun yarış daha çok öder: 50 sn altın süresi = 1. */
export const raceScale = r => clamp((r.times?.gold || 50) / 50, 0.7, 1.8);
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
const SLACK = { kolay: 1.5, normal: 1.35, pro: 1.05 };
/**
 * Tohumlu teslimat rotası. Aynı tohum aynı rotayı verir; tohum tamamlanan teslimat sayısıdır,
 * yani iptal edip yeniden almak rotayı değiştirmez. -> {stops:[nokta], legs:[m, kuş uçuşu], limit sn, simit}
 */
export function planDelivery(from, points, seed, level = 'normal') {
  const r = rng(7919 * (seed + 1)); for (let i = 0; i < 3; i++) r();
  const near = points.filter(p => { const d = flat(p, from); return d > 30 && d < 320; }), pool = near.length >= 3 ? near : points.filter(p => flat(p, from) > 5);
  const max = Math.min(3, pool.length, seed < 1 ? 1 : seed < 3 ? 2 : 3), n = max ? r.int(1, max) : 0, bag = [...pool], pick = [];
  while (pick.length < n) pick.push(bag.splice(Math.floor(r() * bag.length), 1)[0]);
  const stops = [], legs = []; let at = points.find(p => flat(p, from) < 5) || from, limit = 14;
  while (pick.length) { // en yakın komşu sırası
    let b = 0, bt = 1e9; pick.forEach((p, i) => { const s = rideTime(at, p); if (s < bt) { bt = s; b = i; } });
    const p = pick.splice(b, 1)[0]; stops.push(p); legs.push(flat(p, at)); limit += 8 + bt * (SLACK[level] || SLACK.normal); at = p;
  }
  return { stops, legs, limit: Math.round(limit), simit: n * SIMIT_PER_PACK };
}
/** given[i]: i. müşteriye ulaşan simit. left/limit: artan süre. Bahşiş zamana, temizlik primi hiç düşürmemeye bağlı. */
export function deliveryPay(plan, given, left) {
  let base = 0, sold = 0; plan.legs.forEach((d, i) => { base += (80 + 0.7 * Math.min(300, d)) * given[i] / SIMIT_PER_PACK; sold += given[i]; });
  const tip = Math.round(base * 0.45 * clamp(left / plan.limit * 1.6, 0, 1)), clean = sold === plan.simit ? Math.round(base * 0.15) : 0;
  return { money: Math.round(base) + tip + clean, tip, clean, sold, xp: 15 + 20 * plan.stops.length };
}
/** Altın simit: her biri + her onuncuda ikramiye + hepsinde büyük ödül. found: bununla birlikte toplam. */
export const simitPay = (found, total) => SIMIT_PAY.each + (found % 10 === 0 ? SIMIT_PAY.tenth : 0) + (found === total ? SIMIT_PAY.all : 0);
/** Seviye atlayınca gelen sponsor zarfı. */
export const levelGift = l => 100 * l;
