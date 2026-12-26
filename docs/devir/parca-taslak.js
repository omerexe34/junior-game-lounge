/**
 * Bisikletin değiştirilebilir parçaları: maşa, amortisör, gidon, elcik, sele, pedal ve kadronun ikinci rengi. Adlar uydurmadır.
 * Her yuvada bir "fabrika" parçası (<önek>_orj, bedava) vardır: bisiklet kendi parçasıyla görünür. Alınan parça her bisiklete değil, uyduğuna takılır (fits);
 * uymayan bisiklette fabrika parçası görünür ve sayılır (catalog.js worn). Ölçü ve biçim models/bike-spec.js ile bike-build.js'te, renk models/paint.js'te okunur.
 *   add: sürüşe katkısı (0..100 ölçeğinde artı). Yazmayan parça yalnız görünüştür.
 */

/** Bisikletin parça sınıfı: çift taçlı iniş, uzun yollu enduro, orman patikası, kısa yollu dirt. */
export const partClass = ({ geo: g }) => (g.fork === 'dual' ? 'dh' : g.travelF > 0.155 ? 'enduro' : g.travelF > 0.11 ? 'patika' : 'dirt');
/** Parça bu bisiklete olur mu? Arkası sert bisiklete amortisör takılmaz. */
export const fits = (item, bike) => (!item.fits || item.fits.includes(partClass(bike))) && (item.slot !== 'shock' || !!bike.geo.shock);

/** Bisiklete göre fabrika parçası olan yuvalar -> bedava parçanın kimliği. */
export const FACTORY = { paint2: 'c2_orj', fork: 'ma_orj', shock: 'am_orj', bar: 'gi_orj', grips: 'el_orj', saddle: 'se_orj', pedals: 'pe_orj' };

const P = (slot, id, name, price, desc, look, level) => ({ slot, id, name, price, ...(desc && { desc }), ...look, ...(level && { level }) });
// body: çatal gövdesi (models/bike-spec.js FORKS), tube: iç boru kaplaması (models/paint.js TUBE), lowers: alt bacak, ink: bacaktaki yazı rengi
const fork = (id, name, price, desc, fits, body, tube, lowers, text, add, level, more) => P('fork', id, name, price, desc, { fits, body, tube, lowers, text, add, ...more }, level);
// kind: 'coil' yaylı, 'air' havalı, 'airs' küçük havalı; spring: yay rengi, can: gövde
const shock = (id, name, price, desc, fits, kind, look, add, level) => P('shock', id, name, price, desc, { fits, kind, ...look, add }, level);
const LONG = ['dh', 'enduro'];

