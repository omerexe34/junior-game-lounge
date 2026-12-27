import { PRICE, SKILLS, TOP, gain, skillById } from '../data/skills.js';
import { deriveStats, worn } from '../data/catalog.js';
import { SIDE } from '../game/assist-fly.js';
import { hopHeight } from '../game/physics.js';
import { levelAt } from '../game/wheelie.js';
import { coins, num, pct, t } from '../i18n/index.js';
import { cls, h, replay, text } from './dom.js';
import { ilerle } from './oge.js';

const HANDS = { kolay: 1, normal: 0.4, pro: 0 }, SURE = 800; // düzeyin uçuş yardımı (assist.js LEVELS.fly); ms: alımdan sonra Öğren bu kadar dinlenir, çift dokunuş sıradakini de almasın
/** Basamağın oyundaki gerçek sayısı, birimiyle: oyuncunun yardım düzeyi ve şimdiki bisikletiyle. */
export function figure(id, k, { level, loadout }) {
  const g = gain(id, k); if (id === 'wheelie') return t('{n} s', { n: num(Math.round(levelAt(level, k).stay)) }); if (id === 'stoppie') return t('{n} m', { n: num(Math.round(10.6 * (1 + g))) }); // 30 km/sa ile, ölçülmüş
  if (id === 'hop') return t('{n} cm', { n: num(Math.round(hopHeight(deriveStats(loadout), worn(loadout, 'bike').geo, k) * 100)) }); if (id === 'transfer') { const w = HANDS[level] ? HANDS[level] * (1 + g) : 0.35 * g; return t('{n}°', { n: num(Math.atan(SIDE * w) * 57.2958, HANDS[level] === 1 ? 0 : 1) }); }
  return id === 'landing' ? t('{n}°', { n: num(Math.round(13 * (1 + g))) }) : pct(g);
}

/**
 * Garajın beceri rafı (data/skills.js): altı satır, her birinde beş basamak ve sıradakinin fiyatı; künyede sıradaki basamağın getirdiği, onu dolduran iş ve ne kadar dolduğu. Sahnede sürücü seçilen işi yapar (showroom.js, beceri-poz.js).
 * Panoyu, künyeyi ve düğmelerin yerini garaj verir (garaj.js); burası yalnız içlerini doldurur.
 */
export function createSkillShelf(ctx, { items, acts, title, lead, more, chart }) {
  const S = () => ctx.store, work = h('span'), bar = ilerle(), row = h('div.cubuk', null, work, bar.el); let sel = SKILLS[0].id, fresh = false, wait = 0; // fresh: seçilen az önce öğrenildi, denemeye çağrılır; wait: bu ana dek alınmaz
  const show = () => ctx.act('focus', 'beceri-' + sel);
  /** Beş basamak: öğrenilenler dolu, sıradaki sürerken dolduğu kadar. */
  const steps = q => h('span.basamaklar', { 'aria-hidden': 'true' }, Array.from({ length: TOP }, (_, i) => h('i', null, h('i', { style: `transform:scaleY(${i < q.level ? 1 : i === q.level ? q.done.toFixed(3) : 0})` }))));
  function shelf(s) {
    const q = S().lesson(s.id), b = ctx.btn('beceri', [h('b', null, t(s.name)), steps(q), q.top ? h('span.senin', null, t('Learned')) : h('span.fiyat' + (q.ok ? '' : '.az'), null, num(q.cost))],
      () => { const same = sel === s.id; sel = s.id; fresh = false; if (!same) show(); draw(); }, { role: 'option', 'aria-selected': s.id === sel, 'aria-label': `${t(s.name)}, ${t('Level {n}', { n: num(q.level) })}` }); b._id = s.id; return b;
  }
  function draw() {
    const D = S().data, s = skillById[sel], q = S().lesson(sel), to = Math.min(TOP, q.level + 1), had = items.contains(document.activeElement), who = { level: HANDS[D.settings.assist] === undefined ? 'kolay' : D.settings.assist, loadout: D.loadout }, what = t(s.next, { n: figure(sel, to, who) }), full = PRICE[q.level] || 0, off = !q.top && q.cost < full;
    const at = Math.floor(q.at), need = q.need; items.replaceChildren(...SKILLS.map(shelf)); if (had && !ctx.touch) items.querySelector('[aria-selected=true]').focus();
    text(title, t(s.name)); text(lead, q.top ? what : t('Level {n}: {what}, now {was}', { n: num(to), what, was: figure(sel, q.level, who) })); text(more, fresh || q.top ? t(s.hint) : off ? t('Practice took {money} off', { money: coins(full - q.cost) }) : t('Practice makes it cheaper, a full bar is free')); lead.hidden = more.hidden = false;
    text(work, `${t(s.learn)}, ${s.unit ? t('{n} / {of} m', { n: num(at), of: num(need) }) : `${num(at)} / ${num(need)}`}`); bar.set(q.done); chart.replaceChildren(row); chart.hidden = q.top;
    const price = () => h('span.fiyat', null, off && h('s', null, num(full)), coins(q.cost)), short = !q.top && !q.ok && !fresh, go = fresh && ctx.btn('ok', h('b', null, t('Try it')), () => ctx.ride(() => ctx.toast({ text: t(s.name), sub: t(s.hint) })), { 'data-focus': true });
    // Alınınca Öğren'in yerine Dene gelir, sıradaki basamak öbür yana geçer ve bir an dinlenir
    const buy = q.ok && !q.top && (fresh ? ctx.btn('btn', t('Learn, {money}', { money: coins(q.cost) }), take) : ctx.btn('ok', [h('b', null, t('Learn')), price()], take, { 'data-focus': true }));
    acts.replaceChildren(...[short && h('p.eksik', null, t('You need {money} more', { money: coins(q.cost - D.money) })), short && ctx.btn('btn', t('Get coins'), () => ctx.open('coins')), go, buy].filter(Boolean)); cls(acts, 'cift', buy && go);
  }
  function take() { if (performance.now() < wait) return; if (!S().learn(sel)) { ctx.sfx('error'); replay(acts, 'shake'); return; } wait = performance.now() + SURE; ctx.sfx('buy'); ctx.buzz(25); fresh = true; draw(); }
  return {
    /** Seçili becerinin sahnedeki adı. */ get scene() { return 'beceri-' + sel; },
    draw() { cls(items, 'beceriler', true); items.setAttribute('role', 'listbox'); draw(); }, leave() { fresh = false; cls(items, 'beceriler', false); },
  };
}
