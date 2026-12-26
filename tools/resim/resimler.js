// Şenliğin duvar resimleri. Hepsi 1000 birim boyunda; ışık sol üstten gelir, en koyu ton lacivert mürekkeptir, dış hat çizilmez: biçimleri renk ayırır.
import { YER } from '../../src/world/mural-atlas.js';
import { R, TAU, kar, kose, ornek, zemin } from './boya.js';
import * as A from './afis.js';
import { buyuk } from './buyuk.js';
import { balik, fener, ucan } from './deniz.js';
import { karo, ride, up } from './harfler.js';

/** Basamak basamak inen sırt: [x, y] başlangıcından n basamak; her basamak bir üst (açık) ve bir alın (renk). */
const basamak = (x, y, n, dx, dy) => { const p = [[x, y]]; for (let i = 0; i < n; i++) p.push([x + dx * (i + 1), y + dy * i], [x + dx * (i + 1), y + dy * (i + 1)]); return p; };

/** Dalga, sırtından denize inen merdivene döner; küçük sürücü merdivenden iner. */
function dalga(T, K) {
  const W = T.w; zemin(T, R.gunes, ['#ffce52', '#ffb92a', '#ffd66e']); const gx = 2440, gy = 330;
  T.gokhalka(gx, gy, [[1500, '#ffd35c'], [1180, '#ffbf3a'], [900, '#ffa93a'], [650, R.turuncu], [430, '#f7713a']]); const g = T.daire(gx, gy, 236); T.dol(g, R.krem); T.golge(g, '#ffe3a1', -30, -34); T.noktalar(T.daire(gx - 40, gy - 50, 130), '#ffe9bd', 40, 9);
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = 510 + (i % 2) * 26; T.dol(T.serit([[gx + Math.cos(a) * r, gy + Math.sin(a) * r, 4], [gx + Math.cos(a) * (r + 40), gy + Math.sin(a) * (r + 40), 15], [gx + Math.cos(a) * (r + 74), gy + Math.sin(a) * (r + 74), 4]], 0, 4), '#ffe08a'); }
  // arkadaki küçük dalgalar
  T.dalga(800, 56, 420, 0.3, R.gok, { kopuk: R.krem, kal: 15, golge: '#46a4c8' });
  // gövde: soldan kıvrılan ağız, sağa basamakla inen sırt
  const inis = basamak(1090, 250, 13, 122, 46), govde = T.yol([kose(-60, 1060), kose(-60, 760), [80, 700], [220, 560], [300, 400], [250, 300], [170, 268], kose(96, 300), [120, 200], [250, 104], [470, 48], [720, 66], [930, 150], kose(1090, 250), ...inis.slice(1).map(p => kose(...p)), kose(2800, 880), kose(3080, 900), kose(3080, 1060)]);
  T.dol(govde, R.kobalt); T.icinde(govde, () => {
    const a = ornek([[96, 300], [120, 200], [250, 104], [470, 48], [720, 66], [930, 150], [1090, 262], [1640, 500], [2300, 760], [3080, 930]]), b = ornek([[250, 330], [330, 420], [360, 560], [300, 720], [180, 860], [260, 1010], [600, 1080], [1200, 1100], [1900, 1100], [3080, 1100]]);
    const ara = (s, w) => a.map((p, i) => { const t = i / (a.length - 1); return [p[0] + (b[i][0] - p[0]) * s, p[1] + (b[i][1] - p[1]) * s, w * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) + 5]; }).filter((_, i) => i % 11 === 0 || i === a.length - 1);
    T.dol(T.serit([[232, 290, 8], [330, 410, 84], [272, 590, 128], [130, 730, 124], [-70, 810, 116]], 0, 10), R.lacivert); T.dol(T.serit([[266, 300, 5], [392, 420, 22], [356, 590, 20], [296, 720, 5]], 0, 10), R.gok); [[0.3, 60, R.gok], [0.46, 56, R.turkuaz], [0.62, 60, R.gok], [0.78, 50, R.turkuaz]].forEach(([s, w, r]) => { T.dol(T.serit(ara(s, w), 0, 6), r); T.dol(T.serit(ara(s + 0.075, w * 0.28), 0, 6), R.buz); });
    // basamak: üst yüz krem, alın sırayla mercan ve turuncu; altında gölge
    for (let i = 0; i < 13; i++) { const x = 1090 + 122 * i, y = 250 + 46 * i; T.dol(T.cokgen([[x - 4, y], [x + 122, y], [x + 122, y + 150], [x - 4, y + 104]]), i % 2 ? '#3d78d8' : R.gok); T.dol(T.kutu(x - 6, y - 2, 130, 20), R.krem); T.dol(T.kutu(x + 102, y, 24, 48), i % 2 ? R.mercan : R.turuncu); }
  });
  T.kopuk([[104, 292, 34], [128, 196, 44], [252, 98, 52], [470, 42, 56], [720, 60, 54], [930, 146, 46], [1070, 236, 32]], R.krem, R.buz, { sik: 0.7, kay: [10, 26] });
  for (const p of [[[232, 130, 40], [214, 220, 30], [262, 268, 9]], [[360, 90, 38], [330, 170, 26], [366, 216, 8]], [[140, 260, 40], [124, 350, 28], [168, 398, 9]], [[500, 70, 32], [474, 136, 22], [504, 176, 7]]]) T.dol(T.serit(p, 1), R.krem);
  for (const [x, y, r] of [[60, 200, 17], [30, 320, 13], [92, 440, 15], [40, 110, 11], [150, 62, 13], [10, 236, 9], [196, 452, 10], [80, 520, 9]]) T.dol(T.daire(x, y, r), R.krem);
  T.dalga(938, 44, 380, 0.75, R.petrol, { kopuk: R.nane, kal: 16, golge: R.cam });
  T.surucu(K.inis, 1986, 382, 520, { ayna: true, a: 0.0, kontur: 9, renk: { jersey: [R.kirmizi, R.mercan], blue: ['#d8bd92', R.krem], frame: [R.erik, R.pembe] } });
  T.kirlangic(1480, 190, 84, -0.25, { ust: R.lacivert, k: 0.7 }); T.kirlangic(1690, 104, 62, -0.1, { ust: R.lacivert, k: 0.3 });
}

