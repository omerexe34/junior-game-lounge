/** Açık kasklar (hiz, onsoz, mahalle), bere ve kep (boyaları bere.js) ve üstlerinden geçen gözlük kayışı (üreten: tools/models/gear/kaskc.py). Boyanın bölgeleri ağdadır: her bölge kendi malzemesini taşır, renk sınırı her uzaklıkta keskin kalır. Resim karesinde yalnız yazılar, amblemler ve kayış durur; boyanmayan yer saydamdır. */
import { baslik, baslikBoya, baslikMats } from './bere.js';
import { inkOn, lum, word } from './boya.js';
import { kayisBoya } from './gozluk.js';
import { MARK } from '../marks.js';

const YOL = {}, yol = k => (YOL[k] ||= new Path2D(MARK[k][1])), en = (k, h) => MARK[k][0] / 200 * h;
/** Hazır marka yazısı ya da amblemi (marks.js): ortası (x, y), boyu h. */
export function marka(c, k, x, y, h, fill) { c.save(); c.translate(x - en(k, h) / 2, y + h / 2); c.scale(h / 200, h / 200); c.fillStyle = fill; c.fill(yol(k)); c.restore(); }

/** Smythe amblemi: birbirine kayan iki eğik çubuk; ortası (x, y), boyu h. */
function kayma(c, x, y, h, fill) { c.fillStyle = fill; for (const i of [1, -1]) { c.beginPath(); for (const [u, v] of [[-0.62, -0.06], [-0.30, -0.5], [0.62, -0.5], [0.30, -0.06]]) c.lineTo(x + i * u * h, y + i * v * h); c.fill(); } }
/** Chime amblemi: küçük çan; ortası (x, y), boyu h. */
function can(c, x, y, h, fill) { c.save(); c.translate(x, y); c.scale(h, h); c.fillStyle = fill; c.beginPath(); c.moveTo(-0.44, 0.28); c.quadraticCurveTo(-0.28, 0.12, -0.28, -0.14); c.quadraticCurveTo(-0.28, -0.42, 0, -0.42); c.quadraticCurveTo(0.28, -0.42, 0.28, -0.14); c.quadraticCurveTo(0.28, 0.12, 0.44, 0.28); c.fill(); c.beginPath(); c.arc(0, 0.38, 0.12, 0, 7); c.fill(); c.restore(); }

/** Boyanın yüzeyi: parlak vernik, saten, mat, sedefli. */
const BITIS = { parlak: { rough: 0.27, coat: 1 }, saten: { rough: 0.44, coat: 0.32 }, mat: { rough: 0.62, coat: 0.05 }, sedef: { rough: 0.36, metal: 0.55, coat: 1 } };
const KARA = '#17191c';
/** Kalıp -> { ton(renkler): bölge renkleri, bitis: bölge yüzeyleri, yazi: kare -> [en, çizim, boy (kareyle aynı orandaysa yok)] }. Katalog satırındaki tones ve bitis tek tek değiştirir. */
const KALIP = {
  hiz: { // shell: ön ve kirişler, shellD: kuyruk, shellB: alt arka kabuk, shellE: siperlik, shellC: pencere basamağı
    ton: ([a, b]) => ({ shell: a, shellD: a, shellB: b, shellE: b, vida: a }), bitis: { shell: 'parlak', shellD: 'parlak', shellB: 'mat', shellE: 'saten' },
    yazi: {
      arka: [0.060, (c, t) => marka(c, 'rox', 0, 0, 0.0126, t.yazi || inkOn(t.shellD))],
      yan: [0.060, (c, t) => { const k = t.yaziB || inkOn(t.shellB); marka(c, 'shard', -0.0232, -0.0008, 0.0135, t.vida); marka(c, 'rox', 0.0050, -0.0028, 0.0092, k); word(c, 'SWIFTFRAME', 0.0050, 0.0050, 0.0030, { fill: k, skew: 0.18 }); }],
      siper: [0.036, (c, t) => { marka(c, 'shard', 0, -0.030, 0.0190, t.amblem || inkOn(t.shellE)); }],
    },
  },
  onsoz: { // shell: tepe ve ön, shellD: iki oluğun arasındaki sırt, shellB: alt arka kabuk, shellE: siperlik, petek: pencerelerin dibi
    ton: ([a, b, p]) => ({ shell: a, shellD: a, shellB: b, shellE: a, vida: p, petek: p }), bitis: { shell: 'saten', shellD: 'saten', shellB: 'mat', shellE: 'saten' },
    yazi: {
      arka: [0.024, (c, t) => kayma(c, 0, 0, 0.0120, t.yazi || inkOn(t.shellD)), 0.0191],
      yan: [0.060, (c, t) => { const k = t.yaziB || inkOn(t.shellB); kayma(c, -0.0232, 0, 0.0098, t.vida); word(c, 'SMYTHE', 0.0050, -0.0026, 0.0068, { fill: k }); word(c, 'VANGUARD', 0.0050, 0.0052, 0.0029, { fill: k }); }],
      siper: [0.031, (c, t) => kayma(c, 0, -0.026, 0.0150, t.amblem || inkOn(t.shellE))],
    },
  },
  mahalle: { // shell: tepe, shellB: şakaktan enseye yükselen alt parça, shellE: güneşlik
    ton: ([a, b, k]) => ({ shell: a, shellB: b, shellE: b, vida: k }), bitis: { shell: 'mat', shellB: 'mat', shellE: 'mat' },
    yazi: {
      arka: [0.060, (c, t) => word(c, 'CHIME', 0, 0, 0.0088, { fill: t.yazi || inkOn(t.shellB) })],
      yan: [0.060, (c, t) => { const k = t.yazi || inkOn(t.shellB); can(c, -0.0215, 0, 0.0140, t.vida); word(c, 'CHIME', 0.0070, -0.0030, 0.0086, { fill: k }); word(c, 'LOCAL', 0.0070, 0.0060, 0.0040, { fill: k }); }],
    },
  },
};
const ton = i => ({ shellC: '#222428', ...KALIP[i.model].ton(i.colors), ...i.tones }), worn = g => g.goggles.style !== 'none';

