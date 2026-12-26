/**
 * ROX tam kaskı (Rampart) boyası; üreten: tools/models/gear/kask.py. Renk sınırları ve amblem ağdadır: her düzeyde keskindir. Resim karesinde yalnız marka yazısı, etiket, siperlik baskısı ve gözlük kayışı vardır, boyanmayan yer saydam kalır.
 * colors: [arka yarı, ön yarı, amblem]. Bölgeler: shell arka, shellB ön, shellC yanak ve köşe oyuğu, shellD sınıra koşut kuşak, shellE siperlik, shellF tepe omurgası ile siperliğin orta plakası.
 */
import { dark, light, lum, word } from './boya.js';
import { kayisBoya } from './gozluk.js';
import { kaskb } from './kaskb.js';
import { kabukBoya, kabukMats } from './kaskeski.js';

const CILA = { parlak: { rough: 0.22, coat: 1 }, ipek: { rough: 0.46, coat: 0.45 }, mat: { rough: 0.78, coat: 0.05 } }, ARKA = ['shell', 'shellD', 'amblem'], yeni = i => i.model === 'rampa';
/** Bölge renkleri; katalogdaki tones tek tek değiştirir. */
const tonlar = i => { const [a, b, c] = i.colors; return { shell: a, shellB: b, shellC: dark(b, 0.42), shellD: a, shellE: b, shellF: dark(b, 0.25), amblem: c, ...i.tones }; };
/** Zeminin bir ton açığı ya da koyusu: marka yazısı bağırmaz. */
const ton = c => (lum(c) > 0.42 ? dark(c, 0.20) : light(c, 0.24));
/** finish: [arkanın cilası, önünki]; carbon: örgüsü lak altından görünen bölgeler. */
function mats(i, g) {
  const f = i.finish || ['ipek', 'mat'], K = i.carbon || [];
  return { ...Object.fromEntries(Object.entries(tonlar(i)).map(([k, color]) => [k, K.includes(k) ? { color, rough: 0.34, coat: 1, kind: 2, freq: 520 } : { color, ...CILA[f[ARKA.includes(k) ? 0 : 1]], kind: 1 }])),
    vida: { color: '#2b2d31', rough: 0.34, metal: 0.8 }, dark: { color: '#08080a', rough: 0.95 }, mesh: { color: '#25272b', rough: 0.6, metal: 0.35, kind: 5, freq: 420 }, label: { color: '#101113', rough: 0.45, coat: 0.3, kind: 1 },
    liner: { color: '#1c1d21', rough: 0.95 }, pad: { color: '#2a2c31', rough: 0.95 }, rubber: { color: '#0f1012', rough: 0.72 }, plastic: { color: '#131417', rough: 0.6, coat: 0.1 }, strap: { color: g.goggles?.frame || '#22252a', rough: 0.85, kind: 1 } };
}
/** K: paket kaydı (kareler), W x H tuval. */
function boya(c, i, W, H, K, g) {
  const t = tonlar(i), m = i.model, kare = ([x, y, w, h], fn, pay = 0) => { c.save(); c.beginPath(); c.rect(x * W - pay, (1 - y - h) * H - pay, w * W + 2 * pay, h * H + 2 * pay); c.clip(); c.translate((x + w / 2) * W, (1 - y - h / 2) * H); fn(w * W, h * H); c.restore(); };
  for (const [x, y, w, h, en, boy, ne, zemin] of K.yazi[m]) kare([x, y, w, h], (pw, ph) => { c.scale(pw / en, ph / boy); if (ne === 'marka') word(c, 'rox', 0, 0, boy * 0.86, { fill: i.ink || ton(t[zemin]), set: 'mark', max: en * 0.96 }); else word(c, 'RAMPART', 0, 0, boy * 0.56, { fill: '#c9ccd1', skew: 0.16, max: en * 0.9 }); });
  // siperliğin orta plakası: tuvalde yukarısı ön; yazı karşıdan bakana düz
  kare(K.siper, (pw, ph) => { const [su, z0, z1] = K.olcu[m], k = pw / (2 * su), q = ph / (z1 - z0); c.scale(k, q); c.translate(0, (z0 + z1) / 2 - (K.uc[m] - 0.034)); c.scale(1, -k / q); word(c, 'rox', 0, 0, 0.0125, { fill: i.ink || ton(t.shellF), set: 'mark', max: 0.042 }); });
  if (g.goggles.style !== 'none') kare(K.kayis, (pw, ph) => kayisBoya(c, g.goggles, pw, ph), 3);
}

export default {
  pack: 'kask', box: [0, 0.5, 0.5, 0.5],
  parts: (i, g) => (i.style === 'full' && !kaskb(i) ? [[i.model], ...(g.goggles.style !== 'none' ? [[i.model + '.kayis']] : [])] : []),
  mats: (i, g) => (i.style !== 'full' || kaskb(i) ? {} : yeni(i) ? mats(i, g) : kabukMats(i, g)),
  paint: (c, i, W, H, K, g) => (yeni(i) ? boya : kabukBoya)(c, i, W, H, K, g),
};
