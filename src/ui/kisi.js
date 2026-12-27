import { t } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { figure } from './kisiler.js';
import { backdrop } from './zemin.js';

/** Odadaki bir sürücü: yanına git, sesini kıs, gizle, şikâyet et. Kendi resmine basan adını değiştirir (hesap gerekmez), hesabına da buradan gider: odadayken üst şeritte yeri yoktur. open(kimlik) ya da open('') kendisi. */
export function createPerson(ctx) {
  let id = '', told = false; const fig = figure(ctx, () => {}), side = h('div.kisi.koyu'), main = h('div.sagalt'), entry = h('div.girdi'), el = ctx.page('kisisayfa', t('Rider'), h('div.salon', null, h('div.sira.tek', null, fig.el), main), entry), see = backdrop(el), find = () => [...ctx.net?.riders.values() || []].find(r => r.id === id);
  const said = h('p.uyari', { 'aria-live': 'polite' }), box = h('input.kutu', { type: 'text', autocomplete: 'off', autocorrect: 'off', spellcheck: false, enterkeyhint: 'done', maxlength: 16, 'aria-label': t('Your name'), oninput: () => text(said, ''), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); save(); } } });
  async function save() {
    const A = ctx.net?.account, name = box.value.trim(); if (!A || name === A.me.name) return ctx.back(); box.blur(); if (!A.me.token) { const g = await A.guest(); if (!g.ok) return text(said, sentence(g.error, g)); } const r = await A.rename(name); if (r.ok) ctx.back(); else text(said, sentence(r.error, r));
  }
  const report = why => async () => { const r = await ctx.net.account.report(id, why); told = r.ok; ctx.toast(r.ok ? { text: t('Thank you. We will look at it.') } : { text: sentence(r.error, r), kind: 'bad' }); draw(); };
  function draw() {
    const n = ctx.net; if (el.hidden || !n) return; if (!id) { fig.set({ name: n.account.me.name || t('You'), me: true, no: n.room ? n.room.seat + 1 : null, wear: ctx.act('wear'), sub: t('Other riders see this name.') }); if (!entry.contains(box)) { box.value = n.account.me.name; entry.replaceChildren(h('div', null, box, ctx.btn('btn.yellow', t('Save'), save)), said); side.replaceChildren(ctx.btn('btn', t('Account'), () => ctx.open('account'))); main.replaceChildren(side); } entry.hidden = false; return; }
    const r = find(); if (!r) return ctx.back(); const here = r.track.n > 0 && !r.away && !r.lost; entry.hidden = true; const talk = n.room?.voice && n.voice?.able && !r.hidden;
    fig.set({ name: r.name, no: r.s + 1, wear: r.wear, gone: !here, sub: r.away || r.lost ? t('Away') : r.hidden ? t('Hidden') : here ? '' : t('Not riding yet'), ses: talk ? (r.muted ? 'sesyok' : 'ses') : '', talks: r.talks });
    side.replaceChildren(...[talk && ctx.btn('btn', r.muted ? t('Unmute {name}', { name: r.name }) : t('Mute {name}', { name: r.name }), () => { n.voice.mute(r.id, !n.account.mutes(r.id)); draw(); }), ctx.btn('btn', r.hidden ? t('Show this rider') : t('Hide this rider'), () => { n.hide(r.id, !r.hidden); draw(); }),
      told ? h('p', null, t('Reported')) : h('p', null, t('Something wrong?')), !told && h('div.ikili', null, ctx.btn('btn', t('Bad name'), report('name')), ctx.btn('btn', t('Cheats'), report('cheat')))].filter(Boolean));
    main.replaceChildren(...[side, here && ctx.btn('ok', h('b', null, t('Ride to them')), () => ctx.ride(() => ctx.together.visit(r)), { 'data-focus': true })].filter(Boolean));
  }
  ctx.bus.on('net', e => { if (['riders', 'room', 'talk'].includes(e.what)) draw(); });
  return { el, open(o) { see(); if (o !== undefined) { id = o; told = false; entry.replaceChildren(); } draw(); }, close() { box.blur(); } };
}
