import { RAMPS, STAIRS, LEVEL } from './town-plan.js';
import { TRANSFERS, REWARD } from './town-data.js';
import { planHouses } from './town-houses.js';
import { createMasonry } from './town-masonry.js';
import { decorate } from './town-decor.js';
import { routes } from './town-routes.js';
/**
 * Kasaba: sekiz teras, dört iniş hattı, damlar ve rıhtım.
 *   town-plan.js    kotlar, yol, merdiven tabloları (saf veri)      town-data.js    transferler ve özel yapılar
 *   town-houses.js  ev yerleşimi ve yasak alanlar                   town-masonry.js duvar/rampa/yol/merdiven örgüsü
 *   town-terrain.js arazi düğümleri ve döşeme haritası
 *   town-decor.js   sokak eşyası, bitki, liman                      town-routes.js  yarış, teslimat, simit, yaya/araç yolları
 */
export { plan } from './town-terrain.js';

/** Korkuluk kesikleri: {x0,x1,z0,z1,y}. Merdiven başları, rampa uçları, kalkış dudakları ve dama açılan geçitler. */
function openings(houses) {
  const out = [], put = (x0, x1, z0, z1, y) => out.push({ x0, x1, z0, z1, y });
  for (const s of STAIRS) { const w = s.w / 2 + (s.slot ? 0 : 0.34); s.yaw ? put(s.x, s.x, s.z - w, s.z + w, s.y) : put(s.x - w, s.x + w, s.z, s.z, s.y); if (s.yaw) put(s.bottom.x, s.bottom.x, s.z - w, s.z + w, s.yb); }
  for (const r of RAMPS) { const x = r.xHigh + Math.sign(r.xLow - r.xHigh) * 3.6; put(Math.min(x, r.xHigh), Math.max(x, r.xHigh), r.z0 - 0.2, r.z1 + 0.2, r.yHigh); } // rampanın başında kot farkı yarım metreden az: sokak yola açılır
  for (const t of TRANSFERS) if (!t.yaw) put(t.at[0] - 1.9, t.at[0] + 1.9, t.at[1] - 0.5, t.at[1] + 0.5, t.y);
  for (const h of houses) if (h.flat || h.roof === 'flat') if (h.floors === 2 && !h.yaw) { const z = h.z - h.d / 2; put(h.x - h.w / 2 + 1, h.x + h.w / 2 - 1, z - 1, z, LEVEL[h.k + 1]); }
  return out;
}

/** Kasaba 64 m yerine 2x4 (ağır) ve 2x2 (hafif malzeme) büyük parçaya bölünür: çizim çağrısı üçte bire iner. */
const HEAVY = new Set(['stoneWall', 'plaster', 'cobble', 'marble', 'roofTile']);
function coarse(batch, run) {
  const own = batch._bin; batch._bin = (mat, x, z, noShadow) => own.call(batch, mat, x < -4 ? -60 : 60, HEAVY.has(mat) ? (z < -56 ? -90 : z < 20 ? -30 : z < 96 ? 60 : 140) : z < 20 ? -30 : 60, noShadow);
  try { return run(); } finally { delete batch._bin; }
}

export const build = ctx => coarse(ctx.batch, () => raise(ctx));
function raise(ctx) {
  const { ground, kit } = ctx, M = createMasonry(ctx), houses = planHouses(), cuts = openings(houses);
  M.terraces(cuts); M.ramps(cuts); M.stairs();
  for (const q of houses) { const h = q.side ? { ...q, w: q.d, d: q.w } : q; kit.house(h.flat ? { ...h, parapet: 0, props: false, balcony: false, cumba: false, seed: h.seed ?? Math.abs(Math.round(h.x * 3 + h.z)) } : { seed: 5, ...h }); }
  for (const t of TRANSFERS) {
    if (t.kicker) kit.kicker({ x: t.at[0], y: t.y, z: t.at[1] - t.kicker.d / 2, w: 2.4, d: t.kicker.d, h: t.kicker.h, yaw: 0, curve: 0.5 });
    if (t.wedge) M.wedge({ x: t.at[0], z: t.wedge.z, y: ground.terrainY(t.at[0], t.wedge.z + t.wedge.len), h: t.wedge.h, len: t.wedge.len, w: t.wedge.w || 4 });
  }
  const live = decorate(ctx, M, houses);
  M.roads(); // en son: şerit yüksekliği rampalar dahil gerçek zeminden okunur
  return { ...routes(ground), transfers: exportTransfers(ground), update: live.update };
}

/** Kalkış/iniş kutularını dünyadaki gerçek yüzey kotlarıyla dışa verir. */
function exportTransfers(ground) {
  return TRANSFERS.map(t => {
    const yaw = t.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw), lip = t.y + (t.kicker?.h || 0);
    const x = t.at[0] - s * 0.5, z = t.at[1] - c * 0.5, y = ground.height(x, z, lip + 0.4), to = t.to;
    return { id: t.id, name: t.name, desc: t.desc, difficulty: t.dif, reward: REWARD[t.dif], minSpeed: t.v, hop: !!t.hop, from: { x, y, z, yaw, w: t.kicker ? 2.6 : 3.4, d: 2.4 }, to: { x: to.x, y: ground.height(to.x, to.z, t.y + 1), z: to.z, yaw, w: to.w, d: to.d } };
  });
}
