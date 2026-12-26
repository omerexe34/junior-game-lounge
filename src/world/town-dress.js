import { STEPS } from './town-plan.js';
/**
 * Şehrin giysisi: her semtin renkleri ve her merdivenin boyası (three bağımsız, saf veri + saf fonksiyon). Geometri town-stairs.js'te, döşeme town-paving.js'tedir.
 *
 * Merdiven, tepesindeki terasın semtini taşır. Yukarıdan inen sürücü yalnız basamak üstlerini ve burunları görür, aşağıdan ve denizden bakan yalnız alınları:
 * desen ikisine de aynı işlevle boyanır, resim iki yandan da okunur. Tekerin gittiği yolu ortadaki boyalı şerit (hali) gösterir, kenarda çıplak taş kalır.
 *
 * Desen: (u, v, q) → renk. u: eksenden sağa (denizden bakana göre) metre, v: dipten yukarı metre, q: { j: tepeden sıra, n: basamak sayısı, t: j / (n - 1), a: yarı en, h: yükseklik }.
 */
export const SEMT = ['liman', 'pazar', 'saat', 'eski', 'eski', 'bulvar', 'fener', 'fener', 'mavi', 'mavi', 'tepe'];

export const RENK = {
  kirec: '#f8f5ec', krem: '#f6e9cf', tas: '#eadfca', kobalt: '#1f4fb4', gok: '#8fbfe8', lacivert: '#173878',
  pudra: '#c3daf0', civit: '#2b4aa0', deniz: '#4f8fd0', asi: '#d8963a', kiremit: '#c4623c',
  safran: '#f4b22e', turuncu: '#ee8a2c', mercan: '#e65f41', kizil: '#b3283c', cam: '#1f7f78',
  hardal: '#f0b83a', turkuaz: '#1d9d9b', gece: '#24366e', pembe: '#f2a49c', nane: '#a6dbc0', leylak: '#9a83c8',
  bal: '#e2bd80', zeytin: '#7d8a45', sarap: '#8a2f3c', gul: '#eca49d', pirinc: '#d5a03c', fildisi: '#f9f4e6', abanoz: '#23212a',
  karpuz: '#e4475a', kabuk: '#3d9b55', limon: '#f7d43e', misket: '#a9cf4b', portakal: '#f39331', mor: '#7e3c7c', visne: '#c22d40',
  inis: '#e8418a', yaprak: '#4f9a4c', filiz: '#a8cf73',
};
const R = RENK, PI2 = Math.PI * 2, mod = (a, n) => ((a % n) + n) % n, clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const parse = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, known = new Map();
/** Boyanın karışımı: ekran uzayında, on altıda bir adımla (aynı renk aynı yazıdır; dilimler yazıyla karşılaştırılır). */
export const blend = (a, b, t) => { const p = parse(a), q = parse(b), k = Math.round(clamp(t) * 32) / 32; return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** Renk yazısı → doğrusal [r, g, b]. */
export const rgb = h => { let v = known.get(h); if (!v) known.set(h, v = parse(h).map(c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })); return v; };

/** Doku bantlarının (textures.js STEP) ve katmanların ortalama rengi, doğrusal. Sınaması: tests/town-dress.test.mjs. */
export const ORT = {
  boya: [0.751, 0.73, 0.685], burun: [0.77, 0.739, 0.681], ust: [0.596, 0.548, 0.47], dolgu: [0.521, 0.474, 0.4], alin: [0.517, 0.468, 0.391], paint: [1, 1, 1],
  plaster: [0.876, 0.83, 0.733], slab: [0.762, 0.703, 0.599], brick: [0.72, 0.642, 0.544], fan: [0.67, 0.595, 0.502], marble: [0.723, 0.668, 0.585], cobble: [0.379, 0.34, 0.282], stoneWall: [0.558, 0.46, 0.329],
};
/** Sırlı karo sıralarının ortalama rengi: uzaktan karo değil bu renk görünür. */
export const KARO = [[0.595, 0.608, 0.636], [0.163, 0.225, 0.457], [0.577, 0.525, 0.515], [0.698, 0.664, 0.624], [0.284, 0.347, 0.522], [0.548, 0.567, 0.623], [0.266, 0.215, 0.304], [0.439, 0.483, 0.581]];
/** Dokunun üstünde ortalaması tam c olan köşe rengi; k: ton çarpanı. */
export const on = (layer, c, k = 1) => { const m = ORT[layer], v = rgb(c); return [v[0] / m[0] * k, v[1] / m[1] * k, v[2] / m[2] * k]; };

