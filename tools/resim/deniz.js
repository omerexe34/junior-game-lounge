// Deniz ve gök resimleri: zil feneri, desenli balık, bulutların üstünde uçan sürücü.
import { R, kose, zemin } from './boya.js';

const yildiz = (T, x, y, s, renk = '#ffe9b0') => T.dol(T.cokgen([[0, -30], [7, -7], [30, 0], [7, 7], [0, 30], [-7, 7], [-30, 0], [-7, -7]].map(([a, b]) => [x + a * s, y + b * s])), renk);

/** Deniz feneri: lambasının yerinde bisiklet zili var, ışığı zilin sesi gibi halka halka yayılır. */
export function fener(T) {
  zemin(T, R.mor, ['#64305f', '#4d2455', '#6e3868'], { aci: 0.9 }); const cx = 372, cy = 250;
  // sesin halkaları: ortadan dışa sönen yaylar
  for (const [r0, r1, c] of [[560, 640, '#75386a'], [430, 500, '#963f6c'], [310, 370, '#c24d61'], [205, 254, R.mercan]]) for (const [a, b] of [[-0.62, 0.62], [Math.PI - 0.62, Math.PI + 0.62]]) { T.dol(T.dilim(cx, cy, r0, r1, a, b), c); }
  for (const [x, y, s] of [[96, 84, 0.9], [650, 96, 0.7], [590, 40, 0.5], [210, 40, 0.55], [60, 520, 0.6], [690, 560, 0.7], [660, 430, 0.45]]) yildiz(T, x, y, s);
  // kule: aşağı genişler, verev kuşaklı
  const kule = T.cokgen([[300, 372], [444, 372], [506, 890], [238, 890]]); T.dol(kule, R.krem); T.icinde(kule, () => { for (let i = 0; i < 5; i++) { const y = 330 + i * 170; T.dol(T.cokgen([[180, y + 60], [560, y - 40], [560, y + 50], [180, y + 150]]), R.mercan); } T.dol(T.cokgen([[402, 360], [520, 360], [520, 900], [430, 900]]), R.erik, 0.42); });
  for (const [x, y] of [[352, 470], [346, 640]]) { T.dol(T.birles(T.kutu(x, y, 36, 46), T.daire(x + 18, y, 18)), R.murekkep); } const kapi = T.birles(T.kutu(342, 806, 60, 90), T.daire(372, 806, 30)); T.dol(kapi, R.murekkep); T.dol(T.daire(388, 846, 6), R.gunes);
  // balkon
  T.dol(T.cokgen([[262, 340], [482, 340], [458, 378], [286, 378]]), R.murekkep); T.dol(T.kutu(250, 326, 244, 20, 6), R.gunes); for (let i = 0; i < 7; i++) T.dol(T.kutu(262 + i * 35, 288, 8, 42), R.murekkep); T.dol(T.kutu(252, 280, 240, 11, 4), R.murekkep);
  // zil: çan gövdesi, kaide, başparmak kolu
  const can = T.yol([kose(246, 262), [252, 170], [306, 104], [372, 88], [438, 104], [492, 170], kose(498, 262)]); T.dol(can, R.gunes); T.golge(can, R.turuncu, -26, -16); T.tara(can, '#f0801f', { dx: -34, dy: -20, aci: -0.8, ara: 24, n: 3 }); T.dol(T.yol([[288, 214], [298, 160], [338, 122], [352, 126], [318, 168], [306, 216]]), '#fff0bd'); T.dol(T.kutu(232, 252, 280, 26, 10), '#e98f1c'); T.dol(T.kutu(232, 252, 280, 10, 5), '#ffd968'); T.dol(T.daire(372, 82, 20), '#e98f1c'); T.dol(T.daire(367, 77, 10), '#ffe79a');
  T.dol(T.serit([[500, 268, 24], [560, 250, 26], [606, 214, 30]], 1), R.krem); T.dol(T.daire(612, 208, 24), R.krem); T.golge(T.daire(612, 208, 24), R.kum, -6, -8);
  // kayalık ve dalgalar
  const kaya = T.yol([kose(130, 940), [170, 880], [250, 866], [372, 874], [500, 864], [580, 884], kose(630, 940)]); T.dol(kaya, R.murekkep); T.golge(kaya, '#0e182c', -10, -14);
  T.dalga(934, 34, 210, 0.2, R.kobalt, { kopuk: R.buz, kal: 13, golge: R.lacivert }); T.dalga(980, 30, 180, 0.7, R.turkuaz, { kopuk: R.krem, kal: 14, golge: R.petrol });
  // küçük sandal
  T.dol(T.cokgen([[70, 902], [188, 902], [166, 936], [92, 936]]), R.mercan); T.dol(T.kutu(126, 800, 8, 104), R.krem); T.dol(T.cokgen([[138, 806], [138, 890], [196, 890]]), R.krem); T.dol(T.cokgen([[120, 822], [120, 890], [78, 890]]), R.seftali);
}

