import { STAIRS } from './town-plan.js';
import { clamp, lerp, smooth } from '../core/math.js';
/**
 * Maçka'nın kâğıt üstündeki planı (three bağımsız, saf veri): şehir ile eski taş ocağının arasında, bulvarın ucundan sahile dümdüz inen park. Kırmızı tuğla, alçak ve geniş basamak.
 *
 *   sokak 38 · kapı ve rampa · yuvarlak meydan · ÜÇ kol · banklı teras · TEK kol · banklı teras · ÜÇ kol · gezinti yolu · sahil yolu
 *
 * Ritim 3-1-3'tür. Kollar 15 cm basamaklıdır, üç kolun toplamı iki toplulukta da aynıdır: ikisi aynı hızla atlanır. Her topluluğun dibi AYAR.son kadar dikçe iner,
 * son basamakları aşan bisiklet düz taşa çakılmaz; terasın kalanı usulca iner: toparlan, pedalla, çizgini seç, yeniden kalk. Banklar ve insanlar bordürün dışındaki ceplerdedir; aradaki 9 m hep boştur.
 */
export const M_RISE = 0.15, M_RUN = 0.34;
/** Sürüş ekseni; dış kenarlar (arazi düğümüne otursun diye çift sayı): merdiven, teras ve yol; ilk fotoğraftaki gibi bir yana genişleyen son iki kol. KENAR: iki yandaki bordürün eni. RAMPA: kapıdaki rampanın kenarları, gerisi (doğusu) eski basamak. */
export const AXIS = 139, UST = [AXIS - 5, AXIS + 5], ALT = [AXIS - 5, AXIS + 7], KAPI = [AXIS - 3, AXIS + 7], KENAR = 0.45, RAMPA = [KAPI[0] + KENAR, AXIS + 3.2];
/**
 * AYAR: atlayışların bütün ölçüleri buradadır; fizik değişince yalnız bu satırlar oynar, sonra dev/harita/macka.mjs insan.
 * n: bir koldaki basamak, ara: aynı topluluğun iki kolu arasındaki sahanlık, ötekiler de öyle: [boy, iniş] (m). Sahanlık eğimlidir: kısa düşen oraya konunca çakılmaz, son: her topluluğun dibindeki iniş yokuşu.
 */
export const AYAR = { n: [12, 12, 12, 13, 12, 12, 12], ara: [3, 0.45], kapi: [24, 3.9], meydan: [34, 4.85], son: [7, 1.6], teras1: [29, 1.2], teras2: [31, 5], yol: 40 };
const STREET_Y = 38, YOL_Y = 2.5;
/** Kapının önünden geçen sokak, şehrin bulvarının taş ocağına giden ucudur (layout.js GATES.parkRoad). */
export const STREET = { x0: 119, x1: 149, z0: -51, z1: -40, y: STREET_Y, axis: -45 };
let z = STREET.z1, y = STREET_Y; const parts = [];
/** Aşağı doğru dizilen parçalar. n basamak: kol; yoksa len metrede drop kadar inen tuğla zemin. e: [batı, doğu] dış kenarı. */
const put = (id, e, n, len = n * M_RUN, drop = n * M_RISE) => { const w = e[1] - e[0] - 2 * KENAR, x = (e[0] + e[1]) / 2; parts.push({ id, kind: n ? 'flight' : 'land', x, z: z + len / 2, z0: z, z1: z + len, yaw: 0, w, len, y, yTop: y, yBot: y - drop, steps: n, rise: M_RISE, run: M_RUN, e }); z += len; y -= drop; };
const N = AYAR.n, uc = (id, [a, b, c], A = UST, B = UST) => { put(id, A, a); put(id, B, 0, ...AYAR.ara); put(id, B, b); put(id, B, 0, ...AYAR.ara); put(id, B, c); };
put('kapi', KAPI, 0, ...AYAR.kapi); put('meydan', [AXIS - 14, AXIS + 14], 0, ...AYAR.meydan);
uc('m1', N.slice(0, 3)); put('m1son', UST, 0, ...AYAR.son); put('teras', UST, 0, ...AYAR.teras1);
put('m2', UST, N[3]); put('m2son', UST, 0, ...AYAR.son); put('teras', UST, 0, ...AYAR.teras2);
uc('m3', N.slice(4), UST, ALT); put('m3son', ALT, 0, ...AYAR.son); put('gezinti', UST, 0, AYAR.yol, y - YOL_Y);
export const PARTS = parts, FOOT_Z = z;
/** Adıyla parça; n: aynı adlıların kaçıncısı. */
export const part = (id, n = 0) => parts.filter(p => p.id === id).at(n);
export const MEYDAN = { z: (part('meydan').z0 + part('meydan').z1) / 2 - 1, r: 14.2, l: AYAR.meydan[0] / 2 + 2.5 };
/** town-plan.js STAIRS ile aynı biçim: yardım, zincir ve harita bunları kasabanın merdivenleri gibi okur. */
export const MACKA_STAIRS = ['m1', 'm2', 'm3'].map(id => { const p = parts.filter(q => q.id === id), a = p[0], b = p.at(-1), w = Math.min(...p.map(q => q.w)); return { id, name: 'Maçka', x: AXIS, z: a.z0, w, y: a.yTop, yb: b.yBot, yaw: 0, run: M_RUN, go: p.map(q => q.steps || { land: q.len }), _parts: p, bottom: { x: AXIS, z: b.z1, y: b.yBot, yaw: 0 } }; });
/** Topluluğun dibindeki iniş yokuşu da o merdivenden sayılır (game/zincir.js): üçünü birden aşan, basamağa değmeden de merdivene inmiştir. */
export const TAILS = parts.filter(p => p.id.endsWith('son')).map(p => ({ ...p, id: p.id.slice(0, 2) })); TAILS.push({ ...part('teras'), id: 'm1' }, { ...part('teras', 1), id: 'm2' }, { ...part('gezinti'), id: 'm3' }); // çok hızlı gelen terasa iner

