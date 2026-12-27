import { bareSet, cheapest as low, extras, frameOf, missing as gaps, poolOf as pool, tune } from './kadro.js';
import { FACTORY, PARTS, fits, stockHub, stockMech } from './parts.js';
import { EXTRA_DEFAULTS, EXTRA_SLOTS, EXTRAS } from './ek.js';
export { NEED, fits as suits, needOf, factoryId, frameOf, plainOf } from './kadro.js';
export { FACTORY, fits, partClass, sameModel, stockMech, whyNot } from './parts.js';

/**
 * Oyundaki tüm bisiklet, parça ve ekipmanlar (boya ve bisiklet parçaları parts.js'te). Marka ve ürün adları uydurmadır, her dilde aynıdır (çevrilmez). Öteki sözler İngilizcedir, ekrana basan t() ile çevirir.
 * stats 0..100. Görünüm alanları (geo, colors, style...) models/bike.js ve models/rider.js tarafından okunur.
 */
export const SLOTS = [
  { id: 'bike', name: 'Bike', group: 'bisiklet' },
  { id: 'paint', name: 'Paint', group: 'bisiklet' },
  { id: 'paint2', name: 'Second colour', group: 'bisiklet' },
  { id: 'fork', name: 'Fork', group: 'parca' },
  { id: 'shock', name: 'Shock', group: 'parca' },
  { id: 'brakes', name: 'Brakes', group: 'parca' },
  { id: 'rotor', name: 'Discs', group: 'parca' },
  { id: 'tires', name: 'Tyres', group: 'parca' },
  { id: 'rims', name: 'Rims', group: 'parca' },
  { id: 'hub', name: 'Rear hub', group: 'parca' },
  { id: 'mech', name: 'Derailleur', group: 'parca' },
  { id: 'chain', name: 'Chain', group: 'parca' },
  { id: 'bar', name: 'Handlebar', group: 'parca' },
  { id: 'grips', name: 'Grips', group: 'parca' },
  { id: 'saddle', name: 'Saddle', group: 'parca' },
  { id: 'pedals', name: 'Pedals', group: 'parca' },
  ...EXTRA_SLOTS.filter(s => s.group === 'ek'),
  { id: 'helmet', name: 'Helmet', group: 'koruma' },
  { id: 'goggles', name: 'Goggles', group: 'koruma' },
  { id: 'camera', name: 'Camera|on the helmet', group: 'koruma' },
  { id: 'armor', name: 'Chest guard', group: 'koruma' },
  { id: 'pads', name: 'Knee pads', group: 'koruma' },
  ...EXTRA_SLOTS.filter(s => s.group === 'koruma'),
  { id: 'jersey', name: 'Jersey', group: 'kiyafet' },
  { id: 'pants', name: 'Trousers', group: 'kiyafet' },
  { id: 'gloves', name: 'Gloves', group: 'kiyafet' },
  { id: 'shoes', name: 'Shoes', group: 'kiyafet' },
  ...EXTRA_SLOTS.filter(s => s.group === 'kiyafet'),
];

// geo: wheelR / wheelRr ön ve arka teker yarıçapı (lastik dahil, m; wheelRr yoksa ikisi aynı), wheelbase dingil mesafesi, hta kafa açısı (derece),
// travelF/R süspansiyon yolu (m; önde çatalın ekseni boyunca, arkada düşey), fork 'single'|'dual' (çift taç), forks: kadro iki sınıfın çatalını da taşıyorsa ikisi (önce fabrikanınki), shock arka amortisör var mı, bars gidon genişliği, rise gidon yükselişi, stem boğaz boyu, disc: fabrika diski (yoksa freninki).
// Eklem noktaları models/bike-spec.js'te. desc: ne işe yarar, en çok beş kelime.
// Fabrika donanımı [fren, lastik, istenirse disk]: br_orj ve ti_orj bu bisiklette hangi parçadır (worn). Sınıfına yakışanlar; yükseltmeye yer kalır.
const KIT = {
  marti: ['br_tel', 'ti_std'], yoruk: ['br_h2', 'ti_dirt'], keci: ['br_h2', 'ti_kaldirim_s'], cakal: ['br_h2', 'ti_kaldirim_s'], poyraz: ['br_guild', 'ti_krypta_beyaz'], sahin: ['br_h4', 'ti_dh'],
  kartal: ['br_h4', 'ti_dh'], taklaci: ['br_h4', 'ti_kaldirim_s'], firtina: ['br_h4', 'ti_spear'], kackar: ['br_h4', 'ti_spear'], ida: ['br_pro', 'ti_spear'], kasirga: ['br_cipher', 'ti_spear_sari'], devran: ['br_cipher', 'ti_spear'], yaman: ['br_trq', 'ti_tacky'], boran: ['br_cipher', 'ti_molly_turuncu'], kaya: ['br_guild', 'ti_hawk'], ari: ['br_pro_gumus', 'ti_kendo', 'di_faith_gumus'],
  lodos: ['br_h4', 'ti_dh'], sis: ['br_h4', 'ti_spear_sari'],
};
/**
 * price: Coin. usd: örnek alınan gerçek bisikletin dolar fiyatı; yalnız sıra içindir, ekranda yazmaz. 1 Coin 1 dolardır (elliye yuvarlanır); ilk yedi bisiklet oyuna kolay başlansın diye
 * gerçeğinden ucuzdur. Pahalı bisiklet kendinden ucuz her bisikletten en az iki değerde 4 puan iyidir (tests/market.test.mjs). Seviye kilidi yok: kilit fiyattır (docs/devir/gorev-ekonomi.md).
 */
