// Büyük Merdiven'in resmi: 32 m en, 48 basamak alnı. Denizden bakınca güneş, dalga ve sürücü okunmalı; bu yüzden üç büyük leke, küçük süs yalnız yakındakine.
import { R, kose, ornek } from './boya.js';

export function buyuk(T, K) {
  const W = T.w, gx = 2060, gy = 655, z = T.r;
  // gök: güneşten dışa doğru koyulan halkalar
  T.dol(T.kutu(-50, -50, W + 100, 1100), R.gece);
  T.gokhalka(gx, gy, [[2080, '#26397c'], [1800, '#4a2f6b'], [1530, '#7d2f66'], [1270, '#b23659'], [1030, '#dc4650'], [800, R.mercan], [610, '#f7713a'], [468, R.turuncu]]);
  for (const [r, renk, n, kal] of [[1660, '#a84a78', 74, 11], [1396, '#d9566f', 62, 12], [1145, '#f07a6a', 54, 12], [912, '#ff9466', 44, 13], [702, '#ffb160', 36, 13], [536, '#ffd36a', 28, 13]]) for (let i = 0; i < n; i++) { const a = -Math.PI * (i + 0.5) / n, L = Math.max(20, r * 0.028) * (i % 2 ? 1 : 1.7); T.dol(T.serit([[gx + Math.cos(a) * r, gy + Math.sin(a) * r, 3], [gx + Math.cos(a) * (r + L), gy + Math.sin(a) * (r + L), kal], [gx + Math.cos(a) * (r + L * 2.4), gy + Math.sin(a) * (r + L * 2.4), 4]], 0, 4), renk); }
  // güneş: göğünden iki ton açık, uzaktan tek leke
  const gunes = T.daire(gx, gy, 392); T.dol(gunes, '#ffd23f'); T.golge(gunes, R.gunes, -46, -50); T.tara(gunes, R.gunes, { dx: -58, dy: -64, aci: 0.5, ara: 32, n: 5 }); T.dol(T.daire(gx - 70, gy - 96, 228), '#ffe07a'); T.noktalar(T.daire(gx - 70, gy - 96, 218), '#fff0b4', 48, 10);
  const bulut = (x, y, s, ren, alt) => { const p = T.yol([kose(x - 230 * s, y), [x - 180 * s, y - 42 * s], [x - 110 * s, y - 38 * s], [x - 66 * s, y - 88 * s], [x + 12 * s, y - 92 * s], [x + 58 * s, y - 46 * s], [x + 128 * s, y - 58 * s], [x + 176 * s, y - 20 * s], kose(x + 270 * s, y)]); T.dol(p, ren); T.golge(p, alt, -8 * s, -26 * s); };
  bulut(1420, 150, 0.7, '#f9a07c', '#ef6f5a'); bulut(2760, 176, 0.78, '#ee7f7c', '#c94c68'); bulut(3080, 96, 0.5, '#a9507e', '#833a6f');
  // uzak ada
  T.dol(T.yol([kose(1180, 720), [1300, 640], [1420, 628], [1520, 664], kose(1660, 720)]), '#8c3463'); T.dol(T.yol([kose(2480, 720), [2590, 662], [2700, 668], kose(2840, 720)]), '#8c3463');
  // deniz: arkadan öne kuşaklar; güneşin yolu ortada
  T.dalga(712, 22, 150, 0.1, R.lacivert, {}); T.dalga(764, 26, 206, 0.55, R.kobalt, { kopuk: R.gok, kal: 11, golge: '#2353ad' });
  for (let i = 0; i < 8; i++) { const y = 722 + i * 26, w = 360 - i * 18 + (i % 2) * 90; T.dol(T.serit([[gx - w * 0.62 - 30 * z(), y, 3], [gx - w * 0.2, y - 3, 16], [gx + w * 0.24, y + 2, 16], [gx + w * 0.62 + 30 * z(), y, 3]], 0, 8), i % 3 === 1 ? '#fff0b0' : i % 2 ? R.gunes : R.turuncu); }
  sehir(T);
  dalgaBuyuk(T);
  // öndeki dalgalar bütün eni bağlar
  T.dalga(884, 34, 268, 0.2, R.turkuaz, { kopuk: R.nane, kal: 14, golge: '#128a83' }); T.dalga(950, 40, 336, 0.62, R.petrol, { kopuk: R.krem, kal: 16, golge: R.cam });
  // kuşlar
  T.kirlangic(1530, 236, 66, -0.32, { ust: R.gece, k: 0.7 }); T.kirlangic(2640, 372, 54, 0.16, { ust: R.gece, k: 0.2 }); T.kirlangic(2560, 214, 74, -0.2, { ust: R.gece, k: 0.8 });
  // sürücü güneşin önünde, dalgadan şehre uçar; arkasında su izi
  T.dol(T.serit([[1236, 372, 5], [1430, 300, 34], [1610, 330, 46], [1746, 420, 6]]), R.krem); T.dol(T.serit([[1250, 452, 5], [1460, 398, 26], [1640, 440, 30], [1770, 526, 5]]), R.gok);
  for (const [x, y, r] of [[1356, 252, 14], [1470, 250, 10], [1580, 268, 14], [1400, 356, 10], [1560, 384, 9], [1700, 560, 11], [1650, 506, 9], [1310, 318, 8]]) T.dol(T.daire(x, y, r), R.krem);
  T.surucu(K.ucus, 2064, 412, 676, { ayna: true, a: -0.06, kontur: 8, renk: { jersey: [R.lacivert, R.kobalt], blue: ['#d8bd92', R.krem] } }); // mavi forma: sarı güneşin önünde uzaktan da seçilsin
}

