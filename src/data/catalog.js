/**
 * Oyundaki tüm bisiklet, parça ve ekipmanlar. Marka adları uydurmadır.
 * stats 0..100. Görünüm alanları (geo, colors, style...) models/bike.js ve models/rider.js tarafından okunur.
 */
export const SLOTS = [
  { id: 'bike', name: 'Bisiklet', group: 'bisiklet' },
  { id: 'paint', name: 'Kadro boyası', group: 'bisiklet' },
  { id: 'brakes', name: 'Fren', group: 'bisiklet' },
  { id: 'tires', name: 'Lastik', group: 'bisiklet' },
  { id: 'rims', name: 'Jant', group: 'bisiklet' },
  { id: 'helmet', name: 'Kask', group: 'koruma' },
  { id: 'goggles', name: 'Gözlük', group: 'koruma' },
  { id: 'armor', name: 'Göğüslük', group: 'koruma' },
  { id: 'pads', name: 'Dizlik', group: 'koruma' },
  { id: 'jersey', name: 'Forma', group: 'kiyafet' },
  { id: 'pants', name: 'Pantolon', group: 'kiyafet' },
  { id: 'gloves', name: 'Eldiven', group: 'kiyafet' },
  { id: 'shoes', name: 'Ayakkabı', group: 'kiyafet' },
];

