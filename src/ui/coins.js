import { GIFTS, PACKS, STARTER } from '../data/market.js';
import { byId } from '../data/catalog.js';
import { COIN, coins, lang, num, pct, t } from '../i18n/index.js';
import { h, text } from './dom.js';
import { ilerle } from './oge.js';
import { thumb } from './thumbs.js';

/** Paketin fiyatı: mağaza bağlıysa onun söylediği (ülkenin parası), değilse bizim listemiz. */
const price = (ctx, p) => ctx.till?.prices[p.id] || new Intl.NumberFormat(lang(), { style: 'currency', currency: lang() === 'tr' ? 'TRY' : 'USD' }).format(lang() === 'tr' ? p.tl : p.usd);

/** Coin sayfası: solda koyu sütunda bugün kazanılan: yedi günün hediyesi yükselen merdivendir, altında almak (sayfanın tek sarı işi) ve günün görevleri. Sağda beyazda indirim ve paketler. Satış hiçbir zaman kendiliğinden açılmaz, oyuncu gelir. */
export function createCoins(ctx) {
  const S = () => ctx.store, purse = h('b.cuzdan'), days = h('div.gunler'), take = h('div'), list = h('div.isler'), deal = h('div'), packs = h('div.paketler'), day = h('div.bugun.koyu.scroll', null, days, take, h('h3', null, t('Today')), list), shop = h('div.kasa.scroll', null, deal, packs), el = ctx.page('coins', t('Coins'), h('div.ikiyan.scroll', null, day, shop), purse);
  let busy = false; const got = n => { if (!n) return; ctx.sfx('buy'); ctx.buzz(25); draw(); };
  function buy(p) {
    if (!ctx.till?.open) { ctx.toast({ text: t('Not on sale yet'), sub: t('Coin packs open with the store version') }); return; }
    if (busy) return; busy = true; const bad = () => ctx.toast({ text: t('The purchase did not go through'), kind: 'bad' });
    ctx.till.buy(p.id).then(r => { if (r.coins) { got(1); ctx.toast({ text: t('Thank you'), sub: t('{money} added', { money: coins(r.coins) }), kind: 'good' }); } else if (r.wait) ctx.toast({ text: t('Waiting for the payment'), sub: t('Your coins come when it is paid') }); else if (r.no) bad(); }, bad).finally(() => { busy = false; });
  }
  function draw() {
    const s = S(), g = s.daily(), sale = s.sale(); text(purse, s.rich ? '∞' + COIN : coins(s.purse));
    days.replaceChildren(...GIFTS.map((m, i) => h('span' + (i === g.step ? '.simdi' : i < g.step ? '.var' : ''), { style: `--b:${i}` }, i === g.step ? h('b', null, num(m)) : null, h('small', null, String(i + 1)))));
    take.replaceChildren(g.ready ? ctx.btn('btn.yellow', t('Take {money}', { money: coins(g.money) }), () => got(s.takeDaily()), { 'data-focus': true }) : h('p.yarin', null, t('Next gift tomorrow: {money}', { money: coins(g.money) })));
    list.replaceChildren(...s.tasks().map((q, i) => h('div.is' + (q.paid ? '.var' : ''), null, h('b', null, t(q.name)), q.done && !q.paid ? ctx.btn('btn', t('Take {money}', { money: coins(q.money) }), () => got(s.takeTask(i))) : h('span', null, q.paid ? t('Done') : coins(q.money)), q.done ? null : ilerle(q.at / q.n).el)));
    const star = sale && byId[sale.star]; deal.replaceChildren(...(star ? [ctx.btn('firsat', [thumb(star.id), h('b', null, t(star.name)), h('small', null, sale.big ? t('Every bike is cheaper until Sunday night') : t('Until Sunday night')), h('span.oran', null, '-' + pct(sale.off(star.id))), h('strong', null, s.owned(star.id) ? t('Yours') : [h('s', null, num(star.price)), coins(s.cost(star.id))])], () => ctx.open('garage', star.id))] : []));
    const first = !s.data.market.bought; packs.replaceChildren(...(s.starter() ? [ctx.btn('paket.ilk', [h('span.ikili', null, STARTER.items.map(id => thumb(id))), h('b', null, t('Starter pack')), h('small', null, t('{bike}, full face helmet and {money}', { bike: byId[STARTER.items[0]].name, money: coins(STARTER.coins) })), h('strong', null, price(ctx, STARTER)), h('i', null, t('Once only'))], () => buy(STARTER))] : []),
      ...PACKS.map(p => ctx.btn('paket', [h('b', null, coins(p.coins * (first ? 2 : 1))), first && h('small', null, t('First time double')), h('strong', null, price(ctx, p))], () => buy(p))));
  }
  ctx.bus.on('shop', e => { if (e.coins) ctx.toast({ text: t('{money} added', { money: coins(e.coins) }), sub: t('From your purchase'), kind: 'good' }); if (!el.hidden) draw(); });
  return { el, open: draw };
}

/** Başlıktaki Coin düğmesi: alınmayı bekleyen hediye ve görev sayısı üstünde yazar. */
export function createCoinButton(ctx) {
  const n = h('em'), el = ctx.btn('simge.coin', [h('span', null, COIN), n], () => ctx.open('coins'), { 'aria-label': t('Coins') });
  return { el, draw() { const w = ctx.store.waiting(); n.hidden = !w; text(n, String(w)); } };
}
