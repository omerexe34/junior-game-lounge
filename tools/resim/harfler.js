// Harfli resimler ve karo örgüsü: RIDE, UP, karo. Harfler tek yazı tipinden değil makasla kesilmiş kâğıttandır; her birinin içi ayrı bir şey anlatır.
import { R, TAU, kose, zemin } from './boya.js';

/** Harfin sağ alta uzayan kalınlığı: biçimin kaydırılmış kopyaları üst üste. Işık sol üsttendir, kalınlık hep koyudur. */
const kalin = (T, p, renk, dx, dy, n = 26) => { for (let i = n; i > 0; i--) T.dol(T.tasi(p, { x: dx * i / n, y: dy * i / n }), renk); };

/** RIDE: R rampaya iner, I merdivendir, D tekerdir, E üç kademeli şehirdir. */
export function ride(T, K) {
  const W = T.w; zemin(T, R.pembe, ['#f8a9bb', '#f28aa3', '#fbb6c4']);
  const gx = 1180, gy = 1180; for (let i = 0; i < 30; i++) if (i % 2) { const a = Math.PI + i / 30 * Math.PI, b = Math.PI + (i + 1) / 30 * Math.PI; T.dol(T.cokgen([[gx, gy], [gx + Math.cos(a) * 1900, gy + Math.sin(a) * 1900], [gx + Math.cos(b) * 1900, gy + Math.sin(b) * 1900]]), '#fbc0c6', 0.8); }
  const u = 216, a = 868, D = [38, 42], koyu = R.mor; // u: harfin üst, a: alt çizgisi
  // R: gövde, halka, rampa olup uzayan bacak
  const r = T.birles(T.cokgen([[96, u], [276, u], [276, a], [96, a]]), T.yol([kose(230, u), [440, u - 6], [590, u + 84], [604, u + 214], [560, u + 344], [420, u + 400], kose(230, u + 400)]), T.yol([kose(276, u + 360), kose(420, u + 360), [470, 720], [560, 820], kose(700, a - 26), kose(700, a), kose(520, a), [380, 816], [300, 720], kose(276, 660)])), rd = T.yol([kose(276, u + 112), [376, u + 108], [436, u + 156], [440, u + 212], [408, u + 270], kose(276, u + 282)]);
  // I: önden görülen merdiven
  const im = T.cokgen([[772, u], [968, u], [1006, a], [734, a]]);
  // D: göbeği teker
  const d = T.yol([kose(1076, u), [1310, u - 4], [1510, u + 104], [1572, 542], [1510, a - 104], [1310, a + 4], kose(1076, a)]);
  // E: üç set
  const e = T.cokgen([[1650, u], [2010, u], [2010, u + 146], [1812, u + 146], [1812, 482], [1980, 482], [1980, 612], [1812, 612], [1812, a - 142], [2026, a - 142], [2026, a], [1650, a]]);
  for (const p of [r, im, d, e]) kalin(T, p, koyu, ...D);
  T.dol(r, R.kobalt); T.icinde(r, () => { for (let i = 0; i < 9; i++) T.dalga(250 + i * 86, 30, 190, i * 0.37, i % 2 ? R.kobalt : '#3b7be0', { kopuk: i % 2 ? R.buz : R.gok, kal: 15 }); }); T.dol(rd, R.pembe); T.icinde(rd, () => { T.dol(T.kutu(250, u, 220, 320), koyu); T.dol(T.tasi(rd, { x: 34, y: 38 }), '#f8a9bb'); });
  T.dol(im, R.krem); T.icinde(im, () => { const n = 11; for (let i = 0; i < n; i++) { const t0 = (i / n) ** 1.25, t1 = ((i + 1) / n) ** 1.25, y0 = u + (a - u) * t0, y1 = u + (a - u) * t1; T.dol(T.kutu(700, y0 + (y1 - y0) * 0.44, 340, (y1 - y0) * 0.56), i % 2 ? R.mercan : R.turuncu); T.dol(T.kutu(700, y1 - 7, 340, 7), koyu); } });
  T.dol(d, R.gunes); T.golge(d, R.turuncu, -30, -30); T.teker(1318, 542, 210, { lastik: R.murekkep, jant: R.krem, tel: R.krem, ic: '#e2703a', a: 0.2, n: 16, gobek: R.turkuaz }); T.icinde(d, () => { for (const y of [u + 52, a - 52]) for (let i = 0; i < 4; i++) T.dol(T.daire(1130 + i * 66, y, 13), R.krem); });
  T.dol(e, R.turkuaz); T.golge(e, R.petrol, -16, -20); T.icinde(e, () => T.noktalar(T.kutu(1650, u, 390, a - u), '#35c3b2', 56, 9));
  // E'nin setlerinde evler ve palmiye
  for (const [x, y, w, h, c, k] of [[1690, 98, 90, 120, R.krem, R.kirmizi], [1786, 134, 66, 84, R.gok, R.erik], [1862, 106, 78, 112, R.gunes, R.mercan], [1942, 146, 56, 72, R.krem, R.kirmizi], [1896, 408, 64, 76, R.krem, R.mercan], [1930, 640, 74, 88, R.gunes, R.kirmizi]]) T.ev(x, y, w, h, c, k);
  T.surucu(K.ucus, 410, 128, 226, { ayna: true, a: 0.1, kontur: 9, renk: { jersey: [R.kirmizi, R.mercan], blue: ['#d8bd92', R.krem], frame: ['#b8860b', R.gunes], accent: [R.lacivert, R.kobalt] } });
  T.kirlangic(860, 118, 92, -0.2, { ust: R.lacivert, k: 0.6 }); T.kirlangic(1230, 96, 62, -0.3, { ust: R.lacivert, k: 0.3 });
}

