/**
 * Aktarıcı takımları: dükkândaki aktarıcı (data/parts.js `mech`) rublesi, kumandası ve makaralarıyla birlikte gelir. Ağları assets/models/aktarici.bin'dedir (tools/models/parts/aktarici.py); eskileri drive ve telsiz paketlerinde.
 *   mech: aktarıcının paketteki adı (yoksa aktarıcısızdır), cass: ruble, cogs: diş sayıları (büyükten küçüğe), gear: zincirin durduğu dişli, jock: makaraların arka dingile göre [y, z] yeri, teeth: üst ve alt makaranın dişi, pivot: kafesin döndüğü kavrama mili (yoksa üst makaranın mili),
 *   bare: vites kumandası da kablosu da yoktur, pod: telsiz kumanda (kablosuz). Ölçüler paketin META'sıyla aynıdır (tests/aktarici.test.mjs).
 */
import { byId } from '../data/catalog.js';
import { FACTORY, stockMech } from '../data/parts.js';
const KISA = [[-0.07258, 0.014], [-0.13458, 0.042]], UZUN = [[-0.10972, 0.014], [-0.19972, 0.042]], ORTA = [[-0.08355, 0.014], [-0.14555, 0.042]];
const DH7 = { cass: 'cass_dh7', cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2, jock: KISA }, ON2 = { cass: 'cass_12', cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6, jock: UZUN }, tek = t => ({ cass: 'cog_' + t, cogs: [t], gear: 0, bare: true });
export const DRIVES = {
  saynt: { ...DH7, mech: 'saynt', jock: [[-0.0989, 0.01122], [-0.15822, 0.0357]], pivot: [-0.095, 0.048], teeth: [13, 13] }, gxdh: { ...DH7, mech: 'gxdh', jock: [[-0.10438, 0.02006], [-0.1839, 0.04465]], pivot: [-0.11414, 0.06694], teeth: [12, 12] },
  deora: { ...ON2, mech: 'deora', jock: [[-0.10862, 0.01711], [-0.19936, 0.03542]], pivot: [-0.106, 0.054], teeth: [13, 13] }, eagle: { ...ON2, mech: 'eagle', jock: [[-0.12581, -0.00022], [-0.22255, 0.02315]], pivot: [-0.11676, 0.06233], teeth: [12, 14] }, telsiz: { ...ON2, mech: 'trans', jock: [[-0.11376, 0.01475], [-0.20677, 0.03622]], pivot: [-0.11134, 0.07196], teeth: [12, 16], pod: true },
  boks: { ...ON2, mech: 'boks', cass: 'cass_9g', cogs: [50, 42, 36, 30, 26, 22, 18, 14, 11], gear: 5, teeth: [12, 12] },
  sade9: { mech: 'mech_basic', cass: 'cass_9', cogs: [34, 30, 26, 23, 20, 17, 15, 13, 11], gear: 5, jock: ORTA, teeth: [12, 12] },
  gergi: { mech: 'gergi', cass: 'cog_14', cogs: [14], gear: 0, jock: KISA, teeth: [12, 12], bare: true },
  tek14: tek(14), tek13: tek(13), tek11: tek(11),
};
/** Bisikletin fabrikadan gelen aktarıcısı (Rein'inki ve tek dişliler kendi takımındadır: bike-kit.js). kaya: vitesi yoktur, kısa DH aktarıcısı yalnız zinciri gerer. */
export const STOCK_DRIVE = { firtina: 'gxdh', ida: 'gxdh', kartal: 'saynt', kasirga: 'gxdh', sahin: 'gxdh', lodos: 'saynt', yaman: 'gxdh', kaya: 'saynt', marti: 'eagle', yoruk: 'eagle', boran: 'eagle', poyraz: 'telsiz', kackar: 'telsiz', devran: 'telsiz' };
/** Fabrika gövdesinin malzemesi siyah eloksal değilse: devran kendi grubunun gümüş mavisi, kackar ham alüminyum. */
export const STOCK_COAT = { devran: 'crank', kackar: 'alloy' };
/** Aktarıcının ağı hangi pakettedir. */
export const mechPackName = mech => (mech === 'crank_tel' ? 'telsiz' : /^(mech_|crank_)/.test(mech || '') ? 'drive' : 'aktarici');
/** Fabrika aktarıcısının renkleri: paketteki malzeme -> bisikletin paletinde zaten duran malzeme. */
export const STOCK_SKIN = { crank: 'ano', post: 'ano', lever: 'steel' };
/** Dükkândan takılanınkiler: gövde ve vurgu kendi rengindedir (models/paint.js mech, mechC); karbon kafes sele borusunun parlak siyahıdır (yeni malzeme eklemez), kafes: true ise kafes de vurgu rengindedir. */
export const SKIN = item => ({ crank: 'mech', lever: 'mechC', ...(item.ink && { label: item.ink }), ...(!item.karbon && { post: item.kafes ? 'mechC' : 'ano' }) });
/** Dükkândan takılan aktarıcının ruble malzemeleri: hepsi rublenin renginde ya da büyük dişlisi siyah. Tek dişlinin ara halkaları vurgu rengindedir. */
export const cogSkin = item => (DRIVES[item.model].cogs.length === 1 ? { ano: 'mechC' } : item.dolu ? { ano: 'cassette' } : null);
/** Sürüş sesi (audio/ride.js): hush zincirin sessizliği, gears vites sayısı. */
const VOICES = new Map();
export function driveSound(bike, mech) { if (mech.from) return driveSound(byId[mech.from], byId[FACTORY.mech]); const k = mech.model ? mech.id : bike.id; let v = VOICES.get(k); if (!v) { const d = DRIVES[mech.model || (bike.id === 'kaya' ? 'gergi' : STOCK_DRIVE[bike.id] || (bike.id === 'ari' ? 'saynt' : 'tek14'))]; VOICES.set(k, v = { hush: mech.hush ?? (mech.model ? 0 : stockMech(bike).hush), gears: d.bare ? 1 : d.cogs.length }); } return v; }
/** Garajdaki ve testlerdeki kimlik: aynı ağ mı? */
export const driveKey = (mech, chain) => [mech?.model, mech?.print, mech?.karbon && 'k', mech?.kafes && 'v', mech?.dolu && 'd', mech?.ink, chain?.inner && 'i'].filter(Boolean).join('+');
