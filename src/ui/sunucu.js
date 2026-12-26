import { readInvite } from '../net/invite.js';
import { sentence } from '../net/words.js';
import { t, tn } from '../i18n/index.js';
import { h, text } from './dom.js';
import { RIDER } from './icons.js';

/**
 * Online ekranının sunucuyla ilgili gövdesi (docs/ONLINE.md "Ekranlar"): sunucu daha yokken ya da susarken ne olduğunu sakince söyler, yeniden baktırır, adres kutusunu verir.
 *   open() ekran açılınca (sunucuya bakar, açık durdukça arada yine bakar) · draw() net.server değişince · close()
 * Kutu en üsttedir: yan tutulan telefonda klavye ekranın alt yarısını örter. Bir sorun kutunun hemen altında yazar.
 */
const EVERY = 30e3; // ms
const SAY = {
  none: [t('The server is not open yet'), t('This page finds it by itself as soon as it opens. You do not have to install anything.')], down: [t('The server does not answer'), t('It may be back in a moment. Riding alone works as always.')],
  day: [t('Closed until tomorrow'), ''], busy: [t('Looking for the server'), ''], on: [t('The server is open'), ''], offline: [t('You are not connected to the internet'), t('Riding alone works as always.')], version: [t('Update the game'), t('The server runs a newer version.')], old: [t('The server is being updated'), t('Try again in a few minutes.')],
};
/** Basamaklardan tek başına inen sürücü. */
const SCENE = `<svg viewBox="0 0 1100 172"><path d="M0 60h190v22h110v22h110v22h110v22h580v24H0z" fill="currentColor"/><g transform="translate(205 -6) rotate(13)">${RIDER}</g></svg>`;
export function createServer(ctx) {
  const title = h('h3'), note = h('p'), said = h('p.uyari', { 'aria-live': 'polite' }); let trying = 0, timer = 0; // trying: süren deneme; sonraki basış öncekinin sözünü siler
  const box = h('input.kutu', { type: 'text', inputmode: 'url', enterkeyhint: 'go', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, maxlength: 300, 'aria-label': t('Server address'), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }, oninput: () => say('') });
  const connect = ctx.btn('btn.yellow', t('Connect'), () => go()), again = ctx.btn('btn', t('Try again'), () => { say(''); ctx.net?.server.find(true); }), clear = ctx.btn('btn', t('Clear'), () => { box.value = ''; say(''); ctx.net?.server.clear(); });
  const el = h('div.sunucu', null, h('div.durum', null, title, note, again), h('form', { onsubmit: e => e.preventDefault() }, h('label', null, t('Server address')), h('div.ikili', null, box, connect, clear), said), h('div.inen', { 'aria-hidden': 'true', svg: SCENE }));
  function say(s, asking) { text(said, s); said.classList.toggle('iyi', !!asking); }
  async function go() {
    const n = ++trying, S = ctx.net?.server; if (!S) return; if (!box.value.trim()) { box.focus(); return; } box.blur(); connect.disabled = true; say(t('Asking the server'), true); const invite = readInvite(box.value), r = await S.set(box.value); if (n !== trying) return; connect.disabled = false;
    if (r.ok) { box.value = S.typed; say(''); ctx.toast({ text: t('Connected'), sub: S.name }); if (invite?.code) ctx.net.enter({ t: 'join', code: invite.code }); } else if (r.why) say(sentence(r.why, r));
  }
  function draw() {
    const S = ctx.net?.server, s = S?.state || 'busy', k = s === 'on' || s === 'busy' || s === 'idle' ? (s === 'idle' ? 'busy' : s) : S.why === 'offline' ? 'offline' : S.why === 'version' ? (sentence('version', S.more) === t('Update the game') ? 'version' : 'old') : S.why === 'day' ? 'day' : S.why === 'net' ? 'down' : s;
    text(title, SAY[k][0]); text(note, k === 'day' ? sentence('day', S.more) : k === 'on' ? tn('{n} rider online|{n} riders online', S.riders) : SAY[k][1]); again.hidden = k === 'busy' || k === 'on'; clear.hidden = !S?.typed; el.dataset.durum = k;
  }
  return { el, draw, open() { trying++; connect.disabled = false; say(''); box.value = ctx.net?.server.typed || ''; draw(); ctx.net?.server.find(); clearInterval(timer); timer = setInterval(() => { const S = ctx.net?.server; if (!document.hidden && !connect.disabled && ['none', 'down'].includes(S?.state) && S.why !== 'day') S.find(true, true); }, EVERY); }, close() { trying++; clearInterval(timer); box.blur(); } };
}
