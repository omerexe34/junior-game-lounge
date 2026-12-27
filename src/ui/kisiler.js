import { h, icon, text } from './dom.js';

/**
 * Sürücünün resmi: el'in içindeki tuvale çizilir, hazır olunca el 'cizildi' sınıfını alır. (giyim) => çiz; giyim değişmedikçe yeniden istemez.
 * lazy: resim ancak el.seen(true) denince çizilir, el.seen(false) deyince belleği bırakır (yüz kişilik oda: ui/online.js).
 */
export function picture(ctx, el, c, lazy) {
  let look = '', wear = null, near = !lazy;
  function paint() {
    const k = JSON.stringify(wear); if (!near || !wear || k === look) return; look = k;
    ctx.act('portrait', wear)?.then(p => { if (k !== look || !p) return; c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0); el.classList.add('cizildi'); }).catch(() => { look = ''; });
  }
  if (lazy) el.seen = on => { near = on; if (on) paint(); else { look = ''; c.width = c.height = 0; el.classList.remove('cizildi'); } };
  return w => { wear = w; paint(); };
}
/**
 * Sürücünün çevrimiçi sayfalardaki hâli: kendi bisikletiyle basamağının üstünde, altındaki levhada yarış numarası, adı ve durumu. Beyaz levha oyuncunun kendisidir. Resim hazır olana dek yeri boş durur, düzen oynamaz.
 *   figure(ctx, onclick, lazy) -> { el, set({ name, no, wear, sub, me, gone, ses, talks }) }     no: herkeste aynı numara · ses: 'ses' | 'sesyok', konuşma açıkken; simge yalnız konuşurken ya da sesi kısılmışken, durumunun yerinde durur
 */
export function figure(ctx, onclick, lazy) {
  const c = h('canvas', { width: 250, height: 320, 'aria-hidden': 'true' }), no = h('b.sno'), name = h('b'), voice = h('i.ssesi', { hidden: true }), sub = h('small'), el = ctx.btn('surucu', [c, h('span', null, no, name, h('span', null, voice, sub))], onclick), paint = picture(ctx, el, c, lazy); let heard = '';
  return {
    el, set(q) {
      text(no, q.no == null ? '' : String(q.no)); text(name, q.name); text(sub, q.sub || ''); el.classList.toggle('uzakta', !!q.gone); el.classList.toggle('sensin', !!q.me); el.style.setProperty('--harf', q.name.length || 1);
      const loud = q.ses && !q.gone && (q.talks || q.ses === 'sesyok'); voice.hidden = !loud; sub.hidden = !!loud; voice.classList.toggle('konusuyor', !!q.talks); if (q.ses && q.ses !== heard) { heard = q.ses; voice.replaceChildren(icon(heard)); }
      paint(q.wear);
    },
  };
}
/** Boş yer: numarası durur, sahibi yoktur. */
export const empty = no => h('div.surucu.bosyer', { 'aria-hidden': 'true' }, h('span', null, h('b.sno', null, String(no))));
