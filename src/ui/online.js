import { t, tn } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { createServer } from './sunucu.js';

/**
 * Online ekranı: başlıkta ve molada hep vardır. Sunucu yokken sunucu.js'in gövdesi, varken birlikte sürmenin en kısa yolu: odaya gir, oda kur, kodla gel, arkadaş çağır.
 * Başka sunucudan gelen davet burada sorulur. Davetle ya da düğmeyle girilen odada sürüş kendiliğinden başlar.
 */
export function createOnline(ctx) {
  const server = createServer(ctx), body = h('div.online.scroll'), where = ctx.btn('btn.bos', '', () => { address = true; draw(); }), el = ctx.page('cevrimici', t('Online'), body, where); let address = false, going = false; // address: sunucu varken adres kutusu açıldı; going: odaya girince sürülecek
  const code = h('input.kutu.odakod', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: false, enterkeyhint: 'go', maxlength: 300, 'aria-label': t('Room code'), placeholder: t('Room code'), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); join(); } } }), said = h('p.uyari', { 'aria-live': 'polite' });
  const enter = how => { going = how.t !== 'create'; text(said, ''); ctx.net.enter(how); }, join = () => { const s = code.value.replace(/[^a-z]/gi, '').slice(-5); if (!s) return code.focus(); code.blur(); going = true; text(said, ''); const all = code.value; code.value = s.toUpperCase(); if (!ctx.net.invited(all)) enter({ t: 'join', code: s.toUpperCase() }); }; // davetin bütünü de yapıştırılabilir
  const lobby = h('div.oda', null, h('div.ikili', null, ctx.btn('btn.yellow', t('Ride together'), () => enter({ t: 'quick' })), ctx.btn('btn', t('New room'), () => enter({ t: 'create' }))), h('div.ikili', null, code, ctx.btn('btn', t('Join'), join)), said);
  async function invite() { const i = ctx.net.invitation(); if (!i) return; const r = await ctx.native?.share?.(i.text); if (r === 'copied') ctx.toast({ text: t('Invitation copied'), sub: t('Now send it to your friend') }); else if (!r) ctx.toast({ text: t('Could not copy'), kind: 'bad' }); }
  const sign = h('b.kodu'), count = h('p'), room = h('div.oda', null, h('div.kodlu', null, h('span', null, t('Room code')), sign, count), h('div.ikili', null, ctx.btn('btn.yellow', t('Ride'), () => ctx.ride()), ctx.btn('btn', t('Invite a friend'), invite), ctx.btn('btn', t('Leave the room'), () => { ctx.net.leave(); })), ctx.voice.row);
  const from = h('p'), ask = h('div.oda', null, h('h3', null, t('Your friend rides on another server')), from, h('div.ikili', null, ctx.btn('btn.yellow', t('Go there'), () => { going = true; ctx.net.accept(); }), ctx.btn('btn', t('Not now'), () => ctx.net.refuse())));
  const wait = h('div.oda', null, h('h3', null, t('Going to the room')), h('div.ikili', null, ctx.btn('btn', t('Cancel'), () => { going = false; ctx.net.leave(); })));

  function draw() {
    const n = ctx.net, S = n?.server; if (el.hidden) return; let show = server.el;
    if (n?.invite) { show = ask; text(from, n.invite.code ? t('Room {code} on {name}', n.invite) : n.invite.name); } else if (n?.room && !address) { show = room; text(sign, n.room.code); text(count, n.phase === 'back' ? sentence('net') : tn('{n} rider here|{n} riders here', n.riders.size + 1)); } else if (n?.phase === 'busy') show = wait; else if (S?.state === 'on' && !address) show = lobby;
    if (body.firstChild !== show) body.replaceChildren(show); where.hidden = show === server.el || !S?.name; text(where, S?.name || ''); server.draw();
  }
  ctx.bus.on('net', e => {
    if (e.what === 'no' && ['quick', 'create', 'join'].includes(e.to)) { going = false; const s = sentence(e.why, e.more); text(said, s); if (!el.hidden && body.firstChild !== lobby || el.hidden) ctx.toast({ text: s, kind: 'bad' }); }
    if (e.what === 'server' && ctx.net?.server.state === 'on' && ctx.net.server.from === 'typed') address = false; draw(); if (e.what === 'room' && ctx.net.room && going) { going = false; if (!el.hidden) ctx.ride(); }
  });
  return { el, draw, open(o) { address = false; if (o === 'davet') going = true; draw(); server.open(); draw(); }, close: server.close, esc() { if (!address) return false; address = false; draw(); return true; } };
}