/** Damda uyuyan dev kedi: gövdesi şehrin haritası gibi süslü. */
function kedi(T) {
  const W = T.w; zemin(T, R.turkuaz, ['#1fae9f', '#128d84', '#2ab8a6']); const ay = T.daire(1960, 250, 150); T.dol(ay, '#ffd86a'); T.golge(ay, R.gunes, -20, -24); for (const [x, y, s] of [[1660, 130, 1], [2210, 420, 0.8], [1500, 300, 0.7], [240, 120, 0.9], [560, 70, 0.7], [90, 330, 0.6], [2180, 90, 0.7], [860, 110, 0.8]]) T.dol(T.cokgen([[0, -30], [7, -7], [30, 0], [7, 7], [0, 30], [-7, 7], [-30, 0], [-7, -7]].map(([a, b]) => [x + a * s, y + b * s])), '#ffe9b0');
  // dam: kiremit sırası
  const dam = T.kutu(-60, 846, W + 120, 220); T.dol(dam, R.kirmizi); for (let s = 0; s < 3; s++) for (let x = -80 + (s % 2) * 42; x < W + 80; x += 84) { const p = T.yol([kose(x, 846 + s * 56), [x + 2, 890 + s * 56], [x + 42, 926 + s * 56], [x + 82, 890 + s * 56], kose(x + 84, 846 + s * 56)]); T.dol(p, (Math.round(x / 84) + s) % 3 ? R.mercan : '#e2503f'); T.golge(p, R.kirmizi, -9, -12); }
  // kuyruk: kalçadan dolanıp damın üstünde öne uzanır, ucu kıvrılır
  const kuyruk = [[1880, 750, 84], [2006, 726, 100], [2092, 792, 116], [2070, 880, 118], [1960, 906, 112], [1740, 912, 104], [1500, 912, 98], [1290, 900, 92], [1160, 850, 84], [1150, 770, 72], [1220, 734, 56]];
  const boya = R.turuncu, koyu = '#d9621f', iz = R.erik;
  // gövde: tek büyük kemer
  const govde = T.yol([kose(560, 880), [600, 700], [720, 520], [900, 392], [1140, 312], [1420, 306], [1690, 372], [1900, 500], [2030, 670], [2050, 800], kose(2010, 890)]); T.dol(govde, boya); T.golge(govde, koyu, -46, -40); T.tara(govde, koyu, { dx: -60, dy: -54, aci: -0.7, ara: 40, n: 5 });
  T.icinde(govde, () => { for (const [x0, y0, x1, y1, w] of [[960, 330, 900, 560, 62], [1120, 280, 1086, 560, 74], [1290, 270, 1290, 580, 80], [1470, 280, 1500, 570, 78], [1640, 320, 1710, 580, 70], [1800, 400, 1880, 620, 60]]) T.dol(T.serit([[x0, y0, w], [(x0 + x1) / 2 + 16, (y0 + y1) / 2, w * 0.72], [x1, y1, 6]], 0, 10), iz); });
  // kalça ve arka ayak
  const kalca = T.yol([kose(1500, 880), [1480, 760], [1560, 640], [1700, 586], [1850, 620], [1950, 720], [1960, 820], kose(1930, 890)]); T.dol(kalca, '#ffa03c'); T.golge(kalca, koyu, -26, -28); T.icinde(kalca, () => { for (const [a, b, c, d] of [[1650, 560, 1640, 700], [1760, 570, 1780, 716], [1860, 610, 1890, 740]]) T.dol(T.serit([[a, b, 50], [(a + c) / 2, (b + d) / 2, 34], [c, d, 5]]), iz); });
  const ayak = T.yol([kose(1420, 892), [1400, 850], [1440, 812], [1560, 800], [1720, 812], kose(1760, 892)]); T.dol(ayak, '#ffb45c'); T.golge(ayak, koyu, -10, -18); for (const x of [1450, 1494]) T.dol(T.serit([[x, 826, 5], [x - 8, 856, 11], [x - 2, 884, 5]]), koyu);
  T.dol(T.serit(kuyruk.slice(3).map(([x, y, w]) => [x + 6, y + 22, w * 1.04]), 1), R.kirmizi); T.dol(T.serit(kuyruk, 1), '#ffa03c'); const ks = ornek(kuyruk); T.icinde(T.serit(kuyruk, 1), () => { T.dol(T.serit(kuyruk.map(([x, y, w], i) => { const e = ks[Math.min(ks.length - 1, i * 14)]; return [x - e[4] * w * 0.32, y + e[3] * w * 0.32, w * 0.42]; }), 1), koyu); for (let i = 12; i < ks.length - 8; i += 13) { const [x, y, w, tx, ty] = ks[i]; T.dol(T.serit([[x - ty * w * 0.6, y + tx * w * 0.6, 34], [x + tx * 8, y + ty * 8, 44], [x + ty * w * 0.6, y - tx * w * 0.6, 34]], 0, 5), iz); } const u = ks.at(-1); T.dol(T.daire(u[0] + 6, u[1] - 2, 40), R.krem); });
  // baş: ön ayaklarının üstünde, yana yatmış
  const on = T.yol([kose(150, 896), [140, 840], [200, 796], [420, 782], [700, 790], [860, 830], kose(880, 896)]); T.dol(on, '#ffb45c'); T.golge(on, koyu, -8, -20); for (const x of [200, 248]) T.dol(T.serit([[x, 812, 5], [x - 9, 850, 12], [x - 2, 884, 5]]), koyu);
  for (const [k, ic] of [[[kose(300, 560), [286, 450], kose(314, 318), [404, 380], kose(474, 470)], [kose(330, 510), [322, 440], kose(334, 376), [386, 414], kose(424, 462)]], [[kose(640, 452), [716, 376], kose(812, 330), [820, 460], kose(794, 570)], [kose(700, 446), [744, 402], kose(784, 382), [788, 450], kose(774, 510)]]]) { T.dol(T.yol(k), boya); T.dol(T.yol(ic), R.pembe); }
  const bas = T.yol([[560, 440], [720, 470], [830, 580], [850, 710], [760, 822], [560, 858], [350, 836], [246, 740], [250, 600], [360, 480]]); T.dol(bas, '#ffa03c'); T.golge(bas, koyu, -26, -30); T.tara(bas, koyu, { dx: -34, dy: -38, aci: -0.7, ara: 34, n: 4 });
  T.icinde(bas, () => { for (const p of [[[540, 420, 40], [544, 500, 30], [540, 556, 5]], [[466, 430, 34], [478, 496, 26], [484, 540, 5]], [[620, 430, 34], [610, 498, 26], [598, 540, 5]], [[870, 610, 34], [800, 630, 22], [750, 640, 5]], [[880, 690, 30], [810, 692, 20], [764, 690, 5]], [[230, 640, 34], [296, 654, 22], [340, 660, 5]], [[230, 720, 30], [300, 716, 20], [342, 708, 5]]]) T.dol(T.serit(p), iz); });
  const agiz = T.yol([[540, 690], [636, 716], [652, 784], [580, 836], [500, 834], [436, 780], [452, 714]]); T.dol(agiz, R.krem); T.golge(agiz, '#ecd0a6', -10, -16); T.dol(T.yol([kose(508, 688), [546, 676], kose(584, 690), [566, 722], [546, 736], [526, 722]]), R.kirmizi);
  T.dol(T.serit([[546, 730, 9], [546, 762, 9], [504, 786, 12], [466, 772, 4]]), R.murekkep); T.dol(T.serit([[546, 760, 9], [590, 786, 12], [628, 770, 4]]), R.murekkep);
  T.dol(T.serit([[372, 622, 5], [410, 660, 17], [462, 656, 16], [494, 614, 5]]), R.murekkep); T.dol(T.serit([[602, 616, 5], [636, 658, 16], [690, 660, 17], [728, 620, 5]]), R.murekkep); // uykudaki gözler
  for (const [a, b, c, d] of [[430, 742, 250, 712], [430, 768, 236, 780], [660, 742, 846, 704], [662, 768, 866, 772]]) T.dol(T.serit([[a, b, 9], [(a + c) / 2, (b + d) / 2 - 8, 9], [c, d, 3]]), R.krem);
}