export const PARTS = [
  // --- Kadronun ikinci rengi: yazılar, çizgiler, solma
  P('paint2', 'c2_orj', 'Fabrika rengi', 0, null, { color: null }),
  P('paint2', 'c2_siyah', 'Kömür', 250, null, { color: '#17181a' }),
  P('paint2', 'c2_beyaz', 'Kireç', 250, null, { color: '#f4f0e6' }),
  P('paint2', 'c2_kor', 'Kor', 250, null, { color: '#f0601c' }),
  P('paint2', 'c2_kirmizi', 'Nar', 250, null, { color: '#c3231f' }),
  P('paint2', 'c2_sari', 'Limon', 250, null, { color: '#f3cf22' }),
  P('paint2', 'c2_yesil', 'Çimen', 250, null, { color: '#4fa83a' }),
  P('paint2', 'c2_turkuaz', 'Koy', 250, null, { color: '#14b3b4' }),
  P('paint2', 'c2_mavi', 'Emaye', 250, null, { color: '#1c57c4' }),
  P('paint2', 'c2_mor', 'Lavanta', 300, null, { color: '#7a4bc0' }),
  P('paint2', 'c2_pembe', 'Begonvil', 300, null, { color: '#dc3b8b' }),
  P('paint2', 'c2_altin', 'Altın', 900, null, { color: '#d3a02c' }),

  // --- Maşa
  P('fork', 'ma_orj', 'Fabrika maşası', 0, 'Bisikletle gelen'),
  fork('ma_tilki40', 'Tilki 40', 7800, 'Altın kaplama, yağ gibi kayar', ['dh'], 'dh40', 'altin', '#17181b', 'TİLKİ 40', { susp: 4 }, 5),
  fork('ma_tilki40_kor', 'Tilki 40 Kor', 8200, 'Altın kaplama, yağ gibi kayar', ['dh'], 'dh40', 'altin', '#ef6a17', 'TİLKİ 40', { susp: 4 }, 5, { ink: '#17181a' }),
  fork('ma_boksor', 'Kayaşok Boksör', 7100, 'Sert inişi yumuşatır', ['dh'], 'dh38', 'siyah', '#c4201d', 'BOKSÖR', { susp: 3 }, 4, { ink: '#f4f1e8' }),
  fork('ma_boksor_ay', 'Kayaşok Boksör Ay', 7300, 'Sert inişi yumuşatır', ['dh'], 'dh38', 'siyah', '#d9dcdf', 'BOKSÖR', { susp: 3 }, 4, { ink: '#17181a' }),
  fork('ma_oylin38', 'Öylin DH 38', 11500, 'Yarışçıların maşası', ['dh'], 'dh38', 'altin', '#1a1c20', 'ÖYLİN', { susp: 6 }, 9, { ink: '#f2c516' }),
  fork('ma_tilki38', 'Tilki 38', 6400, 'Uzun yol, dik inişe', ['enduro'], 'en38', 'altin', '#17181b', 'TİLKİ 38', { susp: 4 }, 4),
  fork('ma_tilki38_kor', 'Tilki 38 Kor', 6800, 'Uzun yol, dik inişe', ['enduro'], 'en38', 'altin', '#ef6a17', 'TİLKİ 38', { susp: 4 }, 4, { ink: '#17181a' }),
  fork('ma_zebra', 'Kayaşok Zebra', 5600, 'Kalın ayak, eğilmez', ['enduro'], 'en38', 'siyah', '#8b9095', 'ZEBRA', { susp: 3 }, 3, { ink: '#17181a' }),
  fork('ma_bomba', 'Marzuk Bomba', 4300, 'Eski usul, bakım istemez', ['enduro', 'patika'], 'tr36', 'siyah', '#c4201d', 'BOMBA', { susp: 3 }, 2, { ink: '#f4f1e8' }),
  fork('ma_tilki36', 'Tilki 36', 5200, 'Hafif, her yola gider', ['enduro', 'patika'], 'tr36', 'altin', '#17181b', 'TİLKİ 36', { susp: 3, agility: 2 }, 3),
  fork('ma_mizrak', 'Kayaşok Mızrak', 3900, 'Orman patikasının ustası', ['patika'], 'tr36', 'siyah', '#1a1b1e', 'MIZRAK', { susp: 3 }, 2, { ink: '#e9e6dc' }),
  fork('ma_santur', 'Santur 34', 1400, 'İlk iyi maşan', ['patika'], 'dj34', 'krom', '#20242a', 'SANTUR', { susp: 2 }, 0, { ink: '#e9e6dc' }),
  fork('ma_mizrak_dj', 'Kayaşok Mızrak DJ', 3600, 'Kısa yol, sert zıplama', ['dirt'], 'dj34', 'siyah', '#ece8dc', 'MIZRAK DJ', { jump: 2, susp: 1 }, 2, { ink: '#17181a' }),
  fork('ma_tilki_dj', 'Tilki 36 DJ', 4900, 'Kısa yol, sert zıplama', ['dirt'], 'dj34', 'altin', '#17181b', 'TİLKİ DJ', { jump: 3, susp: 1 }, 4),
  fork('ma_sirk', 'Manita Sirk', 3000, 'Takla atanların maşası', ['dirt'], 'dj34', 'siyah', '#169a9c', 'SİRK', { jump: 2 }, 2, { ink: '#f4f1e8' }),

  // --- Amortisör
  P('shock', 'am_orj', 'Fabrika amortisörü', 0, 'Bisikletle gelen'),
  shock('am_tilki_yay', 'Tilki Yay', 5200, 'Yaylı, yere yapışır', LONG, 'coil', { spring: '#f0701d', can: '#1b1c1f' }, { susp: 4 }, 3),
  shock('am_superyay', 'Kayaşok Süper Yay', 4600, 'Yaylı, yere yapışır', LONG, 'coil', { spring: '#c4201d', can: '#1b1c1f' }, { susp: 3 }, 3),
  shock('am_kasirga', 'Kasırga Yay', 5900, 'Yaylı, ayarı bol', LONG, 'coil', { spring: '#6f49b8', can: '#24262b' }, { susp: 4 }, 5),
  shock('am_oylin', 'Öylin Yay', 9200, 'Yarışçıların amortisörü', LONG, 'coil', { spring: '#f2c516', can: '#1b1c1f' }, { susp: 6 }, 8),
  shock('am_tilki_hava', 'Tilki Hava', 5400, 'Havalı, zıplatır', LONG, 'air', { can: '#1b1c1f', trim: '#d3a02c' }, { susp: 2, jump: 3 }, 3),
  shock('am_super_hava', 'Kayaşok Süper Hava', 4800, 'Havalı, zıplatır', LONG, 'air', { can: '#26282c', trim: '#c4201d' }, { susp: 1, jump: 3 }, 3),
  shock('am_tilki_mini', 'Tilki Mini Hava', 3800, 'Küçük, sert, zıplatır', ['dirt'], 'airs', { can: '#1b1c1f', trim: '#d3a02c' }, { jump: 3 }, 4),

  // --- Gidon. rise: fabrika yükselişine ek (m), metal: parlak eloksal, carbon: karbon örgü
  P('bar', 'gi_orj', 'Fabrika gidonu', 0, 'Bisikletle gelen'),
  P('bar', 'gi_kalin_altin', 'Rental Kalınbar Altın', 1500, 'Kalın boru, titremez', { color: '#cfa030', metal: true, add: { agility: 2 } }),
  P('bar', 'gi_kalin_siyah', 'Rental Kalınbar Siyah', 1400, 'Kalın boru, titremez', { color: '#17181b', add: { agility: 2 } }),
  P('bar', 'gi_kalin_kor', 'Rental Kalınbar Kor', 1500, 'Kalın boru, titremez', { color: '#e5571a', metal: true, add: { agility: 2 } }),
  P('bar', 'gi_yuksek', 'Rental Yüksek', 1700, 'Yüksek, önü kolay kalkar', { color: '#2468c8', metal: true, rise: 0.022, add: { air: 2 } }),
  P('bar', 'gi_ham', 'Tahin Ham', 1200, 'Boyasız alüminyum', { color: '#c4c8cb', metal: true }),
  P('bar', 'gi_mor', 'Tahin Mor', 1300, 'Eloksal, parlak', { color: '#6f42b5', metal: true }),
  P('bar', 'gi_karbon', 'Tilki Karbon', 4200, 'Hafif karbon', { color: '#1b1c1f', carbon: true, add: { agility: 3, air: 1 } }, 5),

  // --- Elcik
  P('grips', 'el_orj', 'Fabrika elciği', 0, 'Bisikletle gelen'),
  P('grips', 'el_siyah', 'Odun Siyah', 200, 'Yumuşak kauçuk', { color: '#18191b' }),
  P('grips', 'el_sakiz', 'Odun Sakız', 220, 'Yumuşak kauçuk', { color: '#b07a45' }),
  P('grips', 'el_kirmizi', 'Odun Nar', 220, 'Yumuşak kauçuk', { color: '#bf2420' }),
  P('grips', 'el_kor', 'Odun Kor', 220, 'Yumuşak kauçuk', { color: '#e8601c' }),
  P('grips', 'el_mavi', 'Odun Emaye', 220, 'Yumuşak kauçuk', { color: '#1d58c2' }),
  P('grips', 'el_turkuaz', 'Odun Koy', 220, 'Yumuşak kauçuk', { color: '#17adb0' }),
  P('grips', 'el_beyaz', 'Odun Kireç', 240, 'Yumuşak kauçuk, çabuk kirlenir', { color: '#ebe6da' }),
  P('grips', 'el_pembe', 'Odun Begonvil', 240, 'Yumuşak kauçuk', { color: '#d63a87' }),

  // --- Sele. shape: models/bike-kit.js'teki sele modeli
  P('saddle', 'se_orj', 'Fabrika selesi', 0, 'Bisikletle gelen'),
  P('saddle', 'se_argon', 'Argon Siyah', 600, 'İnce, kalçaya yer açar', { shape: 'saddle_dh', color: '#18191b' }),
  P('saddle', 'se_argon_kirmizi', 'Argon Nar', 650, 'İnce, kalçaya yer açar', { shape: 'saddle_dh', color: '#a8201d' }),
  P('saddle', 'se_argon_mavi', 'Argon Emaye', 650, 'İnce, kalçaya yer açar', { shape: 'saddle_dh', color: '#1d4f9f' }),
  P('saddle', 'se_beyaz', 'Kromaj Kireç', 650, 'Sert, kısa burun', { shape: 'saddle_dj', color: '#e6e1d4' }),
  P('saddle', 'se_deri', 'Kromaj Deri', 1100, 'Gerçek deri kaplama', { shape: 'saddle_trail', color: '#7a4a28' }),
  P('saddle', 'se_kor', 'Kromaj Kor', 650, 'Sert, kısa burun', { shape: 'saddle_dj', color: '#d9571c' }),

  // --- Pedal. shape: 'pedal_alloy' çivili alüminyum, 'pedal_comp' plastik
  P('pedals', 'pe_orj', 'Fabrika pedalı', 0, 'Bisikletle gelen'),
  P('pedals', 'pe_plastik_yesil', 'Van Tek Yeşil', 450, 'Plastik, hafif', { shape: 'pedal_comp', color: '#57b43c', add: { grip: 1 } }),
  P('pedals', 'pe_plastik_pembe', 'Van Tek Pembe', 450, 'Plastik, hafif', { shape: 'pedal_comp', color: '#dc3b8b', add: { grip: 1 } }),
  P('pedals', 'pe_plastik_beyaz', 'Van Tek Kireç', 450, 'Plastik, hafif', { shape: 'pedal_comp', color: '#e9e4d8', add: { grip: 1 } }),
  P('pedals', 'pe_damga', 'Krank Damga', 1600, 'Geniş taban, çivili', { shape: 'pedal_alloy', color: '#1d1e21', metal: true, add: { grip: 4 } }, 2),
  P('pedals', 'pe_damga_kirmizi', 'Krank Damga Nar', 1700, 'Geniş taban, çivili', { shape: 'pedal_alloy', color: '#b8211d', metal: true, add: { grip: 4 } }, 2),
  P('pedals', 'pe_damga_mavi', 'Krank Damga Emaye', 1700, 'Geniş taban, çivili', { shape: 'pedal_alloy', color: '#1f5fce', metal: true, add: { grip: 4 } }, 2),
  P('pedals', 'pe_damga_mor', 'Krank Damga Mor', 1700, 'Geniş taban, çivili', { shape: 'pedal_alloy', color: '#7440bd', metal: true, add: { grip: 4 } }, 2),
  P('pedals', 'pe_damga_altin', 'Krank Damga Altın', 2200, 'Geniş taban, çivili', { shape: 'pedal_alloy', color: '#d0a02e', metal: true, add: { grip: 4 } }, 4),
];
