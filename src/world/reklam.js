/**
 * Oyunun sahibinin kendi uygulamasının pankartları: yazılar, renkler ve bez resimleri. Yerleri reklam-plan.js'tedir, çizen yarışın bez ağıdır (game/race-cloth.js): ek çizim, malzeme ve doku yoktur.
 * YALNIZ YAZI: logo, amblem, resim, kare kod konmaz. Yazı ya da renk değişecekse yalnız YAZI ile RENK değişir.
 */
export const YAZI = { ad: 'FREERIDERX APP', site: 'freeriderx.com', alt: 'iPhone & Android' };
export const RENK = { mavi: '#0040d0', acik: '#5b8cff', beyaz: '#f8fafc', kara: '#000000' };
/** Oyunun kendi dar ve kalın yazı tipi (src/fonts). */
const TIP = '"Asap Condensed"';
const { mavi, acik, beyaz, kara } = RENK;
/**
 * Bezler: [x, y, en, boy] atlasın bu bölümünde (1024 en). Oran bezin dünyadaki oranıdır, en() boydan eni verir.
 *   uzun*  8:1 çit ve bariyer bezi · pano* 2:1 duvar ve çatı · afis 2:3 duvar afişi · serit* dar kuşak · yelken* dikey bayrak
 */
export const BEZ = {
  uzun1: [0, 0, 1024, 128], uzun2: [0, 128, 1024, 128], uzun3: [0, 256, 1024, 128],
  afis: [0, 388, 304, 456], pano1: [308, 388, 716, 358], serit1: [308, 750, 716, 46], serit2: [308, 798, 716, 46],
  yelken1: [0, 848, 136, 400], yelken2: [138, 848, 136, 400], yelken3: [276, 848, 136, 400], pano2: [416, 848, 608, 304],
};
export const REKLAM_H = 1252;
/** Bezin hücre adı; yarışın kendi hücreleriyle karışmaz. */
export const bez = ad => 'rk:' + ad;
/** h boyundaki bezin eni. */
export const en = (ad, h) => h * BEZ[ad][2] / BEZ[ad][3];

/** Parçalı yazı: P = [[metin, renk], ...] tek satır. boy: harf boyu, W: sığacağı en. hiza: 0 orta, -1 sol, 1 sağ. Yazının bittiği x'i döndürür. */
function yaz(g, P, x, y, boy, W, hiza = 0, egik = 0.1) {
  const ayarla = b => { g.font = `700 ${b}px ${TIP}, "Arial Narrow", sans-serif`; return P.reduce((n, [s]) => n + g.measureText(s).width, 0); }; let w = ayarla(boy); if (w > W) { boy *= W / w; w = ayarla(boy); }
  g.save(); g.translate(x - w * (hiza + 1) / 2, y); g.transform(1, 0, -egik, 1, 0, 0); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = boy * 0.035; let q = 0;
  for (const [s, c] of P) { g.fillStyle = g.strokeStyle = c; g.fillText(s, q, boy * 0.35); g.strokeText(s, q, boy * 0.35); q += g.measureText(s).width; } g.restore(); return x - w * (hiza + 1) / 2 + w;
}
const [bas, son] = [YAZI.ad.slice(0, YAZI.ad.lastIndexOf('X')), YAZI.ad.slice(YAZI.ad.lastIndexOf('X') + 1)], ad = (c, x = c) => [[bas, c], ['X', x], [son, c]];
/** Eğik yarış çizgileri: x'ten başlar, n çizgi, her biri k en, aralığı a. */
function cizgi(g, x, y, h, n, k, a, c, s = 0.5) { g.fillStyle = c; for (let i = 0; i < n; i++) { const q = x + i * a; g.beginPath(); g.moveTo(q, y + h); g.lineTo(q + k, y + h); g.lineTo(q + k + h * s, y); g.lineTo(q + h * s, y); g.closePath(); g.fill(); } }