/** UP: merdivenle çıkılan iki harf; U bir yarım boru, içinde teker döner, P'nin göbeği güneştir. */
export function up(T) {
  zemin(T, '#f9e6bd', ['#fbeecd', '#f4d9a2', '#f7dfae']); const koyu = R.murekkep, gx = 716, gy = 300; for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + 0.06; T.dol(T.serit([[gx + Math.cos(a) * 330, gy + Math.sin(a) * 330, 5], [gx + Math.cos(a) * 430, gy + Math.sin(a) * 430, 26], [gx + Math.cos(a) * 540, gy + Math.sin(a) * 540, 6]], 0, 4), '#ffcf5a'); }
  const boru = (x, k) => [kose(60 + x, 290), kose(60 + x, 600), [84 + x, 750 - k], [170 + x * 0.6, 862 - x], [280, 886 - x], [390 - x * 0.6, 862 - x], [476 - x, 750 - k], kose(500 - x, 600), kose(500 - x, 290)], U = T.yol([...boru(0, 0), ...boru(146, 30).reverse()]), P = T.yol([kose(552, 70), kose(700, 70), [838, 74], [918, 170], [926, 300], [890, 430], [806, 508], kose(700, 526), kose(700, 860), kose(552, 860)]);
  for (const p of [U, P]) kalin(T, p, koyu, 36, 40);
  T.dol(U, R.kobalt); T.golge(U, R.lacivert, -16, -18); T.ciz(T.yol(boru(36, 8), false), R.gok, 13); T.ciz(T.yol(boru(74, 16), false), R.buz, 10);
  T.dol(P, R.mercan); T.golge(P, R.kirmizi, -20, -18); const ic = T.daire(748, 292, 98); T.dol(ic, koyu); T.icinde(ic, () => { T.dol(T.daire(764, 308, 98), R.gunes); T.dol(T.daire(764, 308, 62), '#ffdc7a'); }); for (let i = 0; i < 5; i++) T.dol(T.daire(626, 590 + i * 58, 13), R.seftali);
  T.teker(280, 650, 82, { lastik: koyu, jant: R.krem, tel: R.krem, ic: R.turuncu, n: 10, a: 0.3 });
  // harflerin önünden yukarı çıkan merdiven: alınlar renkli, üstler krem
  const n = 6, sw = 190, sy = i => 948 - i * 38; for (let i = 0; i < n; i++) { const x = -60 + i * sw, y = sy(i); T.dol(T.kutu(x, y, 1200, 200), [R.turkuaz, '#1cb5a5'][i % 2]); T.dol(T.kutu(x, y, sw + 2, 20), R.krem); T.dol(T.kutu(x - 1, y, 20, 38), R.petrol); T.dol(T.kutu(x, y + 20, sw, 9), R.petrol); }
  T.kirlangic(392, 178, 104, -0.5, { ust: R.lacivert, k: 0.9 }); T.kirlangic(170, 130, 64, -0.3, { ust: R.lacivert, k: 0.3 });
}

