import { mark } from '../i18n/index.js';
import { tidy } from './catalog.js';

/**
 * Sürücünün öğrendiği beceriler: altı iş, her biri 0..5. Coin ile alınır; o işi sürerken yapmak da sıradaki basamağın çubuğunu doldurur, dolan pay kadar ucuzlar, dolan çubuk basamağı bedava verir.
 * Hiçbir basamak para istemez: en üstü de yalnız sürerek öğrenilir. Beceri bisikleti düzde hızlandırmaz, pedala güç katmaz.
 * Durum store.data.skills (basamak) ve store.data.practice (sıradaki basamağa doğru yapılan) içindedir; fizik P.rules.skill'den okur (game/beceri.js yazar).
 */
export const TOP = 5;
/** Arkadaşlarla yarışta herkesin becerisi budur: para da alışkanlık da çizgide eşitlenir. */
export const EVEN = 3;

/** Basamağın payı, 0. basamaktan başlayarak. Garajda yazan sayı ile fiziğin kullandığı sayı aynı tablodur. */
const GAIN = {
  wheelie: [0, 0.09, 0.18, 0.27, 0.36, 0.45], // denge bölgesinin genişliği (wheelie.js learn)
  stoppie: [0, 0.1, 0.25, 0.4, 0.6, 0.8], // gidilen yol (stoppie.js learn, ölçülmüş)
  hop: [0, 0.05, 0.1, 0.15, 0.2, 0.25], // tam zıplayışın boyu
  transfer: [0, 0.05, 0.1, 0.15, 0.2, 0.25], // hızlı girilen dudakta zıplayışın boyu (physics.js brink: 0,42 pay, basamakta %8 artar)
  tricks: [0, 0.02, 0.04, 0.06, 0.08, 0.1], // hareketin hızı (physics.js trickStep: basamakta 0,05 bisiklet havası)
  landing: [0, 0.06, 0.12, 0.19, 0.25, 0.32], // devrilmeden inilen yükseklik (physics.js: çarpma hızı basamakta %3, yükseklik karesi)
};
/** Becerinin o basamaktaki payı; beceri yoksa 0. */
export const gain = (id, level) => GAIN[id][level | 0] || 0;

/**
 * need: basamağın çubuğunu dolduran iş, unit ile sayılır (m: metre, yoksa kaç kez); most: bir seferde en çok bu kadarı sayılır. Olağan süren her becerinin hepsini otuz saat kadarda, yalnız ona çalışan birkaç saatte öğrenir.
 * next: basamağın getirdiği tek satır, {n} gain'in yüzdesidir. learn: çubuğu ne doldurur. hint: öğrendikten sonra nasıl denenir.
 */
export const SKILLS = [
  { id: 'wheelie', name: mark('Wheelie'), unit: 'm', most: 250, need: [250, 1000, 2800, 6000, 12000], next: mark('Balance zone {n} wider'), learn: mark('Ride on the back wheel'), hint: mark('Lift the front, then keep pedalling') },
  { id: 'stoppie', name: mark('Stoppie'), unit: 'm', most: 25, need: [40, 150, 420, 900, 1800], next: mark('Rolls {n} further'), learn: mark('Ride on the front wheel'), hint: mark('Pull back twice and hold') },
  { id: 'hop', name: mark('Bunny hop'), most: 1, need: [200, 600, 1600, 3200, 6400], next: mark('Hops {n} higher'), learn: mark('Hop and land it'), hint: mark('Hold hop for the full height') },
  { id: 'transfer', name: mark('Transfers'), most: 1, need: [40, 120, 320, 640, 1280], next: mark('{n} higher off a fast edge'), learn: mark('Jump from stair to stair'), hint: mark('Come in fast, hop right at the edge') },
  { id: 'tricks', name: mark('Tricks'), most: 1, need: [150, 500, 1300, 2600, 5200], next: mark('Tricks {n} faster'), learn: mark('Land your tricks'), hint: mark('Hold a trick in the air') },
  { id: 'landing', name: mark('Landing'), most: 1, need: [120, 400, 1000, 2000, 4000], next: mark('Takes drops {n} higher'), learn: mark('Land perfectly'), hint: mark('Level the bike before you land') },
];
export const skillById = Object.fromEntries(SKILLS.map(s => [s.id, s]));

/** Basamakların tam fiyatı (Coin, gorev-ekonomi.md). Altı becerinin hepsi 9.000: iki iyi bisiklet. İlk basamak ilk gün hepsinde alınır. */
export const PRICE = [30, 90, 220, 430, 730];
/** done: çubuğun dolmuş payı 0..1. */
export const priceAt = (level, done = 0) => Math.max(5, tidy(PRICE[level] * (1 - done)));

/** Kayıttan ne gelirse gelsin geçerli { skills, practice }. */
export function skillsOf(raw = {}) {
  const skills = {}, practice = {}, isObj = o => (o && typeof o === 'object' ? o : {}), a = isObj(raw.skills), b = isObj(raw.practice);
  for (const { id, need } of SKILLS) { const l = Math.min(TOP, Math.max(0, Math.floor(+a[id]) || 0)), p = +b[id]; skills[id] = l; practice[id] = l < TOP && p > 0 && p < need[l] ? p : 0; }
  return { skills, practice };
}
/** Oyuncunun basamağı, 0..5. */
export const skillOf = (store, id) => store.data.skills?.[id] || 0;