/** Ahtapot: her koluna bir teker. */
function ahtapot(T) {
  zemin(T, '#0d5a66', ['#0f6673', '#0b4d5a', '#127383']); for (const [x, w] of [[180, 120], [520, 200], [980, 170], [1290, 110]]) T.dol(T.cokgen([[x, -40], [x + w, -40], [x + w - 190, 1040], [x - 260, 1040]]), '#16798a', 0.4);
  const kol = (p, koyu = R.kirmizi, renk = R.mercan) => { T.dol(T.serit(p, 1), renk); const s = ornek(p, false, 10); T.dol(T.serit(p.map(([x, y, w], i) => { const e = s[Math.min(s.length - 1, i * 10)]; return [x - e[4] * w * 0.24, y + e[3] * w * 0.24, w * 0.46]; }), 1), koyu); let yol = 0; for (let i = 1; i < s.length; i++) { const [x, y, w, tx, ty] = s[i]; yol += Math.hypot(x - s[i - 1][0], y - s[i - 1][1]); if (yol > w * 0.5 + 9 && w > 20) { yol = 0; T.dol(T.daire(x - ty * w * 0.25, y + tx * w * 0.25, w * 0.17), '#ffd0c0'); T.dol(T.daire(x - ty * w * 0.25, y + tx * w * 0.25, w * 0.075), koyu); } } };
  const tek = (x, y, r, jant, a = 0) => T.teker(x, y, r, { jant, tel: R.krem, a, n: 12 });
  tek(214, 250, 168, R.gunes, 0.1); tek(1256, 232, 176, R.krem, 0.4); tek(190, 760, 150, R.krem, 0.2); tek(1290, 742, 158, R.gunes, 0.7);
  kol([[620, 560, 120], [470, 590, 104], [330, 540, 84], [250, 430, 64], [280, 330, 50], [330, 250, 40], [300, 150, 32], [210, 120, 26], [130, 170, 18], [120, 240, 10]]);
  kol([[850, 560, 120], [1000, 580, 104], [1130, 520, 84], [1200, 410, 64], [1160, 310, 52], [1130, 220, 42], [1170, 120, 34], [1270, 90, 26], [1350, 150, 18], [1360, 230, 10]]);
  kol([[640, 640, 126], [520, 740, 108], [390, 790, 86], [290, 730, 62], [270, 640, 46], [200, 620, 34], [120, 680, 24], [104, 770, 12]]);
  kol([[840, 640, 126], [960, 740, 108], [1090, 780, 88], [1190, 720, 64], [1210, 630, 48], [1290, 600, 36], [1372, 660, 24], [1386, 750, 12]]);
  kol([[690, 680, 120], [640, 820, 100], [530, 900, 78], [420, 890, 56], [372, 940, 36], [420, 984, 18]]); kol([[790, 680, 120], [850, 810, 100], [960, 900, 78], [1070, 880, 56], [1110, 930, 36], [1064, 980, 18]]);
  kol([[734, 690, 104], [716, 800, 88], [742, 890, 66], [800, 950, 44], [780, 1010, 20]]);
  // baş
  const bas = T.yol([[735, 54], [930, 120], [1010, 300], [966, 470], [900, 560], [880, 680], [735, 730], [590, 680], [570, 560], [504, 470], [460, 300], [540, 120]]); T.dol(bas, R.mercan); T.golge(bas, R.kirmizi, -42, -34); T.tara(bas, R.kirmizi, { dx: -54, dy: -46, aci: -0.75, ara: 34, n: 5 });
  T.icinde(bas, () => { for (const [x, y, r] of [[600, 190, 34], [690, 130, 22], [650, 270, 18], [560, 300, 24], [760, 210, 15], [730, 300, 11], [610, 380, 13]]) T.dol(T.daire(x, y, r), '#ff8d78'); });
  for (const x of [632, 838]) { T.dol(T.daire(x, 520, 70, 78), R.krem); T.dol(T.daire(x + 6, 528, 48, 54), R.gunes); T.dol(T.daire(x + 8, 530, 38, 20), R.murekkep); T.dol(T.daire(x - 14, 502, 12), R.krem); T.icinde(T.daire(x, 520, 72, 80), () => T.dol(T.kutu(x - 90, 420, 180, 56), R.kirmizi)); }
  T.dol(T.serit([[690, 634, 6], [736, 658, 15], [784, 632, 6]]), R.murekkep);
  for (const [x, y, r] of [[60, 470, 20], [94, 420, 12], [1410, 430, 22], [1376, 486, 12], [470, 80, 16], [500, 40, 10], [1050, 60, 18], [1016, 24, 10], [735, 24, 9], [560, 980, 12], [930, 984, 14]]) { T.ciz(T.daire(x, y, r), R.buz, 7); }
}

/** Dağ, açılmış bir eldir: parmaklar zirve, avuç çizgileri patika. */
function dagel(T, K) {
  zemin(T, R.gunes, ['#ffce52', '#ffb92a', '#ffd66e']); const gx = 600, gy = 380; T.gokhalka(gx, gy, [[760, '#ffbf3a'], [600, '#ffa93a'], [450, R.turuncu], [310, '#f7713a']]);
  for (const [r, n, c] of [[690, 40, '#ffe08a'], [530, 32, '#ffcf6a']]) for (let i = 0; i < n; i++) { const a = i / n * TAU; T.dol(T.serit([[gx + Math.cos(a) * r, gy + Math.sin(a) * r, 4], [gx + Math.cos(a) * (r + 24), gy + Math.sin(a) * (r + 24), 13], [gx + Math.cos(a) * (r + 46), gy + Math.sin(a) * (r + 46), 4]], 0, 4), c); }
  T.dol(T.yol([kose(-60, 1060), kose(-60, 800), [70, 760], [210, 800], [380, 850], [620, 830], [860, 850], [1010, 790], [1140, 750], kose(1270, 790), kose(1270, 1060)]), R.erik);
  const el = T.yol([kose(386, 1060), [392, 930], [352, 826], [288, 730], [196, 640], [132, 566], [118, 508], [152, 476], [214, 498], [300, 566], [372, 616], kose(410, 622), [398, 470], [362, 300], [352, 214], [384, 168], [432, 184], [458, 268], [484, 410], kose(508, 540), [520, 380], [524, 190], [530, 92], [572, 52], [614, 90], [620, 190], [612, 380], kose(616, 540), [652, 400], [690, 240], [716, 156], [760, 132], [792, 172], [780, 262], [742, 420], kose(712, 566), [770, 480], [842, 380], [890, 330], [932, 338], [938, 390], [896, 480], [832, 600], [806, 730], [812, 850], [800, 960], kose(812, 1060)]);
  T.dol(el, R.turkuaz); T.golge(el, R.petrol, -30, -8); T.tara(el, R.petrol, { dx: -40, dy: -14, aci: -0.55, ara: 30, n: 5 });
  // karlı uçlar: zikzak etekli
  const kar_ = (x0, x1, y, d) => { const p = []; for (let i = 0; i <= 6; i++) p.push([x0 + (x1 - x0) * i / 6, y + (i % 2 ? d : 0)]); return p; };
  T.icinde(el, () => { for (const [a, b, y, d, top] of [[330, 500, 262, 42, 120], [500, 640, 170, 48, 20], [660, 820, 232, 44, 90], [822, 960, 420, 36, 300], [90, 240, 560, 34, 440]]) { const z = kar_(a, b, y, d); T.dol(T.cokgen([[a, top], [b, top], ...z.reverse()]), R.krem); T.dol(T.cokgen([[(a + b) / 2 + 12, top], [b, top], [b, y + d * 0.4], [(a + b) / 2 + 34, y - 6]]), R.buz); } });
  // patikalar: parmak uçlarından avuca iner, bir yerde birleşir
  T.icinde(el, () => { for (const p of [[[420, 330, 7], [398, 400, 11], [442, 470, 13], [424, 560, 15], [476, 640, 17], [440, 730, 19], [520, 800, 21], [476, 900, 24], [560, 1040, 30]], [[572, 240, 7], [548, 320, 11], [590, 400, 13], [552, 490, 14], [590, 580, 16], [548, 670, 18], [520, 800, 20]], [[738, 300, 7], [704, 380, 11], [726, 460, 12], [676, 550, 15], [694, 640, 16], [628, 720, 18], [548, 670, 14]], [[880, 480, 7], [838, 540, 11], [806, 610, 13], [748, 690, 15], [700, 780, 17], [620, 850, 19], [510, 870, 20]], [[210, 590, 7], [270, 640, 11], [330, 700, 13], [404, 770, 15], [476, 850, 18]]]) { T.dol(T.serit(p.map(([x, y, w]) => [x + 5, y + 8, w * 1.25])), R.petrol); T.dol(T.serit(p), R.krem); } });
  for (const [x, y, s] of [[300, 838, 1], [246, 852, 0.8], [350, 872, 0.9], [866, 846, 1], [922, 860, 0.85], [980, 838, 1.05], [150, 836, 0.9], [1060, 826, 0.8], [90, 850, 0.7], [1130, 842, 0.9]]) { T.dol(T.cokgen([[x, y - 90 * s], [x + 34 * s, y - 20 * s], [x + 16 * s, y - 22 * s], [x + 42 * s, y + 34 * s], [x - 42 * s, y + 34 * s], [x - 16 * s, y - 22 * s], [x - 34 * s, y - 20 * s]]), R.cam); T.dol(T.cokgen([[x, y - 90 * s], [x - 34 * s, y - 20 * s], [x - 16 * s, y - 22 * s], [x - 42 * s, y + 34 * s], [x - 8 * s, y + 34 * s]]), R.yaprak); }
  T.dalga(930, 26, 200, 0.2, R.mor, { golge: '#46204c' });
  T.surucu(K.inis, 948, 214, 250, { ayna: true, a: 0.1, kontur: 7, renk: { jersey: [R.kirmizi, R.mercan] } });
}

