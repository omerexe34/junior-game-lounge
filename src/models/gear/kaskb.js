/**
 * Tam yüz kasklar, 2025 kalıpları (üreten: tools/models/gear/kaskb.py). Kabuğun her bölgesi kendi malzemesidir, renk sınırı ağdadır; resim karesinde yalnız yazılar ve gözlük kayışı durur.
 * Bölgeler: shell tepe (Trunkline'da bütün gövde), shellE omuz ya da oluk, shellB yan kama ya da çene parçası, shellD çene ve ense, shellC burun ve siperliğin altı, plate siperlik ortası, plateB siperlik kaburgası ya da yanı, frame ince çizgi, frameB kesik, petek; label, stitch, lace yazı alanları.
 */
import { inkOn, word } from './boya.js';
import { kayisBoya } from './gozluk.js';

const K = '#15161a', B = '#f4f2ec';
/** Kalıp -> bölgesi olmayan yazı alanlarının altındaki bölge ve üstündeki yazı. */
const YAZI = {
  d4: { label: ['shellD', 'LT DESIGN'], stitch: ['shellD', 'D5'], lace: ['plate', 'LT'] },
  anayol: { label: ['shell', 'SMYTHE'], stitch: ['shell', 'TRUNKLINE'], lace: ['plate', 'SMYTHE'] },
  acik: { label: ['shellB', 'ROX'], stitch: ['shellE', 'OPENFRAME'], lace: ['plateB', 'ROX'] },
  transit: { label: ['shellB', 'CHIME'], stitch: ['shellB', 'TRANSIT'], lace: ['plate', 'CHIME'] },
};
/** Kask -> bölge renkleri. Renk tek başınaysa parlak vernik, [renk, 0] mat. ink: yazı rengi (yoksa zemine göre), inkler: başka renkli yazılar. */
const BOYA = {
  he_ff_limon: { shell: '#e6ff1a', shellE: [K, 0], shellB: '#6a2bff', shellC: [K, 0], shellD: '#e6ff1a', plate: '#e6ff1a', plateB: '#ff3d8b', frame: '#ff3d8b', frameB: '#ff3d8b', vida: '#ff3d8b', ink: K },
  he_ff_dalga: { shell: '#0d5c73', shellE: ['#0b3a50', 0], shellB: '#19d3c5', shellC: [K, 0], shellD: B, plate: '#0d5c73', plateB: '#ff7a45', frame: '#ff7a45', frameB: B, vida: '#ff7a45', ink: '#0a3346' },
  he_d5_beyaz: { shell: B, shellE: ['#13285c', 0], shellB: '#e8242e', shellC: [K, 0], shellD: B, plate: B, plateB: '#e8242e', frame: '#ffffff', frameB: '#13285c', vida: '#e8242e', ink: '#13285c' },
  he_ff: { shell: ['#1b1d21', 0], shellE: ['#0d0e10', 0], shellB: ['#ff5a1f', 0], shellC: [K, 0], plate: ['#1b1d21', 0], plateB: ['#ff5a1f', 0], frame: '#ff5a1f', petek: '#ff7a1f', vida: '#ff5a1f', ink: '#f4f2ec' },
  he_ff2: { shell: ['#f1efe8', 0], shellE: ['#c9d3d8', 0], shellB: ['#1d4fd8', 0], shellC: [K, 0], plate: ['#f1efe8', 0], plateB: ['#1d4fd8', 0], frame: '#19d3e6', petek: '#19e0f0', vida: '#19d3e6', ink: '#1d4fd8' },
  he_tr_cam: { shell: ['#2f7d5b', 0], shellE: ['#17402f', 0], shellB: ['#17402f', 0], shellC: [K, 0], plate: ['#2f7d5b', 0], plateB: ['#17402f', 0], frame: '#d7ff2e', petek: '#d7ff2e', vida: '#d7ff2e', ink: '#d7ff2e' },
  he_tr_alev: { shell: '#ff2e63', shellE: '#3a1470', shellB: '#3a1470', shellC: [K, 0], plate: '#ffd21f', plateB: '#ff2e63', frame: '#ffd21f', petek: '#ffd21f', vida: '#ffd21f', ink: '#ffe9a8' },
  he_of_grafit: { shell: ['#40454d', 0], shellE: ['#16181b', 0], shellB: ['#40454d', 0], shellC: [K, 0], plate: ['#40454d', 0], plateB: ['#ff5a1f', 0], frameB: ['#ff5a1f', 0], ink: '#ff8a4d', inkler: { lace: K } },
  he_of_buz: { shell: B, shellE: ['#0c4f57', 0], shellB: '#17c3bd', shellC: [K, 0], plate: B, plateB: '#17c3bd', frameB: [K, 0], ink: '#0c3a40', inkler: { stitch: '#8ff0ea' } },
  he_of_kum: { shell: ['#d9c39a', 0], shellE: ['#3d4632', 0], shellB: ['#d9c39a', 0], shellC: [K, 0], plate: ['#d9c39a', 0], plateB: ['#3d4632', 0], frameB: ['#ff6a2b', 0], ink: '#2c3324', inkler: { stitch: '#e8d6b2', lace: '#e8d6b2' } },
  he_of_volt: { shell: '#ff3d1a', shellE: ['#1733c9', 0], shellB: '#e4ff1f', shellC: [K, 0], plate: '#ff3d1a', plateB: '#e4ff1f', frameB: ['#1733c9', 0], ink: '#1733c9', inkler: { stitch: '#e4ff1f' } },
  he_transit: { shell: B, shellE: ['#1747a6', 0], shellB: B, shellC: [K, 0], plate: B, plateB: ['#1747a6', 0], frame: '#ff6a2b', vida: '#ff6a2b', ink: '#1747a6' },
  he_transit_kor: { shell: '#ff5a1f', shellE: [K, 0], shellB: '#ff5a1f', shellC: [K, 0], plate: '#ff5a1f', plateB: [K, 0], frame: B, vida: B, ink: B },
  he_transit_gece: { shell: ['#1c1e22', 0], shellE: '#101114', shellB: ['#1c1e22', 0], shellC: [K, 0], plate: ['#1c1e22', 0], plateB: '#101114', frame: '#8d949e', vida: '#8d949e', ink: '#c9ced6' },
  he_transit_retro: { shell: '#ffc91f', shellE: '#ff2f6d', shellB: '#4a1fb8', shellC: [K, 0], plate: '#ffc91f', plateB: '#4a1fb8', frame: '#19e0d0', vida: '#19e0d0', ink: '#ffc91f', inkler: { lace: '#4a1fb8' } },
  he_d5_gece: { shell: [K, 0], shellE: [K, 0], shellB: '#0b0c0e', shellC: [K, 0], shellD: [K, 0], plate: [K, 0], plateB: '#d6a53a', frame: '#d6a53a', frameB: '#26282d', vida: '#d6a53a', ink: '#d6a53a' },
};
const kalip = i => (i.style === 'full' && YAZI[i.model] ? i.model : null), boya = i => ({ shell: i.colors[0], shellE: i.colors[0], shellB: i.colors[1], shellC: [K, 0], shellD: i.colors[0], plate: i.colors[0], plateB: i.colors[1], frame: i.colors[1], frameB: i.colors[1], vida: i.colors[1], ...BOYA[i.id] });
/** Bu paketin kaskı mı (kask.js kendi kalıplarını bununla ayırır). */
export const kaskb = i => !!kalip(i);