// ---------------------------------------------------------------------------------------------- desenler
const flat = c => () => c;
/** Tepeden dibe geçiş: her basamak bir ton. */
const ramp = (...c) => (u, v, q) => { const k = q.t * (c.length - 1), i = Math.min(c.length - 2, Math.floor(k)); return blend(c[i], c[i + 1], k - i); };
/** k basamaklık enine bantlar. */
const rows = (k, ...c) => (u, v, q) => c[mod(Math.floor(q.j / k), c.length)];
/** Boyuna çizgiler; w: çizginin eni. */
const columns = (w, ...c) => u => c[mod(Math.floor(u / w + 0.5), c.length)];
const chevron = (tall, slope, ...c) => (u, v) => c[mod(Math.floor((v + Math.abs(u) * slope) / tall), c.length)];
const diagonal = (tall, slope, ...c) => (u, v) => c[mod(Math.floor((v + u * slope) / tall), c.length)];
const waves = (tall, long, amp, ...c) => (u, v) => c[mod(Math.floor((v + amp * Math.sin(u / long * PI2) + amp * 0.4 * Math.sin(u / long * PI2 * 2 + 1.1)) / tall), c.length)];
/** Bir noktadan açılan halkalar; x, y: merdivenin yarı enine ve yüksekliğine oran. */
const rings = (x, y, wide, ...c) => (u, v, q) => c[mod(Math.floor(Math.hypot(u - x * q.a, v - y * q.h) / wide), c.length)];
/** Baklava dilimleri. */
const harlequin = (w, h, ...c) => (u, v) => { const p = Math.floor(u / w + v / h), s = Math.floor(u / w - v / h); return c[mod(p * 2 + s, c.length)]; };
/** Ufukta güneş ve ışınları. */
const sunrise = (r, n, disc, halo, ...c) => (u, v, q) => { const d = Math.hypot(u, v); if (d < r) return disc; if (d < r + 0.42) return halo; return c[mod(Math.floor((Math.atan2(v, u) / Math.PI) * n + 0.5), c.length)]; };
/** Gece: koyudan açığa gök, ay ve yıldızlar. */
const moon = (x, y, r, light, sky) => { const S = [[-0.72, 0.86], [-0.5, 0.62], [-0.82, 0.44], [-0.3, 0.9], [0.1, 0.95], [0.78, 0.9], [0.86, 0.52], [0.68, 0.34], [-0.62, 0.24], [-0.12, 0.42]]; return (u, v, q) => { const d = Math.hypot(u - x * q.a, v - y * q.h), cut = Math.hypot(u - x * q.a - r * 0.42, v - y * q.h - r * 0.3); if (d < r && cut > r * 0.82) return light; for (const [a, b] of S) if (Math.abs(u - a * q.a) + Math.abs(v - b * q.h) < 0.17) return light; return sky(u, v, q); }; };
/** Fenerler: yan yana iri daireler, içlerinde açık göz. */
const lanterns = (gap, r, ground, ring, glow) => (u, v, q) => { const k = Math.round(u / gap), y = q.h * (0.52 + 0.14 * (k % 2 ? 1 : -1)), d = Math.hypot(u - k * gap, v - y); return d < r * 0.5 ? glow : d < r ? ring : Math.abs(u - k * gap) < 0.05 && v > y ? glow : ground(u, v, q); };
/** Karpuz: kırmızı et, siyah çekirdek, beyaz çizgi, yeşil kabuk. */
const melon = (u, v, q) => { const y = v / q.h; if (y < 0.12) return R.kabuk; if (y < 0.17) return R.filiz; if (y < 0.21) return R.kirec; const k = Math.floor(v / 0.65), s = u / 0.9 + (k & 1) * 0.5; return Math.abs(v - (k + 0.5) * 0.65) < 0.1 && Math.abs(s - Math.round(s)) < 0.07 ? R.abanoz : R.karpuz; };
/** Klavye: her basamak yarım ses. Siyah tuş enin üçte ikisini kaplar, kalanı komşu beyaz tuşlarındır. */
export const KEYS = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
export const BLACK = 0.24; // siyah tuşun ucu, yarı ene oran
export const isBlack = j => KEYS[mod(j, 12)] === 1;
const piano = (u, v, q) => (isBlack(q.j) && u < BLACK * q.a ? R.abanoz : R.fildisi);
/** Büyük resim yoksa Grand Stairs'in kendi resmi: gün batımı, güneşin halkaları ve üç sıra dalga. */
const SKY = ['#ffd45e', '#fdb64a', '#f99643', '#f07a45', '#e5654d', '#d65763', '#b9527a', '#8f4f8d'], SEA = [[0.95, 0.3, 7, 0, R.lacivert], [1.1, 0.3, 7, 0, R.kirec], [1.85, 0.32, 8.6, 2, R.kobalt], [2, 0.32, 8.6, 2, R.kirec], [2.7, 0.24, 6.4, 4, R.turkuaz], [2.85, 0.24, 6.4, 4, R.kirec]];
const dawn = (u, v, q) => { for (const [y, a, l, s, c] of SEA) if (v < y + a * Math.sin(u / l * PI2 + s) + a * 0.3 * Math.sin(u / l * PI2 * 2.3 + s * 2)) return c; const d = Math.hypot(u, v - 2.5); return d < 2.4 ? '#fff0a8' : d < 3 ? R.limon : d < 3.5 ? '#ffc94a' : SKY[Math.min(7, Math.max(0, Math.floor((v - 2.3) / (q.h - 2.3) * 8)))]; };
/** Ortadaki şerit f ile boyanır, dışı null'dur (çıplak taş). edge verilirse şeridin kenarında o renkte bir çizgi vardır. */
const carpet = (r, f, edge = null) => (u, v, q) => { const d = Math.abs(u); return d > r ? null : edge && d > r - 0.22 ? edge : f(u, v, q); };
/** Kenardan ortaya geçiş: dilim köşeleri ayrı renkte (Yukarı Mahalle'nin badanası). s: [orana göre yer, renk işlevi]. */
const wash = (...s) => ({ s });