const B = (id, name, price, usd, desc, stats, geo, colors) => ({ slot: 'bike', id, name, price, usd, desc, stats, geo, colors, kit: KIT[id] });
export const ITEMS = [
  B('marti', 'Kubik Scope', 0, 1200, 'Short stairs and kerbs',
    { speed: 38, accel: 45, jump: 42, air: 45, susp: 25, agility: 60 }, { wheelR: 0.356, wheelbase: 1.17, hta: 65, travelF: 0.12, travelR: 0, fork: 'single', shock: false, bars: 0.78, rise: 0.03, stem: 0.045 }, { frame: '#5d6168', accent: '#c4bcb3', text: '#b9b0a7', fork: '#141518' }),
  B('yoruk', 'Ravine Zeno', 180, 1999, 'Long stairs, forest trails',
    { speed: 58, accel: 60, jump: 52, air: 50, susp: 44, agility: 66 }, { wheelR: 0.37, wheelbase: 1.215, hta: 64.5, travelF: 0.15, travelR: 0, fork: 'single', shock: false, bars: 0.79, rise: 0.025, stem: 0.04 }, { frame: '#8e9d75', accent: '#4b5147', text: '#4b5147', fork: '#17181a' }),
  B('kaya', 'Rockraider Street', 65, 1250, 'Kerbs, stairs, whole city',
    { speed: 48, accel: 64, jump: 60, air: 64, susp: 38, agility: 78 }, { wheelR: 0.3365, wheelbase: 1.09, hta: 65, travelF: 0.15, travelR: 0, fork: 'single', shock: false, bars: 0.74, rise: 0.016, stem: 0.04 }, { frame: '#26282b', accent: '#b8b8b3', text: '#b8b8b3', fork: '#0a0b0c' }),
  B('ari', 'Dartmoon Wasp', 350, 2300, 'Big fork, tough simple frame',
    { speed: 55, accel: 62, jump: 68, air: 70, susp: 55, agility: 72 }, { wheelR: 0.358, wheelbase: 1.2027, hta: 63, travelF: 0.18, travelR: 0, fork: 'single', shock: false, bars: 0.8, rise: 0.030, stem: 0.04 }, { frame: '#a4a7aa', accent: '#8d2f94', text: '#141518', fork: '#5e6267' }),
  B('keci', 'Ferrum Billy Goat', 550, 2325, 'Jumps, barspins, tailwhips',
    { speed: 46, accel: 62, jump: 70, air: 82, susp: 32, agility: 85 }, { wheelR: 0.338, wheelbase: 1.06, hta: 69, travelF: 0.1, travelR: 0, fork: 'single', shock: false, bars: 0.76, rise: 0.07, stem: 0.04 }, { frame: '#e8ecef', accent: '#f2560a', text: '#121214', fork: '#f2560a' }),
  B('cakal', 'Aspire Jackal 24', 850, 2500, 'Walls, rails, stair gaps',
    { speed: 42, accel: 74, jump: 80, air: 86, susp: 24, agility: 96 }, { wheelR: 0.31, wheelbase: 0.99, hta: 70.5, travelF: 0.08, travelR: 0, fork: 'single', shock: false, bars: 0.74, rise: 0.09, stem: 0.04 }, { frame: '#ffce0a', accent: '#141517', fork: '#17181a' }),
  B('sahin', 'Trax Recess', 5500, 5500, 'Park laps, big jumps',
    { speed: 80, accel: 66, jump: 84, air: 82, susp: 86, agility: 76 }, { wheelR: 0.374, wheelRr: 0.356, wheelbase: 1.262, hta: 63.5, travelF: 0.18, travelR: 0.18, fork: 'dual', forks: ['dh', 'enduro'], shock: true, bars: 0.8, rise: 0.03, stem: 0.05 }, { frame: '#121317', accent: '#8f95a3', fork: '#141517', text: '#dcdfe8' }),
  B('kartal', 'Ravine Newton', 2200, 3249, 'Big drops, roof to roof',
    { speed: 66, accel: 58, jump: 78, air: 74, susp: 82, agility: 68 }, { wheelR: 0.374, wheelRr: 0.356, wheelbase: 1.258, hta: 63.3, travelF: 0.19, travelR: 0.19, fork: 'single', forks: ['enduro', 'dh'], shock: true, bars: 0.8, rise: 0.025, stem: 0.04 }, { frame: '#111216', accent: '#8f95a3', fork: '#141517', text: '#c3c7cd' }),
  B('poyraz', 'DR Ibex', 4500, 4499, 'Pedal up, fly down',
    { speed: 80, accel: 84, jump: 70, air: 70, susp: 78, agility: 83 }, { wheelR: 0.374, wheelRr: 0.356, wheelbase: 1.254, hta: 64, travelF: 0.17, travelR: 0.167, disc: 0.203, fork: 'single', shock: true, bars: 0.8, rise: 0.035, stem: 0.04 }, { frame: '#26282b', accent: '#141517', text: '#dcdcd8', fork: '#121316' }),
  B('taklaci', 'DR Dirt Crush', 1300, 2600, 'Flips and tailwhips',
    { speed: 58, accel: 72, jump: 90, air: 94, susp: 58, agility: 90 }, { wheelR: 0.336, wheelbase: 1.08, hta: 69, travelF: 0.1, travelR: 0.1, fork: 'single', shock: true, bars: 0.78, rise: 0.055, stem: 0.045 }, { frame: '#0c0d0f', accent: '#e8622a', text: '#f5b53c', fork: '#17181a' }),
  B('firtina', 'DR Monday', 6400, 6394, 'Steep, rocky, race ready',
    { speed: 96, accel: 76, jump: 80, air: 74, susp: 98, agility: 72 }, { wheelR: 0.374, wheelRr: 0.356, wheelbase: 1.285, hta: 63, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true, bars: 0.8, rise: 0.042, stem: 0.05 }, { frame: '#efede3', accent: '#36373b', text: '#c6c2b5', fork: '#e8480c' }),
  B('kackar', 'Santa Luz Drifter', 9500, 9499, 'Light, goes anywhere',
    { speed: 92, accel: 94, jump: 84, air: 84, susp: 88, agility: 92 }, { wheelR: 0.374, wheelRr: 0.356, wheelbase: 1.262, hta: 63.8, travelF: 0.17, travelR: 0.165, fork: 'single', shock: true, bars: 0.8, rise: 0.035, stem: 0.04 }, { frame: '#9c1407', accent: '#17181b', text: '#ece0c4', fork: '#141518' }),
  B('kasirga', 'Santa Luz V12', 8900, 8899, 'Fastest on race day',
    { speed: 99, accel: 80, jump: 86, air: 80, susp: 99, agility: 78 }, { wheelR: 0.374, wheelRr: 0.356, wheelbase: 1.293, hta: 63.4, travelF: 0.203, travelR: 0.208, fork: 'dual', shock: true, bars: 0.8, rise: 0.025, stem: 0.05 }, { frame: '#3f4703', accent: '#e9ff17', text: '#e9ff17', fork: '#17181a' }),
  B('boran', 'Radion Loop', 3950, 3958, 'Big wheels, rough ground',
    { speed: 83, accel: 80, jump: 75, air: 73, susp: 79, agility: 78 }, { wheelR: 0.374, wheelbase: 1.278, hta: 63.5, travelF: 0.17, travelR: 0.17, disc: 0.203, fork: 'single', shock: true, bars: 0.8, rise: 0.025, stem: 0.04 }, { frame: '#77787a', accent: '#141517', text: '#221e21', fork: '#141518' }),
  B('devran', 'Gigant Rein', 6800, 6800, 'Climbs well, descends better',
    { speed: 85, accel: 84, jump: 74, air: 72, susp: 80, agility: 84 }, { wheelR: 0.374, wheelRr: 0.349, wheelbase: 1.247, hta: 63.9, travelF: 0.17, travelR: 0.16, disc: 0.22, fork: 'single', shock: true, bars: 0.8, rise: 0.025, stem: 0.04 }, { frame: '#c6c6cf', accent: '#262421', text: '#e6e6ee', fork: '#141517' }),
  B('lodos', 'Skott Rambler', 5850, 5899, 'Low, long, never nervous',
    { speed: 92, accel: 73, jump: 76, air: 72, susp: 96, agility: 71 }, { wheelR: 0.374, wheelRr: 0.374, wheelbase: 1.253, hta: 62.4, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true, bars: 0.8, rise: 0.038, stem: 0.05 }, { frame: '#ffb905', accent: '#141517', fork: '#17181a', text: '#dd9c00' }),
  B('sis', 'Zerone G4', 7350, 7329, 'High pivot, hidden gears',
    { speed: 95, accel: 82, jump: 82, air: 76, susp: 98, agility: 78 }, { wheelR: 0.374, wheelRr: 0.356, wheelbase: 1.275, hta: 62.7, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true, bars: 0.8, rise: 0.04, stem: 0.05 }, { frame: '#d3d7db', accent: '#141517', fork: '#17181a', text: '#141517' }),
  B('yaman', 'Commensal FRX', 5900, 5900, 'Built for huge drops',
    { speed: 84, accel: 72, jump: 92, air: 86, susp: 95, agility: 70 }, { wheelR: 0.374, wheelRr: 0.374, wheelbase: 1.3207, hta: 63.4, travelF: 0.203, travelR: 0.18, fork: 'dual', shock: true, bars: 0.8, rise: 0.042, stem: 0.05 }, { frame: '#e8edf1', accent: '#17181b', text: '#17181b', fork: '#f04a10' }),
  B('ida', 'Kubik 220', 6350, 6356, 'Race bike for steep tracks',
    { speed: 90, accel: 76, jump: 80, air: 76, susp: 94, agility: 76 }, { wheelR: 0.37, wheelRr: 0.352, wheelbase: 1.29, hta: 63, travelF: 0.203, travelR: 0.208, fork: 'dual', shock: true, bars: 0.8, rise: 0.038, stem: 0.05 }, { frame: '#314959', accent: '#17181c', fork: '#c9a03c', text: '#c9d2d6' }),

  ...PARTS,
  ...EXTRAS,

  // hat: 'cap' siperli şapka (yoksa bere). motif: kask deseni 'dalga' | 'simsek' | 'yaris' (yoksa düz kuşak); brand: yandaki yazı
  // style: 'none' başı açık + bere/şapka, 'half' yarım kask, 'full' full face; model: kaskın kalıbı (gear/kask.js, kaskb.js, kaskc.js); tones: bölge renkleri; guard: düşme toleransı katkısı
  { slot: 'helmet', id: 'he_transit', name: 'Chime Transit Coast White', price: 0, desc: 'Light full face, every day', style: 'full', model: 'transit', guard: 8, colors: ['#f4f2ec', '#1747a6'] },
  { slot: 'helmet', id: 'he_mahalle', name: 'Rox Swiftframe Junior', price: 0, desc: 'Light, for the first rides', style: 'half', model: 'hiz', guard: 0, colors: ['#f6f4ee', '#1747a6'], tones: { shellE: '#1747a6', vida: '#ff5410' }, bitis: { shellB: 'saten', shellE: 'parlak' } },
  { slot: 'helmet', id: 'he_bere', name: 'Rox Beanie Navy', price: 0, desc: 'Warm, no protection', style: 'none', guard: 0, colors: ['#33475b', '#e9e2d0'] },
  { slot: 'helmet', id: 'he_bere_kor', name: 'Rox Beanie Rust', price: 120, desc: 'Warm, no protection', style: 'none', guard: 0, colors: ['#c8502b', '#2a2d31'] },
  { slot: 'helmet', id: 'he_sapka', name: 'Rox Cap Blue', price: 180, desc: 'Stops the sun, not rocks', style: 'none', hat: 'cap', guard: 0, colors: ['#1747a6', '#fbf7ee'] },
  { slot: 'helmet', id: 'he_sapka_siyah', name: 'Rox Cap Black', price: 180, desc: 'Stops the sun, not rocks', style: 'none', hat: 'cap', guard: 0, colors: ['#1f2125', '#d8a62a'] },
  { slot: 'helmet', id: 'he_lc_siyah', name: 'Chime Local Matte Black', price: 250, desc: 'Round shell, street and dirt', style: 'half', model: 'mahalle', guard: 5, colors: ['#1c1e22', '#1c1e22', '#ff5a1f'] },
  { slot: 'helmet', id: 'he_lc_nane', name: 'Chime Local Mint Cream', price: 300, desc: 'Round shell, street and dirt', style: 'half', model: 'mahalle', guard: 5, colors: ['#7fd8c0', '#f3efe2', '#ff5a3c'], tones: { shellE: '#7fd8c0', yazi: '#1f4f47' } },
  { slot: 'helmet', id: 'he_lc_mercan', name: 'Chime Local Coral Navy', price: 300, desc: 'Round shell, street and dirt', style: 'half', model: 'mahalle', guard: 5, colors: ['#ff5b45', '#1c2b4a', '#ffd24a'] },
  { slot: 'helmet', id: 'he_lc_leylak', name: 'Chime Local Lilac Pop', price: 400, desc: 'Round shell, street and dirt', style: 'half', model: 'mahalle', guard: 5, colors: ['#a98bf0', '#2a1f4d', '#e4ff3a'], tones: { shellE: '#e4ff3a' }, bitis: { shell: 'saten' } },
  { slot: 'helmet', id: 'he_yarim', name: 'Rox Swiftframe Sand', price: 700, desc: 'Open face, deep back', style: 'half', model: 'hiz', guard: 8, colors: ['#d8c49a', '#23262b'], tones: { shellD: '#efe6d2', vida: '#ff5410' }, bitis: { shell: 'saten' } },
  // açık kask boyası: colors [ön kabuk, ikinci renk]; tones ve bitis bölge bölge değiştirir (gear/kaskc.js)
  { slot: 'helmet', id: 'he_yarim_kor', name: 'Rox Swiftframe Orange', price: 700, desc: 'Open face, deep back', style: 'half', model: 'hiz', guard: 8, colors: ['#ff5410', '#191b1f'], tones: { shellD: '#f5f3ec' } },
  { slot: 'helmet', id: 'he_yarim_siyah', name: 'Rox Swiftframe Black', price: 850, desc: 'Open face, deep back', style: 'half', model: 'hiz', guard: 9, colors: ['#1b1d21', '#1b1d21'], tones: { shellD: '#30343b', vida: '#dcf01a', yazi: '#dcf01a', amblem: '#dcf01a' }, bitis: { shell: 'saten', shellD: 'saten' } },
  { slot: 'helmet', id: 'he_hiz_beyaz', name: 'Rox Swiftframe White', price: 850, desc: 'Open face, deep back', style: 'half', model: 'hiz', guard: 9, colors: ['#f6f4ee', '#11a7b8'], tones: { shellE: '#f6f4ee', vida: '#11a7b8' }, bitis: { shellB: 'saten' } },
  { slot: 'helmet', id: 'he_hiz_yaris', name: 'Rox Swiftframe Race Team', price: 1100, desc: 'Open face, deep back', style: 'half', model: 'hiz', guard: 9, colors: ['#1238d8', '#f7f6f2'], tones: { shellD: '#ff2f6d', shellE: '#dff21c', vida: '#ff2f6d' }, bitis: { shellB: 'parlak', shellE: 'parlak' }, level: 2 },
  { slot: 'helmet', id: 'he_vg_gece', name: 'Smythe Vanguard Black Lime', price: 1300, desc: 'Deep trail helmet, honeycomb core', style: 'half', model: 'onsoz', guard: 11, colors: ['#1d1f23', '#1d1f23', '#c6ff1f'], tones: { shellD: '#2b2e34', shellE: '#17191c' } },
  { slot: 'helmet', id: 'he_vg_beyaz', name: 'Smythe Vanguard Cloud White', price: 1300, desc: 'Deep trail helmet, honeycomb core', style: 'half', model: 'onsoz', guard: 11, colors: ['#f4f3ee', '#2a3140', '#16d5ea'], tones: { shellD: '#dfe5ea' } },
  { slot: 'helmet', id: 'he_vg_kor', name: 'Smythe Vanguard Burnt Orange', price: 1400, desc: 'Deep trail helmet, honeycomb core', style: 'half', model: 'onsoz', guard: 11, colors: ['#f2521b', '#23262b', '#ffc21f'], tones: { shellE: '#23262b' } },
  { slot: 'helmet', id: 'he_vg_mor', name: 'Smythe Vanguard Violet Rush', price: 1600, desc: 'Deep trail helmet, honeycomb core', style: 'half', model: 'onsoz', guard: 11, colors: ['#5a2be0', '#ff3d8b', '#e2ff2a'], tones: { shellD: '#ff3d8b', shellE: '#5a2be0' }, bitis: { shell: 'sedef', shellD: 'parlak', shellB: 'parlak', shellE: 'sedef' }, level: 3 },
  { slot: 'helmet', id: 'he_transit_gece', name: 'Chime Transit Matte Black', price: 900, desc: 'Light full face, every day', style: 'full', model: 'transit', guard: 8, colors: ['#1c1e22', '#8d949e'] },
  { slot: 'helmet', id: 'he_transit_kor', name: 'Chime Transit Ember Orange', price: 950, desc: 'Light full face, every day', style: 'full', model: 'transit', guard: 8, colors: ['#ff5a1f', '#15161a'] },
  { slot: 'helmet', id: 'he_transit_retro', name: 'Chime Transit Retro Sunset', price: 1400, desc: 'Light full face, every day', style: 'full', model: 'transit', guard: 8, colors: ['#ffc91f', '#4a1fb8'] },
  { slot: 'helmet', id: 'he_ff', name: 'Smythe Trunkline Black Ember', price: 2600, desc: 'Light full face, honeycomb core', style: 'full', model: 'anayol', guard: 18, colors: ['#1b1d21', '#ff5a1f'] },
  { slot: 'helmet', id: 'he_ff2', name: 'Smythe Trunkline Arctic White', price: 2900, desc: 'Light full face, honeycomb core', style: 'full', model: 'anayol', guard: 18, colors: ['#f1efe8', '#1d4fd8'] },
  { slot: 'helmet', id: 'he_tr_cam', name: 'Smythe Trunkline Pine Green', price: 2900, desc: 'Light full face, honeycomb core', style: 'full', model: 'anayol', guard: 18, colors: ['#2f7d5b', '#d7ff2e'] },
  { slot: 'helmet', id: 'he_tr_alev', name: 'Smythe Trunkline Flare Pink', price: 3200, desc: 'Light full face, honeycomb core', style: 'full', model: 'anayol', guard: 18, colors: ['#ff2e63', '#ffd21f'] },
  { slot: 'helmet', id: 'he_of_grafit', name: 'Rox Openframe Graphite', price: 2800, desc: 'Enduro full face, wide vents', style: 'full', model: 'acik', guard: 18, colors: ['#40454d', '#ff5a1f'] },
  { slot: 'helmet', id: 'he_of_buz', name: 'Rox Openframe Ice Teal', price: 2900, desc: 'Enduro full face, wide vents', style: 'full', model: 'acik', guard: 18, colors: ['#f4f2ec', '#17c3bd'] },
  { slot: 'helmet', id: 'he_of_kum', name: 'Rox Openframe Desert Sand', price: 2900, desc: 'Enduro full face, wide vents', style: 'full', model: 'acik', guard: 18, colors: ['#d9c39a', '#3d4632'] },
  { slot: 'helmet', id: 'he_of_volt', name: 'Rox Openframe Volt Red', price: 3200, desc: 'Enduro full face, wide vents', style: 'full', model: 'acik', guard: 18, colors: ['#ff3d1a', '#e4ff1f'] },
  { slot: 'helmet', id: 'he_d5_beyaz', name: 'LT Design D5 Polar White', price: 3300, desc: 'Race full face, long visor', style: 'full', model: 'd4', guard: 18, colors: ['#f4f2ec', '#e8242e'] },
  { slot: 'helmet', id: 'he_ff_dalga', name: 'LT Design D5 Lagoon', price: 3300, desc: 'Race full face, long visor', style: 'full', model: 'd4', guard: 18, colors: ['#0d5c73', '#19d3c5'] },
  { slot: 'helmet', id: 'he_d5_gece', name: 'LT Design D5 Stealth Black', price: 3400, desc: 'Race full face, long visor', style: 'full', model: 'd4', guard: 18, colors: ['#15161a', '#d6a53a'] },
  { slot: 'helmet', id: 'he_ff_limon', name: 'LT Design D5 Acid Lime', price: 3600, desc: 'Race full face, long visor', style: 'full', model: 'd4', guard: 18, colors: ['#e6ff1a', '#6a2bff'] },
  // Rox Rampart: colors [arka yarı, ön yarı, amblem]; tones bölge rengi, finish [arka, ön] cila, carbon örgüsü görünen bölgeler (src/models/gear/kask.js)
  { slot: 'helmet', id: 'he_dh', name: 'Rox Rampart, Ghost', price: 6400, desc: 'Downhill full face, long visor', style: 'full', model: 'rampa', guard: 26, colors: ['#e6e8ec', '#34363b', '#1fd04e'], level: 5 },
  { slot: 'helmet', id: 'he_dh_kor', name: 'Rox Rampart, Ember', price: 6600, desc: 'Downhill full face, long visor', style: 'full', model: 'rampa', guard: 26, colors: ['#f2571a', '#1b1c20', '#ffffff'], finish: ['parlak', 'mat'], level: 5 },
  { slot: 'helmet', id: 'he_dh_yaris', name: 'Rox Rampart, Factory', price: 6900, desc: 'Race paint, long visor', style: 'full', model: 'rampa', guard: 26, colors: ['#1450c8', '#f3f5f8', '#ff3b22'], tones: { shellD: '#ff3b22', shellF: '#1450c8' }, finish: ['parlak', 'parlak'], level: 5 },
  { slot: 'helmet', id: 'he_dh_begonvil', name: 'Rox Rampart, Blossom', price: 7300, desc: 'Downhill full face, long visor', style: 'full', model: 'rampa', guard: 27, colors: ['#ec1f86', '#211a2c', '#ffe14a'], finish: ['parlak', 'mat'], level: 6 },
  { slot: 'helmet', id: 'he_karbon', name: 'Rox Rampart Carbon, Stealth', price: 12500, desc: 'Carbon shell, the strongest', style: 'full', model: 'rampa', guard: 34, colors: ['#1d1e22', '#17181b', '#e0ad32'], carbon: ['shell', 'shellD'], finish: ['parlak', 'mat'], level: 8 },
  { slot: 'helmet', id: 'he_karbon_deniz', name: 'Rox Rampart Carbon, Lagoon', price: 13500, desc: 'Carbon shell, the strongest', style: 'full', model: 'rampa', guard: 34, colors: ['#1d1e22', '#0fb5bd', '#ffffff'], carbon: ['shell'], tones: { shellD: '#0fb5bd' }, finish: ['parlak', 'parlak'], level: 9 },

  // Gözlükler: frame çerçeve, arm kol ve burun siperi, accent küçük parçalar, lens [ana renk, yandan bakınca beliren renk], strap [zemin, yazı, vurgu] (src/models/gear/gozluk.js)
  { slot: 'goggles', id: 'go_yok', name: 'No goggles', price: 0, style: 'none' },
  { slot: 'goggles', id: 'go_seffaf', name: '99% Racecrew, Clear', price: 0, desc: 'Clear lens, nose guard', style: 'goggle', model: 'yaris', clear: true, frame: '#1a1c20', arm: '#1a1c20', accent: '#ff5a1a', lens: ['#dcebf0', '#ffffff'], strap: ['#17181c', '#f6f6f4', '#ff5a1a'] },
  { slot: 'goggles', id: 'go_turuncu', name: '99% Racecrew, Tangerine', price: 900, desc: 'Mirror lens, nose guard', style: 'goggle', model: 'yaris', frame: '#f3f3f0', arm: '#ff5a12', accent: '#17181c', lens: ['#ff3d14', '#ffc21a'], strap: ['#f3f3f0', '#17181c', '#ff5a12'] },
  { slot: 'goggles', id: 'go_limon', name: '99% Racecrew, Acid', price: 1000, desc: 'Mirror lens, nose guard', style: 'goggle', model: 'yaris', frame: '#17181c', arm: '#d8f21c', accent: '#17181c', lens: ['#12a66a', '#d6ee2a'], strap: ['#d8f21c', '#17181c', '#17181c'] },
  { slot: 'goggles', id: 'go_begonvil', name: '99% Racecrew, Blossom', price: 1100, desc: 'Mirror lens, nose guard', style: 'goggle', model: 'yaris', frame: '#2a1b46', arm: '#ff3d94', accent: '#19d3c5', lens: ['#e02a8a', '#7a3cff'], strap: ['#2a1b46', '#ffffff', '#ff3d94'] },
  { slot: 'goggles', id: 'go_kor', name: '99% Racecrew, Ember', price: 1100, desc: 'Mirror lens, nose guard', style: 'goggle', model: 'yaris', frame: '#17181c', arm: '#f2621a', accent: '#f2621a', lens: ['#f04a10', '#ffb03a'], strap: ['#f2621a', '#17181c', '#17181c'] },
  { slot: 'goggles', id: 'go_duman', name: 'Knott Outlook, Smoke', price: 1200, desc: 'Big lens, quick change', style: 'goggle', model: 'ufuk', frame: '#1b1d21', arm: '#1b1d21', accent: '#ffd400', lens: ['#5d6670', '#c4ccd4'], strap: ['#1b1d21', '#f4f4f2', '#ffd400'] },
  { slot: 'goggles', id: 'go_kara', name: 'Knott Outlook, Blackout', price: 1300, desc: 'Big lens, quick change', style: 'goggle', model: 'ufuk', frame: '#17181b', arm: '#17181b', accent: '#2b2e33', lens: ['#2b2f36', '#6d7680'], strap: ['#17181b', '#8d939b', '#33363c'] },
  { slot: 'goggles', id: 'go_buzul', name: 'Knott Outlook, Glacier', price: 1400, desc: 'Big lens, quick change', style: 'goggle', model: 'ufuk', frame: '#f2f4f5', arm: '#f2f4f5', accent: '#0fb5c9', lens: ['#1c9fd8', '#7ff0dc'], strap: ['#f2f4f5', '#0d3a63', '#0fb5c9'] },
  { slot: 'goggles', id: 'go_yanardag', name: 'Knott Outlook, Volcano', price: 1500, desc: 'Big lens, quick change', style: 'goggle', model: 'ufuk', frame: '#c4161f', arm: '#17181c', accent: '#ffffff', lens: ['#d8241c', '#ff9a2a'], strap: ['#c4161f', '#ffffff', '#17181c'] },
  { slot: 'goggles', id: 'go_acik', name: '99% Armeda, Clear', price: 1600, desc: 'Frameless clear lens', style: 'goggle', model: 'armeda', clear: true, frame: '#eef0f1', arm: '#eef0f1', accent: '#1450c8', lens: ['#dcebf0', '#ffffff'], strap: ['#eef0f1', '#1450c8', '#ff3b22'] },
  { slot: 'goggles', id: 'go_mavi', name: '99% Armeda, Ocean', price: 1700, desc: 'Frameless mirror lens', style: 'goggle', model: 'armeda', frame: '#17181c', arm: '#17181c', accent: '#1f6fe5', lens: ['#1668e0', '#18d6c0'], strap: ['#17181c', '#ffffff', '#1f6fe5'] },
  { slot: 'goggles', id: 'go_altin', name: '99% Armeda, Gold', price: 1900, desc: 'Frameless mirror lens', style: 'goggle', model: 'armeda', frame: '#17181c', arm: '#17181c', accent: '#e0a526', lens: ['#d9951a', '#fff0a0'], strap: ['#f3f2ec', '#17181c', '#e0a526'] },
  { slot: 'goggles', id: 'go_gumus', name: '99% Armeda, Silver', price: 1900, desc: 'Frameless mirror lens', style: 'goggle', model: 'armeda', frame: '#f1f1ee', arm: '#f1f1ee', accent: '#aeb4ba', lens: ['#a9b3bd', '#f2f6f9'], strap: ['#f1f1ee', '#17181c', '#aeb4ba'] },
  { slot: 'goggles', id: 'go_mor', name: '99% Armeda, Violet', price: 1900, desc: 'Frameless mirror lens', style: 'goggle', model: 'armeda', frame: '#1d1b26', arm: '#6a35d0', accent: '#b48cff', lens: ['#6a2be0', '#ff5ad0'], strap: ['#6a35d0', '#ffffff', '#1d1b26'] },
  { slot: 'goggles', id: 'go_alev', name: '99% Armeda, Ember', price: 2100, desc: 'Frameless mirror lens', style: 'goggle', model: 'armeda', frame: '#ff4a1c', arm: '#ff4a1c', accent: '#17181c', lens: ['#e8301a', '#b03cff'], strap: ['#ff4a1c', '#ffffff', '#17181c'] },

  // Aksiyon kameraları: yalnız tam kaska takılır, sürüşü değiştirmez (models/gear/aksiyon.js, game/kask-kayit.js). price: örnek alınan cihazın gerçek dolar fiyatı. colors: [gövde, ön yüz, mercek çerçevesi]; yazi: öndeki ad, alt: [yazı, x, y, boy] mm, yan: yandaki iki satır, halka: merceğin çevresindeki iki yazı
  { slot: 'camera', id: 'ca_yok', name: 'No camera', price: 0, style: 'none' },
  { slot: 'camera', id: 'ca_nano', name: 'DGI Pebble', price: 300, desc: 'Tiny and light, plain picture', style: 'cam', model: 'nano', colors: ['#3b3e44', '#34373c', '#17181b'], yazi: 'DGI', ink: '#d6d9dd', halka: ['ULTRA WIDE 143', 'F2.8'] },
  { slot: 'camera', id: 'ca_osmo', name: 'DGI Osmo Act 5', price: 350, desc: 'Level horizon, soft film colours', style: 'cam', model: 'osmo', colors: ['#3d4046', '#33363b', '#141518'], yazi: 'DGI', ink: '#dfe2e6', yan: ['ACT 5', '4K 120'], halka: ['ULTRA WIDE 155', 'F2.8'] },
  { slot: 'camera', id: 'ca_osmo6', name: 'DGI Act 6', price: 380, desc: 'Level horizon, bright at night', style: 'cam', model: 'osmo6', colors: ['#232529', '#1c1e21', '#0e0f11'], yazi: 'DGI', ink: '#dfe2e6', yan: ['ACT 6', '4K 120'], halka: ['ULTRA WIDE 155', 'F2.0 - 4.0'] },
  { slot: 'camera', id: 'ca_mini', name: 'Instant 360 Mini', price: 400, desc: 'Every step shakes, old film', style: 'cam', model: 'mini', colors: ['#dfdfdc', '#dfdfdc', '#141518'], yazi: 'INSTANT', ink: '#8b9097', halka: ['ULTRA WIDE', '4K'] },
  { slot: 'camera', id: 'ca_hero12', name: 'Goride Hero 12 White', price: 400, desc: 'Warm colours, round wide picture', style: 'cam', model: 'hero', colors: ['#d9dcdf', '#d2d5d9', '#121316'], yazi: 'GORIDE', ink: '#24272c', ink2: '#2a62c9', yan: ['HERO 12', 'WHITE'], halka: ['HYPER WIDE 156', '5.3K F2.5'], vurgu: '#d8281f' },
  { slot: 'camera', id: 'ca_hero13', name: 'Goride Hero 13', price: 400, desc: 'Warm colours, round wide picture', style: 'cam', model: 'hero', colors: ['#1b1d21', '#15171a', '#0c0d0f'], yazi: 'GORIDE', ink: '#e9ebee', ink2: '#5b9bff', yan: ['HERO 13', 'BLACK'], halka: ['HYPER WIDE 156', '5.3K F2.5'], vurgu: '#d8281f' },
  { slot: 'camera', id: 'ca_ace', name: 'Instant 360 Ace', price: 400, desc: 'Straight lines, true colours', style: 'cam', model: 'ace', colors: ['#1c1e21', '#151719', '#111215'], yazi: 'INSTANT 360', ink: '#e9ebee', yan: ['ACE', '8K 30'], halka: ['ULTRA WIDE 157', 'F2.6 ASPH'], vurgu: '#e0391f' },
  { slot: 'camera', id: 'ca_ultra', name: 'Instant 360 Puck', price: 450, desc: 'The smoothest picture, vivid colours', style: 'cam', model: 'ultra', colors: ['#dfdfdc', '#dfdfdc', '#141518'], yazi: 'INSTANT', ink: '#8b9097', halka: ['ULTRA WIDE 156', '4K 60'] },
  { slot: 'camera', id: 'ca_x5', name: 'Instant 360 Twin', price: 550, desc: 'Films you from behind', style: 'cam', model: 'yuvar', colors: ['#1d1f22', '#17191b', '#0f1012'], yazi: 'INSTANT', ink: '#dfe2e6', alt: ['TWIN', 0, 7.6, 2.8], vurgu: '#d8281f' },
  { slot: 'camera', id: 'ca_vizyon', name: 'Goride Vision One', price: 700, desc: 'The widest and sharpest picture', style: 'cam', model: 'vizyon', colors: ['#17181b', '#121315', '#0a0b0c'], yazi: 'GORIDE', ink: '#e9ebee', ink2: '#e9ebee', yan: ['VISION ONE', '8K 60'], halka: ['HYPER WIDE 159', '8K F2.8'], vurgu: '#d8281f' },
  // style: 'none' | 'vest' (forma altı ince yelek) | 'chest' (forma üstü sert göğüslük) | 'suit' (omuz+dirsek dahil)
  { slot: 'armor', id: 'ar_yok', name: 'Göğüslüksüz', price: 0, style: 'none', guard: 0 },
  { slot: 'armor', id: 'ar_yelek', name: 'İnce yelek', price: 1100, desc: 'Köpük dolgu, forma altına', style: 'vest', guard: 10, colors: ['#26292e', '#5a6068'] },
  { slot: 'armor', id: 'ar_gogus', name: 'Kalkan', price: 3400, desc: 'Göğüs ve sırt plakası', style: 'chest', guard: 20, colors: ['#1d2024', '#d9532c'] },
  { slot: 'armor', id: 'ar_beyaz', name: 'Kalkan beyaz', price: 3600, desc: 'Göğüs ve sırt plakası', style: 'chest', guard: 20, colors: ['#f0ede4', '#1773b8'] },
  { slot: 'armor', id: 'ar_kor', name: 'Kalkan Kor', price: 3600, desc: 'Göğüs ve sırt plakası', style: 'chest', guard: 20, colors: ['#d9532c', '#17181a'] },
  { slot: 'armor', id: 'ar_pro', name: 'Kalkan Pro', price: 5400, desc: 'Kalın plaka, hava alır', style: 'chest', guard: 25, colors: ['#12a0a8', '#fbf7ee'], level: 4 },
  { slot: 'armor', id: 'ar_zirh', name: 'Tam zırh', price: 7800, desc: 'Göğüs, sırt, omuz, dirsek', style: 'suit', guard: 32, colors: ['#17181a', '#c9ccd0'], level: 6 },
  { slot: 'armor', id: 'ar_zirh_beyaz', name: 'Tam zırh beyaz', price: 8200, desc: 'Göğüs, sırt, omuz, dirsek', style: 'suit', guard: 32, colors: ['#efece3', '#c8502b'], level: 6 },

  { slot: 'pads', id: 'pa_yok', name: 'No knee pads', price: 0, style: 'none', guard: 0 },
  { slot: 'pads', id: 'pa_yumusak', name: 'Vulpa Trail Sleeve', price: 650, desc: 'Soft foam, light', style: 'soft', guard: 6, colors: ['#23262b', '#4d535a'] },
  { slot: 'pads', id: 'pa_sert', name: 'Vulpa Long Guard Black', price: 1900, desc: 'Knee and shin plates', style: 'hard', guard: 12, colors: ['#1a1c1f', '#d9532c'] },
  { slot: 'pads', id: 'pa_beyaz', name: 'Vulpa Long Guard White', price: 2000, desc: 'Knee and shin plates', style: 'hard', guard: 12, colors: ['#efece3', '#1773b8'] },
  // elbow: dirseklik de gelir, kolun üstüne takılır
  { slot: 'pads', id: 'pa_vk_siyah', name: 'Vulpa Enduro Set Black', price: 2500, desc: 'Knees, shins and elbows', style: 'hard', elbow: true, guard: 14, colors: ['#17181b', '#3a3e45'] },
  { slot: 'pads', id: 'pa_vk_gumus', name: 'Vulpa Enduro Set White Silver', price: 2500, desc: 'Knees, shins and elbows', style: 'hard', elbow: true, guard: 14, colors: ['#f1f1ee', '#aeb4ba'] },
  { slot: 'pads', id: 'pa_vk_kor', name: 'Vulpa Enduro Set Orange', price: 2500, desc: 'Knees, shins and elbows', style: 'hard', elbow: true, guard: 14, colors: ['#f2621a', '#17181b'] },
  { slot: 'pads', id: 'pa_vk_mavi', name: 'Vulpa Enduro Set Blue', price: 2500, desc: 'Knees, shins and elbows', style: 'hard', elbow: true, guard: 14, colors: ['#1f62d8', '#f1f1ee'] },
  { slot: 'pads', id: 'pa_vk_limon', name: 'Vulpa Enduro Set Lime', price: 2500, desc: 'Knees, shins and elbows', style: 'hard', elbow: true, guard: 14, colors: ['#17181b', '#b4e61e'] },
  { slot: 'pads', id: 'pa_vk_mor', name: 'Vulpa Enduro Set Violet', price: 2500, desc: 'Knees, shins and elbows', style: 'hard', elbow: true, guard: 14, colors: ['#6a35d0', '#17181b'] },

  // pattern: 'plain' | 'raglan' | 'stripe' | 'fade' | 'block' | 'logo'; sleeve 'short'|'long'; print: göğüs yazısı, no: sırt numarası (yoksa STEPDOWN / 34)
  // Oyuncu ekranda hep sırtından görünür: bedava forma da kasabanın taş ve sıva renklerinden (#b9b3a4 dolayı) uzak iki büyük renk taşır.
  { slot: 'jersey', id: 'je_tisort', name: 'Stepdown T-shirt', price: 0, sleeve: 'short', pattern: 'raglan', no: '7', colors: ['#f7b718', '#1747a6'] },
  { slot: 'jersey', id: 'je_simit', name: 'Bakery T-shirt', price: 250, sleeve: 'short', pattern: 'plain', print: ['FRESH', 'BREAD'], colors: ['#f3ead6', '#c8502b'] },
  { slot: 'jersey', id: 'je_koyu', name: 'Garage T-shirt', price: 250, sleeve: 'short', pattern: 'plain', print: ['GARAGE', '48'], colors: ['#24262b', '#c9c2b0'] },
  { slot: 'jersey', id: 'je_cizgi', name: 'Sailor stripes', price: 450, sleeve: 'long', pattern: 'stripe', colors: ['#f3efe4', '#1c3f73'] },
  { slot: 'jersey', id: 'je_kiremit', name: 'Terracotta stripes', price: 450, sleeve: 'long', pattern: 'stripe', print: 'COAST', colors: ['#f0e4cc', '#b9472a'] },
  { slot: 'jersey', id: 'je_korfez', name: 'Lagoon jersey', price: 1200, sleeve: 'long', pattern: 'fade', colors: ['#17a0a8', '#0d3f66'] },
  { slot: 'jersey', id: 'je_kor', name: 'Ember jersey', price: 1200, sleeve: 'long', pattern: 'block', colors: ['#e4572a', '#1c1e22'] },
  { slot: 'jersey', id: 'je_gunbatimi', name: 'Sunset jersey', price: 1300, sleeve: 'long', pattern: 'fade', print: 'COAST', no: '09', colors: ['#ffb63c', '#c2362b'] },
  { slot: 'jersey', id: 'je_zeytin', name: 'Olive jersey', price: 1300, sleeve: 'long', pattern: 'block', print: 'TERRACE', no: '10', colors: ['#7d8c3c', '#2a3324'] },
  { slot: 'jersey', id: 'je_begonvil', name: 'Blossom jersey', price: 1400, sleeve: 'long', pattern: 'fade', print: 'BLOSSOM', no: '07', colors: ['#e0508f', '#4b1f5c'] },
  { slot: 'jersey', id: 'je_emaye', name: 'Enamel jersey', price: 1500, sleeve: 'long', pattern: 'logo', print: 'COAST', no: '48', colors: ['#1747a6', '#fbf7ee'] },
  { slot: 'jersey', id: 'je_junior', name: 'Stepdown jersey', price: 2200, sleeve: 'long', pattern: 'logo', colors: ['#f2c230', '#17181a'], level: 3 },
  { slot: 'jersey', id: 'je_siyah', name: 'Midnight jersey', price: 1500, sleeve: 'long', pattern: 'logo', colors: ['#1a1c20', '#e9e2d0'] },
  { slot: 'jersey', id: 'je_at_siyah', name: 'Rox Attack Blackout', price: 1700, sleeve: 'long', pattern: 'atak', no: '13', colors: ['#17181b', '#2b2e34'], accent: '#50555d' },
  { slot: 'jersey', id: 'je_at_gumus', name: 'Rox Attack White Silver', price: 1700, sleeve: 'long', pattern: 'atak', no: '01', colors: ['#f1f1ee', '#b3b8bd'], accent: '#17181b' },
  { slot: 'jersey', id: 'je_at_kor', name: 'Rox Attack Orange', price: 1700, sleeve: 'long', pattern: 'atak', no: '27', colors: ['#f2621a', '#17181b'], accent: '#f1f1ee' },
  { slot: 'jersey', id: 'je_at_limon', name: 'Rox Attack Lime', price: 1700, sleeve: 'long', pattern: 'atak', no: '55', colors: ['#17181b', '#b4e61e'], accent: '#f1f1ee' },
  { slot: 'jersey', id: 'je_co_mavi', name: '99% Core Blue', price: 1500, sleeve: 'long', pattern: 'cevron', no: '22', colors: ['#1f62d8', '#10203f'] },
  { slot: 'jersey', id: 'je_co_mor', name: '99% Core Violet', price: 1500, sleeve: 'long', pattern: 'cevron', no: '88', colors: ['#6a35d0', '#1a1524'] },
  { slot: 'jersey', id: 'je_co_kor', name: '99% Core Orange Tee', price: 900, sleeve: 'short', pattern: 'cevron', no: '27', colors: ['#f2621a', '#17181b'] },
  { slot: 'jersey', id: 'je_co_siyah', name: '99% Core Black Tee', price: 900, sleeve: 'short', pattern: 'cevron', no: '13', colors: ['#17181b', '#3a3e45'] },

  { slot: 'pants', id: 'pt_junior', name: 'Striped shorts', price: 0, style: 'short', stripe: true, colors: ['#1c2a47', '#ff6a1f'] },
  { slot: 'pants', id: 'pt_kot', name: 'Jeans', price: 0, style: 'jean', colors: ['#4a648a', '#384d6c'] },
  { slot: 'pants', id: 'pt_kot_siyah', name: 'Black jeans', price: 350, style: 'jean', colors: ['#2e3036', '#1d1e22'] },
  { slot: 'pants', id: 'pt_sort', name: 'Baggy shorts', price: 500, style: 'short', colors: ['#54503f', '#3b382c'] },
  { slot: 'pants', id: 'pt_sort_mavi', name: 'Navy shorts', price: 550, style: 'short', colors: ['#22344f', '#d9532c'] },
  { slot: 'pants', id: 'pt_dh', name: 'Black DH trousers', price: 1500, style: 'dh', colors: ['#1d1f23', '#e9e2d0'] },
  { slot: 'pants', id: 'pt_kor', name: 'Ember DH trousers', price: 1700, style: 'dh', colors: ['#e4572a', '#1c1e22'] },
  { slot: 'pants', id: 'pt_beyaz', name: 'White DH trousers', price: 1700, style: 'dh', colors: ['#ece8dd', '#1773b8'] },
  { slot: 'pants', id: 'pt_mavi', name: 'Blue DH trousers', price: 1700, style: 'dh', colors: ['#1a4590', '#fbf7ee'] },
  { slot: 'pants', id: 'pt_gri', name: 'Grey DH trousers', price: 1700, style: 'dh', colors: ['#7b7f80', '#17181a'] },
  // cut: aynı kalıbın öteki boyası (pantolon.js STYLE)
  { slot: 'pants', id: 'pt_at_siyah', name: 'Rox Attack Pants Black', price: 1900, style: 'dh', cut: 'atak', colors: ['#17181b', '#2b2e34'], accent: '#50555d' },
  { slot: 'pants', id: 'pt_at_gumus', name: 'Rox Attack Pants White Silver', price: 1900, style: 'dh', cut: 'atak', colors: ['#f1f1ee', '#b3b8bd'], accent: '#17181b' },
  { slot: 'pants', id: 'pt_at_kor', name: 'Rox Attack Pants Orange', price: 1900, style: 'dh', cut: 'atak', colors: ['#f2621a', '#17181b'], accent: '#f1f1ee' },
  { slot: 'pants', id: 'pt_at_limon', name: 'Rox Attack Pants Lime', price: 1900, style: 'dh', cut: 'atak', colors: ['#17181b', '#b4e61e'], accent: '#f1f1ee' },
  { slot: 'pants', id: 'pt_at_mavi', name: '99% Core Pants Blue', price: 1900, style: 'dh', cut: 'atak', colors: ['#1f62d8', '#10203f'], accent: '#f1f1ee', print: ['99%', 'CORE'] },
  { slot: 'pants', id: 'pt_at_mor', name: '99% Core Pants Violet', price: 1900, style: 'dh', cut: 'atak', colors: ['#6a35d0', '#1a1524'], accent: '#f1f1ee', print: ['99%', 'CORE'] },

  { slot: 'gloves', id: 'gl_yok', name: 'No gloves', price: 0, style: 'none' },
  // model: yapısı (src/models/gear/eldiven.js); colors [el sırtı, vurgu, plaka ya da lastik], ink yazının rengi, yazi: el sırtındaki iki söz, carbon: karbon plakalı
  { slot: 'gloves', id: 'gl_siyah', name: 'Rox Warden Black', price: 250, desc: 'Knuckle pads, wide strap', style: 'glove', model: 'warden', colors: ['#1c1e21', '#6a6f76'] },
  { slot: 'gloves', id: 'gl_kor', name: 'Rox Warden Ember', price: 400, desc: 'Knuckle pads, wide strap', style: 'glove', model: 'warden', colors: ['#d9532c', '#1c1e21'] },
  { slot: 'gloves', id: 'gl_beyaz', name: 'ODE Palm White', price: 400, desc: 'Thin race glove, no strap', style: 'glove', model: 'ince', colors: ['#f0ede4', '#1773b8'], yazi: ['ODE', 'PALM'] },
  { slot: 'gloves', id: 'gl_mavi', name: 'ODE Palm Teal', price: 400, desc: 'Thin race glove, no strap', style: 'glove', model: 'ince', colors: ['#12a0a8', '#17181a'], yazi: ['ODE', 'PALM'] },
  { slot: 'gloves', id: 'gl_rl_siyah', name: '99% Ridelite Black', price: 430, desc: 'Thin race glove, no strap', style: 'glove', model: 'ince', colors: ['#17181b', '#2b2e33'], ink: '#f1f1ee' },
  { slot: 'gloves', id: 'gl_rl_gumus', name: '99% Ridelite White Silver', price: 450, desc: 'Thin race glove, no strap', style: 'glove', model: 'ince', colors: ['#f1f1ee', '#aab0b6'], ink: '#17181b' },
  { slot: 'gloves', id: 'gl_rl_mor', name: '99% Ridelite Violet', price: 450, desc: 'Thin race glove, no strap', style: 'glove', model: 'ince', colors: ['#6a35d0', '#1a1524'], ink: '#f1f1ee' },
  { slot: 'gloves', id: 'gl_br_siyah', name: '99% Brisker Black', price: 560, desc: 'Warm, covers the wrist', style: 'glove', model: 'kis', colors: ['#1f2125', '#3a3e45', '#d6dadd'] },
  { slot: 'gloves', id: 'gl_br_kor', name: '99% Brisker Orange', price: 580, desc: 'Warm, covers the wrist', style: 'glove', model: 'kis', colors: ['#f2621a', '#1b1c20', '#17181b'] },
  { slot: 'gloves', id: 'gl_gp_mavi', name: 'Vulpa Gelpad Blue', price: 620, desc: 'Padded back, gel palm', style: 'glove', model: 'dolgu', colors: ['#1d5fd0', '#14213a', '#f1f1ee'] },
  { slot: 'gloves', id: 'gl_gp_mor', name: 'Vulpa Gelpad Violet', price: 620, desc: 'Padded back, gel palm', style: 'glove', model: 'dolgu', colors: ['#1d1b26', '#6f3fd0', '#8a5cf0'] },
  { slot: 'gloves', id: 'gl_am_mavi', name: 'LT Design Airmesh Blue', price: 680, desc: 'Mesh back, cool on climbs', style: 'glove', model: 'file', colors: ['#1f74e6', '#12151c', '#f1f1ee'] },
  { slot: 'gloves', id: 'gl_am_gri', name: 'LT Design Airmesh Grey Red', price: 680, desc: 'Mesh back, cool on climbs', style: 'glove', model: 'file', colors: ['#8d9298', '#1a1b1f', '#e02424'] },
  { slot: 'gloves', id: 'gl_am_limon', name: 'LT Design Airmesh Lime', price: 700, desc: 'Mesh back, cool on climbs', style: 'glove', model: 'file', colors: ['#1a1c1f', '#b4e61e', '#b4e61e'] },
  { slot: 'gloves', id: 'gl_rt_sari', name: 'Knott Retro 83 Yellow', price: 720, desc: 'Rubber fins from the eighties', style: 'glove', model: 'retro', colors: ['#f4d21c', '#1c4fc4', '#17181b'] },
  { slot: 'gloves', id: 'gl_rt_beyaz', name: 'Knott Retro 83 White Red', price: 720, desc: 'Rubber fins from the eighties', style: 'glove', model: 'retro', colors: ['#f1efe6', '#d02020', '#1b3f9c'] },
  { slot: 'gloves', id: 'gl_df_siyah', name: 'Rox Defendor Black', price: 950, desc: 'Hard knuckles and fingers', style: 'glove', model: 'zirh', colors: ['#1b1c1f', '#33363c', '#26282c'] },
  { slot: 'gloves', id: 'gl_df_kor', name: 'Rox Defendor Orange', price: 950, desc: 'Hard knuckles and fingers', style: 'glove', model: 'zirh', colors: ['#f2621a', '#17181b', '#17181b'] },
  { slot: 'gloves', id: 'gl_df_beyaz', name: 'Rox Defendor White Silver', price: 980, desc: 'Hard knuckles and fingers', style: 'glove', model: 'zirh', colors: ['#f1f1ee', '#b3b8bd', '#c3c8cd'] },
  { slot: 'gloves', id: 'gl_df_limon', name: 'Rox Defendor Lime', price: 980, desc: 'Hard knuckles and fingers', style: 'glove', model: 'zirh', colors: ['#b4e61e', '#17181b', '#17181b'] },
  { slot: 'gloves', id: 'gl_df_karbon', name: 'Rox Defendor Carbon', price: 1300, desc: 'Hard knuckles and fingers', style: 'glove', model: 'zirh', colors: ['#1b1c1f', '#c9a227', '#17181a'], carbon: true },

  { slot: 'shoes', id: 'sh_spor', name: 'Street Sneakers', price: 0, desc: 'Slips on the pedal', grip: 40, colors: ['#e2481f', '#fbf3e2'] },
  { slot: 'shoes', id: 'sh_bez', name: 'Canvas Sneakers', price: 350, grip: 52, desc: 'Slips a little', colors: ['#c8502b', '#f4efe2'] },
  { slot: 'shoes', id: 'sh_flat', name: 'Nine Ten Sleuth Black', price: 900, grip: 70, desc: 'Sticks to the pedal', colors: ['#22252a', '#b98a55'] },
  { slot: 'shoes', id: 'sh_flat_deniz', name: 'Nine Ten Sleuth Teal', price: 1000, grip: 71, desc: 'Sticks to the pedal', colors: ['#1c6f8c', '#f0e6d0'] },
  { slot: 'shoes', id: 'sh_nt_mavi', name: 'Nine Ten Freeride Blue', price: 1050, grip: 72, desc: 'Sticks to the pedal', model: 'flat', colors: ['#1f62d8', '#f1f1ee'] },
  { slot: 'shoes', id: 'sh_nt_limon', name: 'Nine Ten Freeride Lime', price: 1050, grip: 72, desc: 'Sticks to the pedal', model: 'flat', colors: ['#17181b', '#b4e61e'] },
  { slot: 'shoes', id: 'sh_nt_mor', name: 'Nine Ten Freeride Violet', price: 1050, grip: 72, desc: 'Sticks to the pedal', model: 'flat', colors: ['#6a35d0', '#f1f1ee'] },
  { slot: 'shoes', id: 'sh_dh', name: 'Nine Ten High Top Black', price: 2100, grip: 90, desc: 'High ankle, sticks to pedals', colors: ['#17181a', '#d9532c'], level: 4 },
  { slot: 'shoes', id: 'sh_dh_beyaz', name: 'Nine Ten High Top White', price: 2300, grip: 90, desc: 'High ankle, sticks to pedals', colors: ['#ece8dd', '#1747a6'], level: 4 },
  { slot: 'shoes', id: 'sh_im_siyah', name: 'Nine Ten Impactor Blackout', price: 2400, grip: 91, desc: 'High ankle, sticks to pedals', model: 'dh', colors: ['#17181b', '#3a3e45'] },
  { slot: 'shoes', id: 'sh_im_gumus', name: 'Nine Ten Impactor White Silver', price: 2400, grip: 91, desc: 'High ankle, sticks to pedals', model: 'dh', colors: ['#f1f1ee', '#aeb4ba'] },
  { slot: 'shoes', id: 'sh_im_kor', name: 'Nine Ten Impactor Orange', price: 2400, grip: 91, desc: 'High ankle, sticks to pedals', model: 'dh', colors: ['#17181b', '#f2621a'] },
];
/** Okunaklı fiyat: 100'ün altında beşer, 1.000'in altında onar, yukarısında ellişer; hiçbir şey 5 Coin'den ucuz olmaz. */
export const tidy = p => { const step = p < 100 ? 5 : p < 1000 ? 10 : 50; return Math.max(5, Math.round(p / step) * step); };
/**
 * Parça ve giysi fiyatları: yukarıda ve parts.js'te yazan sayı kademedir, dükkândaki Coin buradan çıkar: taban + artış * kademe / 1000. En iyileri gerçek dolar fiyatına yakındır,
 * ucuzları bisikletler gibi bilerek gerçeğin altındadır. Seviye kilidi yalnız ustalık renklerinde kalır, gerisinde kilit fiyattır (docs/devir/gorev-ekonomi.md).
 */
