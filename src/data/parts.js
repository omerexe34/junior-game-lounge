/**
 * Bisikletin değiştirilebilir parçaları: iki renk boya, çatal, amortisör, fren, disk, lastik, jant, arka göbek, aktarıcı, zincir, gidon, elcik, sele, pedal. Adlar uydurma markalardır, çevrilmez;
 * tone (rengin adı) ve desc (ne işe yarar, en çok beş kelime) İngilizcedir, ekrana basan t() ile çevirir.
 * Her yuvanın bedava bir fabrika parçası vardır (<önek>_orj): bisikletin kendi parçası. Her bisiklet kendi parçalarını saklar (game/store.js builds).
 * Ölçü ve biçim models/bike-spec.js ile bike-build.js'te, renk models/paint.js'te okunur.
 *   fits: takıldığı bisiklet sınıfları (yoksa hepsi). add: sürüşe katkısı, 0..100 ölçeğinde artı; yazmayan parça yalnız görünüştür. calm 0..1: merdivenin ne kadarını yutar.
 */

/** Bisikletin sınıfı: çift taçlı iniş, uzun yollu enduro, patika, kısa yollu dirt. */
export const partClass = ({ geo: g }) => (g.fork === 'dual' ? 'dh' : g.travelF > 0.155 ? 'enduro' : g.travelF > 0.11 ? 'trail' : 'dirt');
/** Tekerlerin takımı: göbeğin sınıfı ile ön ve arka tekerin boyu. Başka bisikletin fabrika tekeri yalnız aynı takıma girer. */
export const wheelKey = b => { const size = r => (r < 0.318 ? 24 : r < 0.342 ? 26 : r < 0.3585 ? 27 : 29); return [partClass(b), size(b.geo.wheelR), size(b.geo.wheelRr || b.geo.wheelR)].join('.'); };
/** Parça bu bisiklete olur mu? Arkası sert bisiklete amortisör takılmaz. */
export const fits = (item, bike) => (!item.fits || item.fits.includes(partClass(bike))) && (item.slot !== 'shock' || !!bike.geo.shock) && !item.skip?.includes(bike.id) && (!item.wheels || item.wheels === wheelKey(bike)); // skip: kutusu o kadroya giren amortisör

/** Sınıfı tuttuğu hâlde bu bisiklete neden olmaz: garajdaki sözün anahtarı (ui/garaj.js WHY). Sınıfı da tutmuyorsa null: o zaman raf takıldığı sınıfları sayar. */
export const whyNot = (item, bike) => (!item.skip?.includes(bike.id) || (item.fits && !item.fits.includes(partClass(bike))) ? null : item.slot !== 'mech' ? 'size' : { sis: 'box', sahin: 'hub', kaya: item.model === 'gergi' ? 'one' : 'old' }[bike.id] || 'old');

/** Aynı parçanın iki rengi mi? Garajda tek kancada asılıdır, ikinci rengi ucuzdur (game/store.js cost). */
export const sameModel = (a, b) => a.slot === b.slot && a.name === b.name;

/** Yuva -> bisikletin kendi parçasının kimliği. */
export const FACTORY = { paint: 'p_orj', paint2: 'c2_orj', fork: 'ma_orj', shock: 'am_orj', brakes: 'br_orj', rotor: 'di_orj', tires: 'ti_orj', rims: 'ri_orj', hub: 'hu_orj', bar: 'gi_orj', grips: 'el_orj', saddle: 'se_orj', pedals: 'pe_orj', mech: 'ak_orj', chain: 'zi_orj' };

/** Bisikletin fabrikadan gelen göbeği; tabloda adı olmayan bisiklette sıradan 24 dişlidir. */
const HUBS = { marti: 'hu_18', kaya: 'hu_18', yoruk: 'hu_24', keci: 'hu_24', cakal: 'hu_24', ari: 'hu_faith5_mor', taklaci: 'hu_profila_siyah', poyraz: 'hu_dt36', sahin: 'hu_dt36', boran: 'hu_dt36', devran: 'hu_dt36', kartal: 'hu_faith4_siyah', yaman: 'hu_faith5_siyah', lodos: 'hu_faith4_siyah', sis: 'hu_hydro_siyah', firtina: 'hu_dt54', kackar: 'hu_hydro_siyah', kasirga: 'hu_hydro_siyah', ida: 'hu_kris_siyah' };
export const stockHub = bike => HUBS[bike.id] || 'hu_24';
/**
 * Fabrika aktarıcısının sayıları, dükkândakilerle aynı ölçekte: bisikletin stats'ı bu takımı zaten içerir, takılan takımdan yalnız aradaki fark sayılır (catalog.js deriveStats). Böylece düşük takım yokuşu gerçekten yavaşlatır.
 * accel büyük dişlidir: tek dişli < yedi < dokuz < on iki vites < kablosuz; agility arka tekerin hafifliği; hush aktarıcının satırındakiyle aynı. Takımın kendisi models/drive-kit.js STOCK_DRIVE ve bike-kit.js KIT'tedir.
 */
const SEVEN = { accel: -2, agility: 1, hush: 0.4 }, TWELVE = { accel: 2, hush: 0.4 }, RADIO = { accel: 6, agility: 1, hush: 0.6 };
const MECHS = { marti: TWELVE, yoruk: TWELVE, boran: TWELVE, poyraz: RADIO, kackar: RADIO, devran: RADIO, kaya: { accel: -3, agility: 2, hush: 0.5 }, taklaci: { accel: 2, speed: -1, hush: 0.3 }, keci: { hush: 0.3 }, cakal: { accel: -2, speed: 2, hush: 0.3 }, sis: { hush: 0.6 } };
export const stockMech = bike => MECHS[bike.id] || SEVEN;
/**
 * Göbeklerin sesi (alanların anlamı audio/hub.js'te). Diş ve tırnak sayıları gerçektir; kovan ve halka ölçüleri (mm) tınıyı verir. mix: pes gövde, kovan, halka, hava, kuru vuruş.
 * Ucuz teneke kovan küçük ve ince çınlar, iri iniş kovanı tok ve sert, halka dişliler düzgün ve vızıltılı, çok dişliler ince ince öter. 3-5 kHz arası kulağı yorar: hiçbirinin asıl tınısı orada değildir.
 */
const VOICE = {
  f18: { pts: 18, pawls: 2, odd: 0.1, snap: 0.45, hop: 0.45, shell: [24, 2.6], ring: [16.5, 3], live: 1.1, mix: [0.5, 0.8, 1, 0.7, 0.6], top: 9500, ease: 0.53, loud: 0.94 },
  f24: { pts: 24, pawls: 2, odd: 0.08, snap: 0.4, hop: 0.4, shell: [26, 2.8], ring: [17, 3.1], live: 1, mix: [0.6, 0.8, 0.85, 0.7, 0.6], top: 9500, ease: 0.62, loud: 0.93 },
  faith4: { root: 'hu_faith4_siyah', pts: 44, pawls: 4, odd: 0.045, snap: 1, hop: 0.35, shell: [30, 3.4], ring: [17.5, 3.4], live: 1.05, mix: [1, 1, 0.8, 0.8, 0.5], top: 13000, ease: 0.75, loud: 1.47 },
  faith5: { root: 'hu_faith5_siyah', pts: 108, sets: 2, pawls: 3, odd: 0.045, snap: 0.9, hop: 0.3, shell: [29, 3.4], ring: [17, 3.4], live: 0.95, mix: [1, 1, 0.8, 0.8, 0.5], top: 12500, ease: 0.52, loud: 1.46 },
  kris: { root: 'hu_kris_siyah', pts: 72, pawls: 3, odd: 0.03, snap: 0.75, hop: 0.15, shell: [30, 3.5], ring: [18, 3.8], live: 1.3, fan: 0.11, mix: [0.7, 1.1, 1.2, 0.6, 0.4], top: 10500, ease: 0.77, loud: 1.27 },
  hydro: { root: 'hu_hydro_siyah', pts: 690, sets: 6, odd: 0.05, snap: 0.85, hop: 0, shell: [28, 3.3], ring: [17, 3.7], live: 1.1, fan: 0.12, mix: [1, 1, 0.9, 0.8, 0.4], top: 12500, ease: 0.72, loud: 1.41 },
  dt18: { pts: 18, pawls: 3, odd: 0.012, snap: 0.55, hop: 0.2, shell: [30, 3.1], ring: [18, 3.7], live: 0.95, mix: [0.7, 1, 0.85, 0.7, 0.4], top: 9500, ease: 1, loud: 1.1 },
  dt36: { pts: 36, pawls: 3, odd: 0.012, snap: 0.62, hop: 0.18, shell: [29, 3.2], ring: [18, 3.8], live: 0.95, fan: 0.12, mix: [0.6, 1, 1.05, 0.7, 0.4], top: 10000, ease: 0.75, loud: 1.17 },
  dt54: { pts: 54, pawls: 3, odd: 0.012, snap: 0.7, hop: 0.15, shell: [28, 3.3], ring: [17.5, 3.8], live: 1, fan: 0.12, mix: [0.55, 1, 1.3, 0.75, 0.4], top: 11000, ease: 0.59, loud: 0.98 },
  hadlow: { pts: 72, sets: 2, pawls: 2, odd: 0.03, snap: 0.75, hop: 0.2, shell: [27, 3], ring: [16.5, 3.5], live: 0.55, mix: [0.8, 0.8, 0.6, 0.9, 0.6], top: 11000, ease: 0.78, loud: 0.98 },
  profila: { root: 'hu_profila_siyah', pts: 204, sets: 2, pawls: 3, odd: 0.035, snap: 1, hop: 0.2, shell: [25, 3], ring: [16, 3.3], live: 1, fan: 0.12, side: 0.3, mix: [0.8, 1, 1, 0.7, 0.4], top: 13000, ease: 0.61, loud: 1.51 },
  sessiz: { pts: 0 },
};

