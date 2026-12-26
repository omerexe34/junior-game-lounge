// Duvarların küçük işleri: yarış afişleri, tek renk şablonlar, basamak boyunca uzanan uzun kedi, kırlangıç ve balık sürüsü. Yakından görülürler: duvarda metreye 60-100 teksel düşer.
import { R, TAU, kose } from './boya.js';

/** Makasla kesilmiş büyük harfler: birim karede kalem yolları. */
const HARF = {
  S: [[[1, 0.1], [0, 0.1], [0, 0.5], [1, 0.5], [1, 0.9], [0, 0.9]]], C: [[[1, 0.1], [0, 0.1], [0, 0.9], [1, 0.9]]], A: [[[0, 1], [0, 0.1], [1, 0.1], [1, 1]], [[0, 0.62], [1, 0.62]]], L: [[[0, 0], [0, 0.9], [1, 0.9]]], R: [[[0, 1], [0, 0.1], [1, 0.1], [1, 0.54], [0, 0.54]], [[0.45, 0.54], [1, 1]]],
  D: [[[0, 0.1], [0.72, 0.1], [1, 0.32], [1, 0.68], [0.72, 0.9], [0, 0.9], [0, 0.1]]], O: [[[0, 0.1], [1, 0.1], [1, 0.9], [0, 0.9], [0, 0.1]]], W: [[[0, 0], [0, 0.9], [1, 0.9], [1, 0]], [[0.5, 0.3], [0.5, 0.9]]], N: [[[0, 1], [0, 0.06], [1, 0.94], [1, 0]]], H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]], I: [[[0.5, 0], [0.5, 1]]],
};
export function yazi(T, metin, x, y, w, h, renk, kal = 0.25) {
  const g = T.g, n = metin.length, dar = c => (c === 'I' ? 0.3 : c === 'W' ? 1.4 : 1), top = [...metin].reduce((s, c) => s + dar(c), 0), bos = w * 0.036, u = (w - bos * (n - 1)) / top, k = h * kal; g.save(); g.strokeStyle = renk; g.lineWidth = k; g.lineJoin = 'miter'; g.miterLimit = 1.6; g.lineCap = 'butt'; let X = x;
  for (const c of metin) { const e = u * dar(c); for (const p of HARF[c]) { g.beginPath(); p.forEach(([a, b], i) => { const px = X + k / 2 + a * (e - k), py = y + b * h; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke(); } X += e + bos; } g.restore();
}
const kagit = (T, renk, tonlar) => { const p = T.kutu(0, 0, T.w, T.h); T.dol(p, renk); T.firca(p, tonlar, { n: 14, uz: [200, 500], kal: [40, 90], alfa: 0.35 }); };
/** Kâğıdın beyaz payı; üst köşesi yapışkandan kurtulmuş, öne kıvrılmıştır (altından duvar görünür). */
const pay = (T, renk = R.krem) => { const g = T.g, W = T.w, q = new T.env.Path2D(); q.rect(-20, -20, W + 40, T.h + 40); q.rect(34, 34, W - 68, T.h - 68); g.fillStyle = renk; g.fill(q, 'evenodd'); g.save(); g.globalCompositeOperation = 'destination-out'; T.dol(T.cokgen([[W - 104, -10], [W + 10, -10], [W + 10, 90]]), '#000'); g.restore(); T.dol(T.cokgen([[W - 104, 0], [W - 92, 74], [W, 80]]), '#cdb98e'); };
const disli = (T, x, y, r, n, dis = 1.17, ic = 0.92) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, w = TAU / n; for (const [q, s] of [[-0.32, ic], [-0.2, dis], [0.2, dis], [0.32, ic]]) p.push([x + Math.cos(a + q * w) * r * s, y + Math.sin(a + q * w) * r * s]); } return T.cokgen(p); };

