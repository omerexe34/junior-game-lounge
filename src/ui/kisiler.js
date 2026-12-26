import { h, icon, text } from './dom.js';

/**
 * Sürücünün çevrimiçi sayfalardaki hâli: kendi bisikletiyle basamağının üstünde, altındaki levhada yarış numarası, adı ve durumu. Beyaz levha oyuncunun kendisidir. Resim hazır olana dek yeri boş durur, düzen oynamaz.
 *   figure(ctx, onclick) -> { el, set({ name, no, wear, sub, me, gone, ses, talks }) }     no: herkeste aynı numara · ses: 'ses' | 'sesyok', konuşma açıkken
 */
export function figure(ctx, onclick) {
  const c = h('canvas', { width: 250, height: 320, 'aria-hidden': 'true' }), no = h('b.sno'), name = h('b'), voice = h('i.ssesi', { hidden: true }), sub = h('small'), el = ctx.btn('surucu', [c, h('span', null, no, name, h('span', null, voice, sub))], onclick); let look = '', heard = '';
  return {
    el, set(q) {
      text(no, q.no == null ? '' : String(q.no)); text(name, q.name); text(sub, q.sub || ''); el.classList.toggle('uzakta', !!q.gone); el.classList.toggle('sensin', !!q.me); el.classList.toggle('uzunad', q.name.length > 10);
      voice.hidden = !q.ses; voice.classList.toggle('konusuyor', !!q.talks); if (q.ses && q.ses !== heard) { heard = q.ses; voice.replaceChildren(icon(heard)); }
      const k = JSON.stringify(q.wear); if (k === look) return; look = k;
      ctx.act('portrait', q.wear)?.then(p => { if (k !== look || !p) return; c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0); el.classList.add('cizildi'); }).catch(() => { look = ''; });
    },
  };
}
/** Boş yer: numarası durur, sahibi yoktur. */
export const empty = no => h('div.surucu.bosyer', { 'aria-hidden': 'true' }, h('span', null, h('b.sno', null, String(no))));
