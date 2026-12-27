import { STAIRS } from './town-plan.js';
import { clamp, lerp, smooth } from '../core/math.js';
/**
 * Maçka'nın kâğıt üstündeki planı (three bağımsız, saf veri): şehir ile eski taş ocağının arasında, bulvarın ucundan sahile dümdüz inen park. Kırmızı tuğla, alçak ve geniş basamak.
 *
 *   sokak 38 · kapı ve rampa · yuvarlak meydan · ÜÇ kol · banklı teras · İKİ kol · banklı teras · ÜÇ kol · gezinti yolu · sahil yolu
 *
 * Ritim 3-2-3'tür; basamak sayısı, ölçüsü, eğim, sahanlık ve en gerçek merdivenin fotoğraflarından ölçülmüştür: 7/10/10, 10/10 ve 11/11/8 basamak, 15 / 36 cm, eğim 22,5 derece, iki duvarın arası 6 m (ortadaki ikili 7 m).
 * Teraslar oyunda gerçeğinden uzundur: toparlan, çizgini seç, yeniden kalk. Üçlüyü zorlaştıran boyu değil hızdır: kaba tuğla (physics.js SURF.brick) dudakta her bisikleti yaklaşık aynı hıza getirir;
 * o hızla kısa basan üçüncü kola iner, tam kurulmuş zıplayış son basamağı aşar. Sayılar AYAR satırında, ölçen dev/harita/macka.mjs insan.
 */
export const M_RISE = 0.15, M_RUN = 0.36;
/** Sürüş ekseni; UST, KAPI: arazinin tuğlaya bıraktığı şerit (düğüme otursun diye çift sayı). KENAR: iki yandaki duvarın eni. RAMPA: kapıdaki rampanın kenarları, gerisi (doğusu) eski basamak. */
export const AXIS = 139, UST = [AXIS - 5, AXIS + 5], KAPI = [AXIS - 3, AXIS + 7], KENAR = 0.45, RAMPA = [KAPI[0] + KENAR, AXIS + 3.2];
/** Sürülen tuğlanın yarım eni [batı, doğu]: merdivenlerde iki duvarın, teraslarda iki bordürün arası. Teras merdivene doğru GIR metrede daralır, dibinden CIK metrede açılır. */
const EN = { m1: [3, 3], m2: [3, 4], m3: [3, 3] }, GIR = 5.5, CIK = 2.4;
/**
 * AYAR: atlayışların bütün ölçüleri buradadır; fizik değişince yalnız bu satırlar oynar, sonra dev/harita/macka.mjs insan.
 * m1, m2, m3: kollardaki basamak sayıları, ara: üçlülerin, ara2: ikilinin sahanlığı, ötekiler de öyle: [boy, iniş] (m), son: her topluluğun dibindeki iniş yokuşu, duz: üçlülerin dudağından önceki düzlük (sürücü yokuş aşağı değil düz çıkar, yoksa hiçbir zıplayış üç kola yetmez).
 */
