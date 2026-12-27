/**
 * Çatallar: gövde adı (data/parts.js body) -> paketi, ölçüleri, yüzeyleri, baskısı. Kurucu, sürücü ölçüsü, dükkân ve boya yalnız bu tabloyu okur; yeni gövde = burada bir satır,
 * tools/models/jf/catal.py DIM'de aynı ölçüler (tests/parca-takma.test.mjs karşılaştırır), marka modülünde (tools/models/parts/forks_<marka>.py) parçaları, yeni markada fork-art.js'te baskı düzeni.
 *
 * GÖVDENİN SÖZLEŞMESİ. Metre; x bisikletin solu, y direksiyon ekseni boyunca yukarı, z ileri (eksene dik). Paket: assets/models/forks_<marka>.bin, gövde başına en çok 90 KB.
 *   <ad>.lowers  başlangıç: eksenin dingil hizası. Dingil (0, 0, rake) x boyunca, bacak eksenleri (±legX, y, legZ). Yolun tamamı kadar yukarı kayar; 0.14 ile 0.26 arası düz bacaktır, uzayıp kısalabilir (makeSpec leg).
 *   <ad>.crown   başlangıç: kafa borusunun alt ucu. Yatak kapağı -7.5 mm'ye iner, tacın üst yüzü -7.8 mm'dedir. Boru yuvasının alt ucu `low`.
 *   <ad>.top     yalnız çift taçta; başlangıç: kafa borusunun üst ucu. Yatak kapağı +7.8 mm, tacın alt yüzü +9 mm. Gidon boğazı `topY` düzlemine oturur; o düzlemde direksiyon ekseninin çevresi 21 mm yarıçapla,
 *                önde z 0.055'e kadar |x| < 25 mm boş ve düz olmalı (stem_dm, tools/models/parts/cockpit.py).
 *   İç boruları, direksiyon borusunu, hortumu ve göbeği JS çizer; taçta bunların deliği vardır (r + 0.12 mm). Tek taçta borunun üst ucu ve kapakları taçtadır.
 * Malzemeler: lowers (baskının düştüğü dış yüz: önden -34°'den arkaya 172°'ye), leg (alt bacağın geri kalanı, aynı boya; ikisini catal.py ayırır), crown, stanchion, ano (siyah eloksal: kapak, somun, mil), knob ve knobB (iki düğme rengi),
 *   cap (üst kapaklar, bacak altı ve dingil uçları; look.cap yazılmazsa ano olur), plate (ZEK'in köprüsüne oturan plaka), rubber, steel, plastic, dark. Başka ad açma: telefonda bir bisikletin bütün parçaları 44 renk yerini paylaşır (lite-model.js MATS), kullanılmayan yer kaplamaz (builder.js).
 * meta[ad]: sealTop alt bacak ağzının y'si, caliper kaliperin dingilden açısı (+z'den +y'ye, rad), post kulak yüzünün dingile uzaklığı (0.0815: 203 mm disk), guide ön hortumun geçtiği nokta (alt bacak), low, legTop iç borunun üst ucu
 *   (çift taçta üst tacın, tekte tacın çerçevesi), topY, leg baskının yattığı bacak yarıçapı, dim ölçülerin kendisi. Ön kaliper sol bacağın arkasında, diski x = hub - 16.5 mm'dedir; kulaklar ondan catal.py brake_mount ile kurulur.
 * Boşluk, yolun tamamında: lastik (dingilden arch - 4 mm yarıçap, yarı genişlik 33 mm) köprüye 14 mm, tam sıkışmada taca 1.5 mm; ağız keçesi taca 1.5 mm. Dönen gidonda kelepçeler ve kapaklar kadronun alt borusuna değmez.
 */
const G = '#c08f35', RED = '#b3271f';
/** Markanın donanımı: malzeme -> [renk, pürüz, metal, vernik]. Dükkân satırı (data/parts.js) knob, knobB, cap ile rengi değiştirir. */
const ROX = { crown: ['#302f2e', 0.34, 0.8], knob: [G, 0.27, 1], knobB: [RED, 0.30, 0.92] };
/** Tek taçlılar: üst kapaklar mavi. */
const ROX1 = { ...ROX, crown: ['#242528', 0.27, 0.7], knob: ['#1c6ac6', 0.26, 0.95] };
const SUNR = { crown: ['#2c2f35', 0.28, 0.72], knob: ['#1f6fd0', 0.30, 0.92], knobB: [RED, 0.30, 0.92] };
const MANI = { crown: ['#2a2c30', 0.28, 0.7], knob: ['#c8331f', 0.28, 0.95], knobB: ['#c39a3a', 0.28, 1] };
const MARZ = { crown: ['#2c2d31', 0.28, 0.72], knob: ['#c9cdd2', 0.24, 1], knobB: [RED, 0.30, 0.92] };
const ROKKO = { crown: ['#2a2c30', 0.36, 0.72], knob: ['#1f6fc4', 0.28, 0.95], knobB: [RED, 0.30, 0.92] };
/** Paketteki ad -> bisikletin ortak malzemesi: palette yer 44'tür. leg, lowers ile aynı boyadır, baskısızlığı köşesinin atlastaki boş noktasından gelir (bike-build.js). */
export const forkSwap = F => ({ leg: 'lowers', cap: F.look?.cap ? 'cap' : 'ano' });

