import { FACTORY } from '../data/catalog.js';
import { stockName } from './bike-kit.js';
import { lum, STYLE } from './paint.js';
import { pack } from './packs.js';

/**
 * Amortisörler: gövde (parçanın model alanı ya da bike-spec.js S satırı) -> paket, tür ve yüzeyler.
 * Pakette her amortisör <ad>.body ve .shaft, yaylıysa .spring ve .yazi (yayın baskısı) parçalarıdır; .yazih haznenin, .yazik hava kutusunun baskısıdır. Yay tablaları ve baskıların ortası meta[ad]'dadır (tools/models/parts/shocks_ortak.py shop).
 * look: malzeme -> [renk, pürüz, metal, vernik]. shock gövde, shockC altın ayarlar ve halkalar, shaft kaplamalı mil, dialB sıkışma düğmesi, spring yay. Parçanın kendi spring, can, trim renkleri bunların yerine geçer.
 */
const ROX = { shock: ['#1a1b1d', 0.36, 0.55], shockC: ['#cf9a36', 0.27, 0.95], shaft: ['#dca145', 0.27, 0.95], dialB: ['#1c5fd0', 0.28, 0.85] };
export const SHOCK = {
  dhz2: { pack: 'shocks_rox', look: ROX }, hx2: { pack: 'shocks_rox', look: ROX }, hx: { pack: 'shocks_rox', look: ROX },
};
const DYE = { can: 'shock', trim: 'shockC' };

/** Takılan amortisörün baskısı. Eski kalıpları birkaç marka satar: adının ilk sözcüğü ('coil.rox'); yeni gövdelerde yayın yazısının rengi (koyu yayda açık, açık yayda koyu). */
export function shockPrint(item, id, shock) {
  if (!id) return ''; if (!SHOCK[id]) return `${id}.${(shock?.kind ? shock.name : stockName(item, 'shock')).split(' ')[0].toLowerCase()}`;
  const c = shock?.spring || STYLE[item.id]?.spring; return c && lum(c) < 0.36 ? 'label' : 'dark';
}
/** -> { P: paket, body, shaft, spring, print: parça adları (spring, print yoksa null), ink: yayın yazısının malzemesi, signs: [[parça, [y, z]]] gövdedeki baskılar ve ortaları, seat: { seat0, seat1, len } }. */
export function shockParts(item, id, shock) {
  const K = SHOCK[id], P = pack(K ? K.pack : 'shocks'), has = n => (P.has(n) ? n : null), print = shockPrint(item, id, shock), M = { seat0: 0.05, seat1: 0.03, len: 0.15, ...P.meta[id] };
  return { P, body: id + '.body', shaft: id + '.shaft', spring: has(id + '.spring'), print: has(K ? id + '.yazi' : print), ink: K && print, signs: ['yazih', 'yazik'].filter(k => M[k]).map(k => [`${id}.${k}`, M[k]]), seat: M };
}
/** Amortisörün malzemeleri: { ad: { color, rough, metal, coat } }. */
export function shockLook(id, shock) {
  const { look } = SHOCK[id] || {}, r = {}; for (const k in look) { const [color, rough, metal, coat = 0] = look[k]; r[k] = { color, rough, metal, coat }; }
  if (look && shock && shock.id !== FACTORY.shock) for (const k in DYE) if (shock[k]) r[DYE[k]].color = shock[k];
  return r;
}