/** Limon bisiklet: tekerler limon dilimi, kadro dal, sele yaprak. */
function limon(T) {
  zemin(T, R.kobalt, ['#3169d3', '#2456b2', '#3d74da']); T.noktalar(T.kutu(0, 0, T.w, T.h), '#4b82e4', 74, 8);
  const dilim = (x, y, r, a) => { T.dol(T.daire(x + 12, y + 16, r), R.gece, 0.55); T.dol(T.daire(x, y, r), R.gunes); T.dol(T.daire(x, y, r * 0.9), R.krem); for (let i = 0; i < 10; i++) { const u = a + i / 10 * TAU, v = TAU / 10 * 0.41, p = T.yol([kose(x + Math.cos(u) * r * 0.13, y + Math.sin(u) * r * 0.13), [x + Math.cos(u - v * 0.8) * r * 0.6, y + Math.sin(u - v * 0.8) * r * 0.6], [x + Math.cos(u - v * 0.72) * r * 0.8, y + Math.sin(u - v * 0.72) * r * 0.8], [x + Math.cos(u) * r * 0.84, y + Math.sin(u) * r * 0.84], [x + Math.cos(u + v * 0.72) * r * 0.8, y + Math.sin(u + v * 0.72) * r * 0.8], [x + Math.cos(u + v * 0.8) * r * 0.6, y + Math.sin(u + v * 0.8) * r * 0.6]]); T.dol(p, '#ffd84a'); T.golge(p, R.gunes, -9, -9); T.dol(T.daire(x + Math.cos(u - 0.08) * r * 0.62, y + Math.sin(u - 0.08) * r * 0.62, r * 0.05, r * 0.018, u), '#fff3b8'); } T.dol(T.daire(x, y, r * 0.1), R.turuncu); T.dol(T.daire(x, y, r * 0.05), R.krem); };
  dilim(312, 700, 236, 0.2); dilim(978, 700, 236, 0.5);
  const dal = p => { T.dol(T.serit(p, 1), '#7a4a2a'); T.dol(T.serit(p.map(([x, y, w]) => [x - w * 0.12, y - w * 0.2, w * 0.34]), 1), '#b87b45'); }, ye = (x, y, u, a, e = 92, ters = 0) => T.yaprak(x, y, u, a, e, ters ? R.filiz : R.yaprak, ters ? R.yaprak : R.cam, ters ? '#e2ea9a' : R.filiz);
  dal([[312, 700, 34], [420, 520, 38], [474, 372, 40], [520, 250, 30]]); dal([[474, 372, 38], [640, 402, 36], [830, 372, 36], [872, 330, 30]]); dal([[440, 470, 38], [540, 600, 42], [640, 716, 46]]); dal([[640, 716, 42], [740, 560, 40], [840, 400, 38], [884, 250, 34], [860, 172, 26], [780, 128, 18]]); dal([[640, 716, 34], [800, 720, 30], [978, 700, 30]]); dal([[840, 400, 30], [912, 540, 32], [978, 700, 32]]); dal([[884, 250, 26], [960, 196, 22], [1010, 214, 14]]);
  T.teker(640, 716, 66, { jant: R.gunes, tel: R.krem, lastik: '#7a4a2a', n: 8 });
  // sele yaprak, gidonda limon
  ye(520, 262, 200, Math.PI + 0.16, 96); ye(506, 252, 170, -0.18, 88, 1);
  const lim = (x, y, s, a) => { const g = T.g; g.save(); g.translate(x, y); g.rotate(a); const p = T.yol([[-96 * s, 0], [-74 * s, -46 * s], [0, -66 * s], [70 * s, -44 * s], [98 * s, -14 * s], [124 * s, 0], [98 * s, 16 * s], [66 * s, 48 * s], [0, 64 * s], [-72 * s, 44 * s]]); T.dol(p, R.gunes); T.golge(p, '#ea9a1c', -14 * s, -20 * s); T.dol(T.daire(-34 * s, -30 * s, 26 * s, 13 * s, -0.4), '#ffe894'); for (const [u, v] of [[-10, 6], [18, -18], [40, 10], [-40, 10], [8, 30], [64, -8]]) T.dol(T.daire(u * s, v * s, 4.6 * s), '#ea9a1c'); g.restore(); };
  ye(744, 150, 190, 2.7, 92); ye(1000, 214, 180, 0.7, 92, 1); ye(866, 190, 170, -1.1, 80); lim(700, 178, 1.02, 2.5); lim(1070, 330, 0.95, 1.2); ye(820, 372, 150, 0.4, 72);
  ye(560, 392, 150, 1.25, 74, 1); ye(700, 398, 160, 1.9, 78); lim(620, 512, 0.82, 1.7); ye(430, 500, 150, 2.7, 74); ye(312, 700, 120, 2.2, 58, 1);
  // köşelerde sarkan dallar
  dal([[-40, 90, 30], [90, 120, 24], [220, 90, 12]]); ye(60, 112, 190, 1.0, 92); ye(140, 116, 180, 0.3, 84, 1); ye(210, 92, 150, -0.5, 74); lim(150, 214, 0.9, 1.4); dal([[1340, 60, 28], [1240, 70, 22], [1150, 40, 10]]); ye(1230, 70, 170, 2.0, 84, 1); ye(1170, 48, 160, 2.8, 76);
  T.dol(T.serit([[-40, 962, 26], [400, 950, 20], [900, 958, 22], [1340, 948, 26]]), R.gece, 0.8); T.dol(T.serit([[-40, 978, 9], [420, 968, 7], [900, 976, 8], [1340, 966, 9]]), R.gok);
}