/** Sırlı karo sıraları (textures.js glaze): basamaktan basamağa hangi sıra. k: aynı desenin sürdüğü basamak sayısı. */
const tiles = (k, list, tint = '#ffffff') => ({ tile: j => list[mod(Math.floor(j / k), list.length)], tint });

// ---------------------------------------------------------------------------------------------- semtler
/**
 * wall: yan duvar [malzeme, renk], cap: harpuşta ve baba başı, stone: çıplak basamağın rengi, nose: burun çizgisi, land: sahanlık [katman, renk, kenar].
 * Yukarıdan bakınca bir basamağın yalnız ön 5-13 santimi görünür (arkasını bir önceki basamak örter): inen sürücünün gördüğü renk burnun dibindedir. Bu yüzden burun ince bir çizgidir ve altındaki boyanın açık tonunu taşır.
 */
const SKIN = {
  tepe: { wall: ['plaster', '#ffffff'], cap: R.kobalt, stone: '#ece8dd', nose: R.kobalt, land: ['slab', '#ece8dd', R.kobalt] },
  mavi: { wall: ['plaster', '#a9c8ea'], cap: '#e9f1f8', stone: '#a9c6e4', nose: '#f3f8fd', land: ['slab', '#9fc0e4', R.civit] },
  fener: { wall: ['plaster', '#dd7a48'], cap: '#f9dca4', stone: '#e6b98a', nose: '#ffedc4', land: ['brick', '#d97f52', R.safran] },
  bulvar: { wall: ['plaster', '#f8ecd4'], cap: '#f3c659', stone: '#e6d8bf', nose: '#fffaf0', land: ['slab', '#e9dabd', R.turkuaz] },
  eski: { wall: ['stoneWall', '#ffe2b4'], cap: '#fbeed2', stone: '#c48a5c', nose: '#ffe9c6', land: ['fan', '#cf9a68', '#f0d3a6'] },
  saat: { wall: ['plaster', '#f0bdb2'], cap: '#fffaf0', stone: '#ecd6ca', nose: '#fffaf2', land: ['slab', '#efcfc4', R.pirinc] },
  pazar: { wall: ['plaster', '#f3dca9'], cap: '#fff6e4', stone: '#e3c79b', nose: '#fff7e4', land: ['fan', '#e2c08c', R.kabuk] },
};
/** Alnın deseni basamağın üstünde: güneşi daha çok aldığı için bir ton açılır. r verilirse yalnız ortadaki şerit boyanır, kenarda taş kalır. */
const over = (f, r = 99, edge = null, k = 0.16) => carpet(r, (u, v, q) => { const c = f(u, v, q); return c && blend(c, '#fff1d8', k); }, edge);

