import { STAIRS } from './town-plan.js';
import { clamp, lerp, smooth } from '../core/math.js';
/**
 * Maçka'nın kâğıt üstündeki planı (three bağımsız, saf veri): şehrin doğusunda, yukarıdaki sokaktan sahile dümdüz inen park. Kırmızı tuğla, alçak ve geniş basamak.
 *
 *   sokak 18.3 · kapı ve rampa · yuvarlak meydan · ÜÇ kol · banklı teras · TEK kol · banklı teras · ÜÇ kol · gezinti yolu 2.6 · sahil yolu
 *
 * Ritim 3-1-3'tür. Kollar 14 cm basamaklıdır, üç kolun toplamı iki toplulukta da 12,8 m yol ve 4,2 m iniştir: ikisi aynı hızla atlanır. Her topluluğun dibi 6 m boyunca %12-14 iner,
 * son basamakları aşan bisiklet düz taşa çakılmaz; terasın kalanı düzdür: toparlan, pedalla, yeniden kalk. Banklar ve insanlar bordürün dışındaki ceplerdedir; aradaki 9 m hep boştur.
 */
export const M_RISE = 0.14, M_RUN = 0.34;
/** Sürüş ekseni; dış kenarlar (arazi düğümüne otursun diye çift sayı): merdiven, teras ve yol; ilk fotoğraftaki gibi bir yana genişleyen son iki kol. KENAR: iki yandaki bordürün eni. RAMPA: kapıdaki rampanın kenarları, gerisi (doğusu) eski basamak. */
export const AXIS = 189, UST = [184, 194], ALT = [184, 196], KAPI = [186, 196], KENAR = 0.45, RAMPA = [KAPI[0] + KENAR, 192.2];
export const MEYDAN = { z: 73.5, r: 14.2 };
const LAND = 1.3, STREET_Y = 18.3;
export const STREET = { x0: 148, x1: 232, z0: 41, z1: 52, y: STREET_Y, axis: 46.4 };
let z = STREET.z1, y = STREET_Y; const parts = [];
/** Aşağı doğru dizilen parçalar. n basamak: kol; yoksa len metrede drop kadar inen tuğla zemin. e: [batı, doğu] dış kenarı. */
const put = (id, e, n, len = n * M_RUN, drop = n * M_RISE) => { const w = e[1] - e[0] - 2 * KENAR, x = (e[0] + e[1]) / 2; parts.push({ id, kind: n ? 'flight' : 'land', x, z: z + len / 2, z0: z, z1: z + len, yaw: 0, w, len, y, yTop: y, yBot: y - drop, steps: n, rise: M_RISE, run: M_RUN, e }); z += len; y -= drop; };
put('kapi', KAPI, 0, 10, 1.5); put('meydan', [175, 203], 0, 25, 0.9);
for (const n of [10, 0, 10, 0, 10]) put('m1', UST, n, n ? undefined : LAND, n ? undefined : 0);
put('m1son', UST, 0, 6, 0.84); put('teras', UST, 0, 9, 0.16);
put('m2', UST, 10);
put('m2son', UST, 0, 6, 0.7); put('teras', UST, 0, 9, 0.16);
put('m3', UST, 11); put('m3', ALT, 0, LAND, 0); put('m3', ALT, 7); put('m3', ALT, 0, LAND, 0); put('m3', ALT, 12);
put('m3son', ALT, 0, 6, 0.8); put('gezinti', UST, 0, 30, 1);
export const PARTS = parts, FOOT_Z = z;
/** town-plan.js STAIRS ile aynı biçim: yardım, zincir ve harita bunları kasabanın merdivenleri gibi okur. */
export const MACKA_STAIRS = ['m1', 'm2', 'm3'].map(id => { const p = parts.filter(q => q.id === id), a = p[0], b = p.at(-1), w = Math.min(...p.map(q => q.w)); return { id, name: 'Maçka', x: AXIS, z: a.z0, w, y: a.yTop, yb: b.yBot, yaw: 0, run: M_RUN, go: p.map(q => q.steps || { land: q.len }), _parts: p, bottom: { x: AXIS, z: b.z1, y: b.yBot, yaw: 0 } }; });
/** Topluluğun dibindeki iniş yokuşu da o merdivenden sayılır (game/zincir.js): üçünü birden aşan, basamağa değmeden de merdivene inmiştir. */
export const TAILS = parts.filter(p => p.id.endsWith('son')).map(p => ({ ...p, id: p.id.slice(0, 2) })); TAILS.push({ ...parts.filter(p => p.id === 'teras')[1], id: 'm2' }); // tekli kol kısadır: hızlı gelen terasa iner