export default {
  pack: 'kaskc', box: [0, 0.5, 0.5, 0.5],
  parts(i, g) { if (i.style === 'full') return []; const p = i.style === 'half' ? [i.model] : baslik(i, worn(g)); return [p, ...(worn(g) ? [[p[0] + '.kayis']] : [])]; },
  mats(i, g) {
    if (i.style === 'full') return {}; if (i.style !== 'half') return baslikMats(i, g); const t = ton(i), b = { ...KALIP[i.model].bitis, ...i.bitis }, M = {};
    for (const k of ['shell', 'shellB', 'shellC', 'shellD', 'shellE']) if (t[k]) M[k] = { color: t[k], ...BITIS[b[k] || 'mat'], kind: 1 };
    return { ...M, dark: { color: '#0b0c0e', rough: 0.95 }, liner: { color: '#1d1f23', rough: 0.95 }, plastic: { color: lum(t.shellE) > 0.12 ? '#1b1d21' : KARA, rough: 0.6, coat: 0.05 }, ...(t.petek && { petek: { color: t.petek, rough: 0.6, kind: 5, freq: 190 } }), vida: { color: t.vida, rough: 0.36, coat: 0.5 }, velcro: { color: '#16181b', rough: 0.88 }, buckle: { color: '#0f1113', rough: 0.4, coat: 0.3 }, strap: { color: g.goggles?.strap?.[0] || '#22252a', rough: 0.85, kind: 1 } };
  },
  paint(c, i, W, H, meta, g) {
    const { kare, kayis } = meta, yarim = i.style === 'half', t = yarim && ton(i), ic = ([x, y, w, h], fn, pay = 0) => { c.save(); c.beginPath(); c.rect(x * W - pay, (1 - y - h) * H - pay, w * W + 2 * pay, h * H + 2 * pay); c.clip(); c.translate((x + w / 2) * W, (1 - y - h / 2) * H); fn(w * W, h * H); c.restore(); };
    if (!yarim) baslikBoya(c, i, W, H, meta, worn(g)); else for (const [k, [m, ciz, boy]] of Object.entries(KALIP[i.model].yazi)) ic(kare[k], (pw, ph) => { c.scale(pw / m, boy ? ph / boy : pw / m); ciz(c, t); }); // birim: metre
    if (worn(g)) ic(kayis, (pw, ph) => kayisBoya(c, g.goggles, pw, ph), 3);
  },
};
