import { SEAT_COLOR } from '../game/other-tags.js';
import { h, text } from './dom.js';

/**
 * Sürücünün oda sayfasındaki hâli: kendi bisikletiyle ayakta, ayağının altında yerinin renginde adı yazan tahta. Resim hazır olana dek yeri boş durur, düzen oynamaz.
 *   figure(ctx, onclick) -> { el, set({ name, seat, wear, sub }) }
 */
export function figure(ctx, onclick) {
  const c = h('canvas', { width: 250, height: 320, 'aria-hidden': 'true' }), name = h('b'), sub = h('small'), el = ctx.btn('surucu', [c, h('span', null, name, sub)], onclick); let look = '';
  return {
    el, set(q) {
      text(name, q.name); text(sub, q.sub || ''); el.style.setProperty('--renk', SEAT_COLOR[q.seat % 16]); el.classList.toggle('uzakta', !!q.gone); const k = JSON.stringify(q.wear); if (k === look) return; look = k;
      ctx.act('portrait', q.wear)?.then(p => { if (k !== look || !p) return; const g = c.getContext('2d'); g.clearRect(0, 0, 250, 320); g.drawImage(p, 0, 0); el.classList.add('cizildi'); }).catch(() => { look = ''; });
    },
  };
}
