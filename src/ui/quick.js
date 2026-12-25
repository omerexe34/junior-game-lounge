import { h, tl, clock } from './dom.js';
import { photo } from './foto.js';
import { profile } from './pafta.js';
import { coin, MEDAL, MEDAL_NAME } from './worldinfo.js';

/** "Yukarı çık": yedi hattın fotoğrafı. Büyük olan sıradakidir (hiç inilmemiş, sonra madalyası en düşük). Dokununca hattın tepesine çıkılır. */
export function createQuick(ctx) {
  const next = h('div.hbuyuk'), rest = h('div.hkucuk'), el = ctx.page('yukari', 'Yukarı çık', h('div.hler', null, next, rest)), up = l => () => ctx.ride(() => ctx.act('lift', l.id));
  /** Hattın vaadi: hiç inilmemişte ödül, sonra alınmamış bir üst madalyanın süresi. */
  const promise = l => { const m = MEDAL[l.item.medal + 1]; return !ctx.missions?.rides?.(l.id) ? `İlk inişte ${tl(l.item.reward)}` : m ? `${MEDAL_NAME[m]} için ${clock(l.item.src.times[m])}` : 'Rekorunu geç'; };
  function open() {
    const M = ctx.missions, first = M?.nextLine?.()?.id, L = [...(M?.lines || [])].sort((a, b) => (b.id === first) - (a.id === first)), n = L[0]; if (!n) return;
    const pic = photo(n.id); pic.addEventListener('click', up(n));
    next.replaceChildren(h('div.gresim', null, pic), h('p', null, h('h3', null, n.name), `${n.drop} m iniş`), h('div', null, h('div', { svg: profile(n.id, 220, 34) }), promise(n)), ctx.btn('btn.yellow', 'Yukarı çık', up(n), { 'data-focus': true }));
    rest.replaceChildren(...L.slice(1).map(l => ctx.btn('hkart', [photo(l.id), l.item.medal ? coin(l.item.medal, true) : null, h('b', null, l.name), h('span', null, `${l.drop} m iniş`)], up(l))));
  }
  return { el, open };
}