export const AYAR = { m1: [7, 10, 10], m2: [10, 10], m3: [11, 11, 8], ara: [1.5, 0.04], ara2: [2, 0.05], kapi: [24, 5.5], meydan: [32, 5], duz: [6, 0.1], son: [7, 1.4], son2: [7, 1.4], teras1: [29, 1.3], teras2: [29, 5.15], yol: 35 };
const STREET_Y = 38, YOL_Y = 4.2;
/** Kapının önünden geçen sokak, şehrin bulvarının taş ocağına giden ucudur (layout.js GATES.parkRoad). */
export const STREET = { x0: 119, x1: 149, z0: -51, z1: -40, y: STREET_Y, axis: -45 };
let z = STREET.z1, y = STREET_Y; const parts = [];
/** Aşağı doğru dizilen parçalar. n basamak: kol; yoksa len metrede drop kadar inen tuğla zemin. e: [batı, doğu] araziden ayrılan şerit, w ve x: merdivende basamakların, ötekilerde şeridin eni ve ortası. */
const put = (id, e, n, len = n * M_RUN, drop = n * M_RISE) => { const [l, r] = EN[id] || [AXIS - e[0] - KENAR, e[1] - AXIS - KENAR]; parts.push({ id, kind: n ? 'flight' : 'land', x: AXIS + (r - l) / 2, z: z + len / 2, z0: z, z1: z + len, yaw: 0, w: l + r, len, y, yTop: y, yBot: y - drop, steps: n, rise: M_RISE, run: M_RUN, e }); z += len; y -= drop; };
const kollar = (id, ara) => AYAR[id].forEach((n, i) => { if (i) put(id, UST, 0, ...ara); put(id, UST, n); });
put('kapi', KAPI, 0, ...AYAR.kapi); put('meydan', [AXIS - 14, AXIS + 14], 0, ...AYAR.meydan); put('duz', [AXIS - 14, AXIS + 14], 0, ...AYAR.duz);
kollar('m1', AYAR.ara); put('m1son', UST, 0, ...AYAR.son); put('teras', UST, 0, ...AYAR.teras1);
kollar('m2', AYAR.ara2); put('m2son', UST, 0, ...AYAR.son2); put('teras', UST, 0, ...AYAR.teras2); put('duz', UST, 0, ...AYAR.duz);
kollar('m3', AYAR.ara); put('m3son', UST, 0, ...AYAR.son); put('gezinti', UST, 0, AYAR.yol, y - YOL_Y);
export const PARTS = parts, FOOT_Z = z;
/** Adıyla parça; n: aynı adlıların kaçıncısı. */
export const part = (id, n = 0) => parts.filter(p => p.id === id).at(n);
export const MEYDAN = { z: (part('meydan').z0 + part('duz').z1) / 2 - 1, r: 14.2, l: (AYAR.meydan[0] + AYAR.duz[0]) / 2 + 2.5 }; // ilk dudağın düzlüğü meydanın ucudur
/** town-plan.js STAIRS ile aynı biçim: yardım, zincir ve harita bunları kasabanın merdivenleri gibi okur. */
export const MACKA_STAIRS = ['m1', 'm2', 'm3'].map(id => { const p = parts.filter(q => q.id === id), a = p[0], b = p.at(-1), w = Math.min(...p.map(q => q.w)); return { id, name: 'Maçka', kol: AYAR[id].length, x: a.x, z: a.z0, w, y: a.yTop, yb: b.yBot, yaw: 0, run: M_RUN, go: p.map(q => q.steps || { land: q.len }), _parts: p, bottom: { x: a.x, z: b.z1, y: b.yBot, yaw: 0 } }; });
/** Topluluğun dibindeki iniş yokuşu da o merdivenden sayılır (game/zincir.js): üçünü birden aşan, basamağa değmeden de merdivene inmiştir. */
export const TAILS = parts.filter(p => p.id.endsWith('son')).map(p => ({ ...p, id: p.id.slice(0, 2) })); TAILS.push({ ...part('teras'), id: 'm1' }, { ...part('teras', 1), id: 'm2' }, { ...part('gezinti'), id: 'm3' }); // çok hızlı gelen terasa iner

/** Yukarıdaki sokağın apartmanları: kapının tam karşısındaki, köşesi yuvarlak krem apartman, batısında bir komşu. Doğusundan taş ocağının yolu geçer. */
export const MACKA_HOUSES = []; { let x = 120; for (const [w, floors, wall, trim, shop] of [[12.4, 6, '#d8b093', '#eee3d2', 'BAKERY'], [13.6, 5, '#fbf9f4', '#dedace', 'CAFE']]) { MACKA_HOUSES.push({ x: x + w / 2, z: STREET.z0 - 5.4, w, d: 10.4, floors, wall, trim, shop }); x += w + 0.4; } }
/** Üçlüsü ve ikilisi marifet olan merdivenler (macka-data.js feat): kolay sürüşün yardımı son kolun en dibine nişan almaz, orası sürücünün kendi işidir. */
export const FEAT = ['m1', 'm2', 'm3'];
/** Marifet isteyen atlayışta (macka-data.js feat) Zıpla'nın en az dolusu (0..1), aşılan kol sayısına göre: ikili yarım, üçlü tam basış ister. Kısa basan son kola iner, atlayış sayılmaz (assist-fly.js low, missions.js). */
export const TUTUS = [0, 0, 0.4, 0.8];
/** Bütün merdivenler: kasabanınkiler ve Maçka. Yardım, zincir ve harita bunu okur; ev ve sokak düzeni yalnız kasabanınkini. */
export const ALL_STAIRS = [...STAIRS, ...MACKA_STAIRS];

