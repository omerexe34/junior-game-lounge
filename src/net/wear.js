import { DEFAULT_LOADOUT, SLOTS, byId } from '../data/catalog.js';

/**
 * Oyuncunun görünüşü ile odaya yollanan kısa tanımı (hello ve wear iletileri): yuva -> ürün kimliği. İleti büyüyebilir: bilinmeyen anahtar atılır, eksik ya da
 * tanınmayan ürün başlangıç donanımıyla dolar; eski ve yeni sürümler birbirini böyle de görür. Sunucunun sınırları: üç kat, 64 parça, 1200 bayt, yazılar [\w#.:-].
 */
export function wearOf(data) { const w = {}; for (const { id } of SLOTS) if (data.loadout[id]) w[id] = data.loadout[id]; return w; }
/** Gelen tanımdan models/bike.js ile models/rider.js'in giydiği donanım. */
export function loadoutOf(wear) { const l = {}; for (const { id: slot } of SLOTS) { const id = wear?.[slot]; l[slot] = typeof id === 'string' && Object.hasOwn(byId, id) && byId[id].slot === slot ? id : DEFAULT_LOADOUT[slot]; } return l; }