/** Yukarıdaki sokağın apartmanları: kapının tam karşısındaki, köşesi yuvarlak krem apartman, batısında bir komşu. Doğusundan taş ocağının yolu geçer. */
export const MACKA_HOUSES = []; { let x = 120; for (const [w, floors, wall, trim, shop] of [[12.4, 6, '#d8b093', '#eee3d2', 'BAKERY'], [13.6, 5, '#fbf9f4', '#dedace', 'CAFE']]) { MACKA_HOUSES.push({ x: x + w / 2, z: STREET.z0 - 5.4, w, d: 10.4, floors, wall, trim, shop }); x += w + 0.4; } }
/** Üçlüsü marifet olan merdivenler (macka-data.js feat): kolay sürüşün yardımı son kolun en dibine nişan almaz, orası sürücünün kendi işidir. */
export const FEAT = ['m1', 'm3'];
/** Bütün merdivenler: kasabanınkiler ve Maçka. Yardım, zincir ve harita bunu okur; ev ve sokak düzeni yalnız kasabanınkini. */
export const ALL_STAIRS = [...STAIRS, ...MACKA_STAIRS];

// ---------------------------------------------------------------------------------------------- arazi
const LINE = [[STREET.z0, STREET_Y], ...parts.map(p => [p.z0, p.yTop]), [z, y]];
/** Yolun ortasının kotu; merdivende basamakların burun çizgisi. */
export function surfY(q) { if (q <= LINE[0][0]) return LINE[0][1]; for (let i = 1; i < LINE.length; i++) if (q <= LINE[i][0]) { const [a, b] = LINE[i - 1], [c, d] = LINE[i]; return lerp(b, d, (q - a) / (c - a)); } return LINE.at(-1)[1]; }
/** Bankların cepleri [yan, z]: 0 batı, 1 doğu. Bordür orada kesilir, bank çitin önünde, sürüş yolunun dışında durur. */
export const CEP = []; { const bank = (p, s, ...u) => { for (const k of u) CEP.push([s, p.z0 + k * p.len]); }, T = parts.filter(p => p.id === 'teras'), G = part('gezinti'); bank(T[0], 1, 0.14, 0.34, 0.76); bank(T[0], 0, 0.2, 0.42); bank(T[1], 1, 0.12, 0.3, 0.7); bank(T[1], 0, 0.2, 0.4, 0.78); bank(G, 1, 0.12, 0.24, 0.78); bank(G, 0, 0.1, 0.22, 0.84); }
/** O z'de tuğlanın dış kenarları. Meydan yuvarlaktır: kapıya ve ilk basamağa doğru daralır. */
export function edges(q) { const p = parts.find(p => q < p.z1) || parts.at(-1); if (p.id !== 'meydan') return p.e; const h = Math.max(5, MEYDAN.r * Math.sqrt(Math.max(0, 1 - ((q - MEYDAN.z) / MEYDAN.l) ** 2))); return [AXIS - h, AXIS + h]; }
/** Taşın araziye oturduğu yerler (meydan ile gezinti yolu): düğümler gömülmez, taşın birkaç santim altında durur. */
const flush = q => (q > part('meydan').z0 + 1 && q < part('meydan').z1 - 1.5) || q > part('gezinti').z0;
const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]); });
/** Yol: eksen noktaları ve kotu, y0'dan y1'e eşit iner. */
const way = (P, y0, y1) => { let l = 0; const at = P.map((p, i) => (l += i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0)); return P.map(([x, q], i) => ({ x, z: q, y: lerp(y0, y1, at[i] / l) })); };
const row = (x0, x1, q, n) => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), q]);
/** Yan yolların parka girdiği yerler [z0, z1]: batı kenarda bordür ve çit burada kesilir. İlki Old Town'dan gelen, ikincisi limana giden. */
export const GIRIS = [[60.5, 67.5], [160.5, 167.5]];
/** Old Town sokağının ucundan ilk terasa gelen yol, bulvarın Maçka önündeki parçası ve gezinti yolundan limana giden sahil yolu. */
const LANE = [{ x: 106, z: 79.6, y: 24.7 }, ...way([...bez([111.4, 79.6], [116.5, 79.6], [121, 73.5], 6), ...bez([121, 73.5], [127, 65], [UST[0] + 0.2, 64], 6).slice(1)], 24.7, surfY(64))], TOP = way(row(133, 149, STREET.axis, 5), STREET_Y, STREET_Y), SHORE = way(row(110, UST[0] + 0.2, 164, 9), 2.6, surfY(164));
export const MACKA_ROADS = [{ pts: LANE, w: 5, mat: 'cobble' }, { pts: TOP, w: 6.4, mat: 'asphalt' }, { pts: SHORE, w: 5, mat: 'cobble' }];
function nearRoad(x, q) { let d = 1e9, h = 0; for (const { pts } of [MACKA_ROADS[0], MACKA_ROADS[2]]) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (q - a.z) * dz) / (dx * dx + dz * dz), 0, 1), e = Math.hypot(x - a.x - dx * t, q - a.z - dz * t); if (e < d) { d = e; h = lerp(a.y, b.y, t); } } return { d, h }; }
/** Maçka'ya inen ve sahile giden yola uzaklık (m). */
export const offRoad = (x, q) => nearRoad(x, q).d;
/** Park vadisi: tuğlanın iki yanında önce düz çimen, sonra yükselen yamaç; sırtı aşınca kendi tepesine karışır. Batıda şehrin terasına, doğuda taş ocağının kıyısına 12 m kala varır. */
export function bankY(x, q, base) {
  const [a, b] = edges(q), d = Math.max(a - x, x - b), k = smooth(STREET.z1 + 2, STREET.z1 + 20, q) * smooth(184, 168, q), y = surfY(q) + 0.03 + k * 2.4 * smooth(2, 14, d);
  return lerp(y, base, Math.max(smooth(x > b ? 6 : 8, x > b ? 17 : 20, d), smooth(180, 189, q)));
}
function nodeY(x, q, y) {
  const r = nearRoad(x, q), S = STREET;
  if (q <= S.z1) { const out = Math.max(S.x0 - x, x - 148, 0), h = lerp(S.y, y, smooth(0, 6, out)); y = q < S.z0 - 11 ? lerp(y, h, smooth(S.z0 - 15, S.z0 - 11, q)) : h; } // sokak düzlüğü; evlerin arkasında yamaç başlar
  else { const [a, b] = edges(q - 0.01), [a1, b1] = edges(q + 0.01), lo = Math.max(a, a1), hi = Math.min(b, b1), all = Math.min(a, a1) < x && x < Math.max(b, b1); y = bankY(x, q, y); if (q < FOOT_Z && flush(q) && x > lo - 1 && x < hi + 1) return surfY(q) - 0.06; const son = x >= ALT[0] && x <= ALT[1] && parts.find(p => p.e === ALT && q < p.z0 && q > p.z0 - 2); if (son) y = Math.min(y, son.yTop - 0.05); /* merdivenin genişlediği köşe: çimen aşağıdaki taşa taşmaz */ const kapi = q <= part('kapi').z1; if (q < FOOT_Z && ((x > lo && x < hi) || all || (kapi && x >= lo && x <= hi))) return surfY(q) - (kapi ? 1.1 : 0.7); } // tuğlanın altındaki düğümler gömülür
  return r.d < 7 && x > 111 && x < UST[0] ? lerp(r.h, y, smooth(3, 7, r.d)) : y; // yolun iki yanı 3 m düz
}
const A = { x0: 112, x1: 164, z0: -66, z1: 188 }, brick = (x, q, pad = 0) => { if (q < STREET.z1 - 3 - pad || q > FOOT_Z + pad) return false; const [a, b] = edges(q); return x > a - pad && x < b + pad; };
/** Parkın yeri: kasabanın ve dağın kendi ağaçları buraya dikilmez. */
export const inPark = (x, q) => (q > -64 && q < 188 && x > 118 && x < (q < STREET.z1 ? 147 : 158)) || (x > 108 && x < 140 && nearRoad(x, q).d < 5);
/** Kurulum sözleşmesi: docs/MIMARI.md "Dünya modülleri". Kasabadan SONRA gelir: ikisi 112..134 arasında aynı yamacı paylaşır. */
export const mackaPlan = () => ({
  mods: [{ bounds: A, fn: nodeY }],
  surfaces: [{ bounds: { ...A, x0: 113 }, fn: (x, q) => { if (brick(x, q)) return 'cobble'; if (q < STREET.z1 && q > STREET.z0 - 1 && x > STREET.x0 - 2 && x < STREET.x1 + 2) return Math.abs(q - STREET.axis) < 3.2 ? 'asphalt' : 'cobble'; return nearRoad(x, q).d < 2.6 ? 'cobble' : null; } }],
  avoid: [inPark],
});
