import { coins, mark, t } from '../i18n/index.js';
import { h } from './dom.js';

/** Dünya verisi + kayıttan okunur görev bilgisi. Harita ve görev listesi aynı kaynağı kullanır. */
export const MEDAL_NAME = { gold: mark('Gold'), silver: mark('Silver'), bronze: mark('Bronze') };
const done = (ctx, id) => ctx.store.data.done[id];
export const best = (ctx, id) => ctx.store.data.best[id];
/** Aynı kimlik iki türde geçebilir (transfer "saatli", bölge "saatli"): göreve ve rekora hep bu kimlikle gidilir. kind: race | zone | transfer | delivery */
export const missionId = (ctx, kind, id) => (ctx.missions?.list || []).find(m => m.kind === kind && (m.src?.id === id || m.id === id))?.id ?? id;
export const zoneBest = (ctx, z) => best(ctx, missionId(ctx, 'zone', z.id));
export const isDone = (ctx, id) => !!done(ctx, id);
/** Teslimat görevi missions.list'ten gelir. */
export const deliveryMissions = ctx => (ctx.missions?.list || []).filter(m => m.kind === 'delivery');

export const MEDAL = ['', 'bronze', 'silver', 'gold'];
/** Madalya: dolu para ya da boş halka. m: 1 bronz, 2 gümüş, 3 altın. */
export const coin = (m, has) => h('i.para.' + MEDAL[m] + (has ? '.var' : ''), has ? { role: 'img', 'aria-label': t(MEDAL_NAME[MEDAL[m]]) } : { 'aria-hidden': 'true' });
/** Sıradaki bisiklet tek satırda. n: missions.piggy. */
export const wish = n => (!n ? '' : n.left > 0 ? t('{money} more for the {name}', { money: coins(n.left), name: n.name }) : n.level ? t('The {name} opens at level {n}', { name: n.name, n: n.level }) : t('You can afford the {name}', { name: n.name }));
/** Şehir ve dağ yedi bölgedir. */
export const REGIONS = [['yukari', mark('Upper Town')], ['cinar', mark('Old Town')], ['carsi', mark('Market and Harbour')], ['dag', mark('Mount Cresta')], ['park', mark('The Quarry')], ['macka', 'Maçka'], ['zeytin', mark('The Old Terraces')]];
export const region = p => (p.z < -140 ? 'dag' : p.z > -62 && p.x > 122 && p.x < 160 ? 'macka' : p.x > 145 ? 'park' : p.x < -150 ? 'zeytin' : p.z < -24 ? 'yukari' : p.z < 62 ? 'cinar' : 'carsi');

/** Haritaya konacak yerler: { kind, id, name, x, y, z, done, medal, data }. kind: hat (yarış) | meydan | mil (tek teker yolu) | gecis (transfer) | durak | koli (teslimat) | kapi */
export function places(ctx) {
  const w = ctx.world || {}, M = ctx.missions, out = [], medal = (kind, id) => (M?.list || []).find(m => m.id === missionId(ctx, kind, id))?.medal || 0, put = (kind, q, p, data, extra) => out.push({ kind, id: q.id, name: q.name, x: p.x, y: p.y, z: p.z, data, ...extra });
  for (const r of w.races || []) put('hat', r, r.points[0], r, { medal: medal('race', r.id) }); for (const z of w.scoreZones || []) { const m = medal('zone', z.id); put('meydan', z, z, z, { medal: m, done: m > 0 }); }
  for (const q of w.miles || []) { const m = medal('mile', q.id), L = (M?.list || []).find(i => i.id === q.id); if (L) put('mil', q, L, q, { medal: m, done: m > 0 }); }
  for (const s of w.shuttleStops || []) put('durak', s, s, s); for (const m of deliveryMissions(ctx)) put('koli', m, m, m); for (const q of w.transfers || []) put('gecis', q, q.from, q, { done: isDone(ctx, q.id) });
  for (const id of ['garage', 'shop']) if (w.places?.[id]) put('kapi', { id, name: w.places[id].name }, w.places[id]); return out;
}
