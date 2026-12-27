import { coins, num, t, time, tn } from '../i18n/index.js';
import { h, text } from './dom.js';
import { photo } from './foto.js';
import { profile, lineLength } from './pafta.js';
import { createPiece } from './parca.js';
import { statRows } from '../game/store.js';
import { linePay, transferBase, ZONE_PAY } from '../game/missions-econ.js';
import { best, coin, deliveryMissions, isDone, MEDAL, MEDAL_NAME, missionId, region, REGIONS } from './worldinfo.js';

/**
 * Görevler: solda altı iş, sağda seçilenin resmi, bilgisi ve oraya götüren tek düğme, altta aynı işin ötekileri.
 * Elli transfer elli satır değildir: altı bölgeye ayrılır, bölgenin haritasında dokunulan seçilir.
 */
export function createTasks(ctx) {
  const W = () => ctx.world || {}, D = () => ctx.store.data, whole = v => time(v, Number.isInteger(v) ? 0 : 1), sel = {}, dec = v => num(Math.round(v * 10) / 10); let kind = 'hat';
  const go = (label, fn) => ctx.btn('btn.yellow', label, () => ctx.ride(fn), { 'data-focus': true }), start = id => ctx.act('startMission', id);
  const line = s => s && h('p', null, s), left = (l, f) => l.filter(i => !f(i)).length;
  /** Üç derece: alınanlar dolu, alınmayanlar kendi renginde boş halka. */
  const steps = (medal, vals, fmt) => h('div.gderece', null, [3, 2, 1].map(m => h('span' + (medal >= m ? '.var' : ''), null, coin(m, medal >= m), fmt(vals[MEDAL[m]]))));
  /** Sıradaki derecenin parası: alınmışın üstüne ödenecek fark (missions-econ.js medalPay). */
  const prize = (medal, pay) => (medal > 2 ? t('All medals won') : medal ? t('{medal}: {value}', { medal: t(MEDAL_NAME[MEDAL[medal + 1]]), value: coins(pay(medal + 1)) }) : t('First time: {money}', { money: coins(pay(1)) }));

  const lines = {
    name: t('Races'), items: () => (ctx.missions?.lines || []).map(l => ({ id: l.id, name: t(l.name), pic: l.id, medal: l.item.medal, l })), first: () => ctx.missions?.nextLine?.()?.id,
    facts({ l, medal }) {
      const b = best(ctx, l.id), n = ctx.missions?.rides?.(l.id) || 0, S = l.item.src;
      return [h('div', { svg: profile(l.id, 280, 46) }), line(t('{m} m down, {n} m long', { m: l.drop, n: num(lineLength(l.id)) })), steps(medal, S.times, whole), line(b == null ? prize(0, () => linePay(0, 0, 0).money) : t('Your best: {best}', { best: time(b) })), b != null && medal < 3 && line(prize(Math.max(1, medal), m => linePay(m, medal, n, S.times.gold).bonus)), go(t('To the top'), () => ctx.act('lift', l.id))];
    },
  };
  const zones = {
    name: t('Trick jams'), items: () => (W().scoreZones || []).map(z => { const id = missionId(ctx, 'zone', z.id), m = (ctx.missions?.list || []).find(q => q.id === id); return { id, name: t(z.name), pic: 'm_' + z.id, medal: m?.medal || 0, z }; }),
    facts({ id, z, medal }) { const b = best(ctx, id); return [line(t('Most points in 60 seconds')), steps(medal, z.target, num), line(b == null ? '' : t('Your best: {best}', { best: num(b) })), line(prize(medal, m => ZONE_PAY.money[m] - ZONE_PAY.money[medal])), go(t('Go there'), () => start(id))]; },
  };
  const metres = v => t('{m} m', { m: num(v) }), miles = {
    name: t('Wheelie miles'), items: () => (ctx.missions?.list || []).filter(q => q.kind === 'mile').map(q => ({ id: q.id, name: t(q.name), pic: q.id, medal: q.medal, q })),
    facts({ id, q, medal }) { const b = best(ctx, id); return [line(t('Front wheel up at the line, then as far as you can')), steps(medal, q.src.target, metres), line(b == null ? '' : t('Your best: {best}', { best: metres(b) })), line(prize(medal, m => ZONE_PAY.money[m] - ZONE_PAY.money[medal])), go(t('Go there'), () => start(id))]; },
  };
  const transfers = {
    name: t('Transfers'), regions: true, all: () => W().transfers || [], done: q => isDone(ctx, q.id), at: q => q.from,
    facts(q) { const ok = isDone(ctx, q.id); return [line(t(q.desc)), line(t('{gap} m gap, {m} m down', { gap: dec(Math.hypot(q.to.x - q.from.x, q.to.z - q.from.z)), m: dec(q.from.y - q.to.y) })), q.minSpeed && line(t('Hit it at {n} km/h or faster', { n: Math.round(q.minSpeed * 3.6) })), line(ok ? t('Landed') : t('First time: {money}', { money: coins(transferBase(q)) })), go(t('Go there'), () => ctx.act('gotoTransfer', missionId(ctx, 'transfer', q.id)))]; },
  };
  const golden = { name: t('Gold cogs'), all: () => W().simit || [], done: (_, i) => D().found.includes(i), at: s => s };
  const KINDS = { hat: lines, meydan: zones, mil: miles, transfer: transfers, teslimat: { name: t('Deliveries') }, altin: golden, hedef: { name: t('Goals') } };
  const goals = () => ctx.missions?.milestones?.() || [], part = (n, all) => `${n}/${all}`;
  /** Adın yanındaki sayı. */
  const count = k => {
    const K = KINDS[k]; if (K.items) { const l = K.items(); return part(l.filter(i => i.medal).length, l.length); }
    if (K.all) { const l = K.all(); return part(l.filter(K.done).length, l.length); } if (k === 'hedef') return part(goals().filter(g => g.done).length, goals().length); const n = D().stats.deliveries; return n ? num(n) : '';
  };

  const names = h('nav.gsol', { role: 'tablist' }), pic = h('div.gresim'), title = h('h3'), facts = h('div.gbilgi'), strip = h('div.gserit'), one = h('div.gbir', null, pic, h('div.gyan', null, title, facts), strip), list = h('div.gliste.scroll'), piece = createPiece();
  const tabs = Object.keys(KINDS).map(k => { const b = ctx.btn('gad', [h('b', null, KINDS[k].name), h('span')], () => show(k), { role: 'tab' }); b._k = k; return b; }); names.append(...tabs);
  piece.el.addEventListener('click', e => { const m = piece.pick(e); if (m && kind === 'transfer') { sel.transfer = m.t.id; ctx.sfx('click'); paint(); } });

  function paint() {
    const K = KINDS[kind]; for (const b of tabs) { b.setAttribute('aria-selected', b._k === kind); text(b.lastChild, count(b._k)); }
    one.hidden = kind === 'hedef'; list.hidden = !one.hidden; strip.replaceChildren(); let map = null;
    if (kind === 'hedef') return paintGoals();
    if (K.items) {
      const l = K.items().sort((a, b) => (a.medal === 3) - (b.medal === 3)), it = l.find(i => i.id === sel[kind]) || l.find(i => i.id === K.first?.()) || l[0]; if (!it) return;
      text(title, it.name); pic.replaceChildren(photo(it.pic)); facts.replaceChildren(...K.facts(it).filter(Boolean));
      strip.append(...l.map(i => ctx.btn('gkare', [photo(i.pic), i.medal ? coin(i.medal, true) : null], () => { sel[kind] = i.id; paint(); }, { 'aria-label': i.name, 'aria-pressed': i === it })));
    } else if (kind === 'transfer') {
      const all = K.all(), it = all.find(q => q.id === sel.transfer) || [...all].sort((a, b) => K.done(a) - K.done(b) || a.difficulty - b.difficulty)[0]; if (!it) return; const R = region(it.from), here = all.filter(q => region(q.from) === R), xs = here.map(q => q.from.x), zs = here.map(q => q.from.z);
      text(title, t(it.name)); pic.replaceChildren(piece.el); facts.replaceChildren(...K.facts(it).filter(Boolean)); map = { box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], marks: here.map(q => ({ x: q.from.x, z: q.from.z, kind: 'gecis', done: K.done(q), on: q === it, t: q })) };
      paintRegions(all, K, R, r => { const l = all.filter(q => region(q.from) === r); sel.transfer = (l.filter(q => !K.done(q)).sort((a, b) => a.difficulty - b.difficulty)[0] || l[0]).id; paint(); });
    } else if (kind === 'altin') {
      const all = K.all(), n = left(all, q => K.done(q, all.indexOf(q))); text(title, n ? tn('{n} cog left|{n} cogs left', n) : t('You have them all')); pic.replaceChildren(photo('disli'));
      facts.replaceChildren(line(n ? t('Look on roofs, on terraces and under the stairs') : tn('You found {n} cog|You found all {n} cogs', all.length))); paintRegions(all, K, null);
    } else {
      const m = deliveryMissions(ctx)[0], b = m && best(ctx, m.id), doors = W().deliveries || []; if (!m) return; text(title, t(m.name)); pic.replaceChildren(piece.el);
      facts.replaceChildren(...[line(t(m.desc)), line(b != null ? t('Your best pay: {money}', { money: coins(b) }) : t('Ride fast for a tip')), go(t('Go there'), () => start(m.id))].filter(Boolean));
      map = { box: [-115, -70, 80, 150], marks: [...doors.map(d => ({ x: d.x, z: d.z, kind: 'gecis' })), { x: m.x, z: m.z, kind: 'koli', on: true }] };
    }
    if (map) piece.draw(map);
  }
  /** Altı bölge: ad ve sayı. pick verilirse düğmedir. */
  function paintRegions(all, K, on, pick) {
    for (const [id, name] of REGIONS) {
      const l = all.map((q, i) => [q, i]).filter(([q]) => region(K.at(q)) === id); if (!l.length) continue; const body = [h('b', null, t(name)), h('span', null, part(l.filter(([q, i]) => K.done(q, i)).length, l.length))];
      strip.append(pick ? ctx.btn('gbolge', body, () => pick(id), { 'aria-pressed': id === on }) : h('div.gbolge', null, body));
    }
  }
  function paintGoals() {
    const l = goals().sort((a, b) => a.done - b.done || b.k - a.k);
    list.replaceChildren(h('ul.ghedef', null, l.map(g => h('li' + (g.done ? '.bitti' : ''), null, h('b', null, t(g.name)), g.done ? h('em', null, t('Done|goal')) : h('i', { style: `--k:${g.k.toFixed(3)}` }), !g.done && h('strong', null, coins(g.reward))))),
      h('dl.gdefter', null, statRows(D()).map(r => h('div', null, h('dt', null, r.label), h('dd', null, r.value))))); list.scrollTop = 0;
  }
  function show(k) { kind = k; paint(); }
  return { el: ctx.page('gorev', t('Challenges'), h('div.ggovde', null, names, one, list)), open(k) { show(KINDS[k] ? k : kind); }, resize: paint };
}