/** Balina geceleyin gökte yüzer; sırtında merdiven şehri. */
function balina(T, K) {
  const W = T.w, z = T.r; zemin(T, R.gece, ['#223a74', '#192b58', '#28437f']); for (const [x, y, s] of [[90, 90, 1], [300, 200, 0.7], [560, 70, 0.8], [1560, 90, 0.8], [1760, 220, 0.7], [2310, 90, 1], [2360, 520, 0.8], [60, 470, 0.7], [1980, 700, 0.7], [2160, 420, 0.6], [440, 120, 0.45], [1660, 330, 0.5]]) T.dol(T.cokgen([[0, -34], [8, -8], [34, 0], [8, 8], [0, 34], [-8, 8], [-34, 0], [-8, -8]].map(([a, b]) => [x + a * s, y + b * s])), '#ffe9b0'); for (let i = 0; i < 60; i++) T.dol(T.daire(z() * W, z() * 760, 4 + z() * 5), '#7f9ad0', 0.8);
  // ay
  const ay = T.daire(1960, 226, 128); T.dol(ay, '#ffe08a'); T.golge(ay, R.gunes, -18, -22); T.dol(T.daire(1900, 190, 20), R.gunes); T.dol(T.daire(1950, 290, 26), R.gunes);
  // sırttaki şehir
  const duv = [R.krem, R.pembe, '#ffe0a0', R.buz, R.krem, '#f7c9a0', R.kum], cat = [R.mercan, R.gunes, R.turuncu, R.kirmizi, R.turkuaz]; const yer = x => 402 - 118 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - 420) / 1180))) ** 0.7;
  let n = 0; for (const [x0, x1, dy] of [[800, 1240, -120], [660, 1390, -52], [560, 1500, 20]]) for (let x = x0; x < x1; n++) { const w = 70 + z() * 24, h = 104 + z() * 50; if (Math.abs(x + w / 2 - 1010 + dy * 0.5) > 74) T.ev(x, yer(x + w / 2) + dy - h + 34, w, h + 40, duv[(n * 5) % 7], cat[(n * 3) % 5], n % 2 ? R.gunes : R.gece, n % 5 === 3 ? 0 : 1); x += w + 8; }
  for (let i = 0; i < 13; i++) { const y = 176 + i * 19, x = 1068 - i * 11, w = 66 + i * 5; T.dol(T.kutu(x - w / 2 - 7, y - 3, w + 14, 22), R.gece); T.dol(T.kutu(x - w / 2, y, w, 11), i % 2 ? R.krem : R.gunes); }
  T.dol(T.cokgen([[600, 372], [612, 150], [662, 150], [674, 372]]), R.krem); T.icinde(T.cokgen([[600, 372], [612, 150], [662, 150], [674, 372]]), () => { for (let i = 0; i < 3; i++) T.dol(T.kutu(580, 186 + i * 74, 120, 36), R.mercan); }); T.dol(T.kutu(598, 136, 78, 16, 5), R.murekkep); T.dol(T.kutu(614, 94, 46, 44), '#fff0b0'); T.dol(T.yol([kose(602, 98), [618, 64], [637, 54], [656, 64], kose(672, 98)]), R.kirmizi); T.dol(T.cokgen([[614, 104], [614, 130], [120, 226], [120, 26]]), '#33498a'); T.dol(T.cokgen([[614, 110], [614, 124], [120, 170], [120, 78]]), '#4c62a4');
  // gövde
  const kuyruk = T.yol([[1960, 560], [2050, 470], [2080, 350], [2030, 250], [1960, 170], [1940, 120], [2060, 150], [2140, 230], [2166, 312], [2230, 262], [2300, 268], [2340, 330], [2290, 352], [2230, 410], [2170, 540], [2060, 680], [1950, 730]].map((q, i) => ([0, 5, 8, 11, 16].includes(i) ? kose(...q) : q)));
  const govde = T.yol([[150, 560], [190, 440], [340, 372], [600, 344], [900, 312], [1200, 326], [1500, 390], [1780, 500], [2010, 560], kose(2090, 560), kose(2050, 700), [1900, 760], [1650, 830], [1300, 880], [900, 896], [520, 866], [260, 780], [160, 670]]);
  T.dol(kuyruk, R.turkuaz); T.golge(kuyruk, R.petrol, -20, -34); T.dol(govde, R.turkuaz); T.golge(govde, R.petrol, -20, -66); T.tara(govde, R.petrol, { dx: -26, dy: -92, aci: -1.1, ara: 34, n: 5 });
  // karın: oluklu krem
  const karin = T.yol([kose(140, 640), [330, 700], [640, 716], [960, 760], kose(1240, 890), [900, 940], [480, 920], [220, 820]]); T.icinde(govde, () => { T.dol(karin, R.krem); T.icinde(karin, () => { for (let i = 0; i < 7; i++) T.dol(T.serit([[120, 664 + i * 34, 7], [400, 722 + i * 34, 12], [760, 752 + i * 32, 12], [1180, 880 + i * 20, 6]], 0, 10), '#dba46c'); T.dol(T.serit([[140, 650, 10], [330, 706, 16], [640, 722, 16], [960, 766, 16], [1240, 892, 10]], 0, 10), R.petrol); }); T.noktalar(T.yol([[1300, 440], [1700, 520], [1900, 600], [1600, 640], [1300, 560]]), '#4fd0bf', 56, 11); T.noktalar(T.yol([[420, 400], [760, 370], [900, 420], [640, 470], [440, 470]]), '#4fd0bf', 48, 8); });
  T.dol(T.serit([[146, 632, 6], [300, 676, 16], [430, 660, 14], [496, 610, 5]]), R.gece); T.dol(T.daire(560, 566, 36, 32), R.krem); T.dol(T.daire(554, 570, 22), R.murekkep); T.dol(T.daire(546, 562, 7), R.krem); T.dol(T.serit([[510, 536, 5], [560, 520, 14], [612, 546, 5]]), R.petrol);
  const yuz = T.yol([kose(760, 716), [900, 730], [1040, 800], [1130, 920], kose(1150, 1010), [1010, 960], [860, 900], kose(740, 800)]); T.dol(yuz, '#1fbfae'); T.golge(yuz, R.petrol, -18, -22); T.tara(yuz, R.petrol, { dx: -26, dy: -30, aci: -0.4, ara: 28, n: 3 });
  // bulut denizi
  for (const [y, renk, alt, f] of [[900, R.erik, '#6d2856', 0], [950, R.mercan, '#cf4550', 60]]) { const p = []; for (let x = -100; x < W + 200; x += 150) p.push([x + f, y + 26, 0], [x + f + 46, y - 34 + 20 * Math.sin(x), 0], [x + f + 100, y - 20, 0]); const q = T.yol([kose(-160, 1080), kose(-160, y), ...p, kose(W + 200, y), kose(W + 200, 1080)]); T.dol(q, renk); T.golge(q, alt, 0, -26); }
  T.surucu(K.inis, 1690, 262, 330, { ayna: false, a: 0.1, kontur: 8, renk: { jersey: ['#e58f16', R.gunes], blue: [R.kirmizi, R.mercan] } });
}

/** Kırlangıçlar: zeminsiz, duvarın kendi rengi üstünde. */
function kuslar(T) {
  const g = T.daire(1040, 470, 330); T.dol(g, R.mercan); T.golge(g, R.kirmizi, -34, -40); T.icinde(T.cizgiler(0, 64, 0.42, 3), () => T.icinde(T.kutu(600, 520, 900, 400), () => T.dol(g, R.turuncu))); T.dol(T.daire(980, 400, 190), '#ff7a63'); T.tara(g, R.kirmizi, { dx: -48, dy: -56, aci: 0.6, ara: 30, n: 4 });
  for (const [p, r] of [[[[60, 860, 5], [420, 900, 22], [800, 760, 26], [1160, 520, 22], [1640, 330, 14], [1940, 120, 4]], R.turkuaz], [[[120, 940, 4], [500, 966, 12], [880, 840, 15], [1240, 606, 13], [1700, 420, 8], [1960, 260, 3]], R.gunes]]) T.dol(T.serit(p), r);
  T.kirlangic(700, 560, 330, -0.42, { ust: R.lacivert, k: 0.55 }); T.kirlangic(1330, 340, 250, -0.5, { ust: R.murekkep, k: 0.8 }); T.kirlangic(1240, 780, 200, -0.3, { ust: R.lacivert, k: 0.25 }); T.kirlangic(270, 330, 170, -0.25, { ust: R.murekkep, k: 0.7 }); T.kirlangic(1720, 560, 150, -0.55, { ust: R.lacivert, k: 0.6 }); T.kirlangic(1700, 150, 130, -0.62, { ust: R.murekkep, k: 0.8 }); T.kirlangic(330, 760, 130, -0.1, { ust: R.lacivert, k: 0.3 }); T.kirlangic(950, 130, 104, -0.4, { ust: R.lacivert, k: 0.7 }); T.kirlangic(1900, 330, 84, -0.6, { ust: R.murekkep, k: 0.5 });
  for (const [x, y, a] of [[130, 560, 0.6], [520, 170, -0.4], [1560, 820, 0.3], [1480, 90, 0.9], [90, 140, -0.2], [1860, 760, -0.5]]) T.yaprak(x, y, 120, a, 56, R.yaprak, R.cam, R.filiz);
}