/** Büyük desenli balık; küçük balıklar akıntıyla gider, bir tanesi ters yöne. */
export function balik(T) {
  zemin(T, R.mercan, ['#f26a52', '#e6483a', '#f57a5c']); for (let i = 0; i < 7; i++) T.dol(T.serit(Array.from({ length: 13 }, (_, k) => [-60 + k * 215, 90 + i * 150 + Math.sin(k * 1.1 + i * 1.7) * 26, 11 + 6 * Math.sin(k + i)]), 0, 6), i % 2 ? '#ff8f70' : '#d93f36', 0.75);
  const ust = [[330, 520], [430, 380], [640, 250], [930, 176], [1250, 190], [1540, 290], [1740, 420], [1830, 480]], alt = [[1830, 560], [1720, 640], [1500, 770], [1220, 850], [930, 858], [650, 800], [440, 680]], govde = T.yol([...ust, ...alt]);
  // yüzgeçler ve kuyruk gövdenin arkasında
  const yelpaze = (p, dip, c, k, n) => { T.dol(p, c); T.golge(p, k, -18, -18); T.icinde(p, () => { for (const [x, y] of n) T.dol(T.serit([[dip[0], dip[1], 16], [(dip[0] + x) / 2, (dip[1] + y) / 2, 13], [x, y, 5]], 0, 5), k); }); };
  yelpaze(T.yol([kose(1760, 480), [1900, 380], [2060, 230], kose(2250, 130), [2200, 330], [2160, 500], [2190, 700], kose(2260, 900), [2060, 800], [1900, 660], kose(1760, 560)]), [1720, 520], R.gunes, R.turuncu, [[2230, 170], [2180, 290], [2140, 420], [2130, 540], [2160, 680], [2220, 850]]);
  yelpaze(T.yol([kose(820, 210), [900, 90], [1060, 26], [1260, 40], kose(1500, 130), [1470, 210], kose(1500, 300), [1200, 230], kose(900, 220)]), [1050, 420], R.gunes, R.turuncu, [[930, 80], [1060, 40], [1190, 40], [1320, 70], [1440, 120]]);
  yelpaze(T.yol([kose(900, 820), [940, 910], [1040, 980], kose(1200, 1000), [1190, 910], kose(1260, 810)]), [1040, 700], R.gunes, R.turuncu, [[980, 940], [1070, 990], [1160, 990]]);
  T.dol(govde, R.kobalt); T.icinde(govde, () => {
    // baştan kuyruğa desen bölmeleri
    const bol = (x0, x1, c, f) => { const p = T.yol([kose(x0, -20), [x0 + 74, 250], [x0 + 96, 520], [x0 + 74, 790], kose(x0, 1060), kose(x1, 1060), [x1 + 74, 790], [x1 + 96, 520], [x1 + 74, 250], kose(x1, -20)]); T.dol(p, c); if (f) T.icinde(p, () => f(p)); };
    bol(1560, 1980, R.lacivert, () => { for (let i = 0; i < 9; i++) T.dol(T.cokgen([[1560, 90 + i * 100], [2000, 60 + i * 100], [2000, 104 + i * 100], [1560, 140 + i * 100]]), R.gok); });
    bol(1220, 1560, R.krem, () => { for (let s = 0; s < 5; s++) for (let y = 0; y < 12; y++) { const x = 1300 + s * 84, yy = 120 + y * 84 + (s % 2) * 42; T.dol(T.daire(x, yy, 46), y % 2 ? R.turkuaz : R.petrol); T.dol(T.daire(x - 12, yy, 30), R.krem); T.dol(T.daire(x - 18, yy, 14), y % 2 ? R.petrol : R.turkuaz); } });
    bol(1130, 1220, R.gunes); bol(1060, 1130, R.kirmizi, () => { for (let y = 0; y < 14; y++) T.dol(T.daire(1174, 60 + y * 78, 18), R.krem); });
    bol(700, 1060, R.kobalt, () => { for (let s = 4; s >= 0; s--) for (let y = 0; y < 11; y++) { const x = 800 + s * 82, yy = 130 + y * 92 + (s % 2) * 46; T.dol(T.daire(x + 20, yy, 58), R.lacivert); T.dol(T.daire(x, yy, 54), s % 2 ? R.gok : '#3f7fe0'); T.dol(T.daire(x - 10, yy, 30), s % 2 ? R.buz : R.gok); } });
    bol(626, 700, R.turuncu);
  });
  // baş: krem yüz, iri göz, küçük şaşkın ağız
  const yuz = T.yol([[330, 520], [430, 380], [560, 290], kose(664, 240), [730, 400], [742, 530], [716, 690], kose(640, 800), [520, 740], [430, 668]]); T.dol(yuz, '#ffd9a0'); T.golge(yuz, R.seftali, -10, -30); T.dol(T.daire(556, 456, 92), R.krem); T.dol(T.daire(548, 456, 62), R.murekkep); T.dol(T.daire(526, 432, 21), R.krem); T.dol(T.daire(574, 480, 10), R.krem); T.dol(T.yol([[600, 620], [650, 600], [686, 634], [650, 668], [604, 660]]), R.mercan);
  T.dol(T.yol([[352, 474], [300, 484], [268, 520], kose(300, 552), [264, 588], [300, 626], [356, 622], [392, 552]]), R.kirmizi); T.golge(T.yol([[352, 474], [300, 484], [268, 520], kose(300, 552), [264, 588], [300, 626], [356, 622], [392, 552]]), '#8f1d3a', -8, -14); T.dol(T.daire(330, 551, 22, 15), '#7d1a33');
  const kanat = T.yol([kose(840, 560), [960, 540], [1100, 600], kose(1190, 720), [1050, 730], [940, 720], kose(836, 650)]); yelpaze(kanat, [800, 604], R.gunes, R.turuncu, [[1010, 580], [1110, 640], [1150, 710], [1020, 716]]);
  T.golge(govde, R.erik, -16, -44, 0.34);
  const kucuk = (x, y, s, yon, c, k) => { const g = T.g; g.save(); g.translate(x, y); g.scale(s * yon, s); T.dol(T.cokgen([[60, 0], [130, -44], [112, 0], [130, 44]]), k); const p = T.yol([kose(-90, 4), [-40, -40], [30, -34], kose(86, 0), [30, 36], [-40, 40]]); T.dol(p, c); T.icinde(p, () => { for (const q of [-10, 26]) T.dol(T.serit([[q, -60, 16], [q + 14, 0, 16], [q, 60, 16]], 0, 4), k); }); T.dol(T.daire(-52, -8, 13), R.krem); T.dol(T.daire(-54, -8, 7), R.murekkep); g.restore(); };
  for (const [x, y, s, c] of [[250, 190, 0.95, R.gunes], [470, 120, 0.7, R.krem], [140, 360, 0.6, R.krem], [330, 860, 0.8, R.gunes], [560, 930, 0.62, R.krem], [1560, 930, 0.8, R.krem], [1800, 880, 0.62, R.gunes], [1720, 130, 0.62, R.krem]]) kucuk(x, y, s, 1, c, R.lacivert);
  kucuk(1950, 100, 0.8, -1, R.turkuaz, R.krem);
  for (const [x, y, r] of [[210, 480, 24], [160, 540, 15], [196, 600, 10], [90, 470, 11]]) { T.ciz(T.daire(x, y, r), R.krem, 9); }
}

