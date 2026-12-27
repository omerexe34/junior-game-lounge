import { STAIRS, LEVEL, TOP, levelAt } from './town-plan.js';
import { TRANSFERS, FINALE } from './town-data.js';
import { planHouses } from './town-houses.js';
import { createMasonry } from './town-masonry.js';
import { decorate } from './town-decor.js';
import { BOYA } from './town-race.js';
import { seatCafes } from './crowd-seats.js';
import { routes } from './town-routes.js';
import { keep } from './pismis.js';
/**
 * Merdiven şehri: on kademe, yedi iniş hattı, damlar ve rıhtım.
 *   town-plan.js    kotlar, yol, merdiven tabloları (saf veri)      town-data.js    transferler ve özel yapılar
 *   town-houses.js  ev yerleşimi ve yasak alanlar                   town-masonry.js duvar/yol/merdiven örgüsü
 *   town-terrain.js arazi düğümleri ve döşeme haritası
 *   town-decor.js   sokak eşyası, bitki, liman                      town-routes.js  yarış, teslimat, simit, yaya/araç yolları
 *   town-race.js    kasabanın yarışı: tak, bez, bariyer, seyirci yerleri
 */
export { plan } from './town-terrain.js';

/** Korkuluk kesikleri: {x0,x1,z0,z1,y}. Merdiven başları, rampa uçları, kalkış dudakları ve dama açılan geçitler. */
function openings(houses) {
  const out = [], put = (x0, x1, z0, z1, y) => out.push({ x0, x1, z0, z1, y });
  for (const s of STAIRS) { const w = s.w / 2 + (s.slot ? 0 : 0.34); s.yaw ? put(s.x, s.x, s.z - w, s.z + w, s.y) : put(s.x - w, s.x + w, s.z, s.z, s.y); if (s.yaw) put(s.bottom.x, s.bottom.x, s.z - w, s.z + w, s.yb); }
  for (const t of TRANSFERS) { const w = ((t.kicker?.w || 2.4) / 2 + 0.7) / Math.cos(t.yaw || 0); put(t.at[0] - w, t.at[0] + w, t.at[1] - 0.5, t.at[1] + 0.5, t.y); }
  for (const h of houses) if (!h.special && !h.on && LEVEL[h.k + 1] !== undefined) { const z = h.z - h.d / 2; put(h.x - h.w / 2, h.x + h.w / 2, z - 1, z, LEVEL[h.k + 1]); } // alt evin damı sokağın devamıdır; üstünde ya bir ev durur ya da açık teras
  return out;
}

/** hot: pişmiş dünya (pismis.js); verilirse kasaba çoktan kurulmuştur, yalnız oyun verisi döner. */
export function build(ctx, hot = null) {
  if (hot) return hot['veri-kasaba']; const { ground, kit } = ctx, M = createMasonry(ctx), houses = planHouses(), cuts = openings(houses);
  M.terraces(cuts); M.stairs(); M.piers();
  for (const q of houses) { const h = q.side ? { ...q, w: q.d, d: q.w } : q; kit.house(h.flat ? { ...h, parapet: 0, props: false, balcony: false, cumba: false, seed: h.seed ?? Math.abs(Math.round(h.x * 3 + h.z)) } : { seed: 5, props: h.on || h.k === undefined || h.k === TOP, ...h }); }
  TRANSFERS.forEach(({ at: [x, z], y, yaw = 0, kicker: q }, i) => {
    if (!q) return; const s = Math.sin(yaw), c = Math.cos(yaw), w = q.w || 2.4, l = (q.deck || 0) + q.d;
    kit.kicker({ x: x - s * q.d / 2, y, z: z - c * q.d / 2, w, d: q.d, h: q.h, yaw, curve: 0.5, paint: BOYA[levelAt(x - s, z - c)], seed: i });
    if (q.deck) kit.perch({ x: x - s * l / 2, y, z: z - c * l / 2, w, d: l, yaw });
  });
  kit.kicker({ ...FINALE, z: FINALE.z - FINALE.d / 2, curve: 0.5, paint: BOYA[0] });
  const { yards, bezler, seyirci } = decorate(ctx, M, houses); seyirci.push(...seatCafes(kit, ctx.quality?.level));
  M.roads(); // en son: şerit yüksekliği gerçek zeminden okunur
  return keep('veri-kasaba', { ...routes(ground), transfers: exportTransfers(ground), yards, bezler, seyirci });
}

/** Kalkış/iniş kutularını dünyadaki gerçek yüzey kotlarıyla dışa verir. */
export function exportTransfers(ground, list = TRANSFERS) {
  return list.map(t => {
    const yaw = t.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw), lip = t.y + (t.kicker?.h || 0);
    const x = t.at[0] - s * 0.5, z = t.at[1] - c * 0.5, y = ground.height(x, z, lip + 0.4), to = t.to, A = to.yaw ?? yaw, S = Math.sin(A), C = Math.cos(A), Y = [-0.5, -0.25, 0, 0.25, 0.5].map(q => ground.height(to.x + S * to.d * q, to.z + C * to.d * q, t.y + 1));
    return { id: t.id, name: t.name, desc: t.desc, difficulty: t.dif, minSpeed: t.v, hop: !!t.hop, bare: !!t.bare, feat: !!t.feat, el: !!t.el, size: t.size || 0, early: t.early || 0, from: { x, y, z, yaw, w: t.w || (t.kicker ? (t.kicker.w || 2.4) + 0.2 : 3.4), d: 2.4 }, to: { x: to.x, y: Y[2], z: to.z, yaw: A, w: to.w, d: to.d, lo: Math.min(...Y), hi: Math.max(...Y) } }; // lo, hi: basamaklara inilen kutuda zeminin en alçak ve en yüksek yeri
  });
}
