import { h, num } from './dom.js';
import { X0, X1, Z0, Z1 } from './pafta.js';
import { createPiece } from './parca.js';

const HERE = 14; // m: oyuncunun durduğu durak listede yok

/** Servis: durakta "Servise bin" deyince açılır. Solda bütün pafta, sağda duraklar dağdan denize; dokununca oraya gidilir. */
export function createStops(ctx) {
  const piece = createPiece(), list = h('div.sduraklar'), el = ctx.page('servis', 'Servis', h('div.sgovde', null, h('div.gresim', null, piece.el), list)); let stops = [];
  function draw() { const me = ctx.hud?.player; piece.draw({ cx: (X0 + X1) / 2, cz: (Z0 + Z1) / 2, s: piece.el.clientHeight / (Z1 - Z0), me, marks: stops.map(s => ({ x: s.x, z: s.z, kind: 'durak' })) }); }
  function open() {
    const me = ctx.hud?.player; stops = [...(ctx.world?.shuttleStops || [])].sort((a, b) => b.y - a.y);
    list.replaceChildren(...stops.filter(s => !me || Math.hypot(s.x - me.x, s.z - me.z) > HERE).map((s, i) => ctx.btn('durak', [h('b', null, s.name), h('span', null, `${num(Math.max(1, s.y))} m`)], () => ctx.ride(() => ctx.act('travel', s.id)), { 'data-focus': !i }))); draw();
  }
  return { el, open, resize: draw };
}