/** Bisikletinin arkasında uçan sürücü, altında kâğıt bulutlar. */
export function ucan(T, K) {
  const W = T.w; zemin(T, '#8fd4df', ['#a3dee4', '#7cc9d8', '#b4e6e8']); T.gokhalka(1500, 300, [[760, '#a5dde0'], [560, '#c3e8dc'], [390, '#e6efcf'], [250, '#ffe9a8']]); const g = T.daire(1500, 300, 150); T.dol(g, R.gunes); T.golge(g, '#ffae3a', -22, -26);
  const bulut = (y, ps, c, k, alt = 1100) => { const q = T.birles(...ps.map(([x, r, d = 0]) => T.daire(x, y + d, r, r * 0.86)), T.kutu(-60, y + 10, W + 120, alt - y)); T.dol(T.tasi(q, { x: 14, y: -16 }), k); T.dol(q, c); return q; };
  bulut(760, [[40, 120], [230, 90, 10], [420, 130, -10], [640, 100, 20], [860, 120, 6], [1080, 90, 24], [1290, 130, 0], [1520, 110, 12], [1740, 140, -8], [1900, 90, 10]], '#f7b7b0', '#fbd3c8');
  // bulutun içinden çıkan iki tepe ve kule: şehir aşağıda kaldı
  T.dol(T.cokgen([[250, 860], [420, 640], [520, 740], [610, 670], [780, 860]]), R.kobalt); T.dol(T.cokgen([[420, 640], [462, 682], [430, 700], [400, 688], [376, 698]]), R.krem); T.dol(T.cokgen([[610, 670], [644, 708], [612, 716], [574, 702]]), R.krem);
  for (const [x, y, w, h, c, k] of [[1540, 706, 70, 120, R.krem, R.kirmizi], [1620, 736, 62, 100, R.gunes, R.mercan], [1470, 742, 60, 90, R.pembe, R.erik], [1690, 716, 64, 110, R.turkuaz, R.kirmizi]]) T.ev(x, y, w, h, c, k);
  bulut(866, [[0, 110], [180, 130, -6], [380, 100, 12], [560, 120, 0], [790, 140, -10], [1010, 110, 10], [1220, 130, 0], [1440, 100, 20], [1640, 130, 0], [1860, 130, -10]], R.krem, '#ffffff'); bulut(980, [[90, 110], [300, 90, 14], [520, 120, 0], [740, 90, 16], [960, 120, 0], [1180, 100, 10], [1400, 120, 0], [1620, 100, 14], [1850, 120, 0]], '#c9e9ea', '#fffaf0');
  T.surucu(K.uzan, 900, 420, 1240, { ayna: true, a: -0.1, kontur: 12, renk: { jersey: [R.kirmizi, R.mercan], blue: ['#d8bd92', R.krem], frame: ['#d98a12', R.gunes], accent: [R.lacivert, R.kobalt] } });
  // hız çizgileri
  for (const [x, y, u] of [[130, 420, 210], [60, 500, 260], [170, 580, 180], [240, 330, 130]]) T.dol(T.serit([[x, y, 4], [x + u * 0.6, y + u * 0.06, 15], [x + u, y + u * 0.1, 5]]), R.krem);
  for (const [x, y, s] of [[1660, 540, 1], [1790, 470, 0.7], [250, 150, 0.9], [410, 90, 0.6], [1800, 130, 0.55]]) { T.dol(T.serit([[x - 90 * s, y - 30 * s, 5], [x - 40 * s, y - 34 * s, 17 * s], [x, y, 15 * s], [x + 40 * s, y - 34 * s, 17 * s], [x + 90 * s, y - 30 * s, 5]]), R.murekkep); }
}
