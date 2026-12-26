/**
 * Tam yüz kasklar, 2025 kalıpları (üreten: tools/models/gear/kaskb.py). Kabuğun her bölgesi kendi malzemesidir, renk sınırı ağdadır; resim karesinde yalnız yazılar ve gözlük kayışı durur.
 * Bölgeler: shell tepe, shellE omuz, shellB yan kama, shellD çene ve ense, shellC burun ve siperliğin altı, plate siperlik, plateB siperlik kaburgası, frame ince çizgi, frameB kesik; label, stitch, lace yazı alanları.
 */
import { inkOn, word } from './boya.js';
import { kayisBoya } from './gozluk.js';

const K = '#15161a', B = '#f4f2ec';
/** Kalıp -> bölgesi olmayan yazı alanlarının altındaki bölge ve üstündeki yazı. */
const YAZI = { d4: { label: ['shellD', 'LT DESIGN'], stitch: ['shellD', 'D5'], lace: ['plate', 'LT'] } };
/** Kask -> bölge renkleri. Renk tek başınaysa parlak vernik, [renk, 0] mat. ink: yazı rengi (yoksa zemine göre). */
const BOYA = {
  he_ff_limon: { shell: '#e6ff1a', shellE: [K, 0], shellB: '#6a2bff', shellC: [K, 0], shellD: '#e6ff1a', plate: '#e6ff1a', plateB: '#ff3d8b', frame: '#ff3d8b', frameB: '#ff3d8b', vida: '#ff3d8b', ink: K },
  he_ff_dalga: { shell: '#0d5c73', shellE: ['#0b3a50', 0], shellB: '#19d3c5', shellC: [K, 0], shellD: B, plate: '#0d5c73', plateB: '#ff7a45', frame: '#ff7a45', frameB: B, vida: '#ff7a45', ink: '#0a3346' },
  he_d5_beyaz: { shell: B, shellE: ['#13285c', 0], shellB: '#e8242e', shellC: [K, 0], shellD: B, plate: B, plateB: '#e8242e', frame: '#ffffff', frameB: '#13285c', vida: '#e8242e', ink: '#13285c' },
  he_d5_gece: { shell: [K, 0], shellE: [K, 0], shellB: '#0b0c0e', shellC: [K, 0], shellD: [K, 0], plate: [K, 0], plateB: '#d6a53a', frame: '#d6a53a', frameB: '#26282d', vida: '#d6a53a', ink: '#d6a53a' },
};
const kalip = i => (i.style === 'full' && YAZI[i.model] ? i.model : null), boya = i => ({ shell: i.colors[0], shellE: i.colors[0], shellB: i.colors[1], shellC: [K, 0], shellD: i.colors[0], plate: i.colors[0], plateB: i.colors[1], frame: i.colors[1], frameB: i.colors[1], vida: i.colors[1], ...BOYA[i.id] });
/** Bu paketin kaskı mı (kask.js kendi kalıplarını bununla ayırır). */
export const kaskb = i => !!kalip(i);

export default {
  pack: 'kaskb', box: [0, 0.5, 0.5, 0.5],
  parts: (i, g) => (kaskb(i) ? [[i.model], ...(g.goggles.style !== 'none' ? [[i.model + '.kayis']] : [])] : []),
  mats(i, g) {
    if (!kaskb(i)) return {}; const { ink: _, ...t } = boya(i), kat = c => (Array.isArray(c) ? { color: c[0], rough: 0.62, coat: 0.08 } : { color: c, rough: 0.28, coat: 1 }), M = Object.fromEntries(Object.entries(t).map(([k, c]) => [k, kat(c)]));
    M.vida = { color: t.vida, rough: 0.3, metal: 0.8 }; for (const [k, [zemin]] of Object.entries(YAZI[i.model])) M[k] = { ...M[zemin], kind: 1 };
    return { ...M, rubber: { color: '#0e0f11', rough: 0.75 }, foam: { color: '#17181b', rough: 0.95 }, pad: { color: '#26282d', rough: 0.95 }, dark: { color: '#0b0c0d', rough: 0.95 }, mesh: { color: '#454a52', rough: 0.55, metal: 0.4, kind: 5, freq: 330 }, strap: { color: g.goggles?.frame || '#22252a', rough: 0.85, kind: 1 } };
  },
  /** Yazılar. meta.yazi[kalıp][alan]: [x, y, en, boy (atlas), gerçek en, gerçek boy (m)]. */
  paint(c, i, W, H, meta, g) {
    const kare = ([x, y, w, h], fn, pay = 0) => { c.save(); c.beginPath(); c.rect(x * W - pay, (1 - y - h) * H - pay, w * W + 2 * pay, h * H + 2 * pay); c.clip(); c.translate((x + w / 2) * W, (1 - y - h / 2) * H); fn(w * W, h * H); c.restore(); }, t = boya(i), duz = v => (Array.isArray(v) ? v[0] : v);
    for (const [k, [zemin, yazi]] of Object.entries(YAZI[i.model])) { const q = meta.yazi[i.model][k]; kare(q, (pw, ph) => { const [en, boy] = q.slice(4); c.scale(pw / en, ph / boy); word(c, yazi, 0, 0, boy * 0.78, { fill: t.ink || inkOn(duz(t[zemin])), skew: 0.2, max: en * 0.95 }); }); }
    if (g.goggles.style !== 'none') kare(meta.kayis, (pw, ph) => kayisBoya(c, g.goggles, pw, ph), 3);
  },
};