const SCALE = {
  fork: [-15, 150], shock: [-95, 165], brakes: [-65, 83], rotor: [-8, 62], tires: [17, 37], rims: [-75, 200], hub: [2, 114], bar: [-9, 64], grips: [25, 0], saddle: [-5, 78], pedals: [3, 85], mech: [0, 1000], chain: [0, 1000], paint: [0, 50], paint2: [0, 40],
  helmet: [10, 42], goggles: [-28, 70], camera: [0, 1000], armor: [0, 37], pads: [0, 40], jersey: [5, 28], pants: [0, 65], gloves: [0, 60], shoes: [12, 65], ...Object.fromEntries(EXTRA_SLOTS.map(s => [s.id, [0, 1000]])),
}, RANK = new Set(['paint', 'jersey']);
for (const i of ITEMS) if (i.slot !== 'bike') { const [a, b] = SCALE[i.slot]; if (i.price) i.price = tidy(a + b * i.price / 1000); if (!RANK.has(i.slot)) delete i.level; }
export const byId = Object.fromEntries(ITEMS.map(i => [i.id, i])); for (const i of extras(ITEMS.filter(i => i.slot === 'bike'), byId, tidy)) byId[i.id] = i;
/** Binmek için eksik yuvalar, dolaptakilerle takılabilecek parçalar, yuvayı dolduran en ucuz dükkân parçası (kadro.js). */
export const missing = l => gaps(l, byId), poolOf = owned => pool(owned, byId), cheapest = (bike, slot) => low(bike, slot, byId);
/** Ön tekerin düşey yolu (m). travelF çatalın kendi ekseni boyuncadır; eksen yatık olduğu için teker ondan az yükselir. */
export const frontTravel = g => g.travelF * Math.sin((g.hta || 64) * Math.PI / 180);
export const DEFAULT_LOADOUT = { bike: 'marti', ...FACTORY, helmet: 'he_transit', goggles: 'go_seffaf', camera: 'ca_yok', armor: 'ar_yok', pads: 'pa_yok', jersey: 'je_tisort', pants: 'pt_junior', gloves: 'gl_yok', shoes: 'sh_spor', ...EXTRA_DEFAULTS };
/** Başlangıç ekranındaki sürücü ve test için tam donanım: tabelanın sarısı ve mavisi. */
export const PRO_LOADOUT = { bike: 'kartal', ...FACTORY, helmet: 'he_dh_yaris', goggles: 'go_mavi', camera: 'ca_yok', armor: 'ar_beyaz', pads: 'pa_beyaz', jersey: 'je_junior', pants: 'pt_mavi', gloves: 'gl_kor', shoes: 'sh_dh_beyaz', ...EXTRA_DEFAULTS };

