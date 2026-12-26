import { t } from '../i18n/index.js';
import { h } from './dom.js';
import { photo } from './foto.js';

/** Birlikte yarış: hattı fotoğrafından seç. Seçilince odadaki herkese sorulur (ui/davet.js), seçen de sürüşe döner. */
export function createRacePick(ctx) {
  const row = h('div.hsec.scroll'), el = ctx.page('yarissec', t('Race together'), row);
  function open() {
    const M = ctx.missions, last = ctx.together?.race?.id, L = [...(M?.lines || [])].sort((a, b) => (a.id === last) - (b.id === last)); // az önceki sona kalır
    row.replaceChildren(...L.map(l => ctx.btn('hkart', [photo(l.id), h('b', null, t(l.name)), h('span', null, t('{m} m down', { m: l.drop }))], () => { if (ctx.together?.propose(l.id)) ctx.ride(); else ctx.toast({ text: t('No connection to the server'), kind: 'bad' }); })));
  }
  return { el, open };
}
