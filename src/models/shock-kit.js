import { FACTORY } from '../data/catalog.js';
import { lum, STYLE } from './paint.js';
import { pack } from './packs.js';

/**
 * Amortisörler: gövde (parçanın model alanı ya da bike-spec.js S satırı) -> paket, tür ve yüzeyler.
 * Pakette her amortisör <ad>.body ve .shaft, yaylıysa .spring ve .yazi (yayın baskısı) parçalarıdır; .yazih haznenin, .yazik hava kutusunun, .yazib kuşağın baskısıdır. Yay tablaları ve baskıların ortası meta[ad]'dadır (tools/models/parts/shocks_ortak.py shop).
 * look: malzeme -> [renk, pürüz, metal, vernik]; dialR, printO, ghost Rox'undur (kırmızı düğme, turuncu marka, kuşaktaki tonu tonuna yazı). shock gövde, shockC altın ayarlar ve halkalar, shaft kaplamalı mil, dialB sıkışma düğmesi, spring yay. Parçanın kendi spring, can, trim renkleri bunların yerine geçer.
 */
// Rox: siyah gövde, koyu altın kaplama, turuncu marka, mavi sıkışma ve kırmızı geri tepme düğmesi.
const ROX = { shock: ['#222326', 0.36, 0.55], shockC: ['#d3203a', 0.28, 0.7], shaft: ['#c8841f', 0.20, 0.78], dialB: ['#1f7fd6', 0.26, 0.75], dialR: ['#d3203a', 0.26, 0.72], printO: ['#f0641e', 0.5, 0], ghost: ['#3c3f45', 0.5, 0.3] };
// Rokko: parlak siyah gövde, kırmızı geri tepme, mavi sıkışma; yaylıda krom mil, havalıda siyah gövde. Nordin: mat siyah blok, altın kapak ve halkalar.
const ROKKO = { shock: ['#222428', 0.26, 0.35, 0.5], shockC: ['#f0242a', 0.34, 0.08], shaft: ['#d3d6da', 0.18, 0.95], dialB: ['#1a6fe0', 0.3, 0.7] }, RAIR = { ...ROKKO, shaft: ['#1b1c1f', 0.2, 0.55, 0.3] };
const NORDIN = { shock: ['#2c2f34', 0.38, 0.6], shockC: ['#f0b32c', 0.28, 0.62], shaft: ['#c3c6ca', 0.2, 0.95], dialB: ['#1a6fe0', 0.3, 0.7] }, NAIR = { ...NORDIN, shaft: ['#6d7076', 0.28, 0.85] };
// Cinder Creek: köşeli siyah blok, gümüş sıkışma, turuncu geri tepme. XTE: siyah gövde, işlenmiş alüminyum bilezik, tek kırmızı ayar. DVX: yeşil düğme ve halkalar. Marzano: döküm grisi gövde, gümüş düğme.
const CINDER = { shock: ['#2a2c30', 0.36, 0.6], shockC: ['#f2681c', 0.3, 0.45], shaft: ['#ccd0d4', 0.18, 0.95], dialB: ['#c9cdd2', 0.26, 0.9] }, CAIR = { ...CINDER, shaft: ['#2b2723', 0.22, 0.7] };
const XTE = { shock: ['#1f2124', 0.32, 0.6], shockC: ['#e01f26', 0.3, 0.35], shaft: ['#d6d9dc', 0.16, 0.95], dialB: ['#dfe2e4', 0.3, 0.85] };
const DVX = { shock: ['#232529', 0.36, 0.45, 0.2], shockC: ['#3fd22f', 0.3, 0.3], shaft: ['#3a3c40', 0.2, 0.85], dialB: ['#3fd22f', 0.3, 0.3] };
const MARZANO = { shock: ['#303237', 0.42, 0.5], shockC: ['#e0201f', 0.34, 0.15], shaft: ['#d3d6da', 0.18, 0.95], dialB: ['#cfd3d7', 0.28, 0.85] };
const kit = (pack, look, ...ids) => Object.fromEntries(ids.map(k => [k, { pack, look }]));
export const SHOCK = {
  ...kit('shocks_rox', ROX, 'dhz2', 'hx2', 'hx', 'hov', 'hsl'), ...kit('shocks_rokko', ROKKO, 'sdc', 'vvc'), ...kit('shocks_rokko', RAIR, 'sda', 'vva'), ...kit('shocks_nordin', NORDIN, 'ttz'), ...kit('shocks_nordin', NAIR, 'ttza'),
  ...kit('shocks_cinder', CINDER, 'kit'), ...kit('shocks_cinder', CAIR, 'kita'), ...kit('shocks_xte', XTE, 'sto'), ...kit('shocks_dvx', DVX, 'jad', 'top'), ...kit('shocks_marzano', MARZANO, 'bcr'),
};
const DYE = { can: 'shock', trim: 'shockC' };

/** Yayın yazısının malzemesi: koyu yayda açık, açık yayda koyu. */
export function shockInk(item, shock) {
  const c = shock?.spring || STYLE[item.id]?.spring; return c && lum(c) < 0.36 ? 'label' : 'dark';
}
/** -> { P: paket, body, shaft, spring, print: parça adları (spring, print yoksa null), ink: yayın yazısının malzemesi, signs: [[parça, [y, z]]] gövdedeki baskılar ve ortaları, seat: { seat0, seat1, len } }. */
export function shockParts(item, id, shock) {
  if (!id) return null; const P = pack(SHOCK[id].pack), has = n => (P.has(n) ? n : null), spring = has(id + '.spring'), M = { seat0: 0.05, seat1: 0.03, len: 0.15, ...P.meta[id] };
  return { P, body: id + '.body', shaft: id + '.shaft', spring, print: has(id + '.yazi'), ink: spring && shockInk(item, shock), signs: ['yazih', 'yazik', 'yazib'].filter(k => M[k]).map(k => [`${id}.${k}`, M[k]]), seat: M };
}
/** Amortisörün malzemeleri: { ad: { color, rough, metal, coat } }. */
export function shockLook(id, shock) {
  const { look } = SHOCK[id] || {}, r = {}; for (const k in look) { const [color, rough, metal, coat = 0] = look[k]; r[k] = { color, rough, metal, coat }; }
  if (look && shock && shock.id !== FACTORY.shock) for (const k in DYE) if (shock[k]) r[DYE[k]].color = shock[k];
  return r;
}
