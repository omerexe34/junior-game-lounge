import { DEFAULT_LOADOUT, FACTORY, SLOTS, byId } from '../data/catalog.js';

/**
 * Oyuncunun görünüşü ile odaya yollanan kısa tanımı (hello ve wear iletileri): yuva -> ürün kimliği. Bisiklet, bütün parçaları, kadronun iki rengi, kask, gözlük, korumalar, giysiler;
 * yuvalar katalogdan gelir, yeni yuva kendiliğinden gider. Fabrikadan geldiği gibi duran parça yazılmaz. Alan yanda bilinmeyen yuva atılır, eksik, tanınmayan ya da başka yuvanın
 * ürünü başlangıçtakiyle dolar: eski ve yeni sürümler birbirini böyle de görür. Bisiklete olmayan parçayı çizerken catalog.js worn ayıklar.
 * Sunucunun sınırları: üç kat, 64 parça, 1200 bayt, yazılar [\w#.:-].
 */
export function wearOf({ loadout }) { const w = {}; for (const { id } of SLOTS) if (loadout[id] && loadout[id] !== FACTORY[id]) w[id] = loadout[id]; return w; }
/** Gelen tanımdan models/bike.js ile models/rider.js'in giydiği donanım. */
export function loadoutOf(wear) { const l = {}; for (const { id: slot } of SLOTS) { const id = wear?.[slot]; l[slot] = typeof id === 'string' && Object.hasOwn(byId, id) && byId[id].slot === slot ? id : DEFAULT_LOADOUT[slot]; } return l; }