export default {
  pack: 'kaskb', box: [0, 0.5, 0.5, 0.5],
  parts: (i, g) => (kaskb(i) ? [[i.model], ...(g.goggles.style !== 'none' ? [[i.model + '.kayis']] : [])] : []),
  mats(i, g) {
    if (!kaskb(i)) return {}; const { ink: _, inkler: __, ...t } = boya(i), kat = c => (Array.isArray(c) ? { color: c[0], rough: 0.62, coat: 0.08 } : { color: c, rough: 0.28, coat: 1 }), M = Object.fromEntries(Object.entries(t).map(([k, c]) => [k, kat(c)]));
    M.vida = { color: t.vida, rough: 0.3, metal: 0.8 }; if (t.petek) M.petek = { color: t.petek, rough: 0.6, kind: 5, freq: 190 }; for (const [k, [zemin]] of Object.entries(YAZI[i.model])) M[k] = { ...M[zemin], kind: 1 };
    return { ...M, rubber: { color: '#0e0f11', rough: 0.75 }, foam: { color: '#17181b', rough: 0.95 }, pad: { color: '#26282d', rough: 0.95 }, dark: { color: '#0b0c0d', rough: 0.95 }, mesh: { color: '#454a52', rough: 0.55, metal: 0.4, kind: 5, freq: 330 }, strap: { color: g.goggles?.strap?.[0] || '#22252a', rough: 0.85, kind: 1 } };
  },
  /** Yazılar. meta.yazi[kalıp][alan]: [x, y, en, boy (atlas), gerçek en, gerçek boy (m)]. */
  paint(c, i, W, H, meta, g) {
    const kare = ([x, y, w, h], fn, pay = 0) => { c.save(); c.beginPath(); c.rect(x * W - pay, (1 - y - h) * H - pay, w * W + 2 * pay, h * H + 2 * pay); c.clip(); c.translate((x + w / 2) * W, (1 - y - h / 2) * H); fn(w * W, h * H); c.restore(); }, t = boya(i), duz = v => (Array.isArray(v) ? v[0] : v);
    for (const [k, [zemin, yazi]] of Object.entries(YAZI[i.model])) { const q = meta.yazi[i.model][k]; kare(q, (pw, ph) => { const [en, boy] = q.slice(4); c.scale(pw / en, ph / boy); word(c, yazi, 0, 0, boy * 0.78, { fill: t.inkler?.[k] || t.ink || inkOn(duz(t[zemin])), skew: 0.2, max: en * 0.95 }); }); }
    if (g.goggles.style !== 'none') kare(meta.kayis, (pw, ph) => kayisBoya(c, g.goggles, pw, ph), 3);
  },
};
