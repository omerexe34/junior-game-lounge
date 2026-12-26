import { STAIRS } from './town-plan.js';
import { clamp, lerp, smooth } from '../core/math.js';
/**
 * Maçka'nın kâğıt üstündeki planı (three bağımsız, saf veri): şehrin doğusunda, yukarıdaki sokaktan sahile inen park merdiveni. Kırmızı tuğla, alçak ve geniş basamak.
 *
 *   sokak 17.8 · alt basamak · koşu yokuşu · ÜÇ kol · iniş yokuşu · TEK kol · iniş yokuşu · ÜÇ kol · meydan · sahil yolu
 *
 * Ritim 3-1-3'tür. Kollar 14 cm basamaklıdır, üç kolun toplamı iki toplulukta da 12,8 m yol ve 4,2 m iniştir: ikisi aynı hızla atlanır. Her topluluğun dibi 6 m boyunca %8-10 iner,
 * son basamakları aşan bisiklet düz taşa çakılmaz; ardından 8 m düzlük, sonra yeni kalkış.
 */
export const M_RISE = 0.14, M_RUN = 0.34;
/** Sürüş ekseni; üst ve alt genişliğin dış kenarları (arazi düğümüne otursun diye çift sayı). KENAR: iki yandaki eğimli tuğla bordürün eni. */
export const AXIS = 189, UST = [184, 194], ALT = [182, 198], KENAR = 0.45;
const LAND = 1.3, STREET_Y = 17.78;
let z = 66, y = STREET_Y; const parts = [];
/** Aşağı doğru dizilen parçalar. n basamak: kol; yoksa len metrede drop kadar inen tuğla zemin. e: [batı, doğu] dış kenarı. */
const put = (id, e, n, len = n * M_RUN, drop = n * M_RISE) => { const w = e[1] - e[0] - 2 * KENAR, x = (e[0] + e[1]) / 2; parts.push({ id, kind: n ? 'flight' : 'land', x, z: z + len / 2, z0: z, z1: z + len, yaw: 0, w, len, y, yTop: y, yBot: y - drop, steps: n, rise: M_RISE, run: M_RUN, e }); z += len; y -= drop; };
put('m0', UST, 6);
put('', UST, 0, 16, 1.6); put('', UST, 0, 2, 0);
for (const n of [10, 0, 10, 0, 10]) put('m1', UST, n, n ? undefined : LAND, n ? undefined : 0);
put('m1son', UST, 0, 6, 0.6); put('', UST, 0, 8, 0.12);
put('m2', UST, 10);
put('m2son', UST, 0, 6, 0.6); put('', UST, 0, 8, 0.12);
put('m3', UST, 11); put('m3', ALT, 0, LAND, 0); put('m3', ALT, 7); put('m3', ALT, 0, LAND, 0); put('m3', ALT, 12);
put('m3son', ALT, 0, 6, 0.48); put('', ALT, 0, 24, 0.72);
export const PARTS = parts, FOOT_Z = z, STREET = { x0: 148, x1: 232, z0: 55, z1: 66, y: STREET_Y, axis: 60.4 };
/** town-plan.js STAIRS ile aynı biçim: yardım, zincir ve harita bunları kasabanın merdivenleri gibi okur. */
export const MACKA_STAIRS = ['m0', 'm1', 'm2', 'm3'].map(id => { const p = parts.filter(q => q.id === id), a = p[0], b = p.at(-1), w = Math.min(...p.map(q => q.w)); return { id, name: 'Maçka', x: AXIS, z: a.z0, w, y: a.yTop, yb: b.yBot, yaw: 0, run: M_RUN, go: p.map(q => q.steps || { land: q.len }), _parts: p, bottom: { x: AXIS, z: b.z1, y: b.yBot, yaw: 0 } }; });
/** Topluluğun dibindeki iniş yokuşu da o merdivenden sayılır (game/zincir.js): üçünü birden aşan, basamağa değmeden de merdivene inmiştir. */
export const TAILS = parts.filter(p => p.id.endsWith('son')).map(p => ({ ...p, id: p.id.slice(0, 2) }));