/**
 * Merdivenlerin giysisi: { paint: alnın deseni (ya da tiles), top: basamak üstünün deseni (yazılmazsa alnınki; null dönen yer çıplak taştır), nose: burun rengi, far: uzaktan görünen iri desen,
 * sett: çıplak taş yerine çakıl dolgu, land: ilk basamaklar iniş çizgili }. Yazılmayan her şey semtinkidir.
 */
const V = R, both = (paint, r, edge, o = {}) => ({ paint, top: over(paint, r, edge), ...o });
const DRESS = {
  // ---- Skygate: kireç beyazı ve kobalt
  skygate: { paint: (u, v, q) => (mod(Math.floor(u / 1.4) + (q.j >> 1), 2) ? V.kobalt : V.kirec), top: carpet(3.6, flat(V.deniz), V.kirec) },
  c10: both(chevron(1.3, 0.5, V.kirec, V.kobalt, V.kirec, V.gok), 5.4, V.kobalt), o10: both(diagonal(1.14, 0.55, V.kirec, V.gok, V.kobalt), 3.2, V.kobalt),
  r10: both(waves(0.98, 4.5, 0.4, V.kobalt, V.kirec, V.gok), 3.2, V.kobalt), r10y: both(rows(1, V.kobalt, V.kirec)), e10: both(rows(2, V.kobalt, V.kirec, V.gok, V.kirec)), s10w54: both(ramp(V.kobalt, V.pudra)), s10e24: both(rows(3, V.kobalt, V.kirec)),
  // ---- Yukarı Mahalle: çivit badana, yürünen yer ağarmış
  c9: { paint: ramp('#d6e6f5', '#8dbbe6', '#4a7fcb', V.civit), top: wash([-1, q => blend('#3f6fc0', '#22408f', q.t)], [-0.5, q => blend('#7fb0e4', '#4576c6', q.t)], [0, q => blend('#d5e6f5', '#9dc2ea', q.t)], [0.5, q => blend('#7fb0e4', '#4576c6', q.t)], [1, q => blend('#3f6fc0', '#22408f', q.t)]) },
  c8: { paint: moon(0.32, 0.66, 1.9, '#fdf3cf', ramp('#1f3480', '#3862b8', '#7faee2')), top: wash([-1, q => blend('#1f3480', '#4f8fd0', q.t)], [-0.5, q => blend('#3a63ba', '#8bbbe8', q.t)], [0, q => blend('#8db4e6', '#d5e8f7', q.t)], [0.5, q => blend('#3a63ba', '#8bbbe8', q.t)], [1, q => blend('#1f3480', '#4f8fd0', q.t)]) },
  o9: both(ramp('#cfe2f5', '#5f97d8', V.civit), 3.2, null, { land: true }), o8: both(rows(4, V.civit, V.deniz, V.gok, V.pudra, V.gok, V.deniz), 3.4),
  e9: both(waves(1.1, 7, 0.5, V.civit, V.deniz, V.kirec, V.gok), 7.4), e8: both(ramp(V.civit, V.pudra)), r9: both(harlequin(1.9, 1.62, V.civit, V.gok, V.pudra, V.deniz), 3.2), r8: both(diagonal(1.14, -0.6, V.civit, V.gok, V.pudra), 3.2), r8y: both(rows(1, V.civit, V.gok)),
  s9w26: both(ramp(V.pudra, V.civit)), s9e44: both(rows(3, V.asi, V.pudra)), s9w84: both(rows(3, V.deniz, V.pudra, V.civit)), s8w54: both(ramp(V.civit, V.deniz, V.pudra)), s8e24: both(rows(3, V.civit, V.pudra, V.asi)),
  // ---- Fener Tepesi: safrandan kızıla
  c7: both(ramp('#ffd25a', V.safran, V.turuncu, V.mercan, V.kizil), 5.2, '#fff0cd'), c6: both(sunrise(2.5, 9, '#ffe07a', V.krem, V.mercan, V.safran), 5.6, '#fff0cd'),
  o7: both(ramp(V.kizil, V.mercan, V.safran), 3.2, null, { land: true }), o6: both(diagonal(1.14, 0.6, V.safran, V.mercan, V.kizil, V.mercan), 3.2),
  e7: both(lanterns(4, 1.45, ramp('#7d1f3a', V.kizil, V.mercan), V.safran, '#fff3c4'), 7.6, '#fff0cd'), e6: both(ramp(V.safran, V.mercan, V.kizil), 3.2), r7: both(rows(4, V.kizil, V.turuncu, V.safran, V.turuncu), 3.2), r6: both(harlequin(1.6, 1.62, V.safran, V.kizil, V.turuncu, V.krem), 2.8),
  s7w26: both(ramp(V.safran, V.kizil)), s7e44: both(rows(3, V.cam, V.krem)), s7w84: both(rows(3, V.safran, V.cam, V.krem)), s6w54: both(ramp(V.kizil, V.safran)), s6e24: both(rows(3, V.kizil, V.safran)),
  // ---- Boulevard: iri, düz renkli desenler
  c5: both(rings(-1, 0, 1.28, V.krem, V.mercan, V.hardal, V.krem, V.turkuaz, V.gece, V.pembe)), o5: both(diagonal(1.3, 0.7, V.turkuaz, V.krem, V.hardal, V.mercan), 3.2, null, { land: true }),
  e5: both(rows(3, V.turkuaz, V.krem, V.leylak, V.krem)), r5: both(diagonal(1.46, -0.55, V.leylak, V.krem, V.mercan, V.gece), 3.2), s5w26: both(rows(3, V.mercan, V.krem)), s5e44: both(rows(3, V.turkuaz, V.krem, V.hardal, V.krem)), s5w86: both(ramp(V.leylak, V.pembe)),
  // ---- Eski Şehir: sırlı karolu alın; üstünde çakıl dolgu, ortada tekerin gittiği düz taş, iki yanında kiremit çizgisi
  c4: { paint: tiles(4, [0, 6, 3, 1, 5, 2, 7, 4]), top: carpet(3.4, flat('#edc696'), '#a4482f'), sett: true }, c3: { paint: tiles(1, [2, 5, 0, 7, 3, 5]), top: carpet(3.4, flat('#edc696'), V.zeytin), sett: true },
  o4: { paint: tiles(3, [4, 0, 1]), top: carpet(2.4, flat('#edc696'), V.kobalt), sett: true }, o3: { land: true, paint: tiles(3, [6, 2, 5]), top: carpet(2.4, flat('#edc696'), '#a4482f'), sett: true }, e4: { paint: tiles(2, [7, 1, 0, 6, 2, 4]), top: carpet(6, flat('#edc696'), V.kobalt), sett: true }, e3: { paint: tiles(2, [5, 3]), sett: true },
  r4: { paint: tiles(1, [3, 6, 0]), top: carpet(2.4, flat('#edc696'), V.zeytin), sett: true }, r4y: { paint: tiles(1, [1, 5]) }, r3: { paint: tiles(6, [1, 7]), top: carpet(2.4, flat('#edc696'), V.kobalt), sett: true },
  s4w54: { paint: tiles(2, [6, 5]) }, s4e24: { paint: tiles(1, [0, 4]) }, s3w26: { paint: tiles(1, [2, 7]) }, s3e44: { paint: tiles(3, [3, 5]) }, s3w86: both(rows(3, V.sarap, V.bal)), s3e108: both(rows(3, V.zeytin, V.bal)),
  // ---- Clock Square: piyano, gül, nane
  c2: { piano: true, shine: 0.14, paint: piano, top: piano, far: (u, v, q) => ((q.j >> 1) % 3 === 1 && u < BLACK * q.a ? V.abanoz : V.fildisi), wall: ['paint', '#1b1a20'], cap: V.pirinc, newel: '#1b1a20' },
  o2: both(ramp('#fbe6dc', V.gul, '#cf6f76'), 3.2, V.fildisi), e2: both(harlequin(2.1, 1.95, V.gul, V.krem, V.nane, V.krem), 7.6, V.pirinc),
  r2: both(columns(0.9, V.nane, V.fildisi), 3.2), r2y: both(rows(1, V.gul, V.fildisi)), s2w54: both(ramp(V.nane, V.fildisi)), s2e24: both(rows(3, V.gul, V.fildisi, V.nane, V.fildisi)),
  // ---- Market: meyve
  c1: both(dawn, 99, null, { picture: true }), o1: both(melon, 3.4), e1: both(rows(4, V.limon, V.kirec, V.misket, V.kirec), 3.4), r1: both(rows(4, V.portakal, V.krem, V.visne, V.krem), 3.4), s1w54: both(rows(3, V.mor, V.krem, V.misket, V.krem)), s1e108: both(rows(3, V.visne, V.limon)),
};