/** Karo örgüsü: 4 x 4 kare; sağ kenarı sol kenarına oturur, uzun duvarda yan yana sürer. */
export function karo(T) {
  const S = 250, g = T.g, C = [R.krem, R.kobalt, R.mercan, R.gunes, R.petrol, R.murekkep, R.gok, R.turuncu];
  const kare = (i, j, zem, f) => { g.save(); g.translate(i * S, j * S); const k = T.kutu(0, 0, S, S); T.dol(k, zem); g.beginPath(); g.rect(0, 0, S, S); g.clip(); f(); g.restore(); };
  const disli = (x, y, r, c, ic, n = 10) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, w = TAU / n; for (const [q, s] of [[-0.3, 0.84], [-0.2, 1.04], [0.2, 1.04], [0.3, 0.84]]) p.push([x + Math.cos(a + q * w) * r * s, y + Math.sin(a + q * w) * r * s]); } T.dol(T.cokgen(p), c); T.dol(T.halka(x, y, r * 0.42, r * 0.6), ic); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - 0.3; T.dol(T.daire(x + Math.cos(a) * r * 0.51, y + Math.sin(a) * r * 0.51, r * 0.07), c); } T.dol(T.daire(x, y, r * 0.3), ic); T.dol(T.daire(x, y, r * 0.13), c); };
  const adim = (c1, c2, yon) => { for (let i = 0; i < 5; i++) { const x = yon > 0 ? i * 50 : 200 - i * 50; T.dol(T.kutu(x, i * 50, 50, 260), i % 2 ? c1 : c2); } };
  const yay = (x, y, cs) => cs.forEach((c, i) => T.dol(T.daire(x, y, S - i * (S / cs.length)), c));
  const D = [
    [[C[1], () => yay(0, S, [C[0], C[1], C[2], C[3]])], [C[3], () => { T.teker(125, 125, 104, { lastik: C[5], jant: C[0], tel: C[5], ic: C[3], n: 12, gobek: C[2] }); }], [C[4], () => adim(C[0], C[3], 1)], [C[2], () => { T.dol(T.daire(125, 125, 96), C[0]); T.dol(T.daire(125, 125, 66), C[2]); T.dol(T.daire(125, 125, 36), C[0]); for (let i = 0; i < 4; i++) T.dol(T.daire(i % 2 * S, (i >> 1) * S, 44), C[5]); }]],
    [[C[2], () => { for (let i = 0; i < 5; i++) T.dalga(70 + i * 52, 26, 125, 0, i % 2 ? C[2] : C[0], { x0: -10, x1: 260, sivri: 1, alt: 300 }); }], [C[0], () => { T.dol(T.cokgen([[125, 10], [240, 125], [125, 240], [10, 125]]), C[1]); T.dol(T.cokgen([[125, 58], [192, 125], [125, 192], [58, 125]]), C[3]); T.dol(T.daire(125, 125, 24), C[5]); }], [C[5], () => { disli(125, 125, 104, C[3], C[5]); }], [C[6], () => yay(S, 0, [C[0], C[1], C[6], C[1]])]],
    [[C[3], () => adim(C[1], C[5], -1)], [C[6], () => { T.dol(T.cokgen([[0, 250], [0, 96], [125, 20], [250, 96], [250, 250]]), C[0]); T.dol(T.cokgen([[0, 96], [125, 20], [250, 96], [250, 120], [125, 48], [0, 120]]), C[2]); T.dol(T.kutu(38, 140, 46, 64), C[1]); T.dol(T.kutu(166, 140, 46, 64), C[1]); const k = T.birles(T.kutu(101, 176, 48, 90), T.daire(125, 176, 24)); T.dol(k, C[2]); }], [C[2], () => { for (const [x, y] of [[0, 0], [S, S]]) yay(x, y, [C[2], C[0], C[2], C[5], C[3]].slice(1)); }], [C[0], () => { const q = T.yol([kose(20, 125), [70, 62], [125, 44], [180, 62], kose(230, 125), [180, 188], [125, 206], [70, 188]]); T.dol(q, C[4]); T.dol(T.daire(125, 125, 56), C[0]); T.dol(T.daire(125, 125, 34), C[5]); T.dol(T.daire(113, 112, 11), C[0]); }]],
    [[C[0], () => { disli(125, 125, 100, C[2], C[0], 9); }], [C[1], () => { for (let i = 0; i < 3; i++) T.dol(T.halka(125, 250, 60 + i * 62, 92 + i * 62), [C[3], C[0], C[2]][i]); T.dol(T.daire(125, 250, 34), C[3]); }], [C[3], () => { for (let i = 0; i < 4; i++) T.dol(T.cokgen([[i * 64 - 10, 0], [i * 64 + 22, 0], [i * 64 + 22 + 0, 250], [i * 64 - 10, 250]]), i % 2 ? C[2] : C[7]); T.dol(T.daire(125, 125, 78), C[5]); T.dol(T.daire(125, 125, 52), C[0]); T.dol(T.daire(125, 125, 24), C[2]); }], [C[4], () => { for (const [x, y, a] of [[125, 125, 0], [125, 125, 1], [125, 125, 2], [125, 125, 3]]) { const c = Math.cos(a * Math.PI / 2 + 0.785), s = Math.sin(a * Math.PI / 2 + 0.785); T.yaprak(x + c * 14, y + s * 14, 130, a * Math.PI / 2 + 0.785, 74, C[0], '#e6cfa2', C[4], 0); } T.dol(T.daire(125, 125, 22), C[3]); }]],
  ];
  D.forEach((r, j) => r.forEach(([z, f], i) => kare(i, j, z, f)));
  // derz: karoların arası ince krem, kenarda yarımı kalır ki yan yana gelince birleşsin
  for (let i = 0; i <= 4; i++) { T.dol(T.kutu(i * S - 5, 0, 10, 1000), '#e9d9b8'); T.dol(T.kutu(0, i * S - 5, 1000, 10), '#e9d9b8'); }
}
