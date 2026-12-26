import { FACTORY } from '../data/catalog.js';
import { stockName } from './bike-kit.js';
import { lum, STYLE } from './paint.js';
import { pack } from './packs.js';

/**
 * Amortisörler: gövde (parçanın model alanı ya da bike-spec.js S satırı) -> paket, tür ve yüzeyler.
 * Pakette her amortisör <ad>.body ve .shaft, yaylıysa .spring ve .yazi (yayın baskısı) parçalarıdır; .yazih haznenin, .yazik hava kutusunun baskısıdır. Yay tablaları ve baskıların ortası meta[ad]'dadır (tools/models/parts/shocks_ortak.py shop).
 * look: malzeme -> [renk, pürüz, metal, vernik]. shock gövde, shockC altın ayarlar ve halkalar, shaft kaplamalı mil, dialB sıkışma düğmesi, spring yay. Parçanın kendi spring, can, trim renkleri bunların yerine geçer.
 */
const ROX = { shock: ['#303338', 0.33, 0.7], shockC: ['#e6a43c', 0.27, 0.82], shaft: ['#e6a648', 0.27, 0.75], dialB: ['#1763e6', 0.3, 0.7] };
// Rokko: parlak siyah gövde, kırmızı geri tepme, mavi sıkışma; yaylıda krom mil, havalıda siyah gövde. Nordin: mat siyah blok, altın kapak ve halkalar.
const ROKKO = { shock: ['#222428', 0.26, 0.35, 0.5], shockC: ['#f0242a', 0.34, 0.08], shaft: ['#d3d6da', 0.18, 0.95], dialB: ['#1a6fe0', 0.3, 0.7] }, RAIR = { ...ROKKO, shaft: ['#1b1c1f', 0.2, 0.55, 0.3] };
const NORDIN = { shock: ['#2c2f34', 0.38, 0.6], shockC: ['#f0b32c', 0.28, 0.62], shaft: ['#c3c6ca', 0.2, 0.95], dialB: ['#1a6fe0', 0.3, 0.7] }, NAIR = { ...NORDIN, shaft: ['#6d7076', 0.28, 0.85] };
const kit = (pack, look, ...ids) => Object.fromEntries(ids.map(k => [k, { pack, look }]));
export const SHOCK = {
  ...kit('shocks_rox', ROX, 'dhz2', 'hx2', 'hx'), ...kit('shocks_rokko', ROKKO, 'sdc', 'vvc'), ...kit('shocks_rokko', RAIR, 'sda', 'vva'), ...kit('shocks_nordin', NORDIN, 'ttz'), ...kit('shocks_nordin', NAIR, 'ttza'),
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