/** Yarış afişi: güneşin önünde merdivene inen sürücü, altta SCALARA DOWNHILL. */
export function afis1(T, K) {
  kagit(T, R.gunes, ['#ffd257', '#ffb71c']); const g = T.daire(400, 330, 230); T.dol(g, R.mercan); T.dol(T.daire(400, 330, 160), '#ff7a5e'); const p = [[-20, 420]]; for (let i = 0; i < 7; i++) p.push([80 + i * 110, 420 + i * 42], [80 + i * 110, 462 + i * 42]); p.push([800, 760], [-20, 760]); T.dol(T.cokgen(p), R.kobalt); for (let i = 0; i < 8; i++) T.dol(T.kutu(-30 + i * 110, 420 + i * 42, 112, 16), R.krem);
  T.surucu(K.inis, 372, 330, 520, { ayna: true, a: 0.16, kontur: 14, renk: { jersey: [R.kirmizi, R.krem], blue: ['#d8bd92', R.krem], frame: [R.petrol, R.turkuaz] } }); T.dol(T.kutu(0, 706, T.w, 300), R.murekkep); yazi(T, 'SCALARA', 62, 734, 586, 104, R.krem, 0.24); yazi(T, 'DOWNHILL', 62, 862, 586, 90, R.gunes, 0.24); pay(T);
}
/** Sözsüz afiş: aynakol güneş olmuş, merdivenin üstünde doğar. */
export function afis2(T) {
  kagit(T, R.mercan, ['#f7644e', '#e2453a']); T.dol(disli(T, 355, 400, 250, 16), R.krem); T.dol(T.daire(355, 400, 176), R.mercan); T.dol(T.daire(355, 400, 104), R.krem); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.5; T.dol(T.serit([[355 + Math.cos(a) * 80, 400 + Math.sin(a) * 80, 66], [355 + Math.cos(a) * 226, 400 + Math.sin(a) * 226, 46]]), R.krem); } T.dol(T.daire(355, 400, 44), R.murekkep);
  for (let i = 0; i < 6; i++) { T.dol(T.kutu(355 - 90 - i * 52, 560 + i * 74, 180 + i * 104, 60), i % 2 ? R.gunes : R.murekkep); T.dol(T.kutu(355 - 90 - i * 52, 612 + i * 74, 180 + i * 104, 24), i % 2 ? R.turuncu : '#0d1628'); } T.kirlangic(180, 170, 104, -0.4, { ust: R.murekkep, k: 0.7 }); pay(T);
}
/** Sözsüz afiş: gözlüklü kedi. */
export function afis3(T) {
  kagit(T, R.turkuaz, ['#22b3a3', '#13918a']); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; T.dol(T.cokgen([[355, 560], [355 + Math.cos(a) * 900, 560 + Math.sin(a) * 900], [355 + Math.cos(a + 0.24) * 900, 560 + Math.sin(a + 0.24) * 900]]), '#2bbdad'); }
  for (const s of [-1, 1]) { T.dol(T.yol([kose(355 + s * 60, 380), kose(355 + s * 226, 180), [355 + s * 272, 380], kose(355 + s * 262, 560)]), R.murekkep); T.dol(T.yol([kose(355 + s * 130, 370), kose(355 + s * 206, 266), [355 + s * 226, 380], kose(355 + s * 210, 470)]), R.pembe); }
  T.dol(T.yol([[355, 330], [560, 380], [640, 560], [600, 760], [355, 860], [110, 760], [70, 560], [150, 380]]), R.murekkep); T.dol(T.yol([[355, 690], [470, 720], [480, 800], [355, 846], [230, 800], [240, 720]]), R.krem); T.dol(T.yol([kose(306, 690), [355, 676], kose(404, 690), [355, 746]]), R.mercan); T.dol(T.serit([[355, 740, 14], [355, 780, 14], [300, 800, 14]], 1), R.murekkep); T.dol(T.serit([[355, 780, 14], [410, 800, 14]], 1), R.murekkep);
  T.dol(T.kutu(40, 520, 630, 74), R.gunes); T.dol(T.kutu(96, 452, 518, 200, 84), R.krem); const cam = T.kutu(130, 484, 450, 136, 62); T.dol(cam, R.mercan); T.icinde(cam, () => { T.dol(T.daire(355, 620, 150), R.turuncu); T.dol(T.daire(355, 620, 90), R.gunes); T.dol(T.cokgen([[170, 470], [250, 470], [170, 640], [90, 640]]), '#ffd9c8', 0.75); }); for (const s of [-1, 1]) for (const d of [0, 1]) T.dol(T.serit([[355 + s * 170, 740 + d * 40, 12], [355 + s * 330, 710 + d * 66, 9]]), R.krem); pay(T);
}
/** Sözsüz afiş: merdivenden merdivene atlayış, noktalı uçuş yolu. */
export function afis4(T, K) {
  kagit(T, R.gece, ['#23407c', '#192b56']); T.dol(T.daire(560, 190, 92), '#ffe08a'); for (const [x, y] of [[120, 120], [300, 90], [420, 250], [90, 300], [640, 380]]) T.dol(T.daire(x, y, 11), R.krem);
  for (let i = 0; i < 9; i++) T.dol(T.kutu(0, 470 + i * 64, 170 + i * 30, 70), i % 2 ? R.mercan : R.krem); for (let i = 0; i < 7; i++) T.dol(T.kutu(500 - i * 22, 600 + i * 64, 300, 70), i % 2 ? R.gunes : R.turkuaz); // iki merdiven, arada boşluk
  for (let i = 0; i < 9; i++) { const t = i / 8, x = 190 + 330 * t, y = 440 - 330 * t + 500 * t * t; T.dol(T.daire(x, y, 15), R.krem); } T.surucu(K.ucus, 330, 330, 330, { ayna: true, a: 0.05, kontur: 13, dis: '#0d1628', renk: { jersey: [R.kirmizi, R.mercan], blue: ['#d8bd92', R.krem], frame: ['#d98a12', R.gunes] } }); pay(T);
}