const CIZ = {
  uzun1(g, w, h) { cizgi(g, -52, 0, h, 3, 22, 40, acik); cizgi(g, w - 122, 0, h, 3, 22, 40, acik); const q = yaz(g, ad(beyaz), 128, h * 0.49, h * 0.7, 480, -1); g.fillStyle = beyaz; g.fillRect(q + 22, h * 0.24, 3, h * 0.52); yaz(g, [[YAZI.site, beyaz]], q + 48, h * 0.5, h * 0.46, w - 124 - q - 48, -1); },
  uzun2(g, w, h) { g.fillStyle = mavi; g.fillRect(0, h - 16, w, 16); cizgi(g, w - 330, 0, h, 1, 400, 0, mavi); yaz(g, ad(beyaz, acik), 40, h * 0.45, h * 0.74, 610, -1); yaz(g, [[YAZI.site, beyaz]], w - 28, h * 0.5, h * 0.46, 250, 1); },
  uzun3(g, w, h) { cizgi(g, -40, 0, h, 1, 60, 0, mavi); cizgi(g, w - 90, 0, h, 1, 120, 0, mavi); g.fillStyle = mavi; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9); yaz(g, [[YAZI.site, mavi]], w / 2, h * 0.47, h * 0.84, 780); },
  pano1(g, w, h) { cizgi(g, w - 170, 0, h, 1, 44, 0, acik); cizgi(g, w - 104, 0, h, 1, 300, 0, kara); yaz(g, ad(beyaz), 44, h * 0.31, h * 0.38, w - 124, -1); yaz(g, [[YAZI.site, beyaz]], 44, h * 0.62, h * 0.23, w - 300, -1); yaz(g, [[YAZI.alt, beyaz]], 44, h * 0.86, h * 0.11, 300, -1, 0); },
  pano2(g, w, h) { g.fillStyle = mavi; g.fillRect(0, h * 0.66, w, h); yaz(g, ad(beyaz, acik), w / 2, h * 0.34, h * 0.4, w - 60); yaz(g, [[YAZI.site, beyaz]], w / 2, h * 0.83, h * 0.22, w - 80); },
  afis(g, w, h) { g.fillStyle = mavi; g.fillRect(0, 0, w, h * 0.6); cizgi(g, -90, h * 0.6, h * 0.075, 12, 22, 40, acik); yaz(g, [[bas + 'X', beyaz]], w / 2, h * 0.19, 80, w - 52); yaz(g, [[son.trim(), beyaz]], w / 2, h * 0.41, 150, w - 40); yaz(g, [[YAZI.site, mavi]], w / 2, h * 0.79, 56, w - 36); yaz(g, [[YAZI.alt, kara]], w / 2, h * 0.92, 28, w - 80, 0, 0); },
  serit1(g, w, h) { yaz(g, [[YAZI.site, beyaz]], w / 2, h * 0.46, h * 0.92, w * 0.5); cizgi(g, 18, 0, h, 5, 14, 27, acik); cizgi(g, w - 176, 0, h, 5, 14, 27, acik); },
  serit2(g, w, h) { cizgi(g, -14, 0, h, 3, 14, 27, mavi); cizgi(g, w - 88, 0, h, 3, 14, 27, mavi); const q = yaz(g, ad(beyaz, acik), 106, h * 0.47, h * 0.92, w * 0.5, -1); yaz(g, [[YAZI.site, beyaz]], w - 106, h * 0.48, h * 0.76, w - 106 - q - 30, 1); },
};
/** Dikey bayrak: yazı aşağıdan yukarı okunur; direk soldadır. Yazı bezin %23'ü ile %79'u arasındadır: altında bez daralır (harf ezilir), üstünde direk kıvrılıp örter (cloth.js feather). */
export const YELKEN_EN = 0.56, YELKEN_ORTA = 0.49;
const yelken = (P, S, alt) => (g, w, h) => { g.fillStyle = alt; g.fillRect(0, h - 46, w, 46); g.save(); g.translate(w * 0.5, h * YELKEN_ORTA); g.rotate(-Math.PI / 2); yaz(g, P, 0, -w * 0.06, w * 0.5, h * YELKEN_EN); yaz(g, [[YAZI.site, S]], 0, w * 0.3, w * 0.23, h * YELKEN_EN); g.restore(); };
Object.assign(CIZ, { yelken1: yelken(ad(beyaz), beyaz, acik), yelken2: yelken(ad(beyaz, acik), beyaz, mavi), yelken3: yelken(ad(mavi, acik), kara, kara) });
const ZEMIN = { uzun1: mavi, uzun2: kara, uzun3: beyaz, pano1: mavi, pano2: kara, afis: beyaz, serit1: mavi, serit2: kara, yelken1: mavi, yelken2: kara, yelken3: beyaz };

/** Bez atlasının (markers-art.js) en alttaki bölümü. cell(x, y, w, h): hücrenin uv'si, dokuma: bezin ipliği ve dikişi. */
export function reklamCells(g, y0, cell, dokuma) {
  const cells = {}; for (const k in BEZ) {
    const [x, y, w, h] = BEZ[k]; cells[bez(k)] = cell(x, y0 + y, w, h); if (!g) continue;
    g.save(); g.beginPath(); g.rect(x, y0 + y, w, h); g.clip(); g.translate(x, y0 + y); g.fillStyle = ZEMIN[k]; g.fillRect(0, 0, w, h); CIZ[k](g, w, h); g.translate(-x, -y0 - y); dokuma(x, y0 + y, w, h); g.restore();
  } return cells;
}
/** Yazı tipi açılışta gelir (index.html). Geç kaldıysa pankartlar gelince yeniden boyanır. */
export const tipGelince = fn => { const f = typeof document === 'undefined' ? null : document.fonts; if (f && !f.check(`700 40px ${TIP}`)) f.load(`700 40px ${TIP}`).then(fn, () => {}); };
