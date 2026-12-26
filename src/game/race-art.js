/**
 * Yarışın bezlerindeki resimler: başlangıç takının başlığı, destekçilerin panoları ve yelkenleri, parkur şeritleri. Bez atlasına (markers-art.js) boyanır.
 * Destekçilerin hepsi uydurmadır (docs/devir/adlar.md). Yazıları cihazın yazı tipinden değil buradaki çizgi alfabesinden gelir: her telefonda aynı görünür ve her markanın kendi harfi olur
 * (kalınlık, eğim, aralık, köşe).
 */
/** Harf: [en, çizgiler]; büyük harf boyu 10. Başı sonu aynı nokta olan çizgi kapanır. */
const HARF = Object.fromEntries(Object.entries({
  A: [7, '0,10 2.6,0 4.4,0 7,10;1.3,6.8 5.7,6.8'], B: [6.6, '0,4.9 5,4.9 6.2,3.8 6.2,1.2 5,0 0,0 0,10 5.4,10 6.6,8.8 6.6,6 5,4.9'], C: [6.4, '6.4,2.5 6.4,1.6 4.8,0 1.6,0 0,1.6 0,8.4 1.6,10 4.8,10 6.4,8.4 6.4,7.5'],
  D: [6.8, '0,0 4.8,0 6.8,2 6.8,8 4.8,10 0,10 0,0'], E: [5.8, '5.8,0 0,0 0,10 5.8,10;0,5 5,5'], F: [5.6, '5.6,0 0,0 0,10;0,5 4.8,5'], G: [6.8, '6.6,2.4 6.6,1.6 5,0 1.6,0 0,1.6 0,8.4 1.6,10 5.2,10 6.8,8.4 6.8,5.4 3.8,5.4'],
  H: [6.8, '0,0 0,10;6.8,0 6.8,10;0,5 6.8,5'], I: [0, '0,0 0,10'], K: [6.4, '0,0 0,10;6.2,0 0,6;2.4,3.9 6.4,10'], L: [5.4, '0,0 0,10 5.4,10'], M: [8.4, '0,10 0,0 1,0 4.2,5.8 7.4,0 8.4,0 8.4,10'], N: [7, '0,10 0,0 .8,0 6.2,10 7,10 7,0'],
  O: [7, '1.8,0 5.2,0 7,1.8 7,8.2 5.2,10 1.8,10 0,8.2 0,1.8 1.8,0'], R: [6.6, '0,10 0,0 4.8,0 6.4,1.6 6.4,4 4.8,5.8 0,5.8;3.2,5.8 6.6,10'], S: [6.2, '6.2,2.2 6.2,1.5 4.7,0 1.5,0 0,1.5 0,3.6 1.4,5 4.8,5 6.2,6.4 6.2,8.5 4.7,10 1.5,10 0,8.5 0,7.8'],
  T: [6.6, '0,0 6.6,0;3.3,0 3.3,10'], U: [6.8, '0,0 0,8.2 1.8,10 5,10 6.8,8.2 6.8,0'], V: [7, '0,0 3,10 4,10 7,0'], W: [9.8, '0,0 2,10 3,10 4.9,3 6.8,10 7.8,10 9.8,0'], X: [7, '0,0 7,10;7,0 0,10'], Y: [7, '0,0 3.5,5.2 7,0;3.5,5.2 3.5,10'], Z: [6.4, '0,0 6.4,0 0,10 6.4,10'],
  1: [2.6, '0,1.8 2.6,0 2.6,10'], 2: [6.2, '0,2.2 0,1.5 1.5,0 4.7,0 6.2,1.5 6.2,4 0,10 6.4,10'], 3: [6.2, '0,1.6 1.5,0 4.7,0 6.2,1.5 6.2,3.8 5,4.9 2.2,4.9;5,4.9 6.2,6 6.2,8.5 4.7,10 1.5,10 0,8.4'],
  9: [6.4, '6.3,4.8 4.6,5.8 1.6,5.8 0,4.2 0,1.6 1.6,0 4.8,0 6.4,1.6 6.4,8.4 4.8,10 1.4,10 0,8.7'], '%': [8.4, '7.4,0 1,10;0,.4 2.4,.4 2.4,3.6 0,3.6 0,.4;6,6.4 8.4,6.4 8.4,9.6 6,9.6 6,6.4'],
}).map(([k, [w, d]]) => [k, [w, d.split(';').map(p => p.split(' ').map(q => q.split(',').map(Number)))]]));