/** Zipper: ikiz merdivenin iki rengi; her terasta yer değiştirir. */
const TWIN = [null, [R.portakal, R.misket], [R.gul, R.nane], [R.sarap, R.zeytin], [R.sarap, R.zeytin], [R.mercan, R.turkuaz], [R.safran, R.kizil], [R.safran, R.kizil], [R.asi, R.civit], [R.asi, R.civit], [R.kobalt, R.kirec]];
/** Cat Alley: her parçanın duvarı başka renkte; alınlar taş ve o renk sırayla. */
export const ALLEY = ['#f27a5e', '#2fa7a2', '#f5c33e', '#8d79c9', '#7cc39b', '#ee8fae', '#4f8fd0', '#f0a24a'];
/** Atlayıştan inilen merdivenin başı: pist başı gibi boyuna beyaz ve pembe çubuklar. Şehirde bu pembe yalnız "buraya in" demektir. */
const runway = (f, r) => (u, v, q) => (q.j < 11 && Math.abs(u) < r ? (mod(Math.floor(u / 0.6 + 0.5), 2) ? R.inis : '#fffaf0') : f ? f(u, v, q) : null);

/** Merdivenin (town-plan.js STAIRS) giysisi. */
export function dressOf(s) {
  if (s.dress) return s.dress; const k = s.id === 'skygate' ? 10 : +(/^[a-z](\d+)/.exec(s.id)?.[1] ?? 10), semt = SEMT[k], l = s.id[0], d = { semt, k, ...SKIN[semt], ...DRESS[s.id] };
  if (l === 'z') { const c = TWIN[k][(k + (s.id.endsWith('b') ? 1 : 0)) % 2], light = c === R.kirec, line = light ? R.kobalt : blend(c, '#fff6e4', 0.72); Object.assign(d, both(rows(1, c, c, c, line))); if (light) d.nose = R.kobalt; }
  if (l === 'e' && s.id.endsWith('b')) Object.assign(d, both(rows(2, R.inis, blend(R.inis, '#fff6e4', 0.55))), { land: true });
  if (l === 'y') { const c = ALLEY[k % ALLEY.length]; Object.assign(d, { paint: rows(1, c, R.krem), top: over(rows(1, c, R.krem), 1, null, 0.3), alley: k, cap: '#fff6e4', sett: true }); }
  if (l === 'g') Object.assign(d, { paint: tiles(1, [3, 3, 0], '#cfe58c'), top: carpet(1.5, flat('#efe3c0'), R.yaprak), wall: ['stoneWall', '#eef0c8'], cap: '#f7f3dd', stone: '#b9bf84', nose: '#fbf7df', sett: true, garden: true });
  d.paint ||= flat(R.krem); if (d.top === undefined) d.top = null; if (d.land === true) d.top = runway(d.top, s.w / 2 - 0.9); if (d.land === true) d.land = SKIN[semt].land; return s.dress = d;
}
/** Basamak alnı kaç metre: karo sırasının boyu. */
export const TILE = 0.1625;
/** Piyanonun basamak sayısı (sesi audio/stairs.js çalar). */
export const PIANO = { id: 'c2', steps: STEPS[1] };

/**
 * Bir basamağın yüzünü dilimlere böler: [[x0, x1, sol renk, sağ renk], ...]. Desen 25 cm'de bir sorulur, rengin değiştiği yer ikiye bölerek bir santime dek bulunur.
 * Badana (wash) dilimleri köşeden köşeye geçişlidir.
 */
export function slices(f, a, q, v = (q.n - q.j - 0.5) * TILE) {
  if (f.s) return f.s.slice(1).map(([p, c], i) => [f.s[i][0] * a, p * a, f.s[i][1](q), c(q)]);
  const n = Math.max(2, Math.round(a * 8)), at = x => f(x, v, q), out = []; let x0 = -a, was = at(-a + 1e-3);
  for (let i = 1; i <= n; i++) {
    const x = i === n ? a - 1e-3 : -a + 2 * a * i / n, c = at(x);
    while (was !== c) { let lo = Math.max(x0, x - 2 * a / n), hi = x; while (hi - lo > 0.01) { const m = (lo + hi) / 2; if (at(m) === was) lo = m; else hi = m; } out.push([x0, hi, was, was]); x0 = hi; was = at(hi); } // iki örneğin arasında birden çok renk olabilir
  }
  out.push([x0, a, was, was]); return out;
}
