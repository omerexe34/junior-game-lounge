import { t } from '../i18n/index.js';
import { SEAT_COLOR } from '../game/other-tags.js';
import { h, icon, quickTap, text } from './dom.js';

/**
 * Konuşmanın düğmesi, sorusu ve oda sayfasındaki satırı. Üç görünüş: açık (beyaz mikrofon), sesim gidiyor (sarı), kapalı (üstü çizili).
 * Soru yalnız ilk arkadaş odasında, ilk arkadaş gelince çıkar (tek başınayken davet düğmesini örtmesin), yarışın levhası ve saati dururken bekler (oda sayfasının düğmesi o zaman da sorar); "Yes" telefonun izin sorusunu getirir, sonrası kendiliğindendir. İzin yoksa düğme bir cümleyle nedenini söyler, arkadaşlar yine duyulur.
 *   { btn: sürüşteki düğme, ask: soru levhası, row: oda sayfasında mikrofon ve herkesin sesi }
 */
const WHY = { denied: t('Allow the microphone in the phone settings'), none: t('No microphone found'), busy: t('Another app is using the microphone') };
export function createVoiceUI(ctx) {
  const V = () => ctx.net?.voice, look = { ask: ['mik', t('Talk with your friends?')], on: ['mik', t('Microphone is on')], off: ['mikyok', t('Microphone is off')] }, mics = [], chips = new Map(); let told = '';
  function mic(sel, label) { const pic = h('span.mikres'), word = label && h('span'), b = ctx.btn(sel, [pic, word], () => V()?.toggle(), { tabindex: label ? 0 : -1, hidden: true /* tek başına sürerken ağdan hiç haber gelmez: boş kutu görünmesin */ }); let was = ''; mics.push((s, asked) => { b.hidden = s === 'none' || s === 'ask' && (!label || asked); const on = s === 'on' || s === 'wait', k = on ? 'on' : s === 'ask' ? 'ask' : 'off'; b.classList.toggle('konusuyor', !!V()?.speaking); if (k === was) return; was = k; pic.replaceChildren(icon(look[k][0])); b.classList.toggle('kapali', k === 'off'); b.setAttribute('aria-label', look[k][1]); b.setAttribute('aria-pressed', on); if (word) text(word, look[k][1]); }); return b; }
  const btn = quickTap(mic('mini-btn.mik')), here = mic('btn.mik', true), names = h('div.sesler'), row = h('div.seslisira', { hidden: true }, here, names);
  const ask = h('div.sesoru', { role: 'alertdialog', 'aria-label': t('Talk with your friends?'), hidden: true }, h('span.mikres', null, icon('mik')), h('b', null, t('Talk with your friends?')), ctx.btn('btn.yellow', t('Yes'), () => V()?.set(true)), ctx.btn('btn', t('Not now'), () => V()?.set(false)));
  /** Arkadaşların adı: dokununca sesi kısılır, konuşan parlar. */
  function people() {
    const n = ctx.net, L = n?.room?.voice && V().able ? [...n.riders.values()].filter(r => !r.hidden) : []; for (const [id, c] of chips) if (!L.some(r => r.id === id)) { c.el.remove(); chips.delete(id); }
    for (const r of L) { let c = chips.get(r.id); if (!c) { const pic = h('span.mikres'), name = h('span'); chips.set(r.id, c = { name, pic, was: null, el: ctx.btn('btn.sesi', [pic, name], () => V().mute(r.id, !ctx.net.account.mutes(r.id))) }); names.append(c.el); } text(c.name, r.name); c.el.style.setProperty('--renk', SEAT_COLOR[r.s % 16]); c.el.classList.toggle('konusuyor', r.talks); if (c.was !== r.muted) { c.was = r.muted; c.pic.replaceChildren(icon(r.muted ? 'sesyok' : 'ses')); c.el.classList.toggle('kapali', r.muted); c.el.setAttribute('aria-pressed', !r.muted); c.el.setAttribute('aria-label', (r.muted ? t('Unmute {name}', { name: r.name }) : t('Mute {name}', { name: r.name }))); } }
    row.hidden = !(n?.room?.voice && V().able);
  }
  function draw() {
    const v = V(); if (!v) return; const s = v.state, q = s === 'ask' && ctx.net.riders.size > 0 && !['open', 'count', 'run'].includes(ctx.net.race?.phase); for (const f of mics) f(s, q); if (ask.hidden === q) { ask.hidden = !q; if (q) ctx.sfx('open'); }
    const w = s === 'blocked' ? v.why : ''; if (w !== told) { told = w; if (w) ctx.toast({ text: w !== 'denied' && v.code ? `${WHY[w]} (${v.code})` : WHY[w], kind: 'bad' }); }
  }
  ctx.bus.on('net', e => { if (['voice', 'room', 'phase', 'race', 'riders', 'out'].includes(e.what)) draw(); if (['room', 'riders', 'talk'].includes(e.what)) people(); });
  return { btn, ask, row };
}