/** Yazının eni (harf boyu 1 iken). */
const enOf = (text, { sx = 1, gap = 3, bold = 2 }) => ([...text].reduce((n, c) => n + (c === ' ' ? 4 : HARF[c][0] * sx) + bold + gap, 0) - gap) / 10;
/** Ortası (cx, cy), boyu h olan yazı. bold: çizginin kalınlığı, slant: eğim, sx: harfin enine esnemesi, gap: harf arası (hepsi boyun onda biri birimiyle). */
export function yaz(g, text, cx, cy, h, color, { bold = 2, slant = 0, sx = 1, gap = 1.4, join = 'miter' } = {}) {
  const o = { sx, gap, bold }, k = (h - h * bold / 10) / 10; g.save(); g.translate(cx, cy); g.transform(1, 0, -slant, 1, 0, 0); g.scale(h / 10, k); g.translate(-enOf(text, o) * 5 + bold / 2, -5);
  g.lineJoin = join; g.lineCap = join === 'round' ? 'round' : 'butt'; g.miterLimit = 3; g.strokeStyle = color; g.lineWidth = bold; let x = 0;
  for (const c of text) { if (c === ' ') { x += 4 + bold + gap; continue; } const [w, S] = HARF[c]; for (const P of S) { const shut = P[0][0] === P.at(-1)[0] && P[0][1] === P.at(-1)[1]; g.beginPath(); P.forEach((p, i) => (shut && i === P.length - 1 ? g.closePath() : g[i ? 'lineTo' : 'moveTo'](x + p[0] * sx, p[1]))); g.stroke(); } x += w * sx + bold + gap; }
  g.restore();
}
const cok = (g, P, color) => { g.fillStyle = color; g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };

