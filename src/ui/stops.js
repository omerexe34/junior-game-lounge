import { h, icon, dist } from './dom.js';

const HERE = 14, HIGH = 32; // m: oyuncunun durduğu durak listede yok; bundan yüksekteki durak dağ rengi alır

/** Servis: durakta "Servise bin" deyince açılır. Haritada durak aratmaz; her durak, yukarıdan aşağıya, bir düğmedir. */
export function createStops(ctx) {
  const cards = h('div.qcards'), el = ctx.frame('stops', 'Servis: nereye?', 'bus', h('div.fill.scroll', null, cards));
  function card(s, i, list) {
    const me = ctx.hud?.player, wide = list.length % 2 && i === list.length - 1 ? '.wide' : '';
    const face = [h('span.qic', null, icon(s.y > HIGH ? 'summit' : s.id === 'liman' ? 'anchor' : 'bus')),
      h('span.qtext', null, h('b', null, s.name), h('span', null, `Rakım ${Math.max(1, Math.round(s.y))} m`)), h('small', null, me ? dist(Math.hypot(s.x - me.x, s.z - me.z)) : '')];
    return ctx.btn('qcard.' + (s.y > HIGH ? 'q-brown' : 'q-blue') + wide, face, () => ctx.ride(() => ctx.act('travel', s.id)), { 'data-focus': !i });
  }
  function open() {
    const me = ctx.hud?.player, list = (ctx.world?.shuttleStops || []).filter(s => !me || Math.hypot(s.x - me.x, s.z - me.z) > HERE).sort((a, b) => b.y - a.y);
    cards.style.setProperty('--n', Math.max(2, Math.ceil(list.length / 2))); cards.replaceChildren(...list.map(card));
  }
  return { el, open };
}