/** Şablon: tek renk, kenarında ince boya tozu, iki yerinde köprü (kesik). */
const sablon = (T, p, renk, kopru = []) => { T.sicrat(T.w / 2, T.h / 2, Math.min(T.w, T.h) * 0.46, renk, 26, 9); const g = T.g; T.dol(p, renk); g.save(); g.globalCompositeOperation = 'destination-out'; for (const q of kopru) T.dol(q, '#000'); g.restore(); };
/** Oturan kedi, kuyruğu soru işareti gibi. */
export function skedi(T) {
  const p = T.birles(T.yol([kose(200, 250), kose(206, 96), [262, 150], [330, 140], kose(392, 90), kose(404, 250), [396, 330], [420, 420], [500, 560], [530, 720], kose(520, 880), kose(170, 880), [176, 740], [196, 600], [220, 420], [206, 330]])), k = T.serit([[500, 850, 54], [610, 800, 52], [634, 660, 48], [570, 560, 44], [580, 470, 38], [640, 440, 26]], 1); sablon(T, p, R.murekkep); T.dol(k, R.murekkep); const g = T.g; g.save(); g.globalCompositeOperation = 'destination-out'; for (const s of [262, 346]) T.dol(T.daire(s, 232, 19, 13), '#000'); T.dol(T.serit([[330, 700, 6], [342, 790, 14], [336, 884, 14]]), '#000'); g.restore(); T.dol(T.kutu(206, 318, 196, 30, 8), R.mercan); T.dol(T.daire(306, 362, 22), R.gunes);
}
/** Dişli ve ok: transfer buradan. */
export function sdisli(T) { const x = 355, y = 400; sablon(T, disli(T, x, y, 256, 12), R.mercan, [T.daire(x, y, 74)]); const g = T.g; g.save(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.3; T.dol(T.yol([[x + Math.cos(a - 0.36) * 128, y + Math.sin(a - 0.36) * 128], [x + Math.cos(a) * 112, y + Math.sin(a) * 112], [x + Math.cos(a + 0.36) * 128, y + Math.sin(a + 0.36) * 128], [x + Math.cos(a + 0.4) * 196, y + Math.sin(a + 0.4) * 196], [x + Math.cos(a - 0.4) * 196, y + Math.sin(a - 0.4) * 196]]), '#000'); } g.restore(); for (const [u, h] of [[250, 150], [360, 210], [450, 120]]) T.dol(T.serit([[u, 600, 20], [u + 2, 600 + h * 0.8, 15], [u, 600 + h, 22]], 1), R.mercan); }
export function sok(T) { const p = T.cokgen([[90, 250], [400, 250], [400, 110], [660, 390], [400, 670], [400, 530], [90, 530], [190, 390]]); sablon(T, p, R.gunes); for (const [u, a, h] of [[200, 520, 130], [300, 520, 230], [440, 600, 160]]) T.dol(T.serit([[u, a, 22], [u + 2, a + h * 0.8, 16], [u, a + h, 24]], 1), R.gunes); }
export function ssurucu(T, K) { T.sicrat(355, 460, 330, R.kobalt, 26, 9); T.surucu(K.inis, 355, 450, 640, { ayna: true, a: 0.06, kontur: 6, dis: R.kobalt, govde: true }); }