/** Eller: sürücünün gözünden gidon, önünde denize inen merdiven. */
function eller(T) {
  const W = T.w, vx = 900, vy = 300; T.dol(T.kutu(-50, -50, W + 100, 1100), R.pembe); T.gokhalka(vx, vy + 10, [[1150, '#f8a5a0'], [900, '#f9a884'], [660, '#fb9a5e'], [440, R.turuncu], [280, '#ffae3a']]); const g = T.daire(vx, vy - 26, 128); T.dol(g, '#ffe07a'); T.golge(g, R.gunes, -16, -18);
  T.dol(T.kutu(-50, vy, W + 100, 150), R.kobalt); for (let i = 0; i < 6; i++) T.dol(T.serit([[vx - 170 + i * 16, vy + 16 + i * 17, 3], [vx, vy + 14 + i * 17, 11], [vx + 180 - i * 18, vy + 17 + i * 17, 3]], 0, 6), i % 2 ? '#fff0b0' : R.gunes); T.dol(T.serit([[-40, vy + 40, 8], [400, vy + 52, 8], [700, vy + 40, 3]]), R.gok); T.dol(T.serit([[1120, vy + 34, 3], [1500, vy + 50, 8], [1860, vy + 38, 8]]), R.gok); T.dol(T.yol([kose(1180, vy + 4), [1280, vy - 50], [1400, vy - 66], [1520, vy - 30], kose(1640, vy + 4)]), R.erik);
  // iki yanda evler kaçış noktasına küçülür
  const yan = (s, d) => { const X = q => vx + s * q; d.forEach(([a, b, ust, duv, cat], i) => { const f = q => vy + 60 + (q - 120) * 0.62, t = q => vy + 60 - (q - 100) * ust, p = T.cokgen([[X(a), t(a)], [X(b), t(b)], [X(b), f(b) + 400], [X(a), f(a)]]); T.dol(p, duv); T.icinde(p, () => T.dol(T.cokgen([[X(a), t(a)], [X(a + (b - a) * 0.3), t(a + (b - a) * 0.3)], [X(a + (b - a) * 0.3), 1100], [X(a), 1100]]), kar(duv, R.erik, 0.3), 0.8)); T.dol(T.cokgen([[X(a - 8), t(a) + 4], [X(a - 4), t(a) - 16 - a * 0.05], [X(b + 10), t(b) - 20 - b * 0.05], [X(b + 14), t(b) + 10]]), cat); const k = (b - a) * 0.2; for (const u of [0.42, 0.74]) for (let v = 0; v < 2 + (i > 1); v++) { const q = a + (b - a) * u, y = t(q) + (f(q) - t(q)) * (0.16 + v * 0.3); T.dol(T.cokgen([[X(q - k * 0.5), y], [X(q + k * 0.5), y - k * 0.1], [X(q + k * 0.5), y + k * 1.3], [X(q - k * 0.5), y + k * 1.24]]), i % 2 ? R.gunes : R.gece); } }); };
  yan(-1, [[620, 1000, 0.62, R.gunes, R.kirmizi], [400, 628, 0.55, R.krem, R.mercan], [240, 404, 0.62, R.turkuaz, R.kirmizi], [130, 244, 0.5, R.krem, R.turuncu]]); yan(1, [[640, 1000, 0.5, R.mercan, R.kirmizi], [420, 646, 0.66, R.buz, R.mercan], [250, 424, 0.5, '#ffe0a0', R.kirmizi], [130, 254, 0.6, R.pembe, R.mercan]]);
  // merdiven: aşağı doğru daralan basamaklar
  T.dol(T.cokgen([[vx - 122, vy + 66], [vx + 122, vy + 66], [vx + 860, 1060], [vx - 860, 1060]]), R.kum); let y = vy + 70, i = 0; while (y < 1050) { const w = 118 + (y - vy - 66) * 1.02, h = 7 + (y - vy) * 0.055; T.dol(T.cokgen([[vx - w, y], [vx + w, y], [vx + w + h, y + h], [vx - w - h, y + h]]), i % 2 ? R.krem : '#ffe3b0'); T.dol(T.cokgen([[vx - w - h, y + h], [vx + w + h, y + h], [vx + w + h * 1.6, y + h * 1.7], [vx - w - h * 1.6, y + h * 1.7]]), i % 2 ? '#c9875a' : R.erik); y += h * 1.7; i++; }
  // gidon
  const bar = [[40, 786, 56], [420, 776, 58], [720, 760, 70], [900, 764, 84], [1080, 760, 70], [1380, 776, 58], [1760, 786, 56]]; T.dol(T.serit(bar.map(([a, b, w]) => [a + 6, b + 22, w])), R.gece, 0.55); T.dol(T.serit(bar), R.murekkep); T.dol(T.serit(bar.map(([a, b, w]) => [a, b - w * 0.2, w * 0.18])), '#4a66a8');
  T.dol(T.kutu(816, 712, 168, 140, 26), R.murekkep); T.dol(T.kutu(834, 724, 132, 30, 12), '#33497a'); for (const [a, b] of [[848, 786], [952, 786], [848, 828], [952, 828]]) T.dol(T.daire(a, b, 9), R.gok); T.dol(T.kutu(846, 850, 108, 220, 20), R.turuncu); T.dol(T.kutu(920, 850, 34, 220), R.kiremit);
  T.dol(T.daire(1130, 706, 46, 40), R.gunes); T.golge(T.daire(1130, 706, 46, 40), '#d98f1c', -10, -12); T.dol(T.kutu(1096, 736, 68, 16, 6), '#d98f1c'); T.dol(T.daire(1116, 690, 12, 8), '#fff0b0');
  for (const s of [-1, 1]) { const g2 = T.g; g2.save(); g2.translate(vx, 0); g2.scale(s, 1); const koyu = R.kirmizi, eldiven = R.mercan;
    T.dol(T.kutu(560, 748, 330, 74, 30), '#0f1a30'); for (let i = 0; i < 7; i++) T.dol(T.kutu(590 + i * 40, 748, 10, 74), '#33497a'); T.dol(T.serit([[470, 770, 18], [520, 706, 20], [600, 672, 20], [700, 664, 14]], 1), R.buz); // tutacak ve fren kolu
    const kol = T.yol([kose(604, 1090), [622, 1010], kose(640, 950), kose(836, 950), [868, 1010], kose(900, 1090)]); T.dol(kol, R.krem); T.golge(kol, R.kum, -30 * s, 0); T.icinde(kol, () => T.dol(T.cokgen([[560, 1012], [920, 992], [920, 1030], [560, 1050]]), R.kobalt));
    const bas = T.yol([kose(640, 930), [574, 890], [520, 830], [516, 774], [554, 760], [596, 800], [640, 850], kose(690, 880)]); T.dol(bas, '#ff7a5e'); T.golge(bas, koyu, -8 * s, -12); // başparmak tutacağın altından
    const sirt = T.yol([kose(632, 962), [606, 900], [604, 848], [660, 820], [760, 818], [842, 836], [872, 868], [862, 920], kose(844, 962)]); T.dol(sirt, eldiven); T.golge(sirt, koyu, -26 * s, -8); T.tara(sirt, koyu, { dx: -34 * s, dy: -14, aci: 1.1 * s, ara: 28, n: 3 });
    for (const [x, w, y0, y1, a] of [[640, 60, 660, 866, -0.1], [706, 62, 716, 866, -0.03], [772, 60, 722, 870, 0.05], [834, 54, 742, 878, 0.13]]) { g2.save(); g2.translate(x, y1); g2.rotate(a); const p = T.kutu(-w / 2, y0 - y1, w, y1 - y0 + 16, w * 0.46); T.dol(T.kutu(-w / 2 - 4, y0 - y1 + 6, w + 8, y1 - y0 + 4, w * 0.5), koyu); T.dol(p, eldiven); T.golge(p, koyu, -12 * s, -6); T.dol(T.serit([[-w * 0.36, (y0 - y1) * 0.56, 5], [0, (y0 - y1) * 0.56 - 5, 9], [w * 0.36, (y0 - y1) * 0.56, 5]], 0, 4), koyu); T.dol(T.daire(0, -10, w * 0.4, 20), R.krem); T.golge(T.daire(0, -10, w * 0.4, 20), R.kum, -4 * s, -8); g2.restore(); }
    for (let i = 0; i < 3; i++) T.dol(T.cokgen([[676, 906 + i * 20], [742, 890 + i * 20], [812, 908 + i * 20], [812, 918 + i * 20], [742, 900 + i * 20], [676, 916 + i * 20]]), i % 2 ? R.gunes : R.krem); T.dol(T.kutu(628, 946, 222, 30, 10), R.murekkep); T.dol(T.kutu(700, 950, 66, 22, 6), '#4a66a8'); g2.restore(); }
}

