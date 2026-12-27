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
  wheelie: [0, 0.35, 0.85, 1.5, 2.5, 4], // kolların dayandığı süre (wheelie.js stay)
  stoppie: [0, 0.1, 0.25, 0.4, 0.6, 0.8], // gidilen yol (stoppie.js learn, ölçülmüş)
  hop: [0, 0.04, 0.08, 0.12, 0.16, 0.2], // tam zıplayışa eklenen boy (m), her bisiklette aynı (physics.js hopHeight)
  transfer: [0, 0.2, 0.4, 0.6, 0.8, 1], // dudakta, havada ve inişte hataya tanınan pay (assist-fly.js waitOf: erken basılan zıplayış, reachOf: uçuşun düzelmesi; physics.js land: alçağa inişte açı)
  tricks: [0, 0.07, 0.14, 0.21, 0.28, 0.35], // hareketin hızı (physics.js trickStep)
  landing: [0, 0.2, 0.4, 0.6, 0.8, 1], // kusursuz sayılan iniş açısının genişliği (physics.js land: sweet)
};
/** Becerinin o basamaktaki payı; beceri yoksa 0. */
export const gain = (id, level) => GAIN[id][level | 0] || 0;

/**
 * need: basamağın çubuğunu dolduran iş, unit ile sayılır (m: metre, yoksa kaç kez); most: bir seferde en çok bu kadarı sayılır. Olağan süren her becerinin hepsini otuz saat kadarda, yalnız ona çalışan birkaç saatte öğrenir.
 * next: basamağın getirdiği tek satır; {n} yerine oyuncunun kendi düzeyinde ve bisikletindeki gerçek sayı yazılır (ui/beceri.js figure). learn: çubuğu ne doldurur. hint: öğrendikten sonra nasıl denenir.
 */
export const SKILLS = [
  { id: 'wheelie', name: mark('Wheelie'), unit: 'm', most: 250, need: [250, 1000, 2800, 6000, 12000], next: mark('Your arms last {n}'), learn: mark('Ride on the back wheel'), hint: mark('Lift the front, then keep pedalling') },
  { id: 'stoppie', name: mark('Stoppie'), unit: 'm', most: 25, need: [40, 150, 420, 900, 1800], next: mark('Rolls {n}'), learn: mark('Ride on the front wheel'), hint: mark('Pull back twice, ease off when the rear is up') },
  { id: 'hop', name: mark('Bunny hop'), most: 1, need: [200, 600, 1600, 3200, 6400], next: mark('Hops {n}'), learn: mark('Hop and land it'), hint: mark('Hold hop for the full height') },
  { id: 'transfer', name: mark('Transfers'), most: 1, need: [40, 120, 320, 640, 1280], next: mark('Hop up to {n} early'), learn: mark('Jump from stair to stair'), hint: mark('Hop near the edge, the rider waits for it and steers to the landing') },
  { id: 'tricks', name: mark('Tricks'), most: 1, need: [150, 500, 1300, 2600, 5200], next: mark('Tricks {n} faster'), learn: mark('Land your tricks'), hint: mark('Hold a trick in the air') },
  { id: 'landing', name: mark('Landing'), most: 1, need: [120, 400, 1000, 2000, 4000], next: mark('Lands perfectly up to {n} off'), learn: mark('Land perfectly'), hint: mark('Level the bike before you land') },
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