/** Uzun kedi: baş, yinelenen gövde, kalça ile kuyruk. Merdivenin yanına üç parça olarak, eğimle birlikte dizilir (town-murals.js uzunKedi). */
const TUY = '#ffa03c', TUYK = '#d9621f';
export function kedibas(T) {
  const y0 = 330, y1 = 800; const g = T.yol([kose(-10, y0), kose(440, y0), [520, 520], [500, 720], [420, y1], kose(300, y1), kose(-10, y1)]); T.dol(g, TUY); T.icinde(g, () => T.dol(T.kutu(-10, y1 - 90, 560, 100), TUYK)); T.dol(T.yol([kose(70, y1 - 80), [190, y1 - 20], [236, 960], kose(240, 1000), kose(120, 1000), [104, 930], kose(60, 850)]), TUY); T.dol(T.yol([kose(330, y1 - 80), [452, y1 - 20], [476, 960], kose(480, 1000), kose(356, 1000), [342, 930], kose(312, 850)]), TUY); for (const x of [118, 354]) T.dol(T.kutu(x - 4, 962, 134, 40, 18), R.krem);
  for (const [x, s] of [[430, -1], [760, 1]]) { T.dol(T.yol([kose(x - s * 90, 260), kose(x + s * 6, 50), kose(x + s * 90, 300)]), TUY); T.dol(T.yol([kose(x - s * 44, 230), kose(x + s * 6, 116), kose(x + s * 52, 260)]), R.pembe); }
  const b = T.yol([[596, 200], [780, 260], [860, 440], [800, 620], [600, 690], [400, 620], [336, 440], [410, 260]]); T.dol(b, TUY); T.golge(b, TUYK, -20, -30); T.icinde(b, () => { for (const x of [520, 596, 672]) T.dol(T.serit([[x, 180, 40], [596 + (x - 596) * 0.8, 330, 8]]), R.erik); for (const [a, c] of [[330, 420], [330, 520], [870, 420], [870, 520]]) T.dol(T.serit([[a, c, 34], [596 + (a - 596) * 0.62, c + 6, 6]]), R.erik); });
  for (const s of [-1, 1]) { T.dol(T.daire(596 + s * 104, 436, 50, 56), R.krem); T.dol(T.daire(596 + s * 92, 446, 27, 40), R.murekkep); } T.dol(T.yol([[596, 520], [690, 550], [690, 630], [596, 660], [502, 630], [502, 550]]), R.krem); T.dol(T.yol([kose(556, 520), [596, 508], kose(636, 520), [596, 562]]), R.kirmizi); T.dol(T.serit([[596, 556, 12], [596, 590, 12], [548, 612, 14]], 1), R.murekkep); T.dol(T.serit([[596, 590, 12], [644, 612, 14]], 1), R.murekkep);
}
export function kedigovde(T) { const y0 = 330, y1 = 800; T.dol(T.kutu(-10, y0, T.w + 20, y1 - y0), TUY); T.dol(T.kutu(-10, y1 - 90, T.w + 20, 90), TUYK); for (const x of [T.w * 0.25, T.w * 0.75]) T.dol(T.serit([[x - 26, y0, 92], [x + 6, y0 + 170, 66], [x - 4, y0 + 330, 6]], 0, 10), R.erik); }
export function kedikuyruk(T) {
  const y0 = 330, y1 = 800, W = T.w; const k = [[250, 420, 110], [150, 330, 100], [90, 200, 86], [150, 100, 74], [260, 90, 60]]; T.dol(T.serit(k, 1), TUY); for (const [x, y, a] of [[96, 250, 0.2], [110, 130, 0.9]]) T.dol(T.serit([[x - 60 * Math.cos(a), y - 60 * Math.sin(a), 30], [x + 60 * Math.cos(a), y + 60 * Math.sin(a), 30]]), R.erik); T.dol(T.daire(276, 90, 34), R.krem);
  T.dol(T.yol([kose(W, y0), kose(420, y0), [250, 380], [170, 540], [180, 720], [260, y1], kose(420, y1), kose(W, y1)]), TUY); T.dol(T.cokgen([[220, y1 - 90], [W, y1 - 90], [W, y1], [260, y1]]), TUYK); for (const x of [260, 600]) { T.dol(T.yol([kose(x - 60, y1 - 200), [x + 110, y1 - 170], [x + 96, y1], [x + 66, 930], kose(x + 70, 1000), kose(x - 62, 1000), [x - 50, 900]]), TUY); T.dol(T.kutu(x - 66, 962, 142, 40, 18), R.krem); } T.dol(T.serit([[640, y0, 92], [676, y0 + 170, 66], [664, y0 + 330, 6]], 0, 10), R.erik); T.dol(T.serit([[430, y0, 80], [456, y0 + 150, 56], [450, y0 + 290, 6]], 0, 10), R.erik);
}
/** Sürü: eşit on göz; beş kırlangıç, beş balık, hepsi ayrı renkte. Göz başına bir küçük resim duvara tek tek konur. */
export function suru(T) {
  const e = T.w / 10, balik = (x, y, s, c, k, g) => { T.dol(T.cokgen([[x - s * 0.5, y], [x - s * 0.96, y - s * 0.36], [x - s * 0.84, y], [x - s * 0.96, y + s * 0.36]]), k); const p = T.yol([kose(x + s * 0.92, y), [x + s * 0.4, y - s * 0.4], [x - s * 0.2, y - s * 0.36], kose(x - s * 0.62, y), [x - s * 0.2, y + s * 0.38], [x + s * 0.4, y + s * 0.42]]); T.dol(p, c); T.icinde(p, () => { for (const q of [-0.16, 0.18]) T.dol(T.serit([[x + s * q, y - s, 80], [x + s * (q + 0.1), y, 80], [x + s * q, y + s, 80]], 0, 6), k); }); T.dol(T.daire(x + s * 0.56, y - s * 0.08, 60), R.krem); T.dol(T.daire(x + s * 0.58, y - s * 0.08, 34), g); };
  for (let i = 0; i < 5; i++) T.kirlangic(e * (i + 0.5) + 90, 480, 430, 0.12, { ust: [R.murekkep, R.lacivert, R.kobalt, R.murekkep, R.lacivert][i], k: [0.1, -0.25, 0.2, -0.35, 0][i] - 0.5 }); for (let i = 0; i < 5; i++) balik(e * (i + 5.5), 500, 860, [R.gunes, R.mercan, R.turkuaz, R.krem, R.pembe][i], [R.lacivert, R.krem, R.krem, R.mercan, R.kirmizi][i], R.murekkep);
}