/** Bitkiler: iri yapraklar, iki çiçek, bir geko. */
function bitki(T) {
  zemin(T, '#0e3f3c', ['#114a45', '#0b3532', '#155650']); const devetabani = (x, y, s, a, renk, koyu, damar) => { const g = T.g; g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); const yan = q => [[0, 0], [-60 * q, -70], [-150 * q, -110], [-240 * q, -60], [-292 * q, 40], [-306 * q, 150], [-270 * q, 290], [-190 * q, 420], [-90 * q, 520], [0, 580]], p = T.yol([kose(0, 0), ...yan(1).slice(1, -1), kose(0, 580), ...yan(-1).slice(1, -1).reverse()]); T.dol(p, renk); T.icinde(p, () => T.dol(T.kutu(0, -200, 400, 900), koyu)); for (const q of [-1, 1]) for (const [y0, y1, w] of [[90, -10, 30], [180, 120, 34], [270, 250, 32], [360, 380, 28]]) T.dol(T.serit([[q * 96, y0 + 10, 7], [q * 200, (y0 + y1) / 2 + 26, w], [q * 330, y1 + 40, w * 1.7]], 1, 8), '#0e3f3c'); T.dol(T.serit([[0, -30, 14], [0, 300, 11], [0, 566, 4]]), damar); for (const q of [-1, 1]) for (const [a0, b0, a1, b1] of [[0, 40, 190, -30], [0, 130, 240, 70], [0, 220, 240, 190], [0, 310, 200, 320], [0, 400, 130, 430]]) T.dol(T.serit([[q * a0, b0, 9], [q * a1, b1, 4]], 0, 4), damar, 0.9); g.restore(); };
  // arkada dik muz yaprakları
  for (const [x, a, u, e, r, k, d] of [[120, -1.35, 900, 230, R.turkuaz, R.petrol, R.nane], [420, -1.72, 980, 220, '#1f8f6a', R.cam, R.filiz], [1130, -1.4, 960, 230, R.turkuaz, R.petrol, R.nane], [1390, -1.86, 860, 210, '#1f8f6a', R.cam, R.filiz], [780, -1.56, 900, 200, R.petrol, '#0b5358', R.turkuaz]]) T.yaprak(x, 1080, u, a, e, r, k, d, 0.05);
  devetabani(330, 300, 1.02, 0.42, R.yaprak, '#2f7a45', R.filiz); devetabani(1180, 420, 0.92, -0.5, R.filiz, '#76a03a', R.krem); devetabani(760, 560, 0.86, 0.06, '#2ea37c', '#1d7d63', R.nane);
  const cicek = (x, y, r, renk, koyu, a0) => { for (let i = 0; i < 5; i++) { const g = T.g; g.save(); g.translate(x, y); g.rotate(a0 + i / 5 * TAU); const p = T.yol([kose(0, 0), [r * 0.36, -r * 0.4], [r * 0.86, -r * 0.46], [r * 1.04, -r * 0.08], [r * 0.9, r * 0.36], [r * 0.4, r * 0.34]]); T.dol(p, renk); T.golge(p, koyu, -r * 0.05, -r * 0.1); T.dol(T.serit([[r * 0.12, 0, r * 0.03], [r * 0.5, -r * 0.03, r * 0.07], [r * 0.84, -r * 0.06, r * 0.02]]), koyu); g.restore(); } T.dol(T.daire(x, y, r * 0.2), R.kirmizi); T.dol(T.serit([[x, y, r * 0.12], [x + r * 0.2, y - r * 0.28, r * 0.09], [x + r * 0.5, y - r * 0.5, r * 0.07]], 1), R.gunes); for (const [u, v] of [[0.5, -0.5], [0.42, -0.58], [0.58, -0.42], [0.56, -0.58]]) T.dol(T.daire(x + r * u, y + r * v, r * 0.07), '#ffe07a'); };
  cicek(620, 330, 206, R.mercan, R.kirmizi, -0.3); cicek(1040, 800, 176, R.pembe, '#d9608a', 0.4); cicek(210, 850, 150, R.gunes, R.turuncu, 0.1); cicek(1390, 190, 120, R.mercan, R.kirmizi, 0.8);
  // geko
  const sirt = [[930, 60, 20], [900, 130, 44], [910, 220, 62], [960, 310, 66], [1010, 390, 46], [1000, 480, 30], [930, 540, 22], [880, 610, 14], [900, 680, 5]]; for (const [x, y, x1, y1, x2, y2] of [[906, 200, 830, 180, 796, 236], [936, 196, 1006, 160, 1050, 196], [966, 340, 890, 350, 862, 416], [1010, 350, 1080, 340, 1112, 392]]) { T.dol(T.serit([[x, y, 28], [x1, y1, 22], [x2, y2, 16]], 1), R.turuncu); for (const a of [-0.9, -0.3, 0.3, 0.9]) { const b = Math.atan2(y2 - y1, x2 - x1) + a; T.dol(T.serit([[x2, y2, 9], [x2 + Math.cos(b) * 28, y2 + Math.sin(b) * 28, 7]], 1, 3), R.turuncu); T.dol(T.daire(x2 + Math.cos(b) * 30, y2 + Math.sin(b) * 30, 7), R.turuncu); } } T.dol(T.serit(sirt, 1), R.turuncu); T.dol(T.yol([[930, 26], [966, 70], [950, 130], [904, 146], [862, 116], [876, 54]]), R.turuncu); for (let i = 1; i < 14; i++) { const q = ornek(sirt)[i * 7]; if (q) T.dol(T.daire(q[0], q[1], q[2] * 0.2), R.kirmizi); } for (const [x, y] of [[886, 78], [948, 88]]) { T.dol(T.daire(x, y, 13), R.krem); T.dol(T.daire(x, y, 7), R.murekkep); }
}

