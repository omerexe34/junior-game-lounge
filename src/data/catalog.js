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

// geo: wheelR / wheelRr ön ve arka teker yarıçapı (lastik dahil, m; wheelRr yoksa ikisi aynı), wheelbase dingil mesafesi, hta kafa açısı (derece),
// travelF/R süspansiyon yolu (m), fork 'single'|'dual' (çift taç), shock arka amortisör var mı, bars gidon genişliği, rise gidon yükselişi, stem boğaz boyu.
// Eklem noktaları models/bike-spec.js'te; type dükkândaki sınıfı belirler (ui/shop.js).
// Fabrika donanımı [fren, lastik]: bisiklet bunlarla satılır, alınınca parçalar da dolaba girer. Sınıfına yakışanlar; yükseltmeye yer kalır.
const KIT = {
  marti: ['br_tel', 'ti_std'], yoruk: ['br_h2', 'ti_dirt'], keci: ['br_h2', 'ti_kaldirim'], cakal: ['br_h2', 'ti_kaldirim'], poyraz: ['br_h2', 'ti_dirt'], sahin: ['br_h4', 'ti_dh'],
  kartal: ['br_h4', 'ti_dh'], taklaci: ['br_h4', 'ti_kaldirim'], firtina: ['br_h4', 'ti_dh'], kackar: ['br_h4', 'ti_tan'], ida: ['br_pro', 'ti_tan'],
};
const B = (id, name, price, type, desc, stats, geo, colors, level = 1) => ({ slot: 'bike', id, name, price, type, desc, stats, geo, colors, kit: KIT[id], level });
export const ITEMS = [
  B('marti', 'Martı 27,5', 0, 'Patika hardtail', 'İlk göz ağrın. Merdivene de girer, kaldırıma da.',
    { speed: 38, accel: 45, jump: 42, air: 45, susp: 25, agility: 60 }, { wheelR: 0.352, wheelbase: 1.15, hta: 67, travelF: 0.12, travelR: 0, fork: 'single', shock: false, bars: 0.74, rise: 0.02, stem: 0.05 }, { frame: '#1e7fd0', accent: '#fbf7ee', fork: '#2a2d31' }),
  B('yoruk', 'Yörük 29', 6500, 'Dağ hardtail', 'Arkası sert, önü 150 mm. Yaylaya çıkar, inerken de arkasına bakmaz.',
    { speed: 54, accel: 60, jump: 52, air: 50, susp: 36, agility: 66 }, { wheelR: 0.37, wheelbase: 1.215, hta: 64.5, travelF: 0.15, travelR: 0, fork: 'single', shock: false, bars: 0.79, rise: 0.03, stem: 0.04 }, { frame: '#8a2331', accent: '#efe2c6', fork: '#17181b' }),
  B('keci', 'Keçi DJ', 8500, 'Dirt jump', 'Kısa, hafif, inatçı. Barspin ve tailwhip için doğmuş.',
    { speed: 46, accel: 62, jump: 70, air: 82, susp: 32, agility: 85 }, { wheelR: 0.338, wheelbase: 1.06, hta: 69, travelF: 0.1, travelR: 0, fork: 'single', shock: false, bars: 0.76, rise: 0.07, stem: 0.04 }, { frame: '#e8e2d2', accent: '#d9532c', fork: '#17181a' }, 2),
  B('cakal', 'Çakal 24', 11000, 'Sokak 24 inç', 'Küçük teker, yüksek gidon. Merdiven boşluğu, duvar, korkuluk: şehrin her köşesi oyun alanı.',
    { speed: 42, accel: 74, jump: 80, air: 86, susp: 24, agility: 96 }, { wheelR: 0.31, wheelbase: 0.99, hta: 70.5, travelF: 0.08, travelR: 0, fork: 'single', shock: false, bars: 0.74, rise: 0.09, stem: 0.04 }, { frame: '#e0b21c', accent: '#17181a', fork: '#17181a' }, 3),
  B('poyraz', 'Poyraz Enduro', 14000, 'Enduro', 'Tepeye pedalla çıkar, aşağı uçarak iner.',
    { speed: 64, accel: 66, jump: 58, air: 58, susp: 60, agility: 66 }, { wheelR: 0.37, wheelRr: 0.352, wheelbase: 1.25, hta: 64, travelF: 0.17, travelR: 0.16, fork: 'single', shock: true, bars: 0.8, rise: 0.025, stem: 0.04 }, { frame: '#1f8a83', accent: '#f2c230', fork: '#1a1c1f' }, 3),
  B('sahin', 'Şahin Park', 19000, 'Freeride', 'Tek taçlı park bisikleti. Hem döner hem büyük atlar.',
    { speed: 64, accel: 64, jump: 74, air: 76, susp: 72, agility: 76 }, { wheelR: 0.352, wheelbase: 1.245, hta: 63.8, travelF: 0.18, travelR: 0.18, fork: 'single', shock: true, bars: 0.8, rise: 0.035, stem: 0.04 }, { frame: '#bf8f3f', accent: '#17181a', fork: '#17181b' }, 4),
  B('kartal', 'Kartal FR', 24000, 'Freeride', 'Büyük droplar, çatı transferleri. Ne atsan yutar.',
    { speed: 66, accel: 58, jump: 78, air: 74, susp: 82, agility: 68 }, { wheelR: 0.352, wheelbase: 1.235, hta: 63.5, travelF: 0.2, travelR: 0.19, fork: 'dual', shock: true, bars: 0.8, rise: 0.03, stem: 0.05 }, { frame: '#d6402b', accent: '#17181a', fork: '#d8b04a', text: '#fbf3e2' }, 5),
  B('taklaci', 'Taklacı SS', 31000, 'Slopestyle', 'Kısa kadro, az ama sert süspansiyon. Ayağının altından fırlar, havada seni bekler.',
    { speed: 58, accel: 72, jump: 90, air: 94, susp: 58, agility: 90 }, { wheelR: 0.338, wheelbase: 1.1, hta: 68.5, travelF: 0.1, travelR: 0.1, fork: 'single', shock: true, bars: 0.77, rise: 0.06, stem: 0.04 }, { frame: '#12a0a8', accent: '#fbf7ee', fork: '#17181a' }, 6),
  B('firtina', 'Fırtına DH', 36000, 'Downhill', 'Dağdan aşağı en kısa yol. Yarış geometrisi.',
    { speed: 86, accel: 64, jump: 64, air: 58, susp: 92, agility: 58 }, { wheelR: 0.37, wheelRr: 0.352, wheelbase: 1.285, hta: 63, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true, bars: 0.8, rise: 0.02, stem: 0.05 }, { frame: '#23262b', accent: '#ff8a1f', fork: '#101113' }, 7),
  B('kackar', 'Kaçkar Karbon', 45000, 'Enduro karbon', 'Karbon enduro. Tırmanışta tüy, inişte kaya.',
    { speed: 82, accel: 86, jump: 70, air: 70, susp: 74, agility: 82 }, { wheelR: 0.37, wheelRr: 0.352, wheelbase: 1.262, hta: 63.8, travelF: 0.17, travelR: 0.165, fork: 'single', shock: true, bars: 0.8, rise: 0.025, stem: 0.04 }, { frame: '#1f4a40', accent: '#d9a066', fork: '#17181b' }, 8),
  B('ida', 'İda Karbon', 60000, 'Downhill karbon', 'Kaz Dağı\'nda geliştirildi. Hafif, hızlı, acımasız.',
    { speed: 97, accel: 84, jump: 84, air: 82, susp: 96, agility: 82 }, { wheelR: 0.37, wheelbase: 1.275, hta: 63, travelF: 0.203, travelR: 0.208, fork: 'dual', shock: true, bars: 0.8, rise: 0.02, stem: 0.05 }, { frame: '#f3f1ea', accent: '#1747a6', fork: '#c9a03c' }, 10),

  { slot: 'paint', id: 'p_orj', name: 'Orijinal boya', price: 0, color: null },
  { slot: 'paint', id: 'p_deniz', name: 'Deniz mavisi', price: 400, color: '#1773b8' },
  { slot: 'paint', id: 'p_kiremit', name: 'Kiremit', price: 400, color: '#c8502b' },
  { slot: 'paint', id: 'p_turkuaz', name: 'Turkuaz', price: 450, color: '#12a0a8' },
  { slot: 'paint', id: 'p_krem', name: 'Kireç beyazı', price: 450, color: '#f3ecdc' },
  { slot: 'paint', id: 'p_zeytin', name: 'Zeytin', price: 400, color: '#6b7a35' },
  { slot: 'paint', id: 'p_limon', name: 'Limon', price: 500, color: '#f0d02c' },
  { slot: 'paint', id: 'p_begonvil', name: 'Begonvil', price: 600, color: '#c72a78' },
  { slot: 'paint', id: 'p_mat', name: 'Mat siyah', price: 900, color: '#1c1d1f', matte: true },
  { slot: 'paint', id: 'p_ham', name: 'Ham alüminyum', price: 1500, color: '#c3c7ca', metal: true },
  { slot: 'paint', id: 'p_altin', name: 'Altın', price: 5000, color: '#d9a520', metal: true, level: 8 },

  // kisa: bisikletin ölçü satırındaki adı. stop: fren gücü; style 'mech' tek disk telli, 'hyd2' 2 piston, 'hyd4' 4 piston; rotor çapı (m)
  { slot: 'brakes', id: 'br_tel', name: 'Telli disk', kisa: 'Telli', price: 0, desc: 'Durur. Er ya da geç.', stop: 40, style: 'mech', rotor: 0.16, color: '#4a4d50' },
  { slot: 'brakes', id: 'br_h2', name: 'Lodos 2 piston', kisa: '2 piston', price: 1800, desc: 'Hidrolik. Tek parmak yeter.', stop: 65, style: 'hyd2', rotor: 0.18, color: '#22252a' },
  { slot: 'brakes', id: 'br_h4', name: 'Lodos 4 piston', kisa: '4 piston', price: 4800, desc: 'Uzun inişlerde ısınmaz.', stop: 85, style: 'hyd4', rotor: 0.203, color: '#c7922e', level: 4 },
  { slot: 'brakes', id: 'br_pro', name: 'Karayel Pro', kisa: 'Yarış', price: 9500, desc: 'Yarış freni. 220 mm rotor, dibine kadar fren.', stop: 100, style: 'hyd4', rotor: 0.22, color: '#c9352b', level: 7 },

  { slot: 'tires', id: 'ti_std', name: 'Şehir dişlisi', kisa: 'Şehir', price: 0, desc: 'Asfaltta hızlı, toprakta kaygan.', grip: 50, roll: 70, knob: 0.35, wall: '#a98056' },
  { slot: 'tires', id: 'ti_kaldirim', name: 'Kaldırım 2.3', kisa: 'Sokak 2.3', price: 900, desc: 'Sık dişli, krem yanaklı. Betonda uçar, çamurda ağlar.', grip: 58, roll: 80, knob: 0.2, wall: '#e0cfa9' },
  { slot: 'tires', id: 'ti_dirt', name: 'Sırt 2.4', kisa: 'Dağ 2.4', price: 1200, desc: 'Her zemine uyar.', grip: 68, roll: 62, knob: 0.65, wall: '#1a1a1a' },
  { slot: 'tires', id: 'ti_dh', name: 'Pençe DH 2.5', kisa: 'DH 2.5', price: 3200, desc: 'Toprağı ısırır.', grip: 90, roll: 52, knob: 1, wall: '#1a1a1a', level: 3 },
  { slot: 'tires', id: 'ti_tan', name: 'Pençe Tan 2.5', kisa: 'DH 2.5', price: 4000, desc: 'Krem yanaklı, yumuşak hamur.', grip: 95, roll: 56, knob: 1, wall: '#b8926a', level: 5 },

  { slot: 'rims', id: 'ri_siyah', name: 'Siyah jant', price: 0, color: '#1b1c1e' },
  { slot: 'rims', id: 'ri_gumus', name: 'Gümüş jant', price: 600, color: '#c9ccd0' },
  { slot: 'rims', id: 'ri_turuncu', name: 'Turuncu jant', price: 900, color: '#f0701d' },
  { slot: 'rims', id: 'ri_kirmizi', name: 'Kırmızı jant', price: 900, color: '#c2281f' },
  { slot: 'rims', id: 'ri_beyaz', name: 'Beyaz jant', price: 900, color: '#eeeae0' },
  { slot: 'rims', id: 'ri_mavi', name: 'Mavi eloksal', price: 1200, color: '#2467c9' },
  { slot: 'rims', id: 'ri_altin', name: 'Altın eloksal', price: 2500, color: '#d8a62a', level: 5 },

  // hat: 'cap' siperli şapka (yoksa bere). motif: kask deseni 'dalga' | 'simsek' | 'yaris' (yoksa düz kuşak); brand: yandaki yazı
  // style: 'none' başı açık + bere/şapka, 'half' yarım kask, 'full' full face; guard: düşme toleransı katkısı
  { slot: 'helmet', id: 'he_mahalle', name: 'Mahalle kaskı', price: 0, desc: 'Evden bununla çıkılır.', style: 'half', guard: 0, colors: ['#f7f4ec', '#1747a6'] },
  { slot: 'helmet', id: 'he_bere', name: 'Bere', price: 0, desc: 'Annen görmesin.', style: 'none', guard: 0, colors: ['#33475b', '#e9e2d0'] },
  { slot: 'helmet', id: 'he_bere_kor', name: 'Balıkçı beresi', price: 120, desc: 'Sabah ayazı için.', style: 'none', guard: 0, colors: ['#c8502b', '#2a2d31'] },
  { slot: 'helmet', id: 'he_sapka', name: 'Siperli şapka', price: 180, desc: 'Güneşten korur, düşmekten değil.', style: 'none', hat: 'cap', guard: 0, colors: ['#1747a6', '#fbf7ee'] },
  { slot: 'helmet', id: 'he_sapka_siyah', name: 'Siyah şapka', price: 180, desc: 'Ustanın eski şapkası.', style: 'none', hat: 'cap', guard: 0, colors: ['#1f2125', '#d8a62a'] },
  { slot: 'helmet', id: 'he_yarim', name: 'Kabuk yarım kask', price: 700, desc: 'Hiç yoktan iyidir.', style: 'half', guard: 8, colors: ['#ece6d6', '#2a2d31'] },
  { slot: 'helmet', id: 'he_yarim_kor', name: 'Kabuk yarım kask kor', price: 700, desc: 'Aynı kabuk, uzaktan seçilir.', style: 'half', guard: 8, colors: ['#ff6a1f', '#1c2a47'] },
  { slot: 'helmet', id: 'he_yarim_siyah', name: 'Kabuk yarım kask siyah', price: 850, desc: 'Kaldırım ekibinin kaskı.', style: 'half', guard: 9, colors: ['#1d2024', '#f0d02c'] },
  { slot: 'helmet', id: 'he_ff', name: 'Siper full face', price: 2600, desc: 'Çene korumalı ilk ciddi kask.', style: 'full', guard: 18, colors: ['#1d2024', '#d9532c'] },
  { slot: 'helmet', id: 'he_ff2', name: 'Siper full face beyaz', price: 2900, desc: 'Güneşte daha serin.', style: 'full', guard: 18, colors: ['#f2efe7', '#1773b8'] },
  { slot: 'helmet', id: 'he_ff_dalga', name: 'Siper Yakamoz', price: 3300, desc: 'Gece denizi gibi.', style: 'full', guard: 18, motif: 'dalga', colors: ['#0f3d56', '#2fc4c0'] },
  { slot: 'helmet', id: 'he_ff_limon', name: 'Siper Limon', price: 3300, desc: 'Uçarken herkes görsün.', style: 'full', guard: 18, motif: 'simsek', colors: ['#f0d02c', '#1b1c1f'] },
  { slot: 'helmet', id: 'he_dh', name: 'Zirve DH', price: 6400, desc: 'Uzun siperlik, çift havalandırma.', style: 'full', guard: 26, colors: ['#e4572a', '#f7e9c8'], level: 5 },
  { slot: 'helmet', id: 'he_dh_yaris', name: 'Zirve DH Yarış', price: 6900, desc: 'Beyaz kabuk, lacivert yarış şeridi.', style: 'full', guard: 26, motif: 'yaris', colors: ['#f4f1e9', '#1747a6'], level: 5 },
  { slot: 'helmet', id: 'he_dh_begonvil', name: 'Zirve DH Begonvil', price: 7300, desc: 'Karanlıkta açan çiçek.', style: 'full', guard: 27, motif: 'simsek', colors: ['#1a1b20', '#d8327f'], level: 6 },
  { slot: 'helmet', id: 'he_karbon', name: 'Zirve Karbon', price: 12500, desc: 'Karbon kabuk. Hafifliğini unutursun.', style: 'full', guard: 34, colors: ['#17181a', '#d8a62a'], carbon: true, level: 8 },
  { slot: 'helmet', id: 'he_karbon_deniz', name: 'Zirve Karbon Deniz', price: 13500, desc: 'Aynı karbon, turkuaz akış.', style: 'full', guard: 34, motif: 'dalga', colors: ['#17181a', '#19b3b8'], carbon: true, level: 9 },

  { slot: 'goggles', id: 'go_yok', name: 'Gözlüksüz', price: 0, style: 'none' },
  { slot: 'goggles', id: 'go_seffaf', name: 'Şeffaf gözlük', price: 350, style: 'goggle', frame: '#22252a', lens: '#cfe3ea' },
  { slot: 'goggles', id: 'go_turuncu', name: 'Günbatımı', price: 900, style: 'goggle', frame: '#f4efe2', lens: '#ff7a1c' },
  { slot: 'goggles', id: 'go_mavi', name: 'Körfez aynalı', price: 1400, style: 'goggle', frame: '#17181a', lens: '#2f8fe0' },
  { slot: 'goggles', id: 'go_altin', name: 'Altın aynalı', price: 1700, style: 'goggle', frame: '#f4efe2', lens: '#e0a526' },
  { slot: 'goggles', id: 'go_begonvil', name: 'Begonvil aynalı', price: 1700, style: 'goggle', frame: '#17181a', lens: '#d8327f' },

  // style: 'none' | 'vest' (forma altı ince yelek) | 'chest' (forma üstü sert göğüslük) | 'suit' (omuz+dirsek dahil)
  { slot: 'armor', id: 'ar_yok', name: 'Göğüslüksüz', price: 0, style: 'none', guard: 0 },
  { slot: 'armor', id: 'ar_yelek', name: 'İnce koruma yeleği', price: 1100, desc: 'Köpük paneller, hafif.', style: 'vest', guard: 10, colors: ['#26292e', '#5a6068'] },
  { slot: 'armor', id: 'ar_gogus', name: 'Kalkan göğüslük', price: 3400, desc: 'Sert plaka, önü arkası sağlam.', style: 'chest', guard: 20, colors: ['#1d2024', '#d9532c'] },
  { slot: 'armor', id: 'ar_beyaz', name: 'Kalkan göğüslük beyaz', price: 3600, desc: 'Aynı plaka, yarış rengi.', style: 'chest', guard: 20, colors: ['#f0ede4', '#1773b8'] },
  { slot: 'armor', id: 'ar_kor', name: 'Kalkan göğüslük kor', price: 3600, desc: 'Uzaktan bile sert görünür.', style: 'chest', guard: 20, colors: ['#d9532c', '#17181a'] },
  { slot: 'armor', id: 'ar_pro', name: 'Kalkan Pro turkuaz', price: 5400, desc: 'Kalın plaka, geniş havalandırma.', style: 'chest', guard: 25, colors: ['#12a0a8', '#fbf7ee'], level: 4 },
  { slot: 'armor', id: 'ar_zirh', name: 'Tam zırh', price: 7800, desc: 'Göğüs, sırt, omuz, dirsek.', style: 'suit', guard: 32, colors: ['#17181a', '#c9ccd0'], level: 6 },
  { slot: 'armor', id: 'ar_zirh_beyaz', name: 'Tam zırh beyaz', price: 8200, desc: 'Şövalye gibi, ama havalandırmalı.', style: 'suit', guard: 32, colors: ['#efece3', '#c8502b'], level: 6 },

  { slot: 'pads', id: 'pa_yok', name: 'Dizliksiz', price: 0, style: 'none', guard: 0 },
  { slot: 'pads', id: 'pa_yumusak', name: 'Yumuşak dizlik', price: 650, style: 'soft', guard: 6, colors: ['#23262b', '#4d535a'] },
  { slot: 'pads', id: 'pa_sert', name: 'Sert diz + kaval', price: 1900, style: 'hard', guard: 12, colors: ['#1a1c1f', '#d9532c'] },
  { slot: 'pads', id: 'pa_beyaz', name: 'Sert diz + kaval beyaz', price: 2000, style: 'hard', guard: 12, colors: ['#efece3', '#1773b8'] },

  // pattern: 'plain' | 'raglan' | 'stripe' | 'fade' | 'block' | 'logo'; sleeve 'short'|'long'; print: göğüs yazısı, no: sırt numarası (yoksa JUNIOR / 34)
  // Oyuncu ekranda hep sırtından görünür: bedava forma da kasabanın taş ve sıva renklerinden (#b9b3a4 dolayı) uzak iki büyük renk taşır.
  { slot: 'jersey', id: 'je_tisort', name: 'Junior tişört', price: 0, sleeve: 'short', pattern: 'raglan', no: '7', colors: ['#f7b718', '#1747a6'] },
  { slot: 'jersey', id: 'je_simit', name: 'Simitçi tişörtü', price: 250, sleeve: 'short', pattern: 'plain', print: ['TAZE', 'GEVREK'], colors: ['#f3ead6', '#c8502b'] },
  { slot: 'jersey', id: 'je_koyu', name: 'Siyah tişört', price: 250, sleeve: 'short', pattern: 'plain', print: ['USTA', 'BİSİKLET'], colors: ['#24262b', '#c9c2b0'] },
  { slot: 'jersey', id: 'je_cizgi', name: 'Denizci çizgili', price: 450, sleeve: 'long', pattern: 'stripe', colors: ['#f3efe4', '#1c3f73'] },
  { slot: 'jersey', id: 'je_kiremit', name: 'Kiremit çizgili', price: 450, sleeve: 'long', pattern: 'stripe', print: 'KIYI', colors: ['#f0e4cc', '#b9472a'] },
  { slot: 'jersey', id: 'je_korfez', name: 'Körfez yarış', price: 1200, sleeve: 'long', pattern: 'fade', colors: ['#17a0a8', '#0d3f66'] },
  { slot: 'jersey', id: 'je_kor', name: 'Kor yarış', price: 1200, sleeve: 'long', pattern: 'block', colors: ['#e4572a', '#1c1e22'] },
  { slot: 'jersey', id: 'je_gunbatimi', name: 'Günbatımı yarış', price: 1300, sleeve: 'long', pattern: 'fade', print: 'KIYI', no: '09', colors: ['#ffb63c', '#c2362b'] },
  { slot: 'jersey', id: 'je_zeytin', name: 'Zeytinlik yarış', price: 1300, sleeve: 'long', pattern: 'block', print: 'ZEYTİN', no: '10', colors: ['#7d8c3c', '#2a3324'] },
  { slot: 'jersey', id: 'je_begonvil', name: 'Begonvil yarış', price: 1400, sleeve: 'long', pattern: 'fade', print: 'BEGONVİL', no: '07', colors: ['#e0508f', '#4b1f5c'] },
  { slot: 'jersey', id: 'je_emaye', name: 'Emaye forma', price: 1500, sleeve: 'long', pattern: 'logo', print: 'KIYI', no: '48', colors: ['#1747a6', '#fbf7ee'] },
  { slot: 'jersey', id: 'je_junior', name: 'Junior takım forması', price: 2200, sleeve: 'long', pattern: 'logo', colors: ['#f2c230', '#17181a'], level: 3 },
  { slot: 'jersey', id: 'je_siyah', name: 'Gece forması', price: 1500, sleeve: 'long', pattern: 'logo', colors: ['#1a1c20', '#e9e2d0'] },

  { slot: 'pants', id: 'pt_junior', name: 'Şeritli şort', price: 0, style: 'short', stripe: true, colors: ['#1c2a47', '#ff6a1f'] },
  { slot: 'pants', id: 'pt_kot', name: 'Kot', price: 0, style: 'jean', colors: ['#4a648a', '#384d6c'] },
  { slot: 'pants', id: 'pt_kot_siyah', name: 'Siyah kot', price: 350, style: 'jean', colors: ['#2e3036', '#1d1e22'] },
  { slot: 'pants', id: 'pt_sort', name: 'Bol şort', price: 500, style: 'short', colors: ['#54503f', '#3b382c'] },
  { slot: 'pants', id: 'pt_sort_mavi', name: 'Lacivert şort', price: 550, style: 'short', colors: ['#22344f', '#d9532c'] },
  { slot: 'pants', id: 'pt_dh', name: 'DH pantolon siyah', price: 1500, style: 'dh', colors: ['#1d1f23', '#e9e2d0'] },
  { slot: 'pants', id: 'pt_kor', name: 'DH pantolon kor', price: 1700, style: 'dh', colors: ['#e4572a', '#1c1e22'] },
  { slot: 'pants', id: 'pt_beyaz', name: 'DH pantolon beyaz', price: 1700, style: 'dh', colors: ['#ece8dd', '#1773b8'] },
  { slot: 'pants', id: 'pt_mavi', name: 'DH pantolon emaye', price: 1700, style: 'dh', colors: ['#1a4590', '#fbf7ee'] },
  { slot: 'pants', id: 'pt_gri', name: 'DH pantolon taş', price: 1700, style: 'dh', colors: ['#7b7f80', '#17181a'] },

  { slot: 'gloves', id: 'gl_yok', name: 'Eldivensiz', price: 0, style: 'none' },
  { slot: 'gloves', id: 'gl_siyah', name: 'Siyah eldiven', price: 250, style: 'glove', colors: ['#1c1e21', '#6a6f76'] },
  { slot: 'gloves', id: 'gl_kor', name: 'Kor eldiven', price: 400, style: 'glove', colors: ['#d9532c', '#1c1e21'] },
  { slot: 'gloves', id: 'gl_beyaz', name: 'Beyaz eldiven', price: 400, style: 'glove', colors: ['#f0ede4', '#1773b8'] },
  { slot: 'gloves', id: 'gl_mavi', name: 'Turkuaz eldiven', price: 400, style: 'glove', colors: ['#12a0a8', '#17181a'] },

  { slot: 'shoes', id: 'sh_spor', name: 'Spor ayakkabı', price: 0, grip: 40, colors: ['#e2481f', '#fbf3e2'] },
  { slot: 'shoes', id: 'sh_bez', name: 'Bez ayakkabı', price: 350, grip: 52, desc: 'Yaz boyu bunlarla.', colors: ['#c8502b', '#f4efe2'] },
  { slot: 'shoes', id: 'sh_flat', name: 'Düz taban', price: 900, grip: 70, desc: 'Pedala yapışır.', colors: ['#22252a', '#b98a55'] },
  { slot: 'shoes', id: 'sh_flat_deniz', name: 'Düz taban deniz', price: 1000, grip: 71, desc: 'Yapışkan taban, yeni renk.', colors: ['#1c6f8c', '#f0e6d0'] },
  { slot: 'shoes', id: 'sh_dh', name: 'DH bilekli', price: 2100, grip: 90, desc: 'Bilek korumalı.', colors: ['#17181a', '#d9532c'], level: 4 },
  { slot: 'shoes', id: 'sh_dh_beyaz', name: 'DH bilekli beyaz', price: 2300, grip: 90, desc: 'Temiz tutabilene.', colors: ['#ece8dd', '#1747a6'], level: 4 },
];
export const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const DEFAULT_LOADOUT = { bike: 'marti', paint: 'p_orj', brakes: 'br_tel', tires: 'ti_std', rims: 'ri_siyah', helmet: 'he_mahalle', goggles: 'go_yok', armor: 'ar_yok', pads: 'pa_yok', jersey: 'je_tisort', pants: 'pt_junior', gloves: 'gl_yok', shoes: 'sh_spor' };
/** Başlangıç ekranındaki sürücü ve test için tam donanım: tabelanın sarısı ve mavisi. */
export const PRO_LOADOUT = { bike: 'kartal', paint: 'p_orj', brakes: 'br_h4', tires: 'ti_tan', rims: 'ri_siyah', helmet: 'he_dh_yaris', goggles: 'go_mavi', armor: 'ar_beyaz', pads: 'pa_beyaz', jersey: 'je_junior', pants: 'pt_mavi', gloves: 'gl_kor', shoes: 'sh_dh_beyaz' };

/** l donanımında bisiklet id olunca takılacaklar: fabrika parçası, takılı olandan iyiyse (pahalıysa) bisikletle birlikte gelir. */
export function withBike(l, id) {
  const r = { ...l, bike: id }; for (const p of byId[id]?.kit || []) { const s = byId[p].slot; if (byId[p].price > (byId[l[s]]?.price || 0)) r[s] = p; } return r;
}

/** Kuşanılanlardan sürüş istatistikleri (0..100). Fizik ve dükkân çubukları bunu kullanır. */
export function deriveStats(l) {
  const g = s => byId[l[s]] || byId[DEFAULT_LOADOUT[s]], b = g('bike').stats, t = g('tires');
  return {
    speed: b.speed * 0.85 + t.roll * 0.15, accel: b.accel, jump: b.jump, air: b.air, susp: b.susp, agility: b.agility,
    brake: g('brakes').stop, grip: t.grip * 0.75 + g('shoes').grip * 0.25,
    guard: Math.min(100, (g('helmet').guard || 0) + (g('armor').guard || 0) + (g('pads').guard || 0)) * 100 / 78,
  };
}