// geo: wheelR teker yarıçapı (m), wheelbase dingil mesafesi, hta kafa açısı (derece), travelF/R süspansiyon (m),
// fork 'single'|'dual' (çift taç), shock arka amortisör var mı, bars gidon genişliği, seat sele yüksekliği (BB'ye göre)
const B = (id, name, price, type, desc, stats, geo, colors, level = 1) => ({ slot: 'bike', id, name, price, type, desc, stats, geo, colors, level });
export const ITEMS = [
  B('marti', 'Martı 26', 0, 'Sokak hardtail', 'Amcaoğlundan kalma. Eski ama merdivene de girer, kaldırıma da.',
    { speed: 38, accel: 45, jump: 42, air: 45, susp: 25, agility: 60 }, { wheelR: 0.33, wheelbase: 1.08, hta: 68, travelF: 0.1, travelR: 0, fork: 'single', shock: false, bars: 0.72, seat: 0.36 }, { frame: '#3f7fae', accent: '#f4efe2', fork: '#2a2d31' }),
  B('keci', 'Keçi DJ', 6500, 'Dirt jump', 'Kısa, hafif, inatçı. Barspin ve tailwhip için doğmuş.',
    { speed: 46, accel: 62, jump: 70, air: 82, susp: 32, agility: 85 }, { wheelR: 0.33, wheelbase: 1.05, hta: 69, travelF: 0.1, travelR: 0, fork: 'single', shock: false, bars: 0.76, seat: 0.28 }, { frame: '#e8e2d2', accent: '#d9532c', fork: '#17181a' }, 2),
  B('poyraz', 'Poyraz Enduro', 14000, 'Enduro', 'Tepeye pedalla çıkar, aşağı uçarak iner.',
    { speed: 64, accel: 66, jump: 58, air: 58, susp: 60, agility: 66 }, { wheelR: 0.36, wheelbase: 1.24, hta: 64, travelF: 0.17, travelR: 0.16, fork: 'single', shock: true, bars: 0.79, seat: 0.42 }, { frame: '#1f8a83', accent: '#f2c230', fork: '#1a1c1f' }, 3),
  B('kartal', 'Kartal FR', 24000, 'Freeride', 'Büyük droplar, çatı transferleri. Ne atsan yutar.',
    { speed: 66, accel: 58, jump: 78, air: 74, susp: 82, agility: 68 }, { wheelR: 0.345, wheelbase: 1.22, hta: 63.5, travelF: 0.2, travelR: 0.19, fork: 'dual', shock: true, bars: 0.8, seat: 0.3 }, { frame: '#d6402b', accent: '#17181a', fork: '#d8b04a' }, 5),
  B('firtina', 'Fırtına DH', 36000, 'Downhill', 'Dağdan aşağı en kısa yol. Yarış geometrisi.',
    { speed: 86, accel: 64, jump: 64, air: 58, susp: 92, agility: 58 }, { wheelR: 0.365, wheelbase: 1.29, hta: 62.5, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true, bars: 0.81, seat: 0.33 }, { frame: '#23262b', accent: '#ff8a1f', fork: '#101113' }, 7),
  B('ida', 'İda Karbon', 60000, 'DH karbon', 'Kaz Dağı\'nda geliştirildi. Hafif, hızlı, acımasız.',
    { speed: 97, accel: 84, jump: 84, air: 82, susp: 96, agility: 82 }, { wheelR: 0.365, wheelbase: 1.28, hta: 62.5, travelF: 0.203, travelR: 0.205, fork: 'dual', shock: true, bars: 0.8, seat: 0.33 }, { frame: '#f3f1ea', accent: '#1747a6', fork: '#c9a03c' }, 10),

  { slot: 'paint', id: 'p_orj', name: 'Orijinal boya', price: 0, color: null },
  { slot: 'paint', id: 'p_deniz', name: 'Deniz mavisi', price: 400, color: '#1773b8' },
  { slot: 'paint', id: 'p_kiremit', name: 'Kiremit', price: 400, color: '#c8502b' },
  { slot: 'paint', id: 'p_zeytin', name: 'Zeytin', price: 400, color: '#6b7a35' },
  { slot: 'paint', id: 'p_limon', name: 'Limon', price: 500, color: '#f0d02c' },
  { slot: 'paint', id: 'p_begonvil', name: 'Begonvil', price: 600, color: '#c72a78' },
  { slot: 'paint', id: 'p_mat', name: 'Mat siyah', price: 900, color: '#1c1d1f', matte: true },
  { slot: 'paint', id: 'p_ham', name: 'Ham alüminyum', price: 1500, color: '#c3c7ca', metal: true },
  { slot: 'paint', id: 'p_altin', name: 'Altın', price: 5000, color: '#d9a520', metal: true, level: 8 },

  // stop: fren gücü; style 'mech' tek disk telli, 'hyd2' 2 piston, 'hyd4' 4 piston; rotor çapı (m)
  { slot: 'brakes', id: 'br_tel', name: 'Telli disk', price: 0, desc: 'Durur. Er ya da geç.', stop: 40, style: 'mech', rotor: 0.16, color: '#4a4d50' },
  { slot: 'brakes', id: 'br_h2', name: 'Lodos 2 piston', price: 1800, desc: 'Hidrolik. Tek parmak yeter.', stop: 65, style: 'hyd2', rotor: 0.18, color: '#22252a' },
  { slot: 'brakes', id: 'br_h4', name: 'Lodos 4 piston', price: 4800, desc: 'Uzun inişlerde ısınmaz.', stop: 85, style: 'hyd4', rotor: 0.203, color: '#c7922e', level: 4 },
  { slot: 'brakes', id: 'br_pro', name: 'Karayel Pro', price: 9500, desc: 'Yarış freni. 220 mm rotor, dibine kadar fren.', stop: 100, style: 'hyd4', rotor: 0.22, color: '#c9352b', level: 7 },

  { slot: 'tires', id: 'ti_std', name: 'Şehir dişlisi', price: 0, desc: 'Asfaltta hızlı, toprakta kaygan.', grip: 50, roll: 70, knob: 0.35, wall: '#1a1a1a' },
  { slot: 'tires', id: 'ti_dirt', name: 'Sırt 2.4', price: 1200, desc: 'Her zemine uyar.', grip: 68, roll: 62, knob: 0.65, wall: '#1a1a1a' },
  { slot: 'tires', id: 'ti_dh', name: 'Pençe DH 2.5', price: 3200, desc: 'Toprağı ısırır.', grip: 90, roll: 52, knob: 1, wall: '#1a1a1a', level: 3 },
  { slot: 'tires', id: 'ti_tan', name: 'Pençe Tan 2.5', price: 4000, desc: 'Krem yanaklı, yumuşak hamur.', grip: 95, roll: 56, knob: 1, wall: '#b98a55', level: 5 },

  { slot: 'rims', id: 'ri_siyah', name: 'Siyah jant', price: 0, color: '#1b1c1e' },
  { slot: 'rims', id: 'ri_gumus', name: 'Gümüş jant', price: 600, color: '#c9ccd0' },
  { slot: 'rims', id: 'ri_turuncu', name: 'Turuncu jant', price: 900, color: '#f0701d' },
  { slot: 'rims', id: 'ri_mavi', name: 'Mavi eloksal', price: 1200, color: '#2467c9' },
  { slot: 'rims', id: 'ri_altin', name: 'Altın eloksal', price: 2500, color: '#d8a62a', level: 5 },

  // style: 'none' başı açık + bere/şapka, 'half' yarım kask, 'full' full face; guard: düşme toleransı katkısı
  { slot: 'helmet', id: 'he_bere', name: 'Bere', price: 0, desc: 'Annen görmesin.', style: 'none', guard: 0, colors: ['#33475b', '#e9e2d0'] },
  { slot: 'helmet', id: 'he_yarim', name: 'Kabuk yarım kask', price: 700, desc: 'Hiç yoktan iyidir.', style: 'half', guard: 8, colors: ['#ece6d6', '#2a2d31'] },
  { slot: 'helmet', id: 'he_ff', name: 'Siper full face', price: 2600, desc: 'Çene korumalı ilk ciddi kask.', style: 'full', guard: 18, colors: ['#1d2024', '#d9532c'] },
  { slot: 'helmet', id: 'he_ff2', name: 'Siper full face beyaz', price: 2900, desc: 'Güneşte daha serin.', style: 'full', guard: 18, colors: ['#f2efe7', '#1773b8'] },
  { slot: 'helmet', id: 'he_dh', name: 'Zirve DH', price: 6400, desc: 'Uzun siperlik, çift havalandırma.', style: 'full', guard: 26, colors: ['#e4572a', '#f7e9c8'], level: 5 },
  { slot: 'helmet', id: 'he_karbon', name: 'Zirve Karbon', price: 12500, desc: 'Karbon kabuk. Hafifliğini unutursun.', style: 'full', guard: 34, colors: ['#17181a', '#d8a62a'], carbon: true, level: 8 },

  { slot: 'goggles', id: 'go_yok', name: 'Gözlüksüz', price: 0, style: 'none' },
  { slot: 'goggles', id: 'go_seffaf', name: 'Şeffaf gözlük', price: 350, style: 'goggle', frame: '#22252a', lens: '#cfe3ea' },
  { slot: 'goggles', id: 'go_turuncu', name: 'Günbatımı', price: 900, style: 'goggle', frame: '#f4efe2', lens: '#ff7a1c' },
  { slot: 'goggles', id: 'go_mavi', name: 'Körfez aynalı', price: 1400, style: 'goggle', frame: '#17181a', lens: '#2f8fe0' },

  // style: 'none' | 'vest' (forma altı ince yelek) | 'chest' (forma üstü sert göğüslük) | 'suit' (omuz+dirsek dahil)
  { slot: 'armor', id: 'ar_yok', name: 'Göğüslüksüz', price: 0, style: 'none', guard: 0 },
  { slot: 'armor', id: 'ar_yelek', name: 'İnce koruma yeleği', price: 1100, desc: 'Köpük paneller, hafif.', style: 'vest', guard: 10, colors: ['#26292e', '#5a6068'] },
  { slot: 'armor', id: 'ar_gogus', name: 'Kalkan göğüslük', price: 3400, desc: 'Sert plaka, önü arkası sağlam.', style: 'chest', guard: 20, colors: ['#1d2024', '#d9532c'] },
  { slot: 'armor', id: 'ar_beyaz', name: 'Kalkan göğüslük beyaz', price: 3600, desc: 'Aynı plaka, yarış rengi.', style: 'chest', guard: 20, colors: ['#f0ede4', '#1773b8'] },
  { slot: 'armor', id: 'ar_zirh', name: 'Tam zırh', price: 7800, desc: 'Göğüs, sırt, omuz, dirsek.', style: 'suit', guard: 32, colors: ['#17181a', '#c9ccd0'], level: 6 },

  { slot: 'pads', id: 'pa_yok', name: 'Dizliksiz', price: 0, style: 'none', guard: 0 },
  { slot: 'pads', id: 'pa_yumusak', name: 'Yumuşak dizlik', price: 650, style: 'soft', guard: 6, colors: ['#23262b', '#4d535a'] },
  { slot: 'pads', id: 'pa_sert', name: 'Sert diz + kaval', price: 1900, style: 'hard', guard: 12, colors: ['#1a1c1f', '#d9532c'] },

  // pattern: 'plain' | 'stripe' | 'fade' | 'block' | 'logo'; sleeve 'short'|'long'
  { slot: 'jersey', id: 'je_tisort', name: 'Eski tişört', price: 0, sleeve: 'short', pattern: 'plain', colors: ['#b9b3a4', '#8d8778'] },
  { slot: 'jersey', id: 'je_cizgi', name: 'Denizci çizgili', price: 450, sleeve: 'long', pattern: 'stripe', colors: ['#f3efe4', '#1c3f73'] },
  { slot: 'jersey', id: 'je_korfez', name: 'Körfez yarış', price: 1200, sleeve: 'long', pattern: 'fade', colors: ['#17a0a8', '#0d3f66'] },
  { slot: 'jersey', id: 'je_kor', name: 'Kor yarış', price: 1200, sleeve: 'long', pattern: 'block', colors: ['#e4572a', '#1c1e22'] },
  { slot: 'jersey', id: 'je_junior', name: 'Junior takım forması', price: 2200, sleeve: 'long', pattern: 'logo', colors: ['#f2c230', '#17181a'], level: 3 },
  { slot: 'jersey', id: 'je_siyah', name: 'Gece forması', price: 1500, sleeve: 'long', pattern: 'logo', colors: ['#1a1c20', '#e9e2d0'] },

  { slot: 'pants', id: 'pt_kot', name: 'Kot', price: 0, style: 'jean', colors: ['#4a648a', '#384d6c'] },
  { slot: 'pants', id: 'pt_sort', name: 'Bol şort', price: 500, style: 'short', colors: ['#54503f', '#3b382c'] },
  { slot: 'pants', id: 'pt_dh', name: 'DH pantolon siyah', price: 1500, style: 'dh', colors: ['#1d1f23', '#e9e2d0'] },
  { slot: 'pants', id: 'pt_kor', name: 'DH pantolon kor', price: 1700, style: 'dh', colors: ['#e4572a', '#1c1e22'] },
  { slot: 'pants', id: 'pt_beyaz', name: 'DH pantolon beyaz', price: 1700, style: 'dh', colors: ['#ece8dd', '#1773b8'] },

  { slot: 'gloves', id: 'gl_yok', name: 'Eldivensiz', price: 0, style: 'none' },
  { slot: 'gloves', id: 'gl_siyah', name: 'Siyah eldiven', price: 250, style: 'glove', colors: ['#1c1e21', '#6a6f76'] },
  { slot: 'gloves', id: 'gl_kor', name: 'Kor eldiven', price: 400, style: 'glove', colors: ['#d9532c', '#1c1e21'] },
  { slot: 'gloves', id: 'gl_beyaz', name: 'Beyaz eldiven', price: 400, style: 'glove', colors: ['#f0ede4', '#1773b8'] },

  { slot: 'shoes', id: 'sh_spor', name: 'Eski spor ayakkabı', price: 0, grip: 40, colors: ['#d8d2c4', '#8a8371'] },
  { slot: 'shoes', id: 'sh_flat', name: 'Düz taban', price: 900, grip: 70, desc: 'Pedala yapışır.', colors: ['#22252a', '#b98a55'] },
  { slot: 'shoes', id: 'sh_dh', name: 'DH bilekli', price: 2100, grip: 90, desc: 'Bilek korumalı.', colors: ['#17181a', '#d9532c'], level: 4 },
];
export const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const DEFAULT_LOADOUT = { bike: 'marti', paint: 'p_orj', brakes: 'br_tel', tires: 'ti_std', rims: 'ri_siyah', helmet: 'he_bere', goggles: 'go_yok', armor: 'ar_yok', pads: 'pa_yok', jersey: 'je_tisort', pants: 'pt_kot', gloves: 'gl_yok', shoes: 'sh_spor' };
/** Vitrin ve test için tam donanım. */
export const PRO_LOADOUT = { bike: 'kartal', paint: 'p_orj', brakes: 'br_h4', tires: 'ti_tan', rims: 'ri_siyah', helmet: 'he_dh', goggles: 'go_mavi', armor: 'ar_gogus', pads: 'pa_sert', jersey: 'je_korfez', pants: 'pt_dh', gloves: 'gl_kor', shoes: 'sh_dh' };

/** Kuşanılanlardan sürüş istatistikleri (0..100). Fizik ve dükkân çubukları bunu kullanır. */
export function deriveStats(l) {
  const g = s => byId[l[s]] || byId[DEFAULT_LOADOUT[s]], b = g('bike').stats, t = g('tires');
  return {
    speed: b.speed * 0.85 + t.roll * 0.15, accel: b.accel, jump: b.jump, air: b.air, susp: b.susp, agility: b.agility,
    brake: g('brakes').stop, grip: t.grip * 0.75 + g('shoes').grip * 0.25,
    guard: Math.min(100, (g('helmet').guard || 0) + (g('armor').guard || 0) + (g('pads').guard || 0)) * 100 / 78,
  };
}
