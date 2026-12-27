import { coins, t } from '../i18n/index.js';
import { h } from './dom.js';
import { sigdir } from './oge.js';

/** İki telefonda birden ilerlenmiş: tek soru, iki kart. Her birinde para ve sürüş süresi; dokunulan kalır. Geri dönen oyuncuya bu açılışta bir daha sorulmaz, iki kayıt da durur. */
export function createSavePick(ctx) {
  let later = false; const two = h('div.ikikayit'), el = h('section.screen.kayitsec', { role: 'dialog', 'aria-label': t('Which progress do you want to keep?') }, h('div.ksoru', null, h('h2', null, t('Which progress do you want to keep?')), h('p', null, t('You have ridden on two phones. The other one is replaced.'))), two);
  const long = s => { const m = Math.round(s / 60); return m < 60 ? t('{n} min ridden', { n: m }) : t('{h} h {m} min ridden', { h: Math.floor(m / 60), m: m % 60 }); };
  const side = (k, name, q) => ctx.btn('kasec', [h('span', null, name), h('b', null, coins(q.money)), h('span', null, long(q.time))], async () => { const ok = await ctx.net.cloud.choose(k); if (ok) { ctx.toast({ text: t('Saved') }); ctx.back(); } else ctx.toast({ text: t('No connection to the server'), kind: 'bad' }); });
  return { el, get due() { return !later && !!ctx.net?.cloud?.asked; }, open() { const c = ctx.net?.cloud?.asked, d = ctx.store.data; if (c) two.replaceChildren(side('phone', t('This phone'), { money: d.money, time: d.stats.time }), side('cloud', t('Your account'), c)); sigdir(...two.querySelectorAll('b')); }, close() { later = true; } };
}
