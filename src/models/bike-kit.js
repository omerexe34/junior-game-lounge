import { FACTORY, byId, stock } from '../data/catalog.js';
import { makeSpec } from './bike-spec.js';
import { forkBody, forkLine, FORKS } from './fork-kit.js';
import { STYLE } from './paint.js';
import { DRIVES, SKIN, STOCK_COAT, STOCK_DRIVE, STOCK_SKIN, cogSkin } from './drive-kit.js';

/** Hangi bisiklette hangi parça var: katalog bisikleti -> paketlerdeki parça adları. silver: rublenin büyük dişlisi de çelik rengindedir. sung: fabrika selesinin köpüğü bu kat kalındır. */
const DH = { stem: 'stem_dm', grip: 'grip_lock', saddle: 'saddle_dh', tilt: 0.21, crank: 'crank_dh', ring: 'ring_34', guide: 'guide_dh', cass: 'cass_dh7', mech: 'mech_dh', pedal: 'pedal_alloy', hubR: 'hubR_157' };
const TRAIL = { stem: 'stem_trail', grip: 'grip_lock', saddle: 'saddle_trail', tilt: 0.03, crank: 'crank_trail', ring: 'ring_32', guide: 'guide_trail', cass: 'cass_12', mech: 'mech_12', pedal: 'pedal_alloy', hubR: 'hubR_148' };
const DIRT = { stem: 'stem_dj', grip: 'grip_dj', saddle: 'saddle_dj', tilt: 0.24, crank: 'crank_dj', pedal: 'pedal_comp', hubR: 'hubR_135' };
export const KIT = {
  firtina: { ...DH, tilt: 0.32 }, ida: { ...DH, guide: null }, kartal: { ...TRAIL, tilt: 0.08, spacer: 0.026, hubR: 'hubR_157', silver: { ano: 'cassette' } }, kasirga: { ...DH, tilt: 0.25, short: 0.92, crank: 'crank_dolu' },
  sahin: { ...DH, tilt: 0.24 }, poyraz: { ...TRAIL, spacer: 0.010, silver: { ano: 'cassette' } }, boran: { ...TRAIL, spacer: 0.010, crank: 'crank_dolu' }, kackar: { ...TRAIL, spacer: 0.018, silver: { ano: 'cassette' } }, devran: { ...TRAIL, spacer: 0.028, crank: 'crank_tel', silver: { ano: 'cassette' } }, yoruk: { ...TRAIL, pedal: 'pedal_comp' },
  lodos: { ...DH, tilt: 0.24, crank: 'crank_dolu' },
  sis: { ...DH, tilt: 0.20, guide: null, mech: null, ring: 'ring_sis', cass: 'cog_sis' }, // aynası ve tek arka dişlisi kendi paketindedir; vites göbekteki kutunun içinde, aktarıcı yoktur
  yaman: { ...DH, tilt: 0.28, crank: 'crank_dolu' },
  taklaci: { ...DIRT, tilt: 0.36, ring: 'ring_30', cass: 'cog_14', pedal: 'pedal_alloy' }, keci: { ...DIRT, sung: 1.45, crank: 'crank_trail', ring: 'ring_28', cass: 'cog_13' }, cakal: { ...DIRT, sung: 1.45, crank: 'crank_trail', tilt: 0.24, short: 0.84, ring: 'ring_25', cass: 'cog_11' },
  marti: { ...TRAIL, spacer: 0.026, tilt: 0.05, pedal: 'pedal_comp', silver: { ano: 'cassette' } },
  ari: { ...TRAIL, tilt: 0.33, guide: null, cass: 'cass_dh7', mech: 'mech_ari', ring: 'ring_ari', taco: true, eye: { anoC: 'dark' }, roll: -1 }, // aynası ve aktarıcısı kendi paketindedir; eye: krank milinin ağzı siyah, roll: lastik yazısı fotoğraftaki yerinde
  kaya: { ...TRAIL, tilt: 0.19, guide: null, cass: 'cog_14', mech: 'mech_dh', pedal: 'pedal_comp', hubC: true }, // vitesi yoktur, aktarıcı yalnız zinciri gerer; arka göbek renkli
};
/** Kuşanılan elcik, sele ve pedalın modeli bisikletin kendi takımınınkinin yerine geçer. */
export const kitOf = (item, { grips, saddle, pedals, mech } = {}) => {
  const k = KIT[item.id] || KIT.marti, d = DRIVES[mech?.model], own = STOCK_DRIVE[item.id], drive = d ? { mech: d.mech || null, cass: d.cass, silver: cogSkin(mech), skin: SKIN(mech), print: mech.print, pod: d.pod, swapped: true } : { mech: own ? DRIVES[own].mech : k.mech, skin: STOCK_COAT[item.id] ? { ...STOCK_SKIN, crank: STOCK_COAT[item.id] } : STOCK_SKIN, pod: own && DRIVES[own].pod };
  return { ...k, ...drive, grip: grips?.shape || k.grip, saddle: saddle?.shape || k.saddle, pedal: pedals?.shape || k.pedal };
};
/** Fabrikadan gelen parçaların adı, modelden: dükkândakinin sade sürümü. Garajdaki etikette, kısası çatalın bacağında yazar. */
const STOCK = {
  factory: 'Stram CentroLine Sport',
  rox40: 'Rox 40 Sport', rox38: 'Rox 38 Sport', rox36: 'Rox 36 Sport', rox34: 'Rox 34 Rhythm', rox36dj: 'Rox 36 DJ Sport', baxxer: 'Rokko Baxxer Sport', baxxer_dar: 'Rokko Baxxer Sport', zek: 'Rokko ZEK Sport', lyrix: 'Rokko Lyrix Sport', spike: 'Rokko Spike Sport', spikedj: 'Rokko Spike DJ Sport', altin35: 'Rokko 35 Gold', bombard58: 'Marzano Bombard 58', z1: 'Marzano Bombard Z1', bombarddj: 'Marzano Bombard DJ', eldorado: 'Manitoba Eldorado', mezzo: 'Manitoba Mezzo', carnival: 'Manitoba Carnival', sunrise34: 'Sunrise 34', durolite: 'Sunrise Durolite 38', dh38: 'Nordin DH38', dhz2: 'Rox DHZ2', vvc: 'Rokko Vivant Coil', hx2: 'Rox Hover X2', hx: 'Rox Hover X', sda: 'Rokko Super Duplex', sdc: 'Rokko Super Duplex Coil', hsl: 'Rox Hover SL Sport',
  stem_dm: 'Rendal Sport', stem_trail: 'Rendal Sport', stem_dj: 'Dayton Sport', stem_basic: 'Kubik City', grip_lock: 'ODE Lock-On Sport', grip_dj: 'ODE Gum Sport', grip_basic: 'Kubik City',
  saddle_dh: 'SGD Sport', saddle_trail: 'Chroma Sport', saddle_dj: 'Chroma Short Sport', saddle_basic: 'Kubik City', pedal_alloy: 'Crank Cousins Sport', pedal_comp: 'TwoUp Sport', pedal_basic: 'Kubik City',
  saynt: 'Shimada Zeez Sport', gxdh: 'Stram GXE DH Sport', deora: 'Shimada Deora Sport', eagle: 'Stram NXE Eaglet', telsiz: 'Stram GXE Transmission Sport', mech_ari: 'Shimada Deora Sport', cog_sis: 'Pinyon C9', cog_14: 'DMX Single 14T Sport', cog_13: 'DMX Single 13T Sport', cog_11: 'Wolf Fang 11T Sport', zincir: 'KMX X Sport',
};
/** Bisikletin kendi parçasının modeli: aynı modeli taşıyan bisikletlerin parçası dükkânda aynı adla ve aynı resimle durur. */
function stockLook(item, slot) { const o = makeSpec(item), k = kitOf(item); return { fork: o.forkId, shock: o.shockId, bar: k.stem, grips: k.grip, saddle: k.saddle, pedals: k.pedal, rotor: 'factory', mech: STOCK_DRIVE[item.id] || k.mech || k.cass, chain: 'zincir' }[slot]; }
const OWN = { kaya: { fork: 'Rokko 35 Silver', mech: 'DMX Single 14T Sport' }, ari: { fork: 'Rokko ZEK Plus' }, poyraz: { fork: 'Rokko ZEK Plus' }, boran: { fork: 'Rokko ZEK Plus' } }; // aynı gövdenin başka serisi
export const stockName = (item, slot) => OWN[item.id]?.[slot] || STOCK[stockLook(item, slot)];
const LOOKS = new Map();
/** Fabrika aktarıcısının takımı (drive-kit.js DRIVES) ve kendi rengi: başka bisiklette rublesi ve kumandasıyla birlikte gelir. */
const driveLook = (b, k) => ({ model: b.id === 'kaya' ? 'gergi' : STOCK_DRIVE[b.id] || { cog_14: 'tek14', cog_13: 'tek13', cog_11: 'tek11' }[k.cass] || 'saynt', color: { devran: '#6f7f8c', kackar: '#b9bdc1' }[b.id] || '#1a1b1e', trim: '#9a9ea3', cogs: '#8d949b' });
/** Başka bisikletin fabrika parçası (data/kadro.js) kendi bisikletindeki gövdesi ve renkleriyle gider: modeli ve boyayı okuyan yer parçayı buradan alır. */
export function lookOf(it) {
  if (!it.from) return it; let r = LOOKS.get(it.id); if (r) return r; const b = byId[it.from], st = STYLE[b.id] || {}, k = kitOf(b), body = forkBody(b.id), own = st.lowers === 'paint', dye = (c, base) => ({ color: c || base, ...(c && { metal: true }) });
  const more = { mech: () => driveLook(b, k), fork: () => ({ body, line: forkLine(b.id), tube: st.tubeOwn || FORKS[body].tube || st.tube, lowers: own ? b.colors.frame : st.lowers || b.colors.accent, ink: st.ink || b.colors.accent, ...(own ? st.finish === 'candy' && { candy: true } : { lacquer: st.lacquer }) }), shock: () => ({ model: makeSpec(b).shockId, spring: st.spring || b.colors.accent, trim: st.trim || '#c9352b', ...(st.sok?.shock && { can: st.sok.shock }) }), rims: () => ({ text: st.rimText }), bar: () => dye(st.bar, '#17181b'), grips: () => ({ shape: k.grip, color: st.grip || '#141517' }), saddle: () => ({ shape: k.saddle, color: '#18191b' }), pedals: () => ({ shape: k.pedal, ...(st.nylon ? { color: st.nylon } : dye(st.pedal, '#1c1d20')) }) };
  LOOKS.set(it.id, r = { ...it, ...more[it.slot]?.() }); return r;
}
/** Parçanın dükkân resmi (ui/thumbs.js). Fabrika parçasınınki bisikletin taşıdığı parçadır: freni ve lastiği dükkânda da vardır, ötekiler modeliyle anılır ('ma_orj.rox40'). */
export function pictureOf(item, bike) { if (item.from) return pictureOf(byId[FACTORY[item.slot]], byId[item.from]); if (item.id !== FACTORY[item.slot]) return item.id; const { id, slot } = stock(bike, item.slot), look = stockLook(bike, slot); return look ? `${id}.${look}` : id; }
