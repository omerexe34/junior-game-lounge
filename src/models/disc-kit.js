import { partClass } from '../data/parts.js';

/** Fren diskleri: katalogdaki parçanın model alanı -> paketteki ağ (assets/models/disk.bin), çapı ve göbeğinin yüzeyi. */
const SIZE = { dh: 0.22, enduro: 0.203, trail: 0.203, dirt: 0.18 };
/** Kadro ve çatal kulakları bu çapa göredir: küçük disk bu çapta çizilir, büyüğünde araya takoz girer. */
export const NATIVE_DISC = 0.203;
/** Diskin çapı (m). Fabrika diski frenle gelir; sonradan alınan, bisikletin sınıfına göredir ama frenin istediğinden küçük olmaz. */
export const discSize = (bike, brake, disc) => (disc?.price ? Math.max(SIZE[partClass(bike)], brake.rotor) : Math.max(brake.rotor, bike.geo.disc || 0));
export const discPart = (disc, d) => `${disc?.model || 'factory'}_${d > 0.21 ? 220 : 203}`;
/** Göbeğin eloksalı: yarı metal, rengi gölgede de canlı kalsın. Tornalanmıştır (tür 5): kollar ışığa göre birer birer parlar. */
export const discLook = disc => ({ discC: disc?.look === 'yag' ? { color: disc.color, rough: 0.24, metal: 0.98, kind: 3.25 } : { color: disc?.color || '#1d1e21', rough: 0.4, metal: 0.55, coat: 0.2, kind: 5 } });
