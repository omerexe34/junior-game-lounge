import { coins, num, t, time } from '../i18n/index.js';
import { h } from './dom.js';
import { photo } from './foto.js';
import { sayi } from './oge.js';
import { profile } from './pafta.js';
import { coin, MEDAL, MEDAL_NAME } from './worldinfo.js';

/** "Yukarı çık": yedi hattın fotoğrafı. Büyük olan sıradakidir (hiç inilmemiş, sonra madalyası en düşük). Dokununca hattın tepesine çıkılır. */
export function createQuick(ctx) {
  const next = h('div.hbuyuk'), rest = h('div.hkucuk.scroll'), el = ctx.page('yukari', t('To the top'), h('div.hler', null, rest, next)), up = l => () => ctx.ride(() => ctx.act('lift', l.id));
  /** Hattın vaadi: hiç inilmemişte ödül, sonra alınmamış bir üst madalyanın süresi. */
  const promise = l => { const m = MEDAL[l.item.medal + 1]; return !ctx.missions?.rides?.(l.id) ? t('First ride down: {money}', { money: coins(l.item.reward) }) : m ? t('{medal}: {value}', { medal: t(MEDAL_NAME[m]), value: time(l.item.src.times[m], 0) }) : t('Beat your best'); };
  function open() {
    const M = ctx.missions, first = M?.nextLine?.()?.id, L = [...(M?.lines || [])].sort((a, b) => (b.id === first) - (a.id === first)), n = L[0]; if (!n) return;
    const pic = photo(n.id); pic.addEventListener('click', up(n));
    next.replaceChildren(h('div.gresim', null, pic), h('div.hkunye.koyu.basamak', null, h('h3', null, t(n.name)), sayi(num(n.drop), t('m')), h('div.inis', { svg: profile(n.id, 320, 34) })), ctx.btn('ok', [h('b', null, t('To the top')), h('small', null, promise(n))], up(n), { 'data-focus': true }));
    rest.classList.toggle('cok', L.length > 7); rest.replaceChildren(...L.slice(1).map(l => ctx.btn('hkart', [photo(l.id), l.item.medal ? coin(l.item.medal, true) : null, h('b', null, t(l.name)), h('span', null, t('{m} m down', { m: l.drop }))], up(l))));
  }
  return { el, open };
}
