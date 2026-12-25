import { ITEMS } from '../data/catalog.js';
import { h } from './dom.js';

/** Dünya verisi + kayıttan okunur görev bilgisi. Harita ve görev listesi aynı kaynağı kullanır. */
export const MEDALS = ['gold', 'silver', 'bronze'];
export const MEDAL_NAME = { gold: 'Altın', silver: 'Gümüş', bronze: 'Bronz' };
export const raceMedal = (r, t) => (t == null ? null : MEDALS.find(m => t <= r.times[m]) || null);
export const zoneMedal = (z, p) => (p == null ? null : MEDALS.find(m => p >= z.target[m]) || null);
const done = (ctx, id) => ctx.store.data.done[id];
export const best = (ctx, id) => ctx.store.data.best[id];
/** Aynı kimlik iki türde geçebilir (transfer "saatli", bölge "saatli"): göreve ve rekora hep bu kimlikle gidilir. kind: race | zone | transfer | delivery */
export const missionId = (ctx, kind, id) => (ctx.missions?.list || []).find(m => m.kind === kind && (m.src?.id === id || m.id === id))?.id ?? id;
export const zoneBest = (ctx, z) => best(ctx, missionId(ctx, 'zone', z.id));
export const isDone = (ctx, id) => !!done(ctx, id);
/** Teslimat görevi missions.list'ten gelir. */
export const deliveryMissions = ctx => (ctx.missions?.list || []).filter(m => m.kind === 'delivery');
export const activeId = ctx => { const a = ctx.missions?.active; return a ? a.id || a : null; };
/** Sipariş/yarış başlangıç noktası. */
export const raceStart = r => r.points[0];
/** Dağ parkurları; geri kalanı kasabanın merdiven hatlarıdır. */
export const isMountain = r => /^dag_/.test(r.id);

export const MEDAL = ['', 'bronze', 'silver', 'gold'];
/** Madalya: dolu para ya da boş halka. m: 1 bronz, 2 gümüş, 3 altın. */
export const coin = (m, has) => h('i.para.' + MEDAL[m] + (has ? '.var' : ''), has ? { role: 'img', 'aria-label': MEDAL_NAME[MEDAL[m]] } : { 'aria-hidden': 'true' });
/** Kasaba ve dağ altı bölgedir. */
export const REGIONS = [['yukari', 'Yukarı Mahalle'], ['cinar', 'Çınaraltı'], ['carsi', 'Çarşı, Liman'], ['dag', 'Sarıkız Dağı'], ['park', 'Bike park'], ['zeytin', 'Zeytinlik']];
export const region = p => (p.z < -140 ? 'dag' : p.x > 145 ? 'park' : p.x < -150 ? 'zeytin' : p.z < -24 ? 'yukari' : p.z < 62 ? 'cinar' : 'carsi');

/** Haritaya konacak noktalar: {type,id,name,x,y,z,done,data} */
export function mapPoints(ctx) {
  const w = ctx.world || {}, out = [];
  for (const t of w.transfers || []) out.push({ type: 'transfer', id: t.id, name: t.name, x: t.from.x, y: t.from.y, z: t.from.z, done: isDone(ctx, t.id),
    data: t });
  for (const z of w.scoreZones || []) out.push({ type: 'score', id: z.id, name: z.name, x: z.x, y: z.y, z: z.z, done: !!zoneMedal(z, zoneBest(ctx, z)),
    data: z });
  for (const r of w.races || []) {
    const p = raceStart(r); out.push({ type: 'race', id: r.id, name: r.name, x: p.x, y: p.y, z: p.z, done: !!raceMedal(r, best(ctx, r.id)), data: r });
  }
  for (const s of w.shuttleStops || []) out.push({ type: 'shuttle', id: s.id, name: s.name, x: s.x, y: s.y, z: s.z, data: s });
  for (const m of deliveryMissions(ctx)) out.push({ type: 'cafe', id: m.id, name: m.name, x: m.x, y: m.y, z: m.z, data: m });
  for (const k of ['garage', 'shop']) {
    const p = w.places?.[k]; if (p) out.push({ type: k, id: k, name: p.name || { garage: 'Garaj', shop: 'Dükkân' }[k], x: p.x, y: p.y, z: p.z, data: p });
  }
  return out;
}
/** Verilen seviyede açılan ürün adları. */
export const unlocksAt = level => ITEMS.filter(i => i.level === level).map(i => i.name);