/** Yukarıdaki sokağın apartmanları, batıdan doğuya bitişik. */
export const MACKA_HOUSES = []; { let x = 150; for (const [w, floors] of [[13, 5], [12.4, 6], [14.6, 5], [12.8, 6], [13.6, 5], [12.6, 5]]) { MACKA_HOUSES.push({ x: x + w / 2, z: 49.6, w, d: 10.4, floors }); x += w + 0.4; } }
/** Bütün merdivenler: kasabanınkiler ve Maçka. Yardım, zincir ve harita bunu okur; ev ve sokak düzeni yalnız kasabanınkini. */
export const ALL_STAIRS = [...STAIRS, ...MACKA_STAIRS];
const head = id => MACKA_STAIRS.find(s => s.id === id), K3 = { h: 0.62, d: 2.4, w: 2.8 }, K2 = { h: 0.36, d: 1.9, w: 2.2 };
const jump = (id, stair, name, desc, dif, v, dx, kicker, from, to) => { const s = head(stair), m = s.z + (from + to) / 2; return { id, name, desc, dif, at: [AXIS + dx, s.z], y: s.y, v, kicker, to: { x: AXIS + dx, z: m, w: 4, d: to - from } }; };
/** town-data.js TRANSFERS ile aynı biçim. Ortadaki rampa üçünü birden aşar, sağdaki alçak rampa ikisini; soldan yuvarlanarak inilir. */
export const MACKA_TRANSFERS = [
  jump('macka1', 'm1', 'Maçka Triple', 'Three flights in one jump', 4, 9.6, 0, K3, 9.6, 17.6), jump('macka1b', 'm1', 'Maçka Double', 'Two flights, land on the third', 2, 7.4, -3.1, K2, 7.4, 13.4),
  jump('macka2', 'm2', 'Maçka Single', 'One flight, get ready for three', 2, 7.4, 0, { h: 0.42, d: 2, w: 2.8 }, 2.4, 9.4),
  jump('macka3', 'm3', 'Maçka Last Triple', 'Three more, down to the square', 4, 9.6, 0, K3, 9.6, 17.6), jump('macka3b', 'm3', 'Maçka Last Double', 'Two flights, then the square', 2, 7.4, -3.1, K2, 7.4, 13.4),
];