/** Güneşin önünde yatırılmış bisiklet. */
function gunes(T, K) {
  const W = T.w, gx = 560, gy = 520; zemin(T, R.kobalt, ['#3169d3', '#2456b2', '#3d74da']); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; T.dol(T.cokgen([[gx + Math.cos(a - 0.04) * 380, gy + Math.sin(a - 0.04) * 380], [gx + Math.cos(a - 0.085) * 1200, gy + Math.sin(a - 0.085) * 1200], [gx + Math.cos(a + 0.085) * 1200, gy + Math.sin(a + 0.085) * 1200], [gx + Math.cos(a + 0.04) * 380, gy + Math.sin(a + 0.04) * 380]]), '#3f7be2', 0.85); }
  for (const [r, c] of [[436, R.lacivert], [404, R.turuncu], [364, R.gunes]]) T.dol(T.daire(gx, gy, r), c); T.golge(T.daire(gx, gy, 364), '#ffab2c', -44, -46); T.tara(T.daire(gx, gy, 364), '#ffab2c', { dx: -56, dy: -58, aci: 0.55, ara: 32, n: 5 }); T.noktalar(T.daire(gx - 70, gy - 80, 210), '#ffe07a', 46, 11);
  // altta kat kat dağ ve deniz
  for (const [p, r, g] of [[[[-60, 800], [90, 700], [190, 740], [330, 640], [470, 760], [640, 720], [800, 800], [930, 700], [1160, 790]], R.erik, R.mor], [[[-60, 880], [160, 820], [330, 870], [560, 830], [760, 886], [980, 820], [1160, 870]], R.mercan, R.kirmizi]]) { const q = T.yol([kose(-60, 1080), ...p.map((v, i) => (i % 2 ? kose(...v) : v)), kose(W + 60, 1080)]); T.dol(q, r); T.golge(q, g, 26, -22); }
  T.dalga(940, 24, 170, 0.2, R.turkuaz, { kopuk: R.krem, kal: 13, golge: R.petrol });
  T.surucu(K.yatir, 556, 470, 930, { kontur: 11, a: -0.04, renk: { jersey: [R.kirmizi, R.mercan], frame: [R.petrol, '#23c2b2'] } });
  T.kirlangic(170, 180, 84, -0.3, { ust: R.gece, k: 0.7 }); T.kirlangic(960, 250, 64, 0.2, { ust: R.gece, k: 0.4 });
}

/** Miğfer: camında güneş, deniz ve merdiven şehri. */
function migfer(T, K) {
  zemin(T, R.mercan, ['#f36552', '#e24836', '#f7725c']); const cx = 516, cy = 470; for (const [r, c] of [[640, '#f47a5e'], [560, R.seftali], [500, R.gunes]]) T.dol(T.daire(cx, cy, r), c); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; T.dol(T.serit([[cx + Math.cos(a) * 588, cy + Math.sin(a) * 588, 5], [cx + Math.cos(a) * 612, cy + Math.sin(a) * 612, 16], [cx + Math.cos(a) * 634, cy + Math.sin(a) * 634, 5]], 0, 4), R.krem); }
  const s = 1.62, x0 = cx + (500 - 664) * s, y0 = cy + (388 - 236) * s, P = p => p.map(q => (q.k ? kose(x0 + (q[0] - 500) * s, y0 + (q[1] - 388) * s) : [x0 + (q[0] - 500) * s, y0 + (q[1] - 388) * s])); T.surucu(K.migfer, x0, y0, 1000 * s, { kontur: 13, renk: { jersey: [R.lacivert, R.kobalt], blue: [R.petrol, R.turkuaz], accent: [R.kirmizi, R.mercan], frame: [R.gunes, R.gunes] } });
  // cam: içinde manzara
  const cam = T.yol(P([kose(498, 214), [600, 207], [700, 212], [728, 232], [736, 270], [728, 312], [690, 340], [648, 346], [622, 322], [594, 310], [570, 330], [548, 350], [516, 342], [500, 300], [492, 250]])); T.dol(cam, R.turuncu); T.icinde(cam, () => { const [[a, b]] = P([[570, 262]]); for (const [r, c] of [[250, '#ff9d3a'], [160, '#ffb52e'], [84, '#ffe07a']]) T.dol(T.daire(a, b, r), c); const [[u, v]] = P([[480, 270]]); T.dol(T.kutu(u, v, 460, 200), R.kobalt); for (let i = 0; i < 4; i++) T.dol(T.kutu(a - 60 + i * 10, v + 12 + i * 18, 120 - i * 20, 8, 4), '#ffe07a');
    const [[m, n]] = P([[640, 200]]); T.dol(T.yol([kose(m - 40, n + 260), [m + 10, n + 120], [m + 80, n + 60], kose(m + 190, n + 10), kose(m + 190, n + 260)]), R.petrol); let i = 0; for (const [e, f] of [[70, 70], [112, 48], [40, 112], [82, 112], [124, 96], [20, 156], [62, 160], [106, 150]]) T.ev(m + e, n + f, 36, 52, i % 2 ? R.krem : R.pembe, i++ % 3 ? R.mercan : R.kirmizi); });
  T.dol(T.serit([...P([[512, 226], [560, 219], [610, 218]]).map(([a, b], i) => [a, b, [5, 13, 4][i]])]), R.krem); T.dol(T.serit([...P([[640, 218], [664, 219], [684, 222]]).map(([a, b], i) => [a, b, [4, 11, 4][i]])]), R.krem);
  // çene ve kayış: kalıptaki yazıların yerine süs
  const cene = T.cokgen(P([[722, 352], [892, 276], [892, 330], [850, 392], [790, 424], [728, 446]])); T.dol(cene, R.kobalt); T.icinde(cene, () => { for (let i = 0; i < 6; i++) { const [[a, b]] = P([[726 + i * 32, 460]]); T.dol(T.cokgen([[a, b], [a + 24, b], [a + 124, b - 320], [a + 100, b - 320]]), i % 2 ? R.gunes : R.krem); } });
  const kayis = T.yol(P([kose(752, 244), [830, 218], kose(893, 186), kose(899, 222), [836, 262], kose(756, 292)])); T.dol(kayis, R.murekkep); T.icinde(kayis, () => { for (let i = 0; i < 6; i++) { const [[a, b]] = P([[764 + i * 26, 262 - i * 11]]); T.dol(T.daire(a, b, 13), i % 2 ? R.gunes : R.turkuaz); } });
}

const T_ = (f, ad, tohum, bitir = {}) => ({ f, w: YER[ad][2] / YER[ad][3] * 1000, px: YER[ad].slice(2), tohum, bitir });
export const RESIMLER = {
  buyuk: T_(buyuk, 'buyuk', 1), dalga: T_(dalga, 'dalga', 2, { aci: 0.12 }), kedi: T_(kedi, 'kedi', 3, { aci: -0.2 }), ahtapot: T_(ahtapot, 'ahtapot', 4, { aci: 0.3 }), dagel: T_(dagel, 'dagel', 5, { aci: -0.3 }), limon: T_(limon, 'limon', 6, { aci: 0.15 }),
  balina: T_(balina, 'balina', 7, { aci: -0.08 }), kuslar: T_(kuslar, 'kuslar', 8, { aci: -0.4 }), eller: T_(eller, 'eller', 9, { aci: 0.05 }), bitki: T_(bitki, 'bitki', 10, { aci: 0.8 }), gunes: T_(gunes, 'gunes', 11, { aci: 0.3 }), migfer: T_(migfer, 'migfer', 12, { aci: -0.5 }),
  ride: T_(ride, 'ride', 13, { aci: -0.15 }), up: T_(up, 'up', 14, { aci: 0.2 }), karo: T_(karo, 'karo', 15, { aci: 0, titre: 0.6 }), fener: T_(fener, 'fener', 16, { aci: 0.9 }), balik: T_(balik, 'balik', 17, { aci: -0.05 }), ucan: T_(ucan, 'ucan', 18, { aci: 0.1 }),
  ...Object.fromEntries(['afis1', 'afis2', 'afis3', 'afis4', 'skedi', 'sdisli', 'sok', 'ssurucu', 'kedibas', 'kedigovde', 'kedikuyruk', 'suru'].map((ad, i) => [ad, T_(A[ad], ad, 20 + i, { titre: 0.8, doku: 0.7 })])),
};