const P = slot => (id, name, tone, price, look, level) => ({ slot, id, name, price, ...(tone && { tone }), ...look, ...(level && { level }) });
const paint = (id, name, price, color, look, level) => P('paint')(id, name, null, price, { color, ...look }, level), second = (id, name, price, color, look) => P('paint2')(id, name, null, price, { color, ...look });
const brake = P('brakes'), disc = P('rotor'), tyre = P('tires'), rim = P('rims'), hub = P('hub'), fork = P('fork'), shock = P('shock'), bar = P('bar'), grip = P('grips'), saddle = P('saddle'), pedal = P('pedals'), mech = P('mech'), chain = P('chain');
const DH = ['dh'], LONG = ['dh', 'enduro'], END = ['enduro'], MID = ['enduro', 'trail'], TRAIL = ['trail'], DIRT = ['dirt'], FAITH = [['siyah', 'Black', '#18191b'], ['gumus', 'Silver', '#c3c7ca'], ['kirmizi', 'Red', '#b8211d'], ['mavi', 'Blue', '#1f5fce'], ['mor', 'Purple', '#7440bd'], ['turuncu', 'Orange', '#e8641c']], INK = '#e9e6dc', NIGHT = '#17181a', STEEL = '#8d949b';

export const PARTS = [
  // Kadro rengi. Yüzey: varsayılan parlak vernik; matte mat, satin ipek mat, flake simli, metal çıplak metal
  paint('p_orj', 'Factory colour', 0, null),
  paint('p_krem', 'Chalk white', 450, '#f3ecdc', { satin: true }), paint('p_mat', 'Matte black', 900, '#1c1d1f', { matte: true }), paint('p_duman', 'Smoke grey', 600, '#6d747b', { matte: true }), paint('p_kum', 'Desert sand', 600, '#c7a97b', { matte: true }),
  paint('p_zeytin', 'Olive', 400, '#6b7a35', { matte: true }), paint('p_orman', 'Forest green', 600, '#17503c', { flake: true }), paint('p_buz', 'Ice blue', 500, '#a6d2de'), paint('p_turkuaz', 'Turquoise', 450, '#12a0a8'),
  paint('p_deniz', 'Sea blue', 400, '#1773b8'), paint('p_gece', 'Midnight', 700, '#16264d', { flake: true }), paint('p_mor', 'Ultraviolet', 800, '#5a33b8', { flake: true }), paint('p_begonvil', 'Magenta', 600, '#c72a78'),
  paint('p_nar', 'Race red', 500, '#c0161c'), paint('p_kiremit', 'Terracotta', 400, '#c8502b', { satin: true }), paint('p_sinyal', 'Signal orange', 500, '#f2681a'), paint('p_limon', 'Lemon', 500, '#f0d02c'),
  paint('p_ham', 'Raw aluminium', 1200, '#c3c7ca', { metal: true }), paint('p_altin', 'Gold', 3800, '#d9a520', { metal: true }, 8),

  // Kadronun ikinci rengi: yazılar, çizgiler, solma. tonal: kadronun kendi renginin açığı ya da koyusu
  second('c2_orj', 'Factory lines', 0, null),
  second('c2_ton', 'Tone on tone', 400, null, { tonal: true }), second('c2_siyah', 'Black', 250, NIGHT), second('c2_beyaz', 'White', 250, '#f4f0e6'), second('c2_gumus', 'Silver', 350, '#c2c7cb', { metal: true }),
  second('c2_sari', 'Yellow', 250, '#f3cf22'), second('c2_neon', 'Neon', 350, '#d3ee2c'), second('c2_yesil', 'Green', 250, '#3f9e3c'), second('c2_nane', 'Mint', 300, '#8bd8b4'), second('c2_turkuaz', 'Teal', 250, '#14b3b4'), second('c2_gok', 'Sky blue', 250, '#79c2ea'),
  second('c2_mavi', 'Blue', 250, '#1c57c4'), second('c2_mor', 'Purple', 300, '#7a4bc0'), second('c2_pembe', 'Pink', 300, '#e2478f'), second('c2_bordo', 'Burgundy', 300, '#7c1a2c'), second('c2_kirmizi', 'Red', 250, '#c9241f'), second('c2_kor', 'Orange', 250, '#f0601c'),
  second('c2_bakir', 'Copper', 500, '#c0703c', { metal: true }), second('c2_altin', 'Gold', 900, '#d3a02c', { metal: true }),

  // Çatal. body: gövdesi (models/fork-kit.js FORKS), tube: iç boru kaplaması (models/paint.js TUBE), lowers: alt bacağın rengi (matte: mat), ink: üstündeki yazı, line: bacakta yazan seri, knob: üst düğmenin rengi
  fork('ma_orj', 'Factory fork', null, 0, { desc: 'Came with the bike' }),
  fork('ma_rox40', 'Rox 40 Factory', 'Black', 5800, { desc: 'Goldcoat legs, slides like oil', fits: DH, body: 'rox40', tube: 'altin', lowers: NIGHT, ink: INK, add: { susp: 6, calm: 0.3 } }, 5),
  fork('ma_rox40_kor', 'Rox 40 Factory', 'Orange', 6000, { desc: 'Goldcoat legs, slides like oil', fits: DH, body: 'rox40', tube: 'altin', lowers: '#ee6a1b', ink: NIGHT, add: { susp: 6, calm: 0.3 } }, 5),
  fork('ma_rox40_ak', 'Rox 40 Factory', 'White', 6000, { desc: 'Goldcoat legs, slides like oil', fits: DH, body: 'rox40', tube: 'altin', lowers: '#eceae4', ink: NIGHT, add: { susp: 6, calm: 0.3 } }, 6),
  fork('ma_rox40_sade', 'Rox 40 Elite', 'Black', 4000, { desc: 'Same bones, plain black tubes', fits: DH, body: 'rox40', tube: 'siyah', lowers: NIGHT, ink: '#aab0b6', matte: true, line: 'elite', knob: STEEL, add: { susp: 4, calm: 0.2 } }, 3),
  fork('ma_welter', 'Rokko Baxxer Ultimate', 'Red', 5600, { desc: 'Swallows the biggest drops', fits: DH, body: 'baxxer', tube: 'siyah', lowers: '#a80c14', ink: INK, add: { susp: 6, agility: 1, calm: 0.3 } }, 5),
  fork('ma_baxxer', 'Rokko Baxxer Ultimate', 'Black', 5500, { desc: 'Swallows the biggest drops', fits: DH, body: 'baxxer', tube: 'siyah', lowers: '#0e0f11', ink: '#c9cdd1', add: { susp: 6, agility: 1, calm: 0.3 } }, 5),
  fork('ma_welter_ay', 'Rokko Baxxer Select', 'Silver', 3600, { desc: 'Same legs, simpler inside', fits: DH, body: 'baxxer', line: 'select', tube: 'siyah', lowers: '#b9bec3', ink: NIGHT, knob: '#2a2c2f', add: { susp: 3, calm: 0.2 } }, 3),
  fork('ma_58', 'Marzano Bombard 58', 'Red', 4400, { desc: 'Big legs, afraid of nothing', fits: DH, body: 'bombard58', tube: 'siyah', lowers: '#c60d17', ink: '#f6f4ee', add: { susp: 5, calm: 0.3 } }, 3),
  fork('ma_58_kara', 'Marzano Bombard 58', 'Black', 4300, { desc: 'Big legs, afraid of nothing', fits: DH, body: 'bombard58', tube: 'siyah', lowers: '#131416', ink: '#e4352b', matte: true, add: { susp: 5, calm: 0.3 } }, 3),
  fork('ma_eldorado', 'Manitoba Eldorado Pro', 'Black', 6800, { desc: 'Upside down and glued down', fits: DH, body: 'eldorado', tube: 'krom', lowers: '#0c0d0f', ink: INK, add: { susp: 7, agility: 2, calm: 0.3 } }, 7),
  fork('ma_eldorado_kir', 'Manitoba Eldorado Pro', 'Red', 7000, { desc: 'Upside down and glued down', fits: DH, body: 'eldorado', tube: 'krom', lowers: '#b8121b', ink: '#f6f4ee', knob: '#c39a3a', add: { susp: 7, agility: 2, calm: 0.3 } }, 8),
  fork('ma_nordin', 'Nordin DH38', 'Black', 8200, { desc: 'What the race teams ride', fits: DH, body: 'dh38', tube: 'altin', lowers: '#1a1c20', ink: '#f2c516', add: { susp: 8, agility: 3, calm: 0.4 } }, 9),
  fork('ma_rox38', 'Rox 38 Factory', 'Black', 4200, { desc: 'Long legs, steep trails', fits: END, body: 'rox38', tube: 'altin', lowers: NIGHT, ink: INK, add: { susp: 6, calm: 0.3 } }, 4),
  fork('ma_rox38_kor', 'Rox 38 Factory', 'Orange', 4400, { desc: 'Long legs, steep trails', fits: END, body: 'rox38', tube: 'altin', lowers: '#ff7a2c', ink: NIGHT, add: { susp: 6, calm: 0.3 } }, 4),
  fork('ma_rox38_orman', 'Rox 38 Factory', 'Green', 4600, { desc: 'Long legs, steep trails', fits: END, body: 'rox38', tube: 'altin', lowers: '#0e3a27', ink: INK, add: { susp: 6, calm: 0.3 } }, 6),
  fork('ma_rox38_sade', 'Rox 38 Elite', 'Black', 2900, { desc: 'Same bones, plain black tubes', fits: END, body: 'rox38', tube: 'siyah', lowers: NIGHT, ink: '#aab0b6', matte: true, line: 'elite', knob: STEEL, add: { susp: 4, calm: 0.2 } }, 2),
  fork('ma_zek_kirmizi', 'Rokko ZEK Ultimate', 'Gloss red', 4200, { desc: 'Stiff legs, no flex', fits: END, body: 'zek', tube: 'siyah', lowers: '#e2000c', ink: '#ffffff', knob: '#1b1c1f', candy: true, add: { susp: 6, agility: 1, calm: 0.3 } }, 4),
  fork('ma_zek', 'Rokko ZEK Ultimate', 'Black', 4000, { desc: 'Stiff legs, no flex', fits: END, body: 'zek', tube: 'siyah', lowers: '#0e0f11', ink: '#c9cdd1', add: { susp: 6, agility: 1, calm: 0.3 } }, 4),
  fork('ma_okapi', 'Rokko ZEK Ultimate', 'Grey', 4000, { desc: 'Stiff legs, no flex', fits: END, body: 'zek', tube: 'siyah', lowers: '#7d848b', ink: NIGHT, add: { susp: 6, agility: 1, calm: 0.3 } }, 4),
  fork('ma_zek_beyaz', 'Rokko ZEK Ultimate', 'White', 4100, { desc: 'Stiff legs, no flex', fits: END, body: 'zek', tube: 'siyah', lowers: '#eceae4', ink: NIGHT, add: { susp: 6, agility: 1, calm: 0.3 } }, 4),
  fork('ma_zek_sel', 'Rokko ZEK Select', 'Black', 2500, { desc: 'Same legs, simpler inside', fits: END, body: 'zek', line: 'select', tube: 'siyah', lowers: '#1e2023', ink: '#8d9298', matte: true, knob: '#2a2c2f', add: { susp: 3, calm: 0.2 } }, 2),
  fork('ma_mezzo', 'Manitoba Mezzo Pro', 'Black', 3500, { desc: 'Rear arch, stiff and light', fits: END, body: 'mezzo', tube: 'siyah', lowers: '#101113', ink: '#b9bec3', matte: true, add: { susp: 5, agility: 3, calm: 0.2 } }, 3),
  fork('ma_mezzo_ak', 'Manitoba Mezzo Pro', 'White', 3600, { desc: 'Rear arch, stiff and light', fits: END, body: 'mezzo', tube: 'siyah', lowers: '#eceae4', ink: NIGHT, add: { susp: 5, agility: 3, calm: 0.2 } }, 4),
  fork('ma_durolite', 'Sunrise Durolite 38', 'Black', 2200, { desc: 'Big legs, small price', fits: END, body: 'durolite', tube: 'siyah', lowers: '#101113', ink: '#e9e6dc', add: { susp: 4, calm: 0.2 } }),
  fork('ma_durolite_mavi', 'Sunrise Durolite 38', 'Blue', 2300, { desc: 'Big legs, small price', fits: END, body: 'durolite', tube: 'siyah', lowers: '#1553b8', ink: '#f6f4ee', add: { susp: 4, calm: 0.2 } }, 2),
  fork('ma_bombard', 'Marzano Bombard Z1', 'Red', 2800, { desc: 'Old school, never quits', fits: MID, body: 'z1', tube: 'siyah', lowers: '#c60d17', ink: '#f6f4ee', add: { susp: 4, calm: 0.3 } }, 2),
  fork('ma_z1_kara', 'Marzano Bombard Z1', 'Black', 2700, { desc: 'Old school, never quits', fits: MID, body: 'z1', tube: 'siyah', lowers: '#131416', ink: '#e4352b', matte: true, add: { susp: 4, calm: 0.3 } }, 2),
  fork('ma_rox36', 'Rox 36 Factory', 'Black', 3600, { desc: 'Light, turns fast', fits: MID, body: 'rox36', tube: 'altin', lowers: NIGHT, ink: INK, add: { susp: 4, agility: 5, calm: 0.2 } }, 3),
  fork('ma_rox36_kor', 'Rox 36 Factory', 'Orange', 3800, { desc: 'Light, turns fast', fits: MID, body: 'rox36', tube: 'altin', lowers: '#ff7a2c', ink: NIGHT, add: { susp: 4, agility: 5, calm: 0.2 } }, 3),
  fork('ma_rox36_mavi', 'Rox 36 Factory', 'Blue', 4000, { desc: 'Light, turns fast', fits: MID, body: 'rox36', tube: 'altin', lowers: '#0d4a86', ink: INK, add: { susp: 4, agility: 5, calm: 0.2 } }, 5),
  fork('ma_rox36_sade', 'Rox 36 Elite', 'Black', 2500, { desc: 'Same bones, plain black tubes', fits: MID, body: 'rox36', tube: 'siyah', lowers: NIGHT, ink: '#aab0b6', matte: true, line: 'elite', knob: STEEL, add: { susp: 3, agility: 3, calm: 0.1 } }, 1),
  fork('ma_sonnet', 'Rokko Lyrix Ultimate', 'White', 3000, { desc: 'Smooth on forest roots', fits: MID, body: 'lyrix', tube: 'siyah', lowers: '#eceae4', ink: NIGHT, add: { susp: 5, agility: 2, calm: 0.2 } }, 3),
  fork('ma_lyrix', 'Rokko Lyrix Ultimate', 'Black', 2900, { desc: 'Smooth on forest roots', fits: MID, body: 'lyrix', tube: 'siyah', lowers: '#0e0f11', ink: '#c9cdd1', add: { susp: 5, agility: 2, calm: 0.2 } }, 3),
  fork('ma_lyrix_yesil', 'Rokko Lyrix Ultimate', 'Green', 3100, { desc: 'Smooth on forest roots', fits: MID, body: 'lyrix', tube: 'siyah', lowers: '#1c6b4c', ink: '#e8e2cf', add: { susp: 5, agility: 2, calm: 0.2 } }, 3),
  fork('ma_lyrix_sel', 'Rokko Lyrix Select', 'Black', 1900, { desc: 'Same legs, simpler inside', fits: MID, body: 'lyrix', line: 'select', tube: 'siyah', lowers: '#1e2023', ink: '#8d9298', matte: true, knob: '#2a2c2f', add: { susp: 3, calm: 0.1 } }, 2),
  fork('ma_35gold', 'Rokko 35 Gold', 'Black', 900, { desc: 'Cheap, strong, gold legs', fits: MID, body: 'altin35', tube: 'sari', lowers: '#111214', ink: '#d9a441', add: { susp: 2 } }),
  fork('ma_35gold_kir', 'Rokko 35 Gold', 'Red', 950, { desc: 'Cheap, strong, gold legs', fits: MID, body: 'altin35', tube: 'sari', lowers: '#c4201d', ink: INK, add: { susp: 2 } }),
  fork('ma_rox34', 'Rox 34 Factory', 'Black', 2900, { desc: 'Slim, quick, for long rides', fits: TRAIL, body: 'rox34', tube: 'altin', lowers: NIGHT, ink: INK, add: { susp: 3, agility: 6 } }, 2),
  fork('ma_rox34_ak', 'Rox 34 Factory', 'White', 3000, { desc: 'Slim, quick, for long rides', fits: TRAIL, body: 'rox34', tube: 'altin', lowers: '#eceae4', ink: NIGHT, add: { susp: 3, agility: 6 } }, 3),
  fork('ma_rox34_ritim', 'Rox 34 Rhythm', 'Black', 1500, { desc: 'Honest fork, fair price', fits: TRAIL, body: 'rox34', tube: 'siyah', lowers: NIGHT, ink: INK, matte: true, line: 'rhythm', knob: '#2f6fd0', add: { susp: 2, agility: 3 } }),
  fork('ma_sunrise', 'Sunrise 34', 'Blue', 1100, { desc: 'Your first good fork', fits: TRAIL, body: 'sunrise34', tube: 'krom', lowers: '#1553b8', ink: '#f6f4ee', add: { susp: 3 } }),
  fork('ma_sunrise_kara', 'Sunrise 34', 'Black', 1000, { desc: 'Your first good fork', fits: TRAIL, body: 'sunrise34', tube: 'siyah', lowers: '#101113', ink: INK, add: { susp: 3 } }),
  fork('ma_lance', 'Rokko Spike Ultimate', 'Black', 2500, { desc: 'Light, quick up front', fits: TRAIL, body: 'spike', tube: 'siyah', lowers: '#0e0f11', ink: '#e4352b', add: { susp: 3, agility: 5 } }, 2),
  fork('ma_spike_gumus', 'Rokko Spike Ultimate', 'Silver', 2600, { desc: 'Light, quick up front', fits: TRAIL, body: 'spike', tube: 'siyah', lowers: '#b9bec3', ink: NIGHT, add: { susp: 3, agility: 5 } }, 2),
  fork('ma_spike_sel', 'Rokko Spike Select', 'Black', 1500, { desc: 'Same legs, simpler inside', fits: TRAIL, body: 'spike', line: 'select', tube: 'siyah', lowers: '#1e2023', ink: '#8d9298', matte: true, knob: '#2a2c2f', add: { susp: 2, agility: 3 } }),
  fork('ma_carnival', 'Manitoba Carnival Expert', 'Teal', 1800, { desc: 'Short, stiff, for tricks', fits: DIRT, body: 'carnival', tube: 'siyah', lowers: '#169a9c', ink: '#f6f4ee', add: { jump: 7, air: 3 } }, 2),
  fork('ma_carnival_kara', 'Manitoba Carnival Expert', 'Black', 1700, { desc: 'Short, stiff, for tricks', fits: DIRT, body: 'carnival', tube: 'siyah', lowers: '#101113', ink: INK, matte: true, add: { jump: 7, air: 3 } }, 2),
  fork('ma_rox_dj', 'Rox 36 DJ Factory', 'Orange', 3300, { desc: 'Goldcoat legs, big pop', fits: DIRT, body: 'rox36dj', tube: 'altin', lowers: '#ee6a1b', ink: NIGHT, add: { jump: 12, susp: 3 } }, 5),
  fork('ma_rox_dj_kara', 'Rox 36 DJ Factory', 'Black', 3200, { desc: 'Goldcoat legs, big pop', fits: DIRT, body: 'rox36dj', tube: 'altin', lowers: NIGHT, ink: INK, add: { jump: 12, susp: 3 } }, 4),
  fork('ma_rox_dj_ak', 'Rox 36 DJ Elite', 'White', 2400, { desc: 'Same bones, plain black tubes', fits: DIRT, body: 'rox36dj', tube: 'siyah', lowers: '#eceae4', ink: NIGHT, knob: STEEL, add: { jump: 9, susp: 2 } }, 2),
  fork('ma_bombard_dj', 'Marzano Bombard DJ', 'Red', 1900, { desc: 'Takes hard landings all day', fits: DIRT, body: 'bombarddj', tube: 'siyah', lowers: '#c60d17', ink: '#f6f4ee', add: { jump: 7, susp: 3 } }, 2),
  fork('ma_bombard_dj_kara', 'Marzano Bombard DJ', 'Black', 1800, { desc: 'Takes hard landings all day', fits: DIRT, body: 'bombarddj', tube: 'siyah', lowers: '#131416', ink: '#f6f4ee', matte: true, add: { jump: 7, susp: 3 } }, 2),
  fork('ma_lance_dj', 'Rokko Spike DJ', 'White', 2300, { desc: 'Pops off every lip', fits: DIRT, body: 'spikedj', tube: 'siyah', lowers: '#eceae4', ink: NIGHT, add: { jump: 10, susp: 1 } }, 3),
  fork('ma_spikedj', 'Rokko Spike DJ', 'Black', 2200, { desc: 'Pops off every lip', fits: DIRT, body: 'spikedj', tube: 'siyah', lowers: '#0e0f11', ink: '#c9cdd1', add: { jump: 10, susp: 1 } }, 3),

  // Amortisör. kind: 'coil' yaylı, 'air' havalı; model: gövdesi (models/shock-kit.js); can: gövde, spring: yay, trim: eloksal halkalar
  shock('am_orj', 'Factory shock', null, 0, { desc: 'Came with the bike' }),
  shock('am_super_yay', 'Rokko Super Duplex Ultimate Coil', 'Red', 2800, { desc: 'Coil, sticks to the ground', fits: LONG, kind: 'coil', model: 'sdc', spring: '#cf2022', can: '#222428', trim: '#f0242a', add: { susp: 4, calm: 0.3 } }, 3),
  shock('am_super_yay_siyah', 'Rokko Super Duplex Ultimate Coil', 'Black', 2800, { desc: 'Coil, sticks to the ground', fits: LONG, kind: 'coil', model: 'sdc', spring: '#1d1e21', can: '#222428', trim: '#f0242a', add: { susp: 4, calm: 0.3 } }, 3),
  shock('am_vivant_yay', 'Rokko Vivant Ultimate Coil', 'Black', 4600, { desc: 'Coil, eats rough stairs', fits: LONG, kind: 'coil', model: 'vvc', spring: '#1d1e21', can: '#222428', trim: '#f0242a', add: { susp: 7, calm: 0.5 } }, 6),
  shock('am_vivant_yay_kirmizi', 'Rokko Vivant Ultimate Coil', 'Red', 4600, { desc: 'Coil, eats rough stairs', fits: LONG, kind: 'coil', model: 'vvc', spring: '#cf2022', can: '#222428', trim: '#f0242a', add: { susp: 7, calm: 0.5 } }, 6),
  shock('am_rox_yay', 'Rox DHZ2 Factory', 'Orange', 3600, { desc: 'Coil, sticks to the ground', fits: LONG, skip: ['sahin', 'devran'], kind: 'coil', model: 'dhz2', spring: '#ff7d1f', can: '#222326', trim: '#d3203a', add: { susp: 6, calm: 0.35 } }, 4),
  shock('am_rox_dhz2_siyah', 'Rox DHZ2 Factory', 'Black', 3600, { desc: 'Coil, sticks to the ground', fits: LONG, skip: ['sahin', 'devran'], kind: 'coil', model: 'dhz2', spring: '#1d1e21', can: '#222326', trim: '#d3203a', add: { susp: 6, calm: 0.35 } }, 4),
  shock('am_bombard_cr', 'Marzano Bombard CR', 'Red', 1900, { desc: 'Coil, simple and strong', fits: LONG, kind: 'coil', model: 'bcr', spring: '#d81f1c', can: '#303237', trim: '#e0201f', add: { susp: 3, calm: 0.25 } }, 2),
  shock('am_jaden', 'DVX Jaden X', 'Green', 3200, { desc: 'Coil, soft on rough ground', fits: LONG, kind: 'coil', model: 'jad', spring: '#38c72b', can: '#232529', trim: '#3fd22f', add: { susp: 5, calm: 0.35 } }, 4),
  shock('am_kitsune', 'Cinder Creek Kitsune Coil', 'Graphite', 4200, { desc: 'Coil, eats rough stairs', fits: LONG, kind: 'coil', model: 'kit', spring: '#7b8087', can: '#2a2c30', trim: '#f2681c', add: { susp: 5, calm: 0.5 } }, 5),
  shock('am_typhoon', 'Cinder Creek Kitsune Coil', 'Purple', 4200, { desc: 'Coil, eats rough stairs', fits: LONG, kind: 'coil', model: 'kit', spring: '#7346c4', can: '#2a2c30', trim: '#8f5be0', add: { susp: 5, calm: 0.5 } }, 5),
  shock('am_storica', 'XTE Storica', 'White', 5600, { desc: 'Coil, race bred and light', fits: LONG, kind: 'coil', model: 'sto', spring: '#eceded', can: '#1f2124', trim: '#e01f26', add: { susp: 8, jump: 2, calm: 0.5 } }, 7),
  shock('am_nordin', 'Nordin TTZ22', 'Yellow', 6200, { desc: 'Coil, the racers choice', fits: LONG, skip: ['devran'], kind: 'coil', model: 'ttz', spring: '#f6c414', can: '#2c2f34', trim: '#f0b32c', add: { susp: 9, jump: 4, calm: 0.5 } }, 8),
  shock('am_topas', 'DVX Topas', 'Black', 2700, { desc: 'Air, light and lively', fits: LONG, kind: 'air', model: 'top', can: '#232529', trim: '#3fd22f', add: { susp: 1, jump: 9 } }, 3),
  shock('am_kitsune_hava', 'Cinder Creek Kitsune Air', 'Black', 4400, { desc: 'Air, steady over the edges', fits: LONG, kind: 'air', model: 'kita', can: '#2a2c30', trim: '#f2681c', add: { susp: 5, jump: 11, calm: 0.2 } }, 5),
  shock('am_super_hava', 'Rokko Super Duplex Ultimate Air', 'Black', 3000, { desc: 'Air, jumps higher', fits: LONG, kind: 'air', model: 'sda', can: '#222428', trim: '#f0242a', add: { susp: 1, jump: 10 } }, 3),
  shock('am_vivant_hava', 'Rokko Vivant Ultimate Air', 'Black', 4800, { desc: 'Air, big can, soft landings', fits: LONG, kind: 'air', model: 'vva', can: '#222428', trim: '#f0242a', add: { susp: 6, jump: 12, calm: 0.2 } }, 6),
  shock('am_nordin_hava', 'Nordin TTZ Air', 'Black', 5800, { desc: 'Air, calm at full speed', fits: LONG, kind: 'air', model: 'ttza', can: '#2c2f34', trim: '#f0b32c', add: { susp: 6, jump: 14, calm: 0.3 } }, 7),
  shock('am_rox_hover', 'Rox Hover Factory', 'Gold', 2600, { desc: 'Air, slim and very light', fits: LONG, kind: 'air', model: 'hov', can: '#222326', trim: '#d3203a', add: { susp: 1, jump: 8 } }, 3),
  shock('am_rox_hx', 'Rox Hover X Factory', 'Black', 3300, { desc: 'Air, light and lively', fits: LONG, kind: 'air', model: 'hx', can: '#222326', trim: '#d3203a', add: { susp: 2, jump: 11 } }, 4),
  shock('am_rox_hava', 'Rox Hover X2 Factory', 'Black', 4000, { desc: 'Air, jumps highest', fits: LONG, kind: 'air', model: 'hx2', can: '#222326', trim: '#d3203a', add: { susp: 3, jump: 14 } }, 5),
  shock('am_rox_mini', 'Rox Hover SL Factory', 'Black', 2500, { desc: 'Small, stiff, big pop', fits: DIRT, kind: 'air', model: 'hsl', can: '#222326', trim: '#d3203a', add: { jump: 10, air: 3 } }, 4),

  // Fren. stop: gücü; model: biçimi ve yüzeyleri (models/brake-kit.js); rotor: disk çapı (m); color: kaliper ve kol eloksalı
  brake('br_orj', 'Factory brakes', null, 0, { desc: 'Came with the bike' }),
  brake('br_tel', 'Cable discs', null, 0, { desc: 'Stops late', lend: ['trail', 'dirt'], stop: 40, model: 'mech', rotor: 0.16, color: '#4a4d50' }),
  brake('br_h2', 'Shimada Duo', 'Black', 1500, { desc: 'Stops with one finger', stop: 65, model: 'hyd2', rotor: 0.18, color: '#22252a' }),
  brake('br_m5', 'Magma M5', 'Black', 2300, { desc: 'Four pistons, long lever', stop: 77, model: 'm5', rotor: 0.203, color: '#22252a' }, 3),
  brake('br_guild', 'Stram Guild R', 'Black', 2400, { desc: 'Strong, light on the finger', stop: 74, model: 'guild', rotor: 0.18, color: '#22252a' }, 2),
  brake('br_guild_gumus', 'Stram Guild R', 'Silver', 2500, { desc: 'Strong, light on the finger', stop: 74, model: 'guild_g', rotor: 0.18, color: '#c5cacf', hose: '#b4b8bc' }, 2),
  brake('br_h4', 'Shimada Saynt', 'Gold', 3600, { desc: 'Stays cool on descents', stop: 85, model: 'saynt', rotor: 0.203, color: '#dca63c' }, 4),
  brake('br_h4_gumus', 'Shimada Saynt', 'Silver', 3700, { desc: 'Stays cool on descents', stop: 85, model: 'saynt_g', rotor: 0.203, color: '#c08a2c', hose: '#b4b8bc' }, 4),
  brake('br_cipher', 'Stram Cipher', 'Silver', 4200, { desc: 'Strong and easy to feel', stop: 89, model: 'hyd4', rotor: 0.203, color: '#c5cacf', calC: '#8e9399' }, 5),
  brake('br_trq', 'TRQ DH-R Evo', 'Gold', 5000, { desc: 'Big pads, calm under heat', stop: 91, model: 'hyd4', rotor: 0.203, color: '#c98a35', calC: '#cf8f3c', levC: true }, 6),
  brake('br_magma', 'Magma M7 Pro', 'Neon', 5600, { desc: 'Bites hard, stops short', stop: 94, model: 'm7', rotor: 0.203, color: '#d4ec1c' }, 6),
  brake('br_magma_gumus', 'Magma M7 Pro', 'Silver', 5800, { desc: 'Bites hard, stops short', stop: 94, model: 'm7_g', rotor: 0.203, color: '#17181b', hose: '#b4b8bc' }, 6),
  brake('br_m7r', 'Magma M7 Raceline', 'Neon', 6200, { desc: 'The race team colour', stop: 95, model: 'm7r', rotor: 0.203, color: '#d6e200' }, 7),
  brake('br_gustaf', 'Magma Gustaf Pro', 'Black', 6900, { desc: 'Huge caliper, never fades', stop: 98, model: 'gustaf', rotor: 0.22, color: '#d4ec1c' }, 7),
  brake('br_cora', 'Formela Cora 4', 'Black and red', 3900, { desc: 'Two colours, soft lever feel', stop: 87, model: 'cora', rotor: 0.203, color: '#c4161f' }, 5),
  brake('br_cora_altin', 'Formela Cora 4', 'Black and gold', 3900, { desc: 'Two colours, soft lever feel', stop: 87, model: 'cora', rotor: 0.203, color: '#c99a2e' }, 5),
  brake('br_cora_gumus', 'Formela Cora 4', 'Silver and red', 4100, { desc: 'Two colours, soft lever feel', stop: 87, model: 'cora_g', rotor: 0.203, color: '#c4161f', hose: '#b4b8bc' }, 5),
  brake('br_pro', 'Faith Tech 4', 'Red', 7600, { desc: '220 mm discs, race brakes', stop: 100, model: 'v4', rotor: 0.22, color: '#c9352b' }, 7),
  brake('br_pro_gumus', 'Faith Tech 4', 'Silver', 7400, { desc: 'Polished, purple screws', stop: 96, model: 'v4_g', rotor: 0.203, color: '#7d2aa0', hose: '#b4b8bc' }, 7),
  brake('br_pro_mor', 'Faith Tech 4', 'Purple', 7800, { desc: '220 mm discs, race brakes', stop: 100, model: 'v4_t', rotor: 0.22, color: '#6f42b5' }, 8),
  brake('br_pro_mavi', 'Faith Tech 4', 'Blue', 7800, { desc: '220 mm discs, race brakes', stop: 100, model: 'v4_t', rotor: 0.22, color: '#1f62d8' }, 8),
  brake('br_pro_kor', 'Faith Tech 4', 'Orange', 7600, { desc: '220 mm discs, race brakes', stop: 100, model: 'v4', rotor: 0.22, color: '#f2621a' }, 7),
  brake('br_pro_limon', 'Faith Tech 4', 'Lime', 7600, { desc: '220 mm discs, race brakes', stop: 100, model: 'v4', rotor: 0.22, color: '#a6d81c' }, 7),

  // Fren diski. model: deseni (tools/models/parts/disk.py), color: göbeğinin eloksalı. Çapı bisikletin sınıfından gelir (models/disc-kit.js)
  disc('di_orj', 'Factory discs', null, 0, { desc: 'Came with the bike', model: 'factory' }),
  disc('di_freezer', 'Shimada IceTek Freezer RT9', null, 1900, { desc: 'Cooling fins, never fades', model: 'freezer', color: '#8d949b', add: { brake: 4 } }, 5),
  disc('di_storma', 'Magma Storma HC', null, 1100, { desc: 'Sharp edges, strong bite', model: 'storma', add: { brake: 3 } }, 3),
  disc('di_wave', 'Galfor Wave', 'Black', 700, { desc: 'Wavy edge sheds mud', model: 'wave', color: '#1d1e21', add: { brake: 2 } }, 2), disc('di_wave_kirmizi', 'Galfor Wave', 'Red', 700, { desc: 'Wavy edge sheds mud', model: 'wave', color: '#c4161c', add: { brake: 2 } }, 2),
  disc('di_wave_mavi', 'Galfor Wave', 'Blue', 700, { desc: 'Wavy edge sheds mud', model: 'wave', color: '#1450c8', add: { brake: 2 } }, 2), disc('di_wave_yesil', 'Galfor Wave', 'Green', 700, { desc: 'Wavy edge sheds mud', model: 'wave', color: '#2f9e35', add: { brake: 2 } }, 2),
  disc('di_wave_gumus', 'Galfor Wave', 'Silver', 700, { desc: 'Wavy edge sheds mud', model: 'wave', color: '#d2d5d8', add: { brake: 2 } }, 2), disc('di_wave_kor', 'Galfor Wave', 'Orange', 700, { desc: 'Wavy edge sheds mud', model: 'wave', color: '#ea6212', add: { brake: 2 } }, 2), disc('di_wave_mor', 'Galfor Wave', 'Purple', 700, { desc: 'Wavy edge sheds mud', model: 'wave', color: '#7a3cc8', add: { brake: 2 } }, 2),
  disc('di_faith', 'Faith Floating', 'Black', 1400, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#1d1e21', add: { brake: 3 } }, 4), disc('di_faith_gumus', 'Faith Floating', 'Silver', 1400, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#c5cacf', add: { brake: 3 } }, 4),
  disc('di_faith_mavi', 'Faith Floating', 'Blue', 1400, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#1757c9', add: { brake: 3 } }, 4), disc('di_faith_kirmizi', 'Faith Floating', 'Red', 1400, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#c9202a', add: { brake: 3 } }, 4),
  disc('di_faith_kor', 'Faith Floating', 'Orange', 1400, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#ea6212', add: { brake: 3 } }, 4), disc('di_faith_mor', 'Faith Floating', 'Purple', 1400, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#6f35b8', add: { brake: 3 } }, 4),
  disc('di_faith_limon', 'Faith Floating', 'Lime', 1400, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#a6d818', add: { brake: 3 } }, 4), disc('di_faith_yag', 'Faith Floating', 'Oil slick', 1500, { desc: 'Floating ring, coloured spider', model: 'floating', color: '#5a46b8', look: 'yag', add: { brake: 3 } }, 5),

  // Lastik. grip tutunma, roll yuvarlanma, tread ve knob dişin türü ve boyu (models/wheel.js), wall yanağın rengi, ink yanaktaki yazı
  tyre('ti_orj', 'Factory tyres', null, 0, { desc: 'Came with the bike' }),
  tyre('ti_std', 'Swift Sidewalk', null, 0, { desc: 'Fast on streets', grip: 50, wet: 0.15, roll: 70, tread: 'street', knob: 0.35, wall: '#1a1a1a', ink: INK }),
  tyre('ti_kaldirim', 'Maxima Drop In', 'Tan', 900, { desc: 'Grips concrete, slides on mud', grip: 58, roll: 80, tread: 'slick', knob: 0.2, wall: '#e0cfa9' }),
  tyre('ti_kaldirim_s', 'Maxima Drop In', 'Black', 900, { desc: 'Grips concrete, slides on mud', grip: 58, roll: 80, tread: 'slick', knob: 0.2, wall: '#1a1a1a', ink: INK }),
  tyre('ti_dirt', 'Intercont Krypta', 'Black', 1200, { desc: 'Grips dirt and stone', grip: 68, wet: 0.45, roll: 62, tread: 'krypta', knob: 0.65, wall: '#1a1a1a', ink: '#e8b11e' }),
  tyre('ti_krypta_beyaz', 'Intercont Krypta', 'White', 3100, { desc: 'Tall knobs, grips everywhere', grip: 93, wet: 0.8, roll: 55, tread: 'krypta', knob: 1, wall: '#1a1a1a', ink: '#eeeeea', ink2: '#eeeeea', whole: 'karsi', rubber: ['#131314', '#343537'] }, 5),
  tyre('ti_hawk', 'CTS Rock Hawker', 'Black and tan', 1200, { desc: 'Square knobs, tan rear wall', grip: 72, wet: 0.5, roll: 62, tread: 'hawker', knob: 0.8, worn: '#6e7177', wall: '#1a1a1a', rear: '#c98d60', rearInk: '#8a5a36', ink: '#f4f2ec' }),
  tyre('ti_dh', 'Maxima Lackey', 'Black', 2500, { desc: 'Big knobs, loose dirt', grip: 88, wet: 0.7, roll: 54, tread: 'lackey', knob: 1, wall: '#1a1a1a', ink: INK }, 3),
  tyre('ti_kendo', 'Kendo Hellcat', 'Black', 2600, { desc: 'Tall knobs for loose ground', grip: 88, wet: 0.85, roll: 56, tread: 'hellcat', knob: 1, worn: '#4c4b48', wall: '#1a1a1a', ink: '#f4f2ec', ink2: '#3a3a39', whole: 'marka' }, 3),
  tyre('ti_spear', 'Maxima Spear', 'Black', 3200, { desc: 'Soft rubber, grips when wet', grip: 94, wet: 1, roll: 54, tread: 'spear', knob: 1, wall: '#1a1a1a', ink: INK }, 5),
  tyre('ti_spear_sari', 'Maxima Spear', 'Yellow', 3300, { desc: 'Soft rubber, grips when wet', grip: 94, wet: 1, roll: 54, tread: 'mizrak', knob: 1, wall: '#1a1a1a', ink: '#f3dc1e', ink2: '#cfcfca', whole: true, rubber: ['#0e0e0f', '#303030'] }, 5),
  tyre('ti_tacky', 'Swift Tacky Shan', 'Black', 3900, { desc: 'Big side knobs for berms', grip: 97, wet: 0.8, roll: 52, tread: 'shan', knob: 1, wall: '#1a1a1a', ink: '#989a9a', ink2: '#7d3570', whole: 'model', rubber: ['#131314', '#404144'] }, 6),
  tyre('ti_tan', 'Maxima Spear', 'Tan', 3400, { desc: 'Soft rubber, grips when wet', grip: 95, wet: 1, roll: 56, tread: 'spear', knob: 1, wall: '#b8926a' }, 5),
  tyre('ti_molly_turuncu', 'Swift Magic Molly', 'Orange', 4200, { desc: 'Tall wide knobs, soft ground', grip: 98, wet: 0.95, roll: 50, tread: 'molly', knob: 1, wall: '#1a1a1a', ink: '#a3a5a6', ink2: '#e8641c', whole: 'model', rubber: ['#131314', '#3a3b3e'] }, 6),
  tyre('ti_molly', 'Swift Magic Molly', 'Black', 4400, { desc: 'Softest rubber, best grip', grip: 100, wet: 1, roll: 46, tread: 'molly', knob: 1, wall: '#1a1a1a', ink: '#b9a5e6' }, 7),

  // Jant. text: yanağındaki yazı; carbon: karbon örgü; look: yüzeyi (krom, ham, yag: models/paint.js SKIN), decal: çıkartmanın düzeni (iri, cift, ince), ink ve ink2: onun renkleri, deep: yanağın fazladan derinliği (m), spoke ve nipple: tellerin ve nipellerin rengi
  rim('ri_orj', 'Factory rims', null, 0, { desc: 'Came with the bike', color: null }),
  rim('ri_siyah', 'Faith F22', 'Black', 0, { desc: 'Strong alloy', color: '#1b1c1e' }), rim('ri_gumus', 'Faith F22', 'Silver', 600, { desc: 'Strong alloy', color: '#c9ccd0' }), rim('ri_turuncu', 'Faith F22', 'Orange', 750, { desc: 'Strong alloy', color: '#f0701d' }),
  rim('ri_kirmizi', 'Faith F22', 'Red', 750, { desc: 'Strong alloy', color: '#c2281f' }), rim('ri_beyaz', 'Faith F22', 'White', 750, { desc: 'Strong alloy', color: '#eeeae0' }), rim('ri_mavi', 'Faith F22', 'Blue', 900, { desc: 'Strong alloy', color: '#2467c9' }),
  rim('ri_altin', 'Faith F22', 'Gold', 2000, { desc: 'Strong alloy', color: '#d8a62a' }, 5), rim('ri_synth', 'Crank Cousins Synth', 'Carbon', 4800, { desc: 'Carbon, light and quick', color: '#18191c', carbon: true, text: 'SYNTH CARBON', add: { accel: 9, speed: 3 } }, 6),
  rim('ri_mor', 'Faith F22', 'Purple', 900, { desc: 'Strong alloy', color: '#7440bd' }), rim('ri_limon', 'Faith F22', 'Lime', 900, { desc: 'Strong alloy', color: '#a6d818' }),
  rim('ri_ham', 'DT Suisse FR 541', 'Raw', 1100, { desc: 'Polished by hand, no paint', color: '#d3d6d8', look: 'ham', text: 'DT SUISSE FR541', decal: 'cift', ink: '#141517', ink2: '#c3141f', nipple: '#c9cdd0', spoke: '#b9bdc1' }), rim('ri_ham_kara', 'DT Suisse FR 541', 'Black', 1050, { desc: 'Black finish, silver spokes', color: '#141517', coat: 0.7, text: 'DT SUISSE FR541', decal: 'cift', ink: '#e9e9e6', ink2: '#c3141f', nipple: '#c9cdd0', spoke: '#b9bdc1' }),
  rim('ri_krom', 'Haylo Chromium', 'Chrome', 1350, { desc: 'Shines like a mirror', color: '#dfe3e6', look: 'krom', text: 'HAYLO', decal: 'ince', ink: '#2a2c30', nipple: '#c9cdd0', spoke: '#b9bdc1' }, 3), rim('ri_yag', 'Haylo Chromium', 'Oil slick', 1500, { desc: 'Heat coloured, no two alike', color: '#5a46b8', look: 'yag', text: 'HAYLO', decal: 'ince', ink: '#0e0f12', nipple: '#7440bd', spoke: '#26282b' }, 4),
  ...[['kor', 'Orange', '#ff6a14'], ['mavi', 'Blue', '#2f86f2'], ['limon', 'Lime', '#b8ea1e'], ['mor', 'Purple', '#9a58ee'], ['beyaz', 'White', '#f1f1ee']].map(([id, tone, c]) => rim('ri_arc_' + id, 'Race Phase Arc 31', tone, 950, { desc: 'Coloured letters and nipples', color: '#131416', coat: 0.5, text: 'ARC 31', decal: 'cift', ink: c, ink2: c, nipple: c }, 2)),
  rim('ri_vault', 'Race Phase Vault', 'White', 5200, { desc: 'Deep carbon, holds its speed', color: '#15161a', carbon: true, deep: 0.014, text: 'VAULT', decal: 'iri', ink: '#f1f1ee', ink2: '#8f959b', add: { accel: 7, speed: 6 } }, 6), rim('ri_vault_kor', 'Race Phase Vault', 'Orange', 5200, { desc: 'Deep carbon, holds its speed', color: '#15161a', carbon: true, deep: 0.014, text: 'VAULT', decal: 'iri', ink: '#ff6a14', ink2: '#f1f1ee', nipple: '#ff6a14', add: { accel: 7, speed: 6 } }, 6),
  rim('ri_reserve', 'Santa Luz Reserve', 'Stealth', 5600, { desc: 'Carbon, light and quick', color: '#101114', carbon: true, coat: 0.25, text: 'RESERVE', decal: 'ince', ink: '#5d6167', nipple: '#c9cdd0', add: { accel: 9, speed: 5 } }, 7), rim('ri_reserve_nane', 'Santa Luz Reserve', 'Mint', 5600, { desc: 'Carbon, light and quick', color: '#101114', carbon: true, coat: 0.25, text: 'RESERVE', decal: 'cift', ink: '#7fe0bd', ink2: '#7fe0bd', add: { accel: 9, speed: 5 } }, 7),

  // Arka göbek: yalnız ses ve renk. voice: audio/hub.js; color yoksa göbek bisikletin kendi siyahıdır
  hub('hu_orj', 'Factory hub', null, 0, { desc: 'Came with the bike' }),
  hub('hu_18', 'Factory 18', null, 200, { desc: 'Slow clicks you can count', voice: VOICE.f18, color: '#8f959a' }), hub('hu_24', 'Factory 24', null, 350, { desc: 'Thin, tinny clicks', voice: VOICE.f24, color: '#1a1b1e' }),
  ...[['faith4', 'Faith Pro 4', 1400, 'Loud, hard rattle', 2], ['faith5', 'Faith Pro 5', 2200, 'Loud and tight', 4]].flatMap(([q, name, price, desc, level]) => FAITH.map(([id, tone, color]) => hub(`hu_${q}_${id}`, name, tone, price, { desc, voice: VOICE[q], color }, level))),
  hub('hu_dt18', 'DT Suisse Ratchet 18', null, 900, { desc: 'Low, even purr', voice: VOICE.dt18, color: '#24262a' }), hub('hu_dt36', 'DT Suisse Ratchet 36', null, 1500, { desc: 'Full, even buzz', voice: VOICE.dt36, color: '#24262a' }, 2), hub('hu_dt54', 'DT Suisse Ratchet 54', 'Black', 2300, { desc: 'Bright, even buzz', voice: VOICE.dt54, color: '#24262a' }, 4),
  hub('hu_dt54_gumus', 'DT Suisse Ratchet 54', 'Silver', 2300, { desc: 'Bright, even buzz', voice: VOICE.dt54, color: '#cfd3d6', look: 'ham' }, 4),
  hub('hu_hadlow', 'Hadlow 72', null, 1200, { desc: 'Dry and clear', voice: VOICE.hadlow, color: '#1d1e21' }),
  ...[['siyah', 'Black', '#1b1c1f'], ['altin', 'Gold', '#cf9f2f'], ['gumus', 'Silver', '#c9cdd0']].map(([id, tone, color]) => hub('hu_profila_' + id, 'Profila Elite', tone, 1900, { desc: 'Zips like a zipper', voice: VOICE.profila, color }, 3)),
  ...[['siyah', 'Black', '#17181a'], ['kirmizi', 'Red', '#b01f1c'], ['turkuaz', 'Teal', '#128f98'], ['altin', 'Gold', '#c99a34'], ['gumus', 'Silver', '#c9cdd0'], ['mavi', 'Blue', '#1f5fce'], ['mor', 'Purple', '#7440bd']].map(([id, tone, color]) => hub('hu_kris_' + id, 'Kris Kong Buzz', tone, 3600, { desc: 'Angry bees', voice: VOICE.kris, color }, 6)),
  ...[['siyah', 'Black', '#1a1b1e'], ['turuncu', 'Orange', '#e5631c'], ['mor', 'Purple', '#6d3fb8'], ['yesil', 'Green', '#4fae3a'], ['limon', 'Lime', '#a6d818'], ['gumus', 'Silver', '#c9cdd0'], ['yag', 'Oil slick', '#5a46b8', 'yag']].map(([id, tone, color, look]) => hub('hu_hydro_' + id, 'Industry 10 Hydro', tone, 4200, { desc: 'Sings high when you coast', voice: VOICE.hydro, color, ...(look && { look }) }, 7)),
  hub('hu_oniks', 'Oniks Silent', null, 3000, { desc: 'No sound at all', voice: VOICE.sessiz, color: '#3b3f45' }, 5),

  // Gidon. rise: fabrika yükselişine ek (m), metal: parlak eloksal, carbon: karbon örgü, brace: üst çubuklu (yüksek gidonda), look: krom ya da yag
  bar('gi_orj', 'Factory bar', null, 0, { desc: 'Came with the bike' }),
  bar('gi_ham', 'Dayton', 'Raw', 850, { desc: 'Bare aluminium', color: '#c4c8cb', metal: true, add: { agility: 3 } }), bar('gi_mor', 'Dayton', 'Purple', 900, { desc: 'Bright anodised', color: '#6f42b5', metal: true, add: { agility: 3 } }),
  bar('gi_kalin_siyah', 'Rendal Thickbar', 'Black', 1200, { desc: 'Thick tube, stays quiet', color: '#1a1b1e', add: { agility: 4, calm: 0.1 } }), bar('gi_kalin_altin', 'Rendal Thickbar', 'Gold', 1300, { desc: 'Thick tube, stays quiet', color: '#cfa030', metal: true, add: { agility: 4, calm: 0.1 } }),
  bar('gi_kalin_kor', 'Rendal Thickbar', 'Orange', 1300, { desc: 'Thick tube, stays quiet', color: '#e5571a', metal: true, add: { agility: 4, calm: 0.1 } }),
  ...[['gumus', 'Silver', '#cdd1d4', 'ham'], ['mavi', 'Blue', '#1f66d8'], ['limon', 'Lime', '#a6d818'], ['mor', 'Purple', '#7440bd']].map(([id, tone, color, look]) => bar('gi_kalin_' + id, 'Rendal Thickbar', tone, 1300, { desc: 'Thick tube, stays quiet', color, metal: true, ...(look && { look }), add: { agility: 4, calm: 0.1 } })), bar('gi_beyaz', 'Rendal Thickbar', 'White', 1250, { desc: 'Thick tube, stays quiet', color: '#eceae4', add: { agility: 4, calm: 0.1 } }),
  bar('gi_krom', 'Dayton', 'Chrome', 1000, { desc: 'Mirror chrome, old school', color: '#dfe3e6', metal: true, look: 'krom', add: { agility: 3 } }), bar('gi_yag', 'Dayton', 'Oil slick', 1100, { desc: 'Heat coloured, no two alike', color: '#5a46b8', metal: true, look: 'yag', add: { agility: 3 } }, 2),
  bar('gi_yuksek', 'Rendal Thickbar High', 'Blue', 1400, { desc: 'High, lifts the front', color: '#2468c8', metal: true, rise: 0.022, add: { air: 6, jump: 2 } }, 2),
  bar('gi_koprulu', 'Dayton Crossbar', 'Black', 1500, { desc: 'Braced, made for tricks', fits: ['dirt', 'trail'], color: '#1a1b1e', rise: 0.03, brace: true, add: { air: 8 } }, 3),
  bar('gi_karbon', 'Rox Carbon', 'Carbon', 2800, { desc: 'Light, turns fast', color: '#1b1c1f', carbon: true, add: { agility: 8, air: 2 } }, 5),

  // Elcik. shape: models/bike-kit.js'teki elcik modeli
  grip('el_orj', 'Factory grips', null, 0, { desc: 'Came with the bike' }),
  ...[['siyah', 'Black', '#18191b'], ['gri', 'Grey', '#7d838a'], ['kor', 'Orange', '#e8601c'], ['kirmizi', 'Red', '#bf2420'], ['mavi', 'Blue', '#1d58c2'], ['turkuaz', 'Teal', '#17adb0'], ['pembe', 'Pink', '#d63a87'], ['ak', 'White', '#e9e6de'], ['limon', 'Lime', '#a8dc1c'], ['mor', 'Purple', '#7a45c4']].map(([id, tone, color]) => grip('el_' + id, 'ODE Lock-On', tone, 450, { desc: 'Soft, never twists', shape: 'grip_lock', color, add: { agility: 2 } })),
  grip('el_sakiz', 'ODE Gum', 'Gum', 480, { desc: 'Thin, close to the bar', shape: 'grip_dj', color: '#b07a45', add: { air: 2 } }), grip('el_beyaz', 'ODE Gum', 'White', 480, { desc: 'Thin, close to the bar', shape: 'grip_dj', color: '#ebe6da', add: { air: 2 } }),

  // Sele. shape: sele modeli. Uzun deri sele iniş bisikletinde dipte arka lastiğe değer
  saddle('se_orj', 'Factory saddle', null, 0, { desc: 'Came with the bike' }),
  saddle('se_siyah', 'SGD Bellevue', 'Black', 650, { desc: 'Slim, out of the way', shape: 'saddle_dh', color: '#18191b', add: { air: 3 } }), saddle('se_kirmizi', 'SGD Bellevue', 'Red', 700, { desc: 'Slim, out of the way', shape: 'saddle_dh', color: '#a8201d', add: { air: 3 } }),
  saddle('se_mavi', 'SGD Bellevue', 'Blue', 700, { desc: 'Slim, out of the way', shape: 'saddle_dh', color: '#1d4f9f', add: { air: 3 } }), saddle('se_beyaz', 'Chroma Short', 'White', 750, { desc: 'Short nose for tricks', shape: 'saddle_dj', color: '#e6e1d4', add: { air: 5 } }),
  saddle('se_kor', 'Chroma Short', 'Orange', 750, { desc: 'Short nose for tricks', shape: 'saddle_dj', color: '#d9571c', add: { air: 5 } }), saddle('se_deri', 'Chroma Leather', 'Brown', 1100, { desc: 'Real stitched leather', fits: ['enduro', 'trail', 'dirt'], shape: 'saddle_trail', color: '#7a4a28', add: { accel: 3 } }, 3),
  saddle('se_ak', 'SGD Bellevue', 'White', 700, { desc: 'Slim, out of the way', shape: 'saddle_dh', color: '#e9e6de', add: { air: 3 } }), saddle('se_turuncu', 'SGD Bellevue', 'Orange', 700, { desc: 'Slim, out of the way', shape: 'saddle_dh', color: '#e2601a', add: { air: 3 } }), saddle('se_limon', 'SGD Bellevue', 'Lime', 700, { desc: 'Slim, out of the way', shape: 'saddle_dh', color: '#a2d01c', add: { air: 3 } }), saddle('se_mor', 'SGD Bellevue', 'Purple', 700, { desc: 'Slim, out of the way', shape: 'saddle_dh', color: '#6d3fb8', add: { air: 3 } }),

  // Pedal. shape: pedal modeli
  pedal('pe_orj', 'Factory pedals', null, 0, { desc: 'Came with the bike' }),
  ...[['siyah', 'Black', '#1f2124'], ['yesil', 'Green', '#57b43c'], ['pembe', 'Pink', '#dc3b8b'], ['kor', 'Orange', '#ea6420'], ['beyaz', 'White', '#e9e4d8'], ['mavi', 'Blue', '#1f66d8'], ['mor', 'Purple', '#7a45c4'], ['limon', 'Lime', '#a8dc1c']].map(([id, tone, color]) => pedal('pe_' + id, 'TwoUp Composite', tone, 550, { desc: 'Light plastic, steel pins', shape: 'pedal_comp', color, add: { accel: 3 } })),
  ...[['siyah', 'Black', '#1d1e21'], ['kirmizi', 'Red', '#b8211d'], ['mavi', 'Blue', '#1f5fce'], ['mor', 'Purple', '#7440bd'], ['gumus', 'Silver', '#cdd1d4', 'ham'], ['kor', 'Orange', '#ea6212'], ['limon', 'Lime', '#a6d818'], ['yag', 'Oil slick', '#5a46b8', 'yag']].map(([id, tone, color, look]) => pedal('pe_damga_' + id, 'Crank Cousins Stomp', tone, 1300, { desc: 'Wide, sharp pins', shape: 'pedal_alloy', color, metal: true, ...(look && { look }), add: { accel: 6 } }, 2)),
  pedal('pe_damga_altin', 'Crank Cousins Stomp', 'Gold', 1900, { desc: 'Wide, sharp pins', shape: 'pedal_alloy', color: '#d0a02e', metal: true, add: { accel: 6 } }, 4),

  // Aktarıcı takımı: aktarıcı, rublesi ve kumandası birlikte. model: biçimi ve rublesi (models/drive-kit.js), print: baklanın üstündeki yazı (ink: açık renkli gövdede koyu baskı), color: gövde (mat: mat boya), trim: vurgu, cogs: rublenin rengi (dolu: büyük dişlisi de), karbon: kafesi karbon.
  // hush 0..1: zincirin ne kadarı susar (kavramalı aktarıcı zinciri gergin tutar, tek dişlide sallanacak zincir yoktur). add fabrika takımlarıyla aynı ölçektedir (stockMech), sürüşe aradaki fark geçer. Fiyatlar buradan aşağıda kademe değil doğrudan dolardır.
  // DH aktarıcısı kısadır, dik iner; on iki vitesin kafesi yere uzanır, iniş bisikletinin göbeğine girmez. skip sis: vitesi göbekteki kutuda. sahin: DH göbeklidir. marti, kaya: kulağı eski, askısız takım oturmaz.
  mech('ak_orj', 'Factory derailleur', null, 0, { desc: 'Came with the bike' }),
  mech('ak_zeez', 'Shimada Zeez', 'Black', 110, { desc: 'Simple, short, tough', fits: LONG, skip: ['sis'], model: 'saynt', print: 'ZEEZ', color: '#1d1f22', trim: '#8d949b', hush: 0.5, add: { accel: -1, agility: 1 } }),
  mech('ak_saynt', 'Shimada Saynt', 'Black', 190, { desc: 'Short, strong, shrugs off rocks', fits: LONG, skip: ['sis'], model: 'saynt', print: 'SAYNT', color: '#24262b', trim: '#d9a43a', hush: 0.8, add: { agility: 1 } }),
  mech('ak_saynt_gumus', 'Shimada Saynt', 'Silver', 200, { desc: 'Short, strong, shrugs off rocks', fits: LONG, skip: ['sis'], model: 'saynt', print: 'SAYNT', ink: 'dark', color: '#a9aeb4', trim: '#d9a43a', hush: 0.8, add: { agility: 1 } }),
  mech('ak_trq', 'TRQ DH7 Evo', 'Gold', 320, { desc: 'Locks tight, no chain slap', fits: LONG, skip: ['sis'], model: 'saynt', print: 'TRQ', ink: 'dark', color: '#b57d2c', trim: '#1b1c1f', cogs: '#c3c7ca', karbon: true, hush: 0.9, add: { accel: 1, agility: 1 } }),
  mech('ak_gxedh', 'Stram GXE DH', 'Black', 170, { desc: 'Seven speeds, made for descents', fits: LONG, skip: ['sis'], model: 'gxdh', print: 'GXE DH', color: '#202226', trim: '#9da2a7', hush: 0.6, add: { agility: 1 } }),
  mech('ak_xodh', 'Stram XO DH', 'Black', 360, { desc: 'Race day pick, carbon cage', fits: LONG, skip: ['sis'], model: 'gxdh', print: 'XO DH', color: '#2a2c31', trim: '#c9202a', cogs: '#c3c7ca', karbon: true, hush: 0.8, add: { accel: 1, agility: 2 } }),
  mech('ak_xodh_kirmizi', 'Stram XO DH', 'Red', 370, { desc: 'Race day pick, carbon cage', fits: LONG, skip: ['sis'], model: 'gxdh', print: 'XO DH', color: '#a8141c', trim: '#c5cacf', cogs: '#c3c7ca', karbon: true, hush: 0.8, add: { accel: 1, agility: 2 } }),
  mech('ak_sade', 'Sunrise Shift 9', 'Black', 60, { desc: 'Nine speeds, small price', fits: MID, skip: ['sahin'], model: 'sade9', color: '#24262a', add: { accel: 1, agility: 1 } }),
  mech('ak_boks', 'Boks Prime 9', 'Black', 180, { desc: 'Nine tough gears', fits: MID, skip: ['sahin'], model: 'boks', print: 'BOKS', color: '#1b1c1f', trim: '#d02a20', hush: 0.7, add: { accel: 2, agility: 1 } }),
  mech('ak_deora', 'Shimada Deora', 'Black', 130, { desc: 'Honest twelve speeds', fits: MID, skip: ['sahin'], model: 'deora', print: 'DEORA', color: '#212327', trim: '#8d949b', hush: 0.5, add: { accel: 3 } }),
  mech('ak_slk', 'Shimada SLK', 'Grey', 190, { desc: 'Smooth twelve speeds', fits: MID, skip: ['sahin'], model: 'deora', print: 'SLK', color: '#4d5157', trim: '#9da2a7', hush: 0.6, add: { accel: 4 } }),
  mech('ak_xd', 'Shimada XD', 'Silver', 290, { desc: 'Crisp, quiet, twelve speeds', fits: MID, skip: ['sahin'], model: 'deora', print: 'XD', ink: 'dark', color: '#8e9399', trim: '#22252a', cogs: '#b9bdc1', hush: 0.7, add: { accel: 5 } }),
  mech('ak_xdr', 'Shimada XDR', 'Graphite', 520, { desc: 'Carbon cage, race light', fits: MID, skip: ['sahin'], model: 'deora', print: 'XDR', color: '#5d6268', trim: '#c9ccd0', cogs: '#c9ccd0', karbon: true, hush: 0.7, add: { accel: 6, agility: 1 } }),
  mech('ak_gxe', 'Stram GXE Eaglet', 'Black', 260, { desc: 'Huge range, climbs walls', fits: MID, skip: ['sahin'], model: 'eagle', print: 'GXE', color: '#1f2125', trim: '#9da2a7', hush: 0.6, add: { accel: 5 } }),
  mech('ak_xo', 'Stram XO Eaglet', 'Black', 430, { desc: 'Huge range, carbon cage', fits: MID, skip: ['sahin'], model: 'eagle', print: 'XO', color: '#2a2c31', trim: '#c9202a', cogs: '#c3c7ca', karbon: true, hush: 0.7, add: { accel: 5, agility: 1 } }),
  mech('ak_xxo', 'Stram XXO Eaglet', 'Black', 560, { desc: 'The lightest twelve speeds', fits: MID, skip: ['sahin'], model: 'eagle', print: 'XXO', color: '#17181a', trim: '#d5d9dc', cogs: '#2b2d31', dolu: true, karbon: true, hush: 0.7, add: { accel: 6, agility: 2 } }),
  mech('ak_xxo_altin', 'Stram XXO Eaglet', 'Gold', 620, { desc: 'The lightest twelve speeds', fits: MID, skip: ['sahin'], model: 'eagle', print: 'XXO', color: '#1b1c1f', trim: '#d9a520', cogs: '#d2a13a', dolu: true, karbon: true, hush: 0.7, add: { accel: 6, agility: 2 } }),
  mech('ak_xxo_bakir', 'Stram XXO Eaglet', 'Copper', 620, { desc: 'The lightest twelve speeds', fits: MID, skip: ['sahin'], model: 'eagle', print: 'XXO', color: '#1b1c1f', trim: '#b8683a', cogs: '#b0673c', dolu: true, karbon: true, hush: 0.7, add: { accel: 6, agility: 2 } }),
  mech('ak_telsiz', 'Stram GXE Transmission', 'Black', 680, { desc: 'Shifts under load, no hanger', fits: MID, skip: ['sahin', 'marti', 'kaya'], model: 'telsiz', print: 'GXE', color: '#3a3e44', trim: '#8d949b', hush: 0.8, add: { accel: 7, agility: 1 } }),
  mech('ak_telsiz_xx', 'Stram XXO Transmission', 'Chrome', 1050, { desc: 'Wireless, shifts under full power', fits: MID, skip: ['sahin', 'marti', 'kaya'], model: 'telsiz', print: 'XXO', kafes: true, color: '#aeb4ba', trim: '#d5d9dc', cogs: '#d5d9dc', dolu: true, hush: 0.9, add: { accel: 8, agility: 2 } }),
  mech('ak_gergi', 'DMX Single Speed Kit', 'Black', 45, { desc: 'Light, quiet, slow uphill', fits: ['dh', 'enduro', 'trail'], skip: ['sis', 'kaya'], model: 'gergi', color: '#1f2124', trim: '#8d949b', hush: 0.9, add: { accel: -5, agility: 3 } }),
  mech('ak_gergi_kirmizi', 'DMX Single Speed Kit', 'Red', 50, { desc: 'Light, quiet, slow uphill', fits: ['dh', 'enduro', 'trail'], skip: ['sis', 'kaya'], model: 'gergi', color: '#b8161d', trim: '#c5cacf', hush: 0.9, add: { accel: -5, agility: 3 } }),
  ...[['siyah', 'Black', '#1f2124'], ['mavi', 'Blue', '#1f5fce'], ['altin', 'Gold', '#d0a02e'], ['kirmizi', 'Red', '#b8211d']].map(([id, tone, trim]) => mech('ak_dj14_' + id, 'DMX Single 14T', tone, 40, { desc: 'Quick starts, lower top speed', fits: DIRT, model: 'tek14', trim, cogs: '#b9bdc1', hush: 0.4, add: { accel: 4, speed: -1 } })),
  ...[['siyah', 'Black', '#1f2124'], ['mor', 'Purple', '#7440bd'], ['gumus', 'Silver', '#c3c7ca']].map(([id, tone, trim]) => mech('ak_dj13_' + id, 'Profila Elite 13T', tone, 65, { desc: 'Middle gear, hard steel', fits: DIRT, model: 'tek13', trim, cogs: '#2b2d31', hush: 0.4, add: { accel: 1, agility: 1 } })),
  mech('ak_dj11', 'Wolf Fang 11T', 'Black', 55, { desc: 'Fast, but slow to start', fits: DIRT, model: 'tek11', trim: '#1f2124', cogs: '#8d949b', hush: 0.4, add: { accel: -2, speed: 3 } }),

  // Zincir. color: dış baklalar, inner: iç baklalar ve makaralar (yalnız çok renkli zincirde)
  chain('zi_orj', 'Factory chain', null, 0, { desc: 'Came with the bike' }),
  chain('zi_celik', 'KMX X Chain', 'Silver', 20, { desc: 'Fresh, clean, rolls easy', color: '#c5c9cd', add: { accel: 1 } }), chain('zi_siyah', 'KMX X Chain', 'Black', 25, { desc: 'Fresh, clean, rolls easy', color: '#26282c', add: { accel: 1 } }),
  chain('zi_altin', 'KMX SL Chain', 'Gold', 55, { desc: 'Hollow pins, slick coating', color: '#dcab3e', add: { accel: 2 } }), chain('zi_bakir', 'KMX SL Chain', 'Copper', 55, { desc: 'Hollow pins, slick coating', color: '#c07a4a', add: { accel: 2 } }),
  chain('zi_petrol', 'KMX Oil Slick', 'Rainbow', 70, { desc: 'Changes colour as it rolls', color: '#7d4fd0', inner: '#27b59a', add: { accel: 2 } }), chain('zi_petrol_gece', 'KMX Oil Slick', 'Blue', 70, { desc: 'Changes colour as it rolls', color: '#2f63d8', inner: '#b23a9a', add: { accel: 2 } }),
  ...[['kirmizi', 'Red', '#c4201d'], ['yesil', 'Green', '#4fae37'], ['mor', 'Purple', '#7a3fc4'], ['beyaz', 'White', '#e9e4d8']].map(([id, tone, color]) => chain('zi_' + id, 'Shadow Street Link', tone, 30, { desc: 'Painted, strong, street style', color, add: { accel: 1 } })),
];