// ---------------------------------------------------------------------------------------------- arazi
const LINE = [[STREET.z0, STREET_Y], ...parts.map(p => [p.z0, p.yTop]), [z, y]];
/** Yolun ortasının kotu; merdivende basamakların burun çizgisi. */
export function surfY(q) { if (q <= LINE[0][0]) return LINE[0][1]; for (let i = 1; i < LINE.length; i++) if (q <= LINE[i][0]) { const [a, b] = LINE[i - 1], [c, d] = LINE[i]; return lerp(b, d, (q - a) / (c - a)); } return LINE.at(-1)[1]; }
/** O z'de tuğlanın dış kenarları. */
export const edges = q => (parts.find(p => q < p.z1) || parts.at(-1)).e;
const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]); });
/** Yol: eksen noktaları ve kotu, y0'dan y1'e eşit iner. */
const way = (P, y0, y1) => { let l = 0; const at = P.map((p, i) => (l += i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0)); return P.map(([x, q], i) => ({ x, z: q, y: lerp(y0, y1, at[i] / l) })); };
const row = (x0, x1, q, n) => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), q]);
/** Old Town sokağının ucundan yukarıdaki sokağa inen yol, sokağın kendisi ve meydandan limana giden sahil yolu. */
const LANE = way([[106, 79.6], ...bez([111.4, 79.6], [119, 79], [127, 69], 5), ...bez([127, 69], [133, 61], [148, STREET.axis], 5).slice(1)], 24.7, STREET_Y), TOP = way(row(148, 232, STREET.axis, 21), STREET_Y, STREET_Y), SHORE = way([...row(110, 150, 167, 10), ...bez([150, 167], [166, 167], [183, 164], 5).slice(1)], 2.6, surfY(164));
export const MACKA_ROADS = [{ pts: LANE, w: 5, mat: 'cobble' }, { pts: TOP, w: 6.4, mat: 'asphalt' }, { pts: SHORE, w: 5, mat: 'cobble' }];
function nearRoad(x, q) { let d = 1e9, h = 0; for (const { pts } of [MACKA_ROADS[0], MACKA_ROADS[2]]) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (q - a.z) * dz) / (dx * dx + dz * dz), 0, 1), e = Math.hypot(x - a.x - dx * t, q - a.z - dz * t); if (e < d) { d = e; h = lerp(a.y, b.y, t); } } return { d, h }; }
/** Park vadisi: tuğlanın iki yanında çimen yükselir, sırtı aşınca kendi tepesine karışır. İçeriden bakan yalnız parkı görür. */
export function bankY(x, q, base) {
  const [a, b] = edges(q), d = Math.max(a - x, x - b), p = surfY(q), sag = x > b, k = smooth(60, 72, q) * smooth(180, 160, q), y = p + 0.1 + k * (sag ? 3.4 : 2.8) * smooth(0.5, sag ? 15 : 21, d);
  return lerp(y, base, Math.max(smooth(24, 44, d), smooth(173, 184, q)));
}
function nodeY(x, q, y) {
  const r = nearRoad(x, q), S = STREET;
  if (x >= 140) {
    if (q <= S.z1 && q >= 50) { const out = Math.max(S.x0 - x, x - S.x1, 0), h = lerp(S.y, y, smooth(0, 10, out)); y = q < S.z0 - 1 ? lerp(y, h, smooth(50, 54, q)) : h; } // sokak düzlüğü; evlerin arkasında yamaç başlar
    else if (q > S.z1) { const [a, b] = edges(q - 0.01), [a1, b1] = edges(q + 0.01), lo = Math.max(a, a1), hi = Math.min(b, b1), all = Math.min(a, a1) < x && x < Math.max(b, b1); y = q > FOOT_Z ? lerp(surfY(q) - 0.02, y, Math.max(smooth(174, 186, q), smooth(24, 44, Math.max(a - x, x - b)))) : (x > lo && x < hi) || all ? surfY(q) - (q > 171 ? 0.04 : 0.7) : bankY(x, q, y); } // tuğlanın altındaki düğümler gömülür, meydanın ucunda araziye oturur
  }
  return r.d < 9 && x > 111 ? lerp(r.h, y, smooth(3, 9, r.d)) : y; // yolun iki yanı 3 m düz
}
/** Parkın içinde hava kapalıdır, resimdeki gibi (environment.js setGrey): 1 içeride, dışarıya doğru 0. */
export const mood = (x, q) => smooth(142, 162, x) * smooth(240, 224, x) * smooth(48, 58, q) * smooth(188, 174, q);
const A = { x0: 112, x1: 262, z0: 50, z1: 186 }, brick = (x, q, pad = 0) => { if (q < STREET.z1 - 3 - pad || q > FOOT_Z + pad) return false; const [a, b] = edges(q); return x > a - pad && x < b + pad; };
/** Kurulum sözleşmesi: docs/MIMARI.md "Dünya modülleri". Kasabadan SONRA gelir: ikisi 112..134 arasında aynı yamacı paylaşır. */
export const mackaPlan = () => ({
  mods: [{ bounds: A, fn: nodeY }],
  surfaces: [{ bounds: { ...A, x0: 113 }, fn: (x, q) => { if (brick(x, q)) return 'cobble'; if (q < STREET.z1 && q > STREET.z0 - 1 && x > STREET.x0 - 2 && x < STREET.x1 + 2) return Math.abs(q - STREET.axis) < 3.2 ? 'asphalt' : 'cobble'; return nearRoad(x, q).d < 2.6 ? 'cobble' : null; } }],
  avoid: [(x, q) => (x > 144 && x < 238 && q > 40 && q < 180) || (x > 108 && x < 190 && nearRoad(x, q).d < 5)],
});