/** Amblemler: (0, 0) ortada, boy 1. */
const AMBLEM = {
  /** Kaya kıymığı: yukarı ve ileri bakan üç yüz. */
  kiymik(g, [a, b, c]) { const q = [-0.02, 0.12]; cok(g, [[-0.46, 0.5], [-0.06, -0.5], q], a); cok(g, [[-0.06, -0.5], [0.52, -0.2], q], b); cok(g, [[0.52, -0.2], [0.14, 0.5], [-0.46, 0.5], q], c); },
  /** Tek çizgiyle çizilmiş kare düğüm; sonra geçen parça öncekinin üstünden geçer. */
  dugum(g, [ink, ground]) {
    const P = []; for (let i = 0; i <= 108; i++) { const t = i / 108 * Math.PI * 6, r = 0.32 + 0.17 * Math.cos(t * 4 / 3); P.push([Math.cos(t + 0.52) * r, Math.sin(t + 0.52) * r]); } g.lineJoin = 'round';
    for (let i = 0; i < 108; i += 4) for (const [w, c] of [[0.17, ground], [0.095, ink]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = c === ink ? 'round' : 'butt'; g.beginPath(); for (let j = i; j <= Math.min(108, i + (c === ink ? 5 : 4)); j++) g[j > i ? 'lineTo' : 'moveTo'](...P[j]); g.stroke(); }
  },
  gunes(g, [a, b]) { g.fillStyle = a; g.beginPath(); g.arc(0, 0.22, 0.26, Math.PI, 0); g.fill(); for (let i = 0; i < 7; i++) { g.save(); g.translate(0, 0.22); g.rotate(-Math.PI / 2 + i * Math.PI / 6); cok(g, [[0.34, -0.045], [0.34, 0.045], [0.6, 0.025], [0.6, -0.025]], b); g.restore(); } g.fillStyle = b; g.fillRect(-0.5, 0.29, 1, 0.07); g.fillRect(-0.34, 0.42, 0.68, 0.06); },
  damla(g, [a, b]) { g.fillStyle = a; g.beginPath(); g.moveTo(0.08, -0.52); g.bezierCurveTo(0.5, 0, 0.44, 0.5, 0, 0.5); g.bezierCurveTo(-0.46, 0.5, -0.46, 0, 0.08, -0.52); g.fill(); g.fillStyle = b; g.beginPath(); g.moveTo(0.02, -0.06); g.bezierCurveTo(0.26, 0.2, 0.2, 0.42, 0, 0.42); g.bezierCurveTo(-0.22, 0.42, -0.2, 0.18, 0.02, -0.06); g.fill(); },
  vadi(g, [a, b]) { cok(g, [[-0.62, -0.36], [-0.2, -0.36], [0.04, 0.3], [-0.12, 0.46], [-0.24, 0.46]], a); cok(g, [[0.66, -0.36], [0.24, -0.36], [-0.02, 0.36], [0.06, 0.46], [0.28, 0.46]], b); },
  kup(g, [a, b, c]) { cok(g, [[0, -0.5], [0.44, -0.25], [0, 0], [-0.44, -0.25]], a); cok(g, [[-0.44, -0.2], [-0.03, 0.04], [-0.03, 0.52], [-0.44, 0.28]], b); cok(g, [[0.44, -0.2], [0.03, 0.04], [0.03, 0.52], [0.44, 0.28]], c); },
  dis(g, [a]) { for (let i = 0; i < 3; i++) for (const e of [-1, 1]) cok(g, [[e * 0.05, -0.5 + i * 0.36], [e * 0.44, -0.4 + i * 0.36], [e * 0.44, -0.18 + i * 0.36], [e * 0.05, -0.28 + i * 0.36]], a); },
  tepe(g, [a, b]) { cok(g, [[-0.62, 0.46], [-0.12, -0.44], [0.12, -0.02], [-0.16, 0.46]], a); cok(g, [[-0.04, 0.46], [0.26, -0.04], [0.62, 0.46]], b); },
  teker(g, [a, b]) { for (const [x, c] of [[-0.3, a], [0.3, b]]) { g.strokeStyle = c; g.lineWidth = 0.13; g.beginPath(); g.arc(x, 0, 0.3, 0, 7); g.stroke(); } },
  /** Scalara'nın işareti: denize inen basamaklar, üstünde güneş. */
  basamak(g, [a, b]) { g.fillStyle = b; g.beginPath(); g.arc(0.28, -0.24, 0.17, 0, 7); g.fill(); cok(g, [[-0.5, -0.5], [-0.24, -0.5], [-0.24, -0.25], [0, -0.25], [0, 0], [0.25, 0], [0.25, 0.25], [0.5, 0.25], [0.5, 0.5], [-0.5, 0.5]], a); },
};

const KAGIT = '#f6efe0', KARA = '#14181b';
/** Destekçiler: zemin, yazı, harf biçimi, amblem ve renkleri. en: yazının pano boyuna oranı. */
export const DESTEK = {
  ROX: { bg: KARA, ink: KAGIT, f: { bold: 2.7, slant: 0.2, sx: 1.25, gap: 1.1 }, em: 'kiymik', ec: ['#ffa04a', '#f06a1f', '#b8420f'], k: 0.5 },
  DR: { bg: KAGIT, ink: KARA, f: { bold: 3.4, slant: 0.3, sx: 1.35, gap: 0.9 }, k: 0.64, cut: true },
  KNOTT: { bg: '#ffb21c', ink: KARA, f: { bold: 2.1, gap: 1.8, join: 'round' }, em: 'dugum', ec: [KARA, '#ffb21c'], k: 0.36 },
  RAVINE: { bg: '#12707a', ink: '#ffffff', f: { bold: 1.7, sx: 0.8, gap: 2 }, em: 'vadi', ec: ['#ffffff', '#ffb52e'], k: 0.4 },
  'SANTA LUZ': { bg: '#d9477a', ink: '#fff3d6', f: { bold: 1.6, sx: 0.86, gap: 1.7, join: 'round' }, em: 'gunes', ec: ['#ffc93d', '#fff3d6'], k: 0.3 },
  MAGMA: { bg: '#c0261f', ink: '#ffffff', f: { bold: 2.6, sx: 0.95, gap: 1, join: 'round' }, em: 'damla', ec: ['#ffffff', '#ff8a2a'], k: 0.36 },
  SHIMADA: { bg: '#1c5fb8', ink: '#ffffff', f: { bold: 1.9, slant: 0.14, sx: 1.05, gap: 1.6 }, k: 0.36 },
  TRAX: { bg: '#2a8248', ink: '#ffffff', f: { bold: 2.8, slant: -0.08, sx: 1.05, gap: 1 }, em: 'dis', ec: [KARA], k: 0.46 },
  STRAM: { bg: KAGIT, ink: '#c0261f', f: { bold: 2.4, slant: 0.24, sx: 1.12, gap: 1.2 }, k: 0.44, bar: '#c0261f' },
  '99%': { bg: '#f47a14', ink: KARA, f: { bold: 2.5, slant: 0.12, gap: 1.3 }, k: 0.56 },
  KUBIK: { bg: '#232a63', ink: '#ffffff', f: { bold: 2.2, sx: 0.95, gap: 1.5 }, em: 'kup', ec: ['#8fd3f0', '#ffb52e', '#ef5a3c'], k: 0.4 },
  MAXIMA: { bg: '#ffffff', ink: '#1a3f8a', f: { bold: 2.3, sx: 0.9, gap: 1.2 }, em: 'tepe', ec: ['#ffb52e', '#1a3f8a'], k: 0.36 },
};
/** Markanın amblemi ve yazısı yan yana, (cx, cy) ortasında, h yüksekliğindeki alana ve w enine sığacak boyda. */
export function marka(g, name, cx, cy, w, h) {
  const D = DESTEK[name], f = D.f, r = enOf(name, f) + 0.2 * Math.abs(f.slant || 0); let s = h * D.k; const e = D.em ? 1.35 : 0, all = r + e * 1.18; s = Math.min(s, w * 0.88 / all); const x0 = cx - all * s / 2;
  if (D.em) { g.save(); g.translate(x0 + e * s / 2, cy); g.scale(e * s * 1.05, e * s * 1.05); AMBLEM[D.em](g, D.ec); g.restore(); } const tx = x0 + (all - r / 2) * s;
  yaz(g, name, tx, cy, s, D.ink, f); if (D.cut) { g.save(); g.translate(tx, cy); cok(g, [[-r * s * 0.62, s * 0.2], [r * s * 0.62, -s * 0.12], [r * s * 0.62, -s * 0.02], [-r * s * 0.62, s * 0.3]], D.bg); g.restore(); }
  if (D.bar) { g.save(); g.transform(1, 0, -f.slant, 1, tx, cy); g.fillStyle = D.bar; g.fillRect(-r * s / 2, s * 0.66, r * s * 0.94, s * 0.13); g.restore(); }
}

/** Panolar 256x96, yelkenler 102x300. */
const PANO = Object.keys(DESTEK), YELKEN = ['ROX', 'DR', 'KNOTT', 'SANTA LUZ', 'MAGMA', 'RAVINE', '99%', 'KUBIK', 'TRAX', 'SCALARA'];
export const RACE_H = 128 + 96 * 3 + 40 + 300;
/** Atlasın altına eklenen bölüm; y0 üst kenarı. cell(x, y, w, h) hücrenin uv'si, T: ortak boya araçları (markers-art.js). Kimlikler: 'tak', 'pano:AD', 'yelken:AD', 'serit1', 'serit2'. */
export function raceCells(g, y0, cell, { weave, checks, r }) {
  const cells = {}, clip = (x, y, w, h, bg, fn, hem) => { if (!g) return; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h); fn(); if (hem !== false) weave(g, x, y, w, h, r); g.restore(); };
  cells.tak = cell(0, y0, 1024, 128); clip(0, y0, 1024, 128, '#1747a6', () => {
    for (const x of [0, 1024 - 96]) { g.fillStyle = KAGIT; g.fillRect(x, y0, 96, 128); checks(g, x, y0, 6, 8, 16, KARA); } g.fillStyle = '#ffb21c'; g.fillRect(96, y0 + 112, 832, 16); g.fillRect(96, y0, 832, 6);
    g.save(); g.translate(142, y0 + 59); g.scale(66, 66); AMBLEM.basamak(g, [KAGIT, '#ffb21c']); g.restore(); const F = { bold: 2.5, slant: 0.16, sx: 0.72, gap: 1.2 }; yaz(g, 'SCALARA', 352, y0 + 59, 58, '#ffffff', F); yaz(g, 'DOWNHILL', 724, y0 + 59, 58, '#ffb21c', F);
  });
  PANO.forEach((k, i) => { const x = i % 4 * 256, y = y0 + 128 + Math.floor(i / 4) * 96; cells['pano:' + k] = cell(x, y, 256, 96); clip(x, y, 256, 96, DESTEK[k].bg, () => marka(g, k, x + 128, y + 48, 256, 96)); });
  const ys = y0 + 128 + 288; // şeritler: 8 m'lik parça; eğik çizgili
  [['serit1', '#d8261c', '#ffffff'], ['serit2', '#1747a6', '#ffb21c']].forEach(([k, a, b], i) => { const x = i * 512; cells[k] = cell(x, ys, 512, 40); clip(x, ys, 512, 40, a, () => { for (let q = -1; q < 17; q++) cok(g, [[x + q * 32 + 6, ys + 40], [x + q * 32 + 22, ys + 40], [x + q * 32 + 32, ys], [x + q * 32 + 16, ys]], b); }, false); });
  const yf = ys + 40; YELKEN.forEach((k, i) => {
    const x = i * 102, D = DESTEK[k] || { bg: '#1747a6', ink: KAGIT }; cells['yelken:' + k] = cell(x, yf, 102, 300); clip(x, yf, 102, 300, D.bg, () => {
      if (!DESTEK[k]) { g.fillStyle = KAGIT; g.fillRect(x, yf + 232, 102, 68); checks(g, x, yf + 232, 6, 4, 17, KARA); g.save(); g.translate(x + 57, yf + 42); g.scale(48, 48); AMBLEM.basamak(g, [KAGIT, '#ffb21c']); g.restore(); g.save(); g.translate(x + 57, yf + 152); g.rotate(-Math.PI / 2); yaz(g, 'SCALARA', 0, 0, 32, KAGIT, { bold: 2.3, slant: 0.16, sx: 0.5, gap: 0.8 }); g.restore(); return; }
      g.save(); g.translate(x + 57, yf + 158); g.rotate(-Math.PI / 2); marka(g, k, 0, 0, 262, 112); g.restore(); g.fillStyle = D.ink; g.fillRect(x, yf + 288, 102, 12);
    });
  });
  return cells;
}