/** Yukarıdaki sokağın apartmanları, batıdan doğuya bitişik. Kapının tam karşısındaki köşesi yuvarlak krem apartmandır. */
export const MACKA_HOUSES = []; { let x = 150; for (const [w, floors, wall, trim, shop] of [[14.6, 5, '#eef0f0', '#c2c6c6', 'FLOWERS'], [16.4, 5, '#d8b093', '#eee3d2', 'BAKERY'], [14.4, 5, '#fbf9f4', '#dedace', 'CAFE'], [12.4, 6, '#eeece8', '#c4c0b8', 'BOOKS'], [13, 5, '#e9eeee', '#aeb5b6', null], [10.4, 6, '#efdcc0', '#c5b394', null]]) { MACKA_HOUSES.push({ x: x + w / 2, z: 35.6, w, d: 10.4, floors, wall, trim, shop }); x += w + 0.4; } }
/** Bütün merdivenler: kasabanınkiler ve Maçka. Yardım, zincir ve harita bunu okur; ev ve sokak düzeni yalnız kasabanınkini. */
export const ALL_STAIRS = [...STAIRS, ...MACKA_STAIRS];

// ---------------------------------------------------------------------------------------------- arazi
const LINE = [[STREET.z0, STREET_Y], ...parts.map(p => [p.z0, p.yTop]), [z, y]];
/** Yolun ortasının kotu; merdivende basamakların burun çizgisi. */
export function surfY(q) { if (q <= LINE[0][0]) return LINE[0][1]; for (let i = 1; i < LINE.length; i++) if (q <= LINE[i][0]) { const [a, b] = LINE[i - 1], [c, d] = LINE[i]; return lerp(b, d, (q - a) / (c - a)); } return LINE.at(-1)[1]; }
/** Bankların cepleri [yan, z]: 0 batı, 1 doğu. Bordür orada kesilir, bank çitin önünde, sürüş yolunun dışında durur. */
export const CEP = [[1, 103.6], [1, 107.6], [1, 111.4], [0, 104.4], [0, 108.4], [0, 112.2], [1, 122.2], [1, 126.4], [1, 130.4], [0, 122.9], [0, 127], [0, 131], [1, 153.4], [1, 157.2], [1, 175.6], [0, 153.4], [0, 157], [0, 176.4]];
/** O z'de tuğlanın dış kenarları. Meydan yuvarlaktır: kapıya ve ilk basamağa doğru daralır. */
export function edges(q) { const p = parts.find(p => q < p.z1) || parts.at(-1); if (p.id !== 'meydan') return p.e; const h = Math.max(5, Math.sqrt(Math.max(0, MEYDAN.r ** 2 - (q - MEYDAN.z) ** 2))); return [AXIS - h, AXIS + h]; }
/** Taşın araziye oturduğu yerler (meydan ile gezinti yolu): düğümler gömülmez, taşın birkaç santim altında durur. */
const flush = q => (q > 63 && q < 85.5) || q > FOOT_Z - 30;
const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]); });
/** Yol: eksen noktaları ve kotu, y0'dan y1'e eşit iner. */
const way = (P, y0, y1) => { let l = 0; const at = P.map((p, i) => (l += i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0)); return P.map(([x, q], i) => ({ x, z: q, y: lerp(y0, y1, at[i] / l) })); };
const row = (x0, x1, q, n) => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), q]);
/** Sahil yolunun parka girdiği yer: batı kenarda bordür ve çit burada kesilir. */
export const GIRIS = [160.5, 167.5];
/** Old Town sokağının ucundan yukarıdaki sokağa inen yol, sokağın kendisi ve gezinti yolundan limana giden sahil yolu. */
const LANE = [{ x: 106, z: 79.6, y: 24.7 }, ...way([...bez([111.4, 79.6], [119, 79], [127, 69], 5), ...bez([127, 69], [135, 59], [148, STREET.axis], 5).slice(1)], 24.7, STREET_Y)], TOP = way(row(148, 232, STREET.axis, 21), STREET_Y, STREET_Y), SHORE = way([...row(110, 150, 167, 10), ...bez([150, 167], [166, 167], [184.2, 164], 5).slice(1)], 2.6, surfY(164));
export const MACKA_ROADS = [{ pts: LANE, w: 5, mat: 'cobble' }, { pts: TOP, w: 6.4, mat: 'asphalt' }, { pts: SHORE, w: 5, mat: 'cobble' }];
function nearRoad(x, q) { let d = 1e9, h = 0; for (const { pts } of [MACKA_ROADS[0], MACKA_ROADS[2]]) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (q - a.z) * dz) / (dx * dx + dz * dz), 0, 1), e = Math.hypot(x - a.x - dx * t, q - a.z - dz * t); if (e < d) { d = e; h = lerp(a.y, b.y, t); } } return { d, h }; }
/** Maçka'ya inen ve sahile giden yola uzaklık (m). */
export const offRoad = (x, q) => nearRoad(x, q).d;
/** Park vadisi: tuğlanın iki yanında önce düz çimen, sonra yükselen yamaç; sırtı aşınca kendi tepesine karışır. İçeriden bakan yalnız parkı görür. */
export function bankY(x, q, base) {
  const [a, b] = edges(q), d = Math.max(a - x, x - b), k = smooth(54, 74, q) * smooth(184, 168, q), y = surfY(q) + 0.03 + k * 3 * smooth(2, 17, d);
  return lerp(y, base, Math.max(smooth(22, 42, d), smooth(177, 188, q)));
}
function nodeY(x, q, y) {
  const r = nearRoad(x, q), S = STREET;
  if (x >= 140) {
    if (q <= S.z1 && q >= 22) { const out = Math.max(S.x0 - x, x - S.x1, 0), h = lerp(S.y, y, smooth(0, 10, out)); y = q < 31 ? lerp(y, h, smooth(22, 31, q)) : h; } // sokak düzlüğü; evlerin arkasında yamaç başlar
    else if (q > S.z1) { const [a, b] = edges(q - 0.01), [a1, b1] = edges(q + 0.01), lo = Math.max(a, a1), hi = Math.min(b, b1), all = Math.min(a, a1) < x && x < Math.max(b, b1); y = bankY(x, q, y); if (q < FOOT_Z && flush(q) && x > lo - 1 && x < hi + 1) return surfY(q) - 0.06; const son = x >= ALT[0] && x <= ALT[1] && parts.find(p => p.e === ALT && q < p.z0 && q > p.z0 - 2); if (son) y = Math.min(y, son.yTop - 0.05); /* merdivenin genişlediği köşe: çimen aşağıdaki taşa taşmaz */ const kapi = q <= S.z1 + 10; if (q < FOOT_Z && ((x > lo && x < hi) || all || (kapi && x >= lo && x <= hi))) return surfY(q) - (kapi ? 1.1 : 0.7); } // tuğlanın altındaki düğümler gömülür
  }
  return r.d < 9 && x > 111 ? lerp(r.h, y, smooth(3, 9, r.d)) : y; // yolun iki yanı 3 m düz
}
const A = { x0: 112, x1: 262, z0: 22, z1: 188 }, brick = (x, q, pad = 0) => { if (q < STREET.z1 - 3 - pad || q > FOOT_Z + pad) return false; const [a, b] = edges(q); return x > a - pad && x < b + pad; };
/** Kurulum sözleşmesi: docs/MIMARI.md "Dünya modülleri". Kasabadan SONRA gelir: ikisi 112..134 arasında aynı yamacı paylaşır. */
export const mackaPlan = () => ({
  mods: [{ bounds: A, fn: nodeY }],
  surfaces: [{ bounds: { ...A, x0: 113 }, fn: (x, q) => { if (brick(x, q)) return 'cobble'; if (q < STREET.z1 && q > STREET.z0 - 1 && x > STREET.x0 - 2 && x < STREET.x1 + 2) return Math.abs(q - STREET.axis) < 3.2 ? 'asphalt' : 'cobble'; return nearRoad(x, q).d < 2.6 ? 'cobble' : null; } }],
  avoid: [(x, q) => (x > 144 && x < 238 && q > 26 && q < 188) || (x > 108 && x < 190 && nearRoad(x, q).d < 5)],
});