/** Bisikletin fabrikadan gelen freni, lastiği ya da göbeği; öteki yuvalarda fabrika parçasının kendisi. */
export const stock = (bike, slot) => byId[bike.kit.find(p => byId[p].slot === slot) || (slot === 'hub' ? stockHub(bike) : FACTORY[slot])];
/** l donanımında yuvada gerçekten takılı olan: fabrika parçasının yerinde bisikletin kendi freni ve lastiği, bu bisiklete olmayan parçanın yerinde fabrikanınki. */
export function worn(l, slot) {
  const it = byId[l?.[slot]] || byId[DEFAULT_LOADOUT[slot]]; if (!FACTORY[slot]) return it;
  const bike = worn(l, 'bike'); return it.id === FACTORY[slot] || it.from === bike.id || !fits(it, bike) ? stock(bike, slot) : it;
}
/** Bisikletin yuvasına takılabilecekler, fabrikanınki başta. Fabrikadan geleni bir de satın almak anlamsızdır, o listede yoktur. */
export const choices = (bike, slot) => ITEMS.filter(i => i.slot === slot && (i.id === FACTORY[slot] || (i.price > 0 && i !== stock(bike, slot) && fits(i, bike))));

/** l donanımında bisiklet id olunca takılacaklar: parçalar bisiklette kalır, binilen bisikletin kendi kurulumu (build, yoksa fabrika) gelir. bare: yalnız kadrosu; takılmayanın yerinde sadesi durur, frame alanı kadronun kimliğidir. */
export const withBike = ({ frame, ...l }, id, build, bare) => ({ ...l, ...FACTORY, ...(bare && bareSet(byId[id])), ...build, bike: id, ...(bare && { frame: frameOf(id) }) });

