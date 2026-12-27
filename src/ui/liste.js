import { num, t, time, tn } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { lineLength, profile } from './pafta.js';

/** En iyi süreler: solda hatlar, inilen basamak ve en uzun tek teker, sağda oyuncunun kendi yeri iri, altında zaman çizelgesi. Odadayken arkadaşlar ayrı listelenir. */
export function createBoards(ctx) {
  let id = '', of = '', turn = 0; const side = h('div.gsol.scroll', { role: 'tablist' }), list = h('ol.derecel.cizelge.scroll'), foot = h('p.dalt'), shape = h('div', { hidden: true, 'aria-hidden': 'true' }), place = h('div.dben', { hidden: true }), world = seg('', t('World')), room = seg('room', t('This room')), segs = h('div.raf', { role: 'tablist' }, world, room), el = ctx.page('dereceler', t('Best times'), h('div.dgovde', null, side, h('div.dsag', null, place, list, foot, shape)), segs);
  function seg(v, label) { return ctx.btn('rad', label, () => { of = v; load(); }, { role: 'tab' }); }
  async function load() {
    const mine = ++turn, n = ctx.net; if (!n) return; for (const b of side.children) b.setAttribute('aria-selected', String(b.dataset.id === id)); world.setAttribute('aria-selected', String(!of)); room.setAttribute('aria-selected', String(!!of)); segs.hidden = !n.room;
    text(foot, ''); shape.hidden = true; const slow = setTimeout(() => { list.replaceChildren(); place.hidden = true; text(foot, t('Looking for the server')); foot.hidden = false; }, 250), S = n.server.state === 'on' ? { ok: true } : await n.server.find(), r = S.ok ? await n.scores.board(id, of) : { ok: false, error: S.why || 'closed' }; clearTimeout(slow); if (mine !== turn || el.hidden) return;
    if (!r.ok) { list.replaceChildren(); place.hidden = true; text(foot, sentence(r.error, r)); foot.hidden = false; return; } const me = n.account.me.id, v = x => (id === 'steps' ? tn('{n} step|{n} steps', x) : id === 'wheelie' ? t('{m} m', { m: num(x) }) : time(x / 1000));
    list.replaceChildren(...r.top.map((q, i) => h('li' + (q.id === me ? '.sen' : ''), null, h('b', null, num(i + 1)), h('span', null, q.name), h('b', null, v(q.v))))); list.scrollTop = 0;
    place.hidden = !r.me; if (r.me) place.replaceChildren(h('b', null, num(r.me.rank)), h('span', null, t('Your place, {n} on the list', { n: num(r.of) })), h('b', null, v(r.me.v)));
    text(foot, !r.top.length ? t('Nobody has ridden this yet. Be the first.') : id === 'wheelie' && (r.me || of) ? t('Skills and bikes count here. Every level can also be learned by riding.') : r.me || of ? '' : id === 'wheelie' ? t('You are not on this list yet. Lift the front wheel and hold it.') : t('You are not on this list yet. Ride the line once.')); foot.hidden = !foot.textContent; if (!r.top.length && lineLength(id)) { shape.innerHTML = profile(id, 440, 150); shape.hidden = false; }
  }
  function open() { const L = [...(ctx.missions?.lines || []).map(l => [l.id, t(l.name)]), ['steps', t('Steps ridden')], ['wheelie', t('Longest wheelie')]]; id ||= L[0][0]; if (!ctx.net?.room) of = ''; side.replaceChildren(...L.map(([k, label]) => { const b = ctx.btn('gad', h('b', null, label), () => { id = k; load(); }, { role: 'tab' }); b.dataset.id = k; return b; })); load(); }
  return { el, open, close() { turn++; } };
}
