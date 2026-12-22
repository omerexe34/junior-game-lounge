import { h, icon, text, tl, num, clock } from './dom.js';
import { transferBase } from '../game/missions-econ.js';
import { best, isDone, raceMedal, zoneMedal, MEDALS, MEDAL_NAME, deliveryMissions, activeId, raceStart, missionId, zoneBest } from './worldinfo.js';

/** Görev listesi: yarış, transfer, puan bölgesi, teslimat, altın simit. */
export function createTasks(ctx) {
  const list = h('div.tasks.scroll'), sum = h('p.tasksum'), D = () => ctx.world || {};
  const start = (id, t = 'Başla') => { const on = activeId(ctx) === id; return ctx.btn('btn.yellow', on ? 'Sürüyor' : t, () => ctx.leave(() => { ctx.act('startMission', id); ctx.act('resume'); }), { disabled: on }); };
  const show = p => ctx.btn('btn', 'Haritada', () => ctx.open('map', p));
  const medals = (got, vals, fmt) => h('span.medals', null, [...MEDALS].reverse().map(m => { const has = got && MEDALS.indexOf(got) <= MEDALS.indexOf(m); return h('span.md.' + m + (has ? '.has' : ''), { title: MEDAL_NAME[m] }, icon('medal'), fmt(vals[m])); }));
  const task = (ic, name, desc, meta, buttons, done) => h('article.task' + (done ? '.done' : ''), null, h('span.tic', null, icon(done ? 'check' : ic)), h('div.tbody', null, h('h3', null, name), desc && h('p', null, desc), h('div.meta', null, meta)), h('div.pair', null, buttons));
  const empty = t => h('p.empty', null, t);

  const TABS = {
    race: ['Yarışlar', 'race', () => {
      const L = D().races || []; text(sum, `${L.filter(r => raceMedal(r, best(ctx, r.id)) === 'gold').length} / ${L.length} altın madalya`);
      return L.map(r => { const b = best(ctx, r.id), m = raceMedal(r, b), p = raceStart(r); return task('race', r.name, r.desc, [h('span', null, b != null ? 'En iyi ' + clock(b) : 'Henüz koşmadın'), medals(m, r.times, clock)], [show({ id: r.id, x: p.x, z: p.z }), start(missionId(ctx, 'race', r.id))], m === 'gold'); });
    }],
    transfer: ['Transferler', 'transfer', () => {
      const L = [...(D().transfers || [])].sort((a, b) => isDone(ctx, a.id) - isDone(ctx, b.id) || a.difficulty - b.difficulty), n = L.filter(t => isDone(ctx, t.id)).length; text(sum, `${n} / ${L.length} yapıldı`);
      return L.map(t => task('transfer', t.name, t.desc, [h('span.diff', { 'aria-label': 'Zorluk ' + t.difficulty }, [1, 2, 3, 4, 5].map(i => h('i' + (i <= t.difficulty ? '.on' : '')))), h('span', null, isDone(ctx, t.id) ? 'Ödül alındı' : 'Ödül ' + tl(transferBase(t))), t.minSpeed && h('span', null, `en az ${Math.round(t.minSpeed * 3.6)} km/sa`)], [show({ id: t.id, x: t.from.x, z: t.from.z }), start(missionId(ctx, 'transfer', t.id), 'Hedef yap')], isDone(ctx, t.id)));
    }],
    score: ['Puan', 'star', () => {
      const L = D().scoreZones || []; text(sum, `${L.filter(z => zoneMedal(z, zoneBest(ctx, z))).length} / ${L.length} bölgede madalya`);
      return L.map(z => { const b = zoneBest(ctx, z), m = zoneMedal(z, b); return task('star', z.name, z.desc, [h('span', null, b != null ? 'En iyi ' + num(b) : 'Henüz denemedin'), medals(m, z.target, num)], [show({ id: z.id, x: z.x, z: z.z }), start(missionId(ctx, 'zone', z.id))], m === 'gold'); });
    }],
    delivery: ['Teslimat', 'box', () => {
      text(sum, `${num(ctx.store.data.stats.deliveries)} teslimat, ${num(ctx.store.data.stats.simitSold)} simit`);
      return deliveryMissions(ctx).map(m => task('box', m.name, m.desc, [h('span', null, best(ctx, m.id) != null ? 'En iyi kazanç ' + tl(best(ctx, m.id)) : 'Bahşiş hıza ve temiz sürüşe göre')], [show({ id: m.id, x: m.x, z: m.z }), start(m.id)]));
    }],
    simit: ['Altın simit', 'simit', () => {
      const n = ctx.store.data.found.length, T = (D().simit || []).length; text(sum, `${n} / ${T} bulundu`);
      return [h('div.simits', { role: 'img', 'aria-label': `${T} simitten ${n} tanesi bulundu` }, Array.from({ length: T }, (_, i) => h('span' + (ctx.store.data.found.includes(i) ? '.has' : ''), null, icon('simit')))), empty(n < T ? 'Çatılara, teraslara, merdiven altlarına bak.' : 'Hepsini buldun. Helal olsun.')];
    }],
    goals: ['Hedefler', 'medal', () => {
      const L = ctx.missions?.milestones?.() || []; text(sum, `${L.filter(m => m.done).length} / ${L.length} tamam`);
      return [...L].sort((a, b) => a.done - b.done || b.k - a.k).map(m => task('medal', m.name, m.desc, [h('span', null, m.done ? 'Ödül alındı' : 'Ödül ' + tl(m.reward)), !m.done && h('span.bar', { role: 'img', 'aria-label': `Yüzde ${Math.round(m.k * 100)}` }, h('i', { style: `width:${m.k * 100}%` }))], [], m.done));
    }],
  };
  const keys = Object.keys(TABS); let tab = 'race';
  const tabs = keys.map(k => ctx.btn('tab', [icon(TABS[k][1]), h('span', null, TABS[k][0])], () => show2(k), { role: 'tab' }));
  function show2(k) { tab = k; tabs.forEach((b, i) => b.setAttribute('aria-selected', keys[i] === k)); tabs[keys.indexOf(k)].scrollIntoView({ block: 'nearest', inline: 'center' }); const L = TABS[k][2](); list.replaceChildren(...(L.length ? L : [empty('Burada henüz bir şey yok.')])); list.scrollTop = 0; }
  const el = ctx.frame('missions', 'Görevler', 'list', h('div.fill', null, h('div.tabs.scroll', { role: 'tablist' }, tabs), sum, list));
  return { el, open(k) { show2(TABS[k] ? k : tab); } };
}
