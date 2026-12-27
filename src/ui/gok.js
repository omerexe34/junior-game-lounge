import { t } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { backdrop } from './zemin.js';

/** Günün dört anı: sa, duran saat. Ayarlar da bunu kullanır. */
export const DAY = [[8, t('Morning')], [13, t('Noon')], [19, t('Evening')], [22, t('Night')]], partOf = q => (q > 5 && q < 11 ? 8 : q >= 11 && q < 17 ? 13 : q >= 17 && q < 20.5 ? 19 : 22);
const TIMES = [...DAY, ['run', t('Clock runs')]], SKIES = [['auto', t('Changing|weather')], ['dry', t('Dry|weather')], ['rain', t('Rain')]], name = (list, v) => list.find(o => o[0] === v)?.[1] || '';
/** Odanın göğü tek satırda: "Akşam, yağmur". */
export const skyText = s => (s ? [name(TIMES, s.hold ? partOf(s.hour) : 'run'), name(SKIES, s.rain)].join(' · ') : '');

/** Odanın saati ve havası. Yalnız odanın sahibi açar (ui/online.js, ayarlar); seçtiği an herkesin göğü değişir. */
export function createSky(ctx) {
  const said = h('p.uyari', { 'aria-live': 'polite' }), row = (label, list, now, pick) => { const bs = list.map(([v, word]) => ctx.btn('seg', word, () => { text(said, ''); ctx.net?.setSky(pick(v)); })); return { el: h('div.sat', null, h('div.sad', null, h('b', null, label)), h('div.segs', { role: 'group', 'aria-label': label }, bs)), draw: s => bs.forEach((b, i) => b.setAttribute('aria-pressed', now(s) === list[i][0])) }; };
  const day = row(t('Time of day'), TIMES, s => (s.hold ? partOf(s.hour) : 'run'), v => (v === 'run' ? { run: true } : { hour: v })), rain = row(t('Weather'), SKIES, s => s.rain, v => ({ rain: v }));
  const el = ctx.page('gok', t('Time and weather'), h('div.scroll', null, day.el, rain.el, h('p', null, t('Everybody in the room rides under this sky.')), said)), see = backdrop(el);
  function draw() { if (el.hidden) return; const s = ctx.net?.sky; if (!s?.mine) return ctx.back(); day.draw(s); rain.draw(s); }
  ctx.bus.on('net', e => {
    if (e.what === 'no' && e.to === 'sky') text(said, sentence(e.why, e.more)); if (e.what === 'sky' || e.what === 'owner' || e.what === 'room') draw();
    if (e.what === 'sky' && !ctx.net.sky?.mine) ctx.toast({ text: skyText(ctx.net.sky), sub: t('The owner of the room changed the sky') }); if (e.what === 'owner' && e.mine) ctx.toast({ text: t('The room is yours now'), sub: t('You choose the time and the weather') });
  });
  return { el, open() { see(); draw(); } };
}