/** Sağda merdiven şehri: kademe kademe evler, ortasından denize inen merdiven, burunda fener. */
function sehir(T) {
  const W = T.w, z = T.r, cat = [R.mercan, R.turuncu, R.kirmizi, R.gunes, R.turkuaz], duv = [R.krem, '#f7c9a0', R.krem, R.pembe, R.kum, R.krem, R.buz, '#ffe0a0'];
  const tepe = T.yol([kose(2850, 1010), [2920, 850], [3080, 640], [3280, 480], [3500, 340], [3760, 236], kose(4160, 190), kose(4160, 1010)]); T.dol(tepe, R.petrol); T.golge(tepe, R.cam, 26, 34); T.noktalar(tepe, R.turkuaz, 44, 6);
  // fener kayalıkta, göğün önünde tek başına
  T.dol(T.yol([kose(2790, 900), [2830, 800], [2890, 768], [2960, 762], [3010, 800], kose(3060, 900)]), R.gece); const kule = T.cokgen([[2874, 776], [2892, 440], [2956, 440], [2974, 776]]); T.dol(kule, R.krem); T.icinde(kule, () => { for (let i = 0; i < 3; i++) T.dol(T.kutu(2840, 500 + i * 104, 160, 50), R.mercan); T.dol(T.cokgen([[2932, 400], [3000, 400], [3000, 800], [2940, 800]]), R.erik, 0.42); });
  T.dol(T.kutu(2874, 424, 100, 20, 7), R.murekkep); T.dol(T.kutu(2898, 372, 52, 54), '#ffe07a'); T.dol(T.yol([kose(2884, 376), [2900, 336], [2924, 322], [2948, 336], kose(2964, 376)]), R.kirmizi); T.dol(T.daire(2924, 314, 9), R.murekkep);
  let i = 0; for (const [y, x0, n] of [[262, 3700, 5], [352, 3520, 6], [452, 3390, 8], [560, 3270, 9], [668, 3170, 11], [780, 3080, 12]]) { for (let k = 0, x = x0; k < n && x < W; k++) { const w = 74 + z() * 26, h = 104 + z() * 44; i++; if (!(Math.abs(x + w / 2 - merdivenX(y + 60)) < 74)) T.ev(x, y + 118 - h, w, h + 20, duv[(i * 5) % 8], cat[(i * 3) % 5], i % 4 === 1 ? R.gunes : R.gece, i % 5 === 2 ? 0 : 1); x += w + 9; }
    for (let x = x0 - 60; x < W; x += 120) T.dol(T.yol([[x, y + 140], [x + 30, y + 112], [x + 70, y + 118], [x + 90, y + 142], [x + 40, y + 156]]), x % 240 < 120 ? R.yaprak : R.cam); }
  for (let y = 300; y < 900; y += 21) { const x = merdivenX(y), w = 62 + (y - 300) * 0.075; T.dol(T.kutu(x - w / 2 - 8, y - 3, w + 16, 24), R.gece); T.dol(T.kutu(x - w / 2, y, w, 11), ((y - 300) / 21) % 2 ? R.krem : R.gunes); }
}
const merdivenX = y => 3590 - (y - 300) * 0.42 + 46 * Math.sin((y - 300) / 88);

