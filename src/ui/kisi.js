import { t } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { figure } from './kisiler.js';

/** Odadaki bir sürücü: yanına git, gizle, şikâyet et. Kendi resmine basan adını değiştirir (hesap gerekmez), hesabına da buradan gider: odadayken üst şeritte yeri yoktur. open(kimlik) ya da open('') kendisi. */
export function createPerson(ctx) {
  let id = '', told = false; const fig = figure(ctx, () => {}), side = h('div.kisi'), el = ctx.page('kisisayfa', t('Rider'), h('div.salon.ikiye', null, h('div.kadro', null, fig.el), side)), find = () => [...ctx.net?.riders.values() || []].find(r => r.id === id);
  const said = h('p.uyari', { 'aria-live': 'polite' }), box = h('input.kutu', { type: 'text', autocomplete: 'off', autocorrect: 'off', spellcheck: false, enterkeyhint: 'done', maxlength: 16, 'aria-label': t('Your name'), oninput: () => text(said, ''), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); save(); } } });
  async function save() {
    const A = ctx.net?.account, name = box.value.trim(); if (!A || name === A.me.name) return ctx.back(); box.blur(); if (!A.me.token) { const g = await A.guest(); if (!g.ok) return text(said, sentence(g.error, g)); } const r = await A.rename(name); if (r.ok) ctx.back(); else text(said, sentence(r.error, r));
  }
  const report = why => async () => { const r = await ctx.net.account.report(id, why); told = r.ok; ctx.toast(r.ok ? { text: t('Thank you. We will look at it.') } : { text: sentence(r.error, r), kind: 'bad' }); draw(); };
  function draw() {
    const n = ctx.net; if (el.hidden || !n) return; if (!id) { fig.set({ name: n.account.me.name || t('You'), seat: n.room?.seat || 0, wear: ctx.act('wear'), sub: '' }); if (!side.contains(box)) { box.value = n.account.me.name; side.replaceChildren(h('label', null, t('Your name')), h('div.ikili', null, box, ctx.btn('btn.yellow', t('Save'), save)), said, h('p', null, t('Other riders see this name.')), h('span.bosluk'), h('div.ikili', null, ctx.btn('btn', t('Account'), () => ctx.open('account')))); } return; }
    const r = find(); if (!r) return ctx.back(); const here = r.track.n > 0 && !r.away && !r.lost; fig.set({ name: r.name, seat: r.s, wear: r.wear, gone: !here, sub: '' });
    side.replaceChildren(ctx.btn('btn', r.hidden ? t('Show this rider') : t('Hide this rider'), () => { n.hide(r.id, !r.hidden); draw(); }),
      told ? h('p', null, t('Reported')) : h('div.sikayet', null, h('p', null, t('Something wrong?')), h('div.ikili', null, ctx.btn('btn', t('Bad name'), report('name')), ctx.btn('btn', t('Cheats'), report('cheat')))),
      h('span.bosluk'), here ? ctx.btn('btn.yellow', t('Ride to them'), () => ctx.ride(() => ctx.together.visit(r)), { 'data-focus': true }) : h('p', null, r.away || r.lost ? t('Away') : t('Not riding yet')));
  }
  ctx.bus.on('net', e => { if (e.what === 'riders' || e.what === 'room') draw(); });
  return { el, open(o) { if (o !== undefined) { id = o; told = false; side.replaceChildren(); } draw(); }, close() { box.blur(); } };
}