// ---------------------------------------------------------------------------------------------- arazi
const LINE = [[STREET.z0, STREET_Y], ...parts.map(p => [p.z0, p.yTop]), [z, y]];
/** Yolun ortasının kotu; merdivende basamakların burun çizgisi. */
export function surfY(q) { if (q <= LINE[0][0]) return LINE[0][1]; for (let i = 1; i < LINE.length; i++) if (q <= LINE[i][0]) { const [a, b] = LINE[i - 1], [c, d] = LINE[i]; return lerp(b, d, (q - a) / (c - a)); } return LINE.at(-1)[1]; }
/** Bankların yeri [yan, z]: 0 batı, 1 doğu. Fotoğraflardaki gibi tuğlanın üstünde, bordürün dibinde durur; aradaki 7 m, merdivenin bütün eni boştur. */
export const CEP = []; { const bank = (p, s, ...u) => { for (const k of u) CEP.push([s, p.z0 + k * p.len]); }, T = parts.filter(p => p.id === 'teras'), G = part('gezinti'); bank(T[0], 1, 0.14, 0.34, 0.76); bank(T[0], 0, 0.2, 0.42); bank(T[1], 1, 0.12, 0.3, 0.7); bank(T[1], 0, 0.2, 0.4, 0.78); bank(G, 1, 0.12, 0.24, 0.78); bank(G, 0, 0.1, 0.22, 0.84); bank(T[0], 1, 0.22, 0.68); bank(T[0], 0, 0.28); bank(T[1], 1, 0.2, 0.78); bank(T[1], 0, 0.28, 0.7); }
/** Yuvarlak meydanın parçası mı: meydanın kendisi ve ilk dudağa bitişik düzlük. */
export const meydan = p => p.id === 'meydan' || p === part('duz');
/** O z'de araziden ayrılan şeridin kenarları. Meydan yuvarlaktır: kapıya ve ilk basamağa doğru daralır. */
export function edges(q) { const p = parts.find(p => q < p.z1) || parts.at(-1); if (!meydan(p)) return p.e; const h = Math.max(5, MEYDAN.r * Math.sqrt(Math.max(0, 1 - ((q - MEYDAN.z) / MEYDAN.l) ** 2))); return [AXIS - h, AXIS + h]; }
/** O z'de sürülen tuğlanın kenarları (duvarın ve bordürün iç yüzü). Kenar ile şeridin arası çimendir. */
export function ic(q) {
  const p = parts.find(p => q < p.z1) || parts.at(-1); if (p.id === 'kapi') return [KAPI[0] + KENAR, KAPI[1] - KENAR]; if (EN[p.id]) return [AXIS - EN[p.id][0], AXIS + EN[p.id][1]];
  const [a, b] = edges(q), h = [AXIS - a - (meydan(p) ? 0.3 : KENAR), b - AXIS - (meydan(p) ? 0.3 : KENAR)]; let up = null, down = null; for (const s of MACKA_STAIRS) { if (s.z >= q) { down ||= s; } else up = s; }
  return [0, 1].map(k => { let v = h[k]; if (down) v = lerp(EN[down.id][k], v, smooth(0, GIR, down.z - q)); if (up) v = lerp(EN[up.id][k], v, smooth(0, CIK, q - up.bottom.z)); return AXIS + (k ? v : -v); });
}
/** Taşın araziye oturduğu yerler (meydan ile gezinti yolu): düğümler gömülmez, taşın birkaç santim altında durur. */
const flush = q => (q > part('meydan').z0 + 1 && q < part('duz').z1 - 1.5) || q > part('gezinti').z0;
const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]); });
/** Yol: eksen noktaları ve kotu, y0'dan y1'e eşit iner. */
const way = (P, y0, y1) => { let l = 0; const at = P.map((p, i) => (l += i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0)); return P.map(([x, q], i) => ({ x, z: q, y: lerp(y0, y1, at[i] / l) })); };
const row = (x0, x1, q, n) => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), q]);
/** Yan yolların parka girdiği yerler [z0, z1]: batı kenarda bordür ve çit burada kesilir. İlki Old Town'dan gelen, ikincisi limana giden. */
export const GIRIS = [[60.5, 67.5], [160.5, 167.5]];
/** Old Town sokağının ucundan ilk terasa gelen yol, bulvarın Maçka önündeki parçası ve gezinti yolundan limana giden sahil yolu. */
const LANE = [{ x: 106, z: 79.6, y: 24.7 }, ...way([...bez([111.4, 79.6], [116.5, 79.6], [121, 73.5], 6), ...bez([121, 73.5], [127, 65], [UST[0] + 0.2, 64], 6).slice(1)], 24.7, surfY(64))], TOP = way(row(133, 141, STREET.axis, 3), STREET_Y, STREET_Y), SHORE = way(row(110, UST[0] + 0.2, 164, 9), 2.6, surfY(164));
export const MACKA_ROADS = [{ pts: LANE, w: 5, mat: 'cobble' }, { pts: TOP, w: 6.4, mat: 'asphalt' }, { pts: SHORE, w: 5, mat: 'cobble' }];
/** Ok ağının (game/guide-net.js) meydanı bağladığı çizgi: ilk dudaktan kapıya, oradan yukarıdaki sokağa. */
export const MACKA_KAPI = [STREET.axis, STREET.z1 + 2, part('meydan').z0, MEYDAN.z, part('meydan').z1 - 4].map(q => ({ x: AXIS, y: surfY(q), z: q }));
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
  else { const [a, b] = edges(q - 0.01), [a1, b1] = edges(q + 0.01), lo = Math.max(a, a1), hi = Math.min(b, b1), all = Math.min(a, a1) < x && x < Math.max(b, b1); y = bankY(x, q, y); if (q < FOOT_Z && flush(q) && x > lo - 1 && x < hi + 1) return surfY(q) - 0.06; const kapi = q <= part('kapi').z1; if (q < FOOT_Z && ((x > lo && x < hi) || all || (kapi && x >= lo && x <= hi))) return surfY(q) - (kapi ? 1.1 : 0.7); } // tuğlanın altındaki düğümler gömülür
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