/**
 * a2c: 29 tekerde en uzun yolda dingil hizasından kafa borusunun altına boy; travel: [en kısa, en uzun] yol. gap: dipte lastikle kafa borusunun altı arası (bunlardan çıkar). arch, seal: alt bacağın modellendiği tekerin yarıçapı (köprünün altından geçen, ağzın yüksekliğini belirleyen).
 * tube: fabrikadan bu gövdeyle gelen bisikletin iç borusu (paint.js TUBE); yazılmazsa bisikletin STYLE satırındaki.
 * usd: ters çatal; dış borunun taç çerçevesinin altındaki boyu. Dış borular .crown ve .top içindedir (lowers: baskı onlara düşer), iç borular .lowers içinde (stanchion); JS boru çizmez.
 * wrap: baskının bacağı sardığı aralık (m, ön çizgiden dışa); yazısı bacağın İÇ yüzünde duran gövde için (catal.py DIM yon aynı aralığın derecesidir).
 * kind: dh (çift taç), enduro, trail, dirt. print: [model, seri] (fork-art.js sözleri).
 */
const body = (kind, r, legX, legZ, rake, a2c, travel, print, more) => ({ kind, r, legX, legZ, rake, hub: 0.055, travel, a2c, arch: 0.374, seal: 0.374, gap: +(a2c - travel[1] - (more.arch || 0.374)).toFixed(4), print, ...more });
/** Yeniden kurulmamış gövdeler: ortak forks.bin, baskısı livery.js forkArt. Hiçbir satır kullanmayınca silinir. */
const old = (kind, r, legX, legZ, rake, hub, gap, arch, seal, more) => ({ pack: 'forks', kind, r, legX, legZ, rake, hub, gap, arch, seal, ...more });
export const FORKS = {
  rox40: body('dh', 0.020, 0.0750, 0.020, 0.052, 0.599, [180, 203].map(t => t / 1000), ['40', 'factory'], { pack: 'forks_rox', dual: true, look: ROX }),
  rox38: body('enduro', 0.019, 0.0725, 0.012, 0.046, 0.584, [0.16, 0.18], ['38', 'factory'], { pack: 'forks_rox', wrap: [-0.0230, 0.0660], look: ROX1 }),
  rox36: body('enduro', 0.018, 0.0700, 0.012, 0.046, 0.564, [0.14, 0.16], ['36', 'factory'], { pack: 'forks_rox', wrap: [-0.0230, 0.0660], look: ROX1 }),
  rox34: body('trail', 0.017, 0.0680, 0.012, 0.046, 0.544, [0.12, 0.14], ['34', 'factory'], { pack: 'forks_rox', wrap: [-0.0230, 0.0660], look: ROX1 }),
  rox36dj: body('dirt', 0.018, 0.0700, 0.012, 0.044, 0.472, [0.08, 0.10], ['36', 'dj'], { pack: 'forks_rox', arch: 0.338, seal: 0.338, wrap: [-0.0230, 0.0660], look: ROX1 }),
  baxxer: body('dh', 0.019, 0.0755, 0.022, 0.050, 0.599, [0.180, 0.203], ['baxxer', 'ultimate'], { pack: 'forks_rokko', dual: true, tube: 'siyah', look: ROKKO }),
  baxxer_dar: body('dh', 0.019, 0.0755, 0.022, 0.050, 0.599, [0.180, 0.203], ['baxxer', 'ultimate'], { pack: 'forks_dar', dual: true, tube: 'siyah', look: { crown: ['#131416', 0.36, 0.6], knob: ['#1d1e21', 0.3, 0.8], knobB: ['#1d1e21', 0.3, 0.8] } }), // V12'nin dar bacaklısı
  zek: body('enduro', 0.019, 0.0725, 0.010, 0.044, 0.584, [0.160, 0.180], ['zek', 'ultimate'], { pack: 'forks_rokko', wrap: [-0.049, 0.046], tube: 'siyah', look: { ...ROKKO, crown: ['#1f2023', 0.27, 0.7], plate: ['#383a3d', 0.38, 0.3] } }),
  lyrix: body('enduro', 0.0175, 0.0720, 0.010, 0.044, 0.564, [0.140, 0.160], ['lyrix', 'ultimate'], { pack: 'forks_rokko', wrap: [-0.049, 0.046], tube: 'siyah', look: { ...ROKKO, crown: ['#1f2023', 0.27, 0.7], plate: ['#383a3d', 0.38, 0.3] } }),
  spike: body('trail', 0.0175, 0.0715, 0.010, 0.044, 0.544, [0.120, 0.140], ['spike', 'ultimate'], { pack: 'forks_rokko', tube: 'siyah', look: { ...ROKKO, crown: ['#1f2023', 0.27, 0.7] } }),
  spikedj: body('dirt', 0.0175, 0.0680, 0.010, 0.044, 0.472, [0.080, 0.100], ['spike', 'dj'], { pack: 'forks_rokko', hub: 0.050, arch: 0.338, seal: 0.338, tube: 'siyah', look: { ...ROKKO, crown: ['#1f2023', 0.27, 0.7] } }),
  altin35: body('trail', 0.0175, 0.0685, 0.010, 0.044, 0.544, [0.120, 0.140], ['35', 'gold'], { pack: 'forks_rokko', tube: 'sari', look: { ...ROKKO, knob: ['#9a9da1', 0.32, 0.95] } }),
  bombard58: body('dh', 0.020, 0.0760, 0.022, 0.050, 0.599, [0.180, 0.203], ['58', 'marzano'], { pack: 'forks_marzano', dual: true, tube: 'siyah', look: MARZ }),
  z1: body('enduro', 0.018, 0.0695, 0.012, 0.044, 0.584, [0.160, 0.180], ['z1', 'marzano'], { pack: 'forks_marzano', tube: 'siyah', look: MARZ }),
  bombarddj: body('dirt', 0.018, 0.0655, 0.012, 0.044, 0.472, [0.080, 0.100], ['dj', 'marzano'], { pack: 'forks_marzano', hub: 0.050, arch: 0.338, seal: 0.338, tube: 'siyah', look: MARZ }),
  eldorado: body('dh', 0.0185, 0.0750, 0.022, 0.050, 0.599, [0.180, 0.203], ['eldorado', 'pro'], { pack: 'forks_manitoba', dual: true, usd: 0.314, tube: 'siyah', look: MANI }),
  mezzo: body('enduro', 0.0185, 0.0695, 0.012, 0.044, 0.584, [0.160, 0.180], ['mezzo', 'pro'], { pack: 'forks_manitoba', tube: 'siyah', look: MANI }),
  carnival: body('dirt', 0.017, 0.0640, 0.012, 0.044, 0.472, [0.080, 0.100], ['carnivals', 'expert'], { pack: 'forks_manitoba', hub: 0.050, arch: 0.338, seal: 0.338, tube: 'siyah', look: MANI }),
  durolite: body('enduro', 0.019, 0.0705, 0.012, 0.044, 0.584, [0.160, 0.180], ['durolite', '38'], { pack: 'forks_sunrise', tube: 'siyah', look: SUNR }),
  sunrise34: body('trail', 0.017, 0.0670, 0.012, 0.044, 0.544, [0.120, 0.140], ['34', 'sunrise'], { pack: 'forks_sunrise', tube: 'siyah', look: SUNR }),
  dh38: old('dh', 0.019, 0.0775, 0.028, 0.050, 0.055, 0.024, 0.352, 0.352, { dual: true }),
};
/** Kadronun çizildiği çatal ölçüsü (bike-spec.js S.fork): [dingil ofseti, dipte lastikle kafa borusunun altı arası]. Takılan gövde değişse de kafa borusu buradaki yerinde kalır. */
export const MOUNT = { dh40: [0.052, 0.022], dh38: [0.050, 0.024], en38: [0.046, 0.030], tr36: [0.046, 0.030], dj34: [0.044, 0.034] };
/** Bisikletin fabrikadan gelen gövdesi ve üstünde yazan seri; yazmayan, ölçüsünün adını taşıyan eski gövdeyle gelir. */
const WEARS = { firtina: ['rox40'], ida: ['rox40'], kasirga: ['baxxer_dar'], poyraz: ['zek', 'plus'], sahin: ['zek'], boran: ['zek', 'plus'], kartal: ['baxxer'], kackar: ['rox38'], devran: ['rox38'], yaman: ['rox40', 'cut'], lodos: ['rox40'], sis: ['rox40'], yoruk: ['rox36'], marti: ['altin35'], taklaci: ['rox36dj'], keci: ['rox36dj'], cakal: ['spikedj'], kaya: ['altin35', 'silver'], ari: ['zek', 'plus'] };
export const forkBody = (bike, mount, fork) => fork?.body || WEARS[bike]?.[0] || mount;
export const forkLine = bike => WEARS[bike]?.[1];
/** Bacakta yazan sözler: 'model seri yol' (fork-art.js); eski gövdede null. fork.line seriyi değiştirir (elite, rhythm ...). */
export const forkPrint = (F, fork, travel, bike) => (F.print ? [F.print[0], fork?.line || (!fork?.body && WEARS[bike]?.[1]) || F.print[1], Math.round(travel * 1000)].join(' ') : null);
/** Çatalın kendi malzemeleri: { ad: { color, rough, metal, coat } }. */
export function forkLook(F, fork) { const r = {}; for (const k in F.look) { const [c, rough, metal, coat = 0] = F.look[k]; r[k] = { color: fork?.[k] || c, rough, metal, coat }; } return r; }
