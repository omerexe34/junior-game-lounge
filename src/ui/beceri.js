import { SKILLS, TOP, gain, skillById } from '../data/skills.js';
import { coins, num, pct, t } from '../i18n/index.js';
import { cls, h, replay, text } from './dom.js';
import { ilerle } from './oge.js';

/**
 * Garajın beceri rafı (data/skills.js): altı satır, her birinde beş basamak ve sıradakinin fiyatı; künyede sıradaki basamağın getirdiği, onu dolduran iş ve ne kadar dolduğu.
 * Panoyu, künyeyi ve düğmelerin yerini garaj verir (garaj.js); burası yalnız içlerini doldurur.
 */
export function createSkillShelf(ctx, { items, acts, title, lead, more, chart }) {
  const S = () => ctx.store, work = h('span'), bar = ilerle(), row = h('div.cubuk', null, work, bar.el); let sel = SKILLS[0].id, fresh = false; // fresh: seçilen az önce öğrenildi, denemeye çağrılır
  /** Beş basamak: öğrenilenler dolu, sıradaki sürerken dolduğu kadar. */
  const steps = q => h('span.basamaklar', { 'aria-hidden': 'true' }, Array.from({ length: TOP }, (_, i) => h('i', null, h('i', { style: `transform:scaleY(${i < q.level ? 1 : i === q.level ? q.done.toFixed(3) : 0})` }))));
  function shelf(s) {
    const q = S().lesson(s.id); return ctx.btn('beceri', [h('b', null, t(s.name)), steps(q), q.top ? h('span.senin', null, t('Learned')) : h('span.fiyat' + (q.ok ? '' : '.az'), null, num(q.cost))],
      () => { sel = s.id; fresh = false; draw(); }, { role: 'option', 'aria-selected': s.id === sel, 'aria-label': `${t(s.name)}, ${t('Level {n}', { n: num(q.level) })}` });
  }
  function draw() {
    const s = skillById[sel], q = S().lesson(sel), count = n => (s.unit ? t('{n} m', { n: num(Math.floor(n)) }) : num(Math.floor(n))), to = Math.min(TOP, q.level + 1), had = items.contains(document.activeElement);
    items.replaceChildren(...SKILLS.map(shelf)); if (had && !ctx.touch) items.querySelector('[aria-selected=true]').focus();
    text(title, t(s.name)); text(lead, t('Level {n}: {what}', { n: num(to), what: t(s.next, { n: pct(gain(sel, to)) }) })); text(more, fresh || q.level ? t(s.hint) : t('Practice makes it cheaper, a full bar is free')); lead.hidden = more.hidden = false;
    text(work, `${t(s.learn)}, ${count(q.at)} / ${count(q.need)}`); bar.set(q.done); chart.replaceChildren(row); chart.hidden = q.top;
    const short = !q.top && !q.ok && !fresh, go = fresh && ctx.btn('ok', h('b', null, t('Try it')), () => ctx.ride(() => ctx.toast({ text: t(s.name), sub: t(s.hint) })), { 'data-focus': true });
    const buy = q.ok && (fresh ? ctx.btn('btn', t('Learn, {money}', { money: coins(q.cost) }), take) : ctx.btn('ok', [h('b', null, t('Learn')), h('span.fiyat', null, coins(q.cost))], take, { 'data-focus': true }));
    acts.replaceChildren(...[short && h('p.eksik', null, t('You need {money} more', { money: coins(q.cost - S().data.money) })), short && ctx.btn('btn', t('Get coins'), () => ctx.open('coins')), buy, go].filter(Boolean)); cls(acts, 'cift', buy && go);
  }
  function take() { if (!S().learn(sel)) { ctx.sfx('error'); replay(acts, 'shake'); return; } ctx.sfx('buy'); ctx.buzz(25); fresh = true; draw(); }
  return { draw() { cls(items, 'beceriler', true); items.setAttribute('role', 'listbox'); draw(); }, leave() { fresh = false; cls(items, 'beceriler', false); } };
}
