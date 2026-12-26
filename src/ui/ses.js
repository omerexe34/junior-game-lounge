import { t } from '../i18n/index.js';
import { h, icon, quickTap, text } from './dom.js';

/**
 * Konuşmanın düğmesi, sorusu ve oda sayfasındaki satırı. Üç görünüş: açık, sesim gidiyor (ters renk), kapalı (üstü çizili). Arkadaşın sesi kendi sayfasında kısılır (ui/kisi.js), kimin konuştuğu odadaki levhasında görünür (ui/kisiler.js).
 * Soru yalnız ilk arkadaş odasında, ilk arkadaş gelince çıkar (tek başınayken davet düğmesini örtmesin), yarışın levhası ve saati dururken bekler (oda sayfasının düğmesi o zaman da sorar); "Yes" telefonun izin sorusunu getirir, sonrası kendiliğindendir. İzin yoksa düğme bir cümleyle nedenini söyler, arkadaşlar yine duyulur.
 *   { btn: sürüşteki düğme, ask: soru levhası, row: oda sayfasının alt şeridinde mikrofon }
 */
const WHY = { denied: t('Allow the microphone in the phone settings'), none: t('No microphone found'), busy: t('Another app is using the microphone') };
export function createVoiceUI(ctx) {
  const V = () => ctx.net?.voice, look = { ask: ['mik', t('Talk with your friends?')], on: ['mik', t('Microphone is on')], off: ['mikyok', t('Microphone is off')] }, mics = []; let told = '';
  function mic(sel, label) { const pic = h('span.mikres'), word = label && h('span'), b = ctx.btn(sel, [pic, word], () => V()?.toggle(), { tabindex: label ? 0 : -1, hidden: true /* tek başına sürerken ağdan hiç haber gelmez: boş kutu görünmesin */ }); let was = ''; mics.push((s, asked) => { b.hidden = s === 'none' || s === 'ask' && (!label || asked); const on = s === 'on' || s === 'wait', k = on ? 'on' : s === 'ask' ? 'ask' : 'off'; b.classList.toggle('konusuyor', !!V()?.speaking); if (k === was) return; was = k; pic.replaceChildren(icon(look[k][0])); b.classList.toggle('kapali', k === 'off'); b.setAttribute('aria-label', look[k][1]); b.setAttribute('aria-pressed', on); if (word) text(word, look[k][1]); }); return b; }
  const btn = quickTap(mic('mini-btn.mik')), here = mic('btn.mik', true), row = h('div.seslisira', { hidden: true }, here);
  const ask = h('div.sesoru', { role: 'alertdialog', 'aria-label': t('Talk with your friends?'), hidden: true }, h('span.mikres', null, icon('mik')), h('b', null, t('Talk with your friends?')), ctx.btn('btn.yellow', t('Yes'), () => V()?.set(true)), ctx.btn('btn', t('Not now'), () => V()?.set(false)));
  function draw() {
    const v = V(); if (!v) return; const s = v.state, q = s === 'ask' && ctx.net.riders.size > 0 && !['open', 'count', 'run'].includes(ctx.net.race?.phase); for (const f of mics) f(s, q); row.hidden = here.hidden || !(ctx.net.room?.voice && v.able); if (ask.hidden === q) { ask.hidden = !q; if (q) ctx.sfx('open'); }
    const w = s === 'blocked' ? v.why : ''; if (w !== told) { told = w; if (w) ctx.toast({ text: w !== 'denied' && v.code ? `${WHY[w]} (${v.code})` : WHY[w], kind: 'bad' }); }
  }
  ctx.bus.on('net', e => { if (['voice', 'room', 'phase', 'race', 'riders', 'out'].includes(e.what)) draw(); });
  return { btn, ask, row };
}
