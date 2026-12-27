import { ROOMS } from '../data/market.js';
import { t, tn } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { BESIDE, SEATS } from '../net/codec.js';
import { price } from './coins.js';
import { h, text } from './dom.js';
import { sigdir } from './oge.js';

const DAY = 86400, SLACK = 300, days = s => Math.max(1, Math.ceil((s - SLACK) / DAY)) /* telefonla sunucunun saati birkaç dakika şaşar: yeni alınan 30 gün "31 gün" görünmesin */, seats = n => t('{n} riders', { n }), left = n => tn('{n} day left|{n} days left', n);

/**
 * Arkadaş odası kaç kişilik olsun: solda koyu sütunda şu anki hakkın, sağda dört seçenek, dibinde sayfanın tek sarı işi. Beş kişilik oda bedavadır; büyüğü 30 günlük oda geçişidir (data/market.js ROOMS, net.account.pass) ve buradan alınır.
 * Oyuncu gelir, satış kendiliğinden açılmaz: girişte "Arkadaşlara yeni oda", odanın sahibine de "Oda boyu" ve oda dolunca "Büyük oda" düğmesi buraya getirir (ui/online.js). Ne aldığı, on altıdan büyük odada neyin olmadığı (yarış, çizilen kişi) satın al düğmesinin hemen yanında yazar; düğme her boyda yerinde durur, kayan yalnız kartlardır.
 * Misafirin geçişi bu telefona bağlıdır: sol sütunun dibinde hesap açması önerilir, zorlanmaz. Sunucu bu mağazaya geçiş satmıyorsa (server.sells) satın al düğmesi hiç çıkmaz.
 */
export function createRoomSize(ctx) {
  let pick = '', busy = false; const now = h('div.osimdi.scroll'), inside = h('p'), list = h('div.paketler', { role: 'group', 'aria-label': t('Room size') }), terms = h('div.ozet'), said = h('p.uyari', { 'aria-live': 'polite' }), foot = h('div'), keep = h('div.sakla', null, h('p', null, t('Open an account and your pass comes with you to another phone.')), ctx.btn('btn', t('Create account'), () => ctx.open('account'))), el = ctx.page('odayeri', t('Room for friends'), h('div.oboy', null, h('div.hsol.koyu', null, now, keep), h('div.obkart.scroll', null, list), h('div.obal', null, terms, said, foot)));
  /** Bu telefonun mağazasından burada geçiş alınabilir mi. Sunucuya daha ulaşılamadıysa düğme durur, basınca nedeni yazar (till.js closed). */
  const sold = () => { const s = ctx.net?.server; return !!ctx.till?.open && !(s?.state === 'on' && !s.sells?.includes(ctx.till.brand)); };
  const main = (word, fn) => ctx.btn('ok', h('b', null, word), fn, { 'data-focus': true });
  const mine = () => { const r = ctx.net?.room; return !!r && !r.open && r.owner === r.seat; }, choose = id => () => { pick = id; text(said, ''); draw(); }, thanks = () => ctx.toast({ text: t('Thank you'), sub: t('Your rooms hold {n} riders now', { n: ctx.net.account.pass.size }), kind: 'good' });
  function buy(p) {
    if (busy) return; busy = true; text(said, ''); draw(); const bad = () => text(said, t('The purchase did not go through'));
    ctx.till.buy(p.id).then(r => {
      if (r.pass) { pick = ''; ctx.sfx('buy'); ctx.buzz(25); thanks(); } else if (r.closed) text(said, sentence(r.closed)); else if (r.no) bad();
      else if (r.later) ctx.toast({ text: t('You have paid'), sub: t('The bigger room comes when the server answers') }); else if (r.wait) ctx.toast({ text: t('Waiting for the payment'), sub: t('Your room grows when it is paid') });
    }, bad).finally(() => { busy = false; draw(); });
  }
  /** Seçilen geçiş alınınca ne olur: elindekinin üstüne eklenir, önüne geçer ya da arkasını bekler. */
  const effect = (p, w, on) => (!on ? '' : p.seats === w.size ? t('30 days are added to the ones you have.') : p.seats > w.size ? t('It works at once, your days for {n} riders wait behind it.', { n: w.size }) : t('It starts when your bigger room runs out.'));
  /** Gelen gidende yalnız bu satır değişir: kartlar baştan kurulsa parmağın altındaki düğme kaybolurdu. */
  const who = () => { const r = ctx.net?.room; inside.hidden = !mine(); if (mine()) text(inside, t('{n} of {m} riders are in your room.', { n: ctx.net.count, m: Math.max(r.size, ctx.net.count) })); };
  function draw() {
    const A = ctx.net?.account; if (el.hidden || !A) return; const w = A.pass, on = w.until > 0, here = mine(), L = ROOMS.filter(p => p.seats > w.free), p = L.find(q => q.id === pick), line = s => h('p', null, s), sale = sold();
    keep.hidden = !A.me?.guest || !on && !(p && sale);
    now.replaceChildren(h('h3', null, t('Your rooms hold {n} riders', { n: w.size })), on ? h('p', null, h('b', null, left(days(w.until - w.now)))) : line(t('You and your friends, for free.')),
      ...(on ? w.list.slice(1).map((q, i) => line(tn('Then {size} riders for {n} day|Then {size} riders for {n} days', days(q.until - w.list[i].until), { size: q.size }))) : []), ...(on ? [h('p.sonra', null, t('After that {n} riders again, for free.', { n: w.free }))] : []), inside); who();
    const card = (id, n, sub, tag) => ctx.btn('paket', [h('b', null, seats(n)), h('small', null, sub), h('strong', null, tag)], choose(id), { 'aria-pressed': String(id === (p?.id || '')) });
    list.replaceChildren(card('', w.size, on ? left(days(w.until - w.now)) : t('You and your friends'), on ? t('Yours') : t('Free')), ...L.map(q => card(q.id, q.seats, on && q.seats === w.size ? tn('{n} more day|{n} more days', q.days) : tn('{n} day|{n} days', q.days), price(ctx, q))));
    terms.hidden = !p; terms.replaceChildren(...(p ? [line([t('30 days. It does not renew by itself. Only you pay, your friends join for free.'), effect(p, w, on)].filter(Boolean).join(' ')), p.seats > SEATS ? line(t('A race takes {n} riders. You see the {m} nearest, the others are dots on the map.', { n: SEATS, m: BESIDE })) : null].filter(Boolean) : []));
    const go = p ? (sale ? main(busy ? t('One moment') : t('Buy for {price}', { price: price(ctx, p) }), () => buy(p)) : h('p.yok', null, h('b', null, t('Not on sale yet')), ' ', t('Bigger rooms come later'))) : here ? null : main(t('Open the room'), () => ctx.open('online', 'yeni'));
    foot.replaceChildren(...(go ? [go] : [])); if (go?.firstChild && sale) sigdir(go.firstChild);
  }
  ctx.bus.on('shop', e => { if (e.pass) thanks(); draw(); }); ctx.bus.on('net', e => { if (e.what === 'riders') who(); else if (['pass', 'size', 'room', 'owner', 'me', 'server'].includes(e.what)) draw(); });
  return { el, /** Odasının içinden gelen büyütmeye gelmiştir: bir sonraki boy seçili durur. */ open() { const w = ctx.net?.account?.pass; pick = mine() && ROOMS.find(p => p.seats > w.size)?.id || ''; text(said, ''); draw(); } };
}