/** Takılı kamera: yalnız tam kaskın çenesinde durur, açık kaskta sahibinde bekler. Yoksa null. */
export function kamerali(l) { const c = worn(l, 'camera'); return c.style !== 'none' && worn(l, 'helmet').style === 'full' ? c : null; }

/** Kuşanılanlardan sürüş istatistikleri (0..100; iyi bisiklete iyi parça az aşabilir). calm 0..1: merdivenin ne kadarı ellere gelmeden yutulur. Fizik ve garajdaki çubuklar bunu kullanır. */
export function deriveStats(l) {
  const g = s => worn(l, s), b = g('bike').stats, t = g('tires'), r = {
    speed: b.speed * 0.85 + t.roll * 0.15, accel: b.accel, jump: b.jump, air: b.air, susp: b.susp, agility: b.agility,
    brake: g('brakes').stop, grip: t.grip * 0.75 + g('shoes').grip * 0.25, wet: t.wet || 0, calm: 0,
    guard: Math.min(100, (g('helmet').guard || 0) + (g('armor').guard || 0) + (g('pads').guard || 0) + (g('neck').guard || 0)) * 100 / 78,
  };
  const bike = g('bike'), gone = missing(l); for (const slot in FACTORY) { const it = g(slot), { add } = it, no = gone.includes(slot); if (!no) for (const k in add) r[k] += add[k]; tune(r, slot, it, bike, !!l.frame, !!l.frame && l[slot] === FACTORY[slot], no); } if (g('mech').add) { const own = stockMech(g('bike')); for (const k in own) if (k in r) r[k] -= own[k]; } r.brake = Math.max(0, r.brake); return r; // bisikletin sayılarında fabrika aktarıcısı zaten vardır
}
