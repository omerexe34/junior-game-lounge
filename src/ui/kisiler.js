import { SEAT_COLOR } from '../game/other-tags.js';
import { h, text } from './dom.js';

/**
 * Sürücünün oda sayfasındaki hâli: kendi bisikletiyle ayakta, ayağının altında yerinin renginde adı yazan tahta. Resim hazır olana dek yeri boş durur, düzen oynamaz.
 *   figure(ctx, onclick, lazy) -> { el, set({ name, seat, wear, sub }) }
 * lazy: resim ancak el.seen(true) denince çizilir, el.seen(false) deyince belleği bırakır (yüz kişilik oda: ui/online.js).
 */
export function figure(ctx, onclick, lazy) {
  const c = h('canvas', { width: 250, height: 320, 'aria-hidden': 'true' }), name = h('b'), sub = h('small'), el = ctx.btn('surucu', [c, h('span', null, name, sub)], onclick); let look = '', wear = null, near = !lazy;
  function paint() {
    const k = JSON.stringify(wear); if (!near || !wear || k === look) return; look = k;
    ctx.act('portrait', wear)?.then(p => { if (k !== look || !p) return; if (!c.width) { c.width = 250; c.height = 320; } const g = c.getContext('2d'); g.clearRect(0, 0, 250, 320); g.drawImage(p, 0, 0); el.classList.add('cizildi'); }).catch(() => { look = ''; });
  }
  if (lazy) el.seen = on => { near = on; if (on) paint(); else { look = ''; c.width = c.height = 0; el.classList.remove('cizildi'); } };
  return {
    el, set(q) {
      text(name, q.name); text(sub, q.sub || ''); el.style.setProperty('--renk', SEAT_COLOR[q.seat % 16]); el.classList.toggle('uzakta', !!q.gone); wear = q.wear; paint();
    },
  };
}