/** Solda büyük dalga: akış çizgileri sırtla ağız arasında kalan ara eğrilerdir, hepsi dalganın ucunda birleşir. */
function dalgaBuyuk(T) {
  const sirt = [[-60, 330], [130, 226], [370, 124], [640, 72], [900, 92], [1080, 170], [1184, 296], [1160, 402]], agiz = [[-60, 1080], [330, 1010], [640, 930], [800, 800], [812, 610], [800, 440], [886, 318], [1040, 352]];
  const a = ornek(sirt), b = ornek(agiz), govde = T.yol([...sirt.map((p, i) => (i ? p : kose(...p))), kose(1100, 420), [1040, 352], [960, 312], [872, 336], [808, 440], [820, 590], [930, 730], [1130, 820], [1400, 880], kose(1720, 910), kose(1720, 1080), kose(-60, 1080)]);
  T.dol(govde, R.kobalt); const ara = (s, w0) => a.map((p, i) => { const t = i / (a.length - 1), k = s * (1 - 0.35 * t); return [p[0] + (b[i][0] - p[0]) * k, p[1] + (b[i][1] - p[1]) * k, w0 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.8 + 3]; }).filter((_, i) => i % 9 === 0 || i === a.length - 1);
  T.icinde(govde, () => { T.dol(T.serit(ara(0.96, 120), 0, 6), R.lacivert); [[0.17, 40, R.gok], [0.33, 46, R.turkuaz], [0.5, 52, R.gok], [0.66, 48, R.turkuaz], [0.82, 40, R.gok]].forEach(([s, w, r]) => { T.dol(T.serit(ara(s, w), 0, 6), r); T.dol(T.serit(ara(s + 0.055, w * 0.3), 0, 6), R.buz); }); });
  // köpük tacı: kabarcıklı sırt ve kıvrımdan sarkan parmaklar
  T.kopuk([[-60, 322, 34], [130, 218, 40], [370, 114, 48], [640, 62, 52], [900, 84, 54], [1084, 168, 54], [1190, 296, 46], [1166, 398, 28]], R.krem, R.gok, { sik: 0.72, kay: [-14, 26] });
  for (const [p, r] of [[[[1000, 150, 40], [1010, 232, 30], [1060, 268, 10]], 0], [[[900, 110, 36], [880, 190, 28], [918, 246, 9]], 0], [[[1100, 210, 40], [1080, 300, 28], [1120, 346, 9]], 0], [[[1180, 330, 38], [1150, 420, 26], [1196, 462, 8]], 0], [[[780, 96, 32], [742, 168, 24], [770, 216, 8]], 0], [[[650, 92, 28], [604, 150, 20], [624, 190, 7]], 0]]) T.dol(T.serit(p, 1), R.krem), void r;
  for (const [x, y, r] of [[1262, 236, 18], [1290, 330, 13], [1232, 470, 15], [1150, 500, 10], [1330, 176, 10], [1262, 150, 14], [1180, 96, 11], [1344, 270, 9], [1090, 80, 10], [1290, 420, 9], [1094, 470, 9], [980, 40, 9]]) T.dol(T.daire(x, y, r), R.krem);
}
