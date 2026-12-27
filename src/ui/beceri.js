import { SKILLS, TOP, gain, skillById } from '../data/skills.js';
import { coins, num, pct, t } from '../i18n/index.js';
import { cls, h, replay, text } from './dom.js';

/**
 * Garajın beceri rafı (data/skills.js): altı satır, her birinde beş basamak ve sıradakinin fiyatı; künyede sıradaki basamağın getirdiği, onu dolduran iş ve ne kadar dolduğu.
 * Panoyu, künyeyi ve düğmelerin yerini garaj verir (garaj.js); burası yalnız içlerini doldurur. board: { items, acts, title, desc, note, chart, bar: { name, now, gap } }
 */
export function createSkillShelf(ctx, { items, acts, title, desc, note, chart, bar }) {
  let sel = SKILLS[0].id, fresh = ''; const S = () => ctx.store; // fresh: az önce öğrenilen, denemeye çağrılır
  /** Beş basamak: öğrenilenler dolu, sıradaki sürerken dolduğu kadar. */
  const steps = q => h('span.basamaklar', { 'aria-hidden': 'true' }, Array.from({ length: TOP }, (_, i) => h('i', null, h('i', { style: `transform:scaleY(${i < q.level ? 1 : i === q.level ? q.done.toFixed(3) : 0})` }))));
  function row(s) {
    const q = S().lesson(s.id), level = t('Level {n}', { n: num(q.level) });
    return ctx.btn('beceri', [h('b', null, t(s.name)), steps(q), q.top ? h('span.senin', null, t('Learned')) : h('span.fiyat' + (q.ok ? '' : '.az'), null, coins(q.cost))], () => { sel = s.id; fresh = ''; draw(); }, { role: 'option', 'aria-selected': s.id === sel, 'aria-label': `${t(s.name)}, ${level}` });
  }
  function draw() {
    const s = skillById[sel], q = S().lesson(sel), unit = n => (s.unit ? t('{n} m', { n: num(Math.floor(n)) }) : num(Math.floor(n))), to = Math.min(TOP, q.level + 1);
    items.replaceChildren(...SKILLS.map(row)); text(title, t(s.name)); text(desc, t('Level {n}: {what}', { n: num(to), what: t(s.next, { n: pct(gain(sel, to)) }) })); desc.hidden = false;
    text(note, fresh || q.level ? t(s.hint) : t('Practice makes it cheaper, a full bar is free')); note.hidden = false;
    chart.hidden = q.top; for (const c of chart.children) c.hidden = c !== chart.firstChild; text(bar.name, `${t(s.learn)}, ${unit(q.at)} / ${unit(q.need)}`); bar.now.style.transform = `scaleX(${q.done.toFixed(3)})`; bar.gap.style.transform = 'scaleX(0)';
    const short = !q.top && !q.ok, trial = fresh && ctx.btn('btn.yellow', t('Try it'), () => ctx.ride(() => ctx.toast({ text: t(s.name), sub: t(s.hint) })), { 'data-focus': true });
    acts.replaceChildren(...[short && !fresh && h('p.eksik', null, t('You need {money} more', { money: coins(q.cost - S().data.money) })), short && ctx.btn('btn', t('Get coins'), () => ctx.open('coins')), !q.top && q.ok && ctx.btn('btn' + (fresh ? '' : '.yellow'), t('Learn, {money}', { money: coins(q.cost) }), take, { 'data-focus': !fresh }), trial].filter(Boolean));
  }
  function take() { if (!S().learn(sel)) { ctx.sfx('error'); replay(acts, 'shake'); return; } ctx.sfx('buy'); ctx.buzz(25); fresh = sel; draw(); }
  return { draw: () => { cls(items, 'beceriler', true); items.setAttribute('role', 'listbox'); draw(); }, leave() { fresh = ''; cls(items, 'beceriler', false); } };
}
