import { ROOMS } from '../data/market.js';
import { t, tn } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { skyText } from './gok.js';
import { figure } from './kisiler.js';
import { createRaceButton } from './yarissec.js';
import { createServer } from './sunucu.js';

/**
 * Online ekranı: başlıkta ve molada hep vardır. Dört hâli: sunucu yokken sunucu.js'in gövdesi · odaya giriş (kendin, birlikte sür, oda kur, kodla gel) · oda (herkes bisikletiyle dizili, birlikte yarış, davet) · başka sunucudan gelen davet.
 * Sunucunun adresi yalnız altta küçük bir düğmedir. Odaya girilince sürüş kendiliğinden başlar; oda kuran önce davet eder, sayfada kalır.
 */
const BESIDE = 11, CROWD = 16, MOST = ROOMS[ROOMS.length - 1].seats, CALM = 4000; // açık şehirde sayfada duran yakındaki; CROWD: bundan kalabalıkta resimler yalnız görünürken durur; MOST: en büyük arkadaş odası; ms: kalabalıkta gelip geçenler için bu arayla yeniden çizilir
export function createOnline(ctx) {
  const net = () => ctx.net, code = h('input.kutu.odakod', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: false, enterkeyhint: 'go', maxlength: 300, 'aria-label': t('Room code'), placeholder: t('Room code'), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); join(); } } }), said = h('p.uyari', { 'aria-live': 'polite' });
  let address = false, going = false, late = 0; const server = createServer(ctx), plate = h('div.odaplaka', { hidden: true }), body = h('div.online'), call = ctx.btn('btn', t('Invite a friend'), () => invite()), el = ctx.page('cevrimici', t('Online'), body, [plate, h('span.bosluk')]); // address: sunucu varken adres kutusu açıldı; going: odaya girince sürülecek
  const enter = how => { going = how.t !== 'create'; text(said, ''); net()?.enter(how); }, join = () => { const s = code.value.replace(/[^a-z]/gi, '').slice(-5); if (!s) return code.focus(); code.blur(); going = true; text(said, ''); const all = code.value; code.value = s.toUpperCase(); if (!ctx.net.invited(all)) enter({ t: 'join', code: s.toUpperCase() }); }; // davetin bütünü de yapıştırılabilir
  async function invite() { const i = net()?.invitation(); if (!i) return; const r = await ctx.native?.share?.(i.text); if (r === 'copied') ctx.toast({ text: t('Invitation copied'), sub: t('Now send it to your friend') }); else if (!r) ctx.toast({ text: t('Could not copy'), kind: 'bad' }); }

  const small = (label, fn) => ctx.btn('btn', label, fn), where = ctx.btn('btn.adres', '', () => { address = true; draw(); });
  // Giriş: solda oyuncunun kendisi, sağda üç yol
  const times = small(t('Best times'), () => ctx.open('board')), mine = small(t('Account'), () => ctx.open('account')), ayar = small(t('Room settings'), () => ctx.open('sky')), out = small(t('Leave the room'), () => net()?.leave()); el.querySelector('.ust').append(ayar, times, mine, out); // odada en çok üç düğme: 640 px'te, yüz kişilik plakanın yanında "Odadan çık" da sığsın. Sahibin boyu, saati ve havası tek sayfadadır (gok.js), hesap odadayken kendi resminin arkasındadır (kisi.js); altta yalnız sürüşün düğmeleri, asıl iş sağ altta
  const self = figure(ctx, () => ctx.open('person', '')), many = h('small'), lobby = h('div.salon', null, h('div.kadro', null, self.el), h('div.giris', null, h('div.ikili', null, code, small(t('Join'), join)), small(t('New room for friends'), () => ctx.open('roomsize')), said, ctx.btn('btn.yellow.iri', [t('Ride together'), many], () => enter({ t: 'quick' }), { 'data-focus': true })), where);
  // Oda
  const row = h('div.sira.scroll'), alone = h('p.yalniz', null, t('Nobody else is here yet. Send the code to a friend.')), state = h('p.odadurum', { 'aria-live': 'polite' }), go = createRaceButton(ctx, { 'data-focus': true }), race = go.btn, pick = ctx.btn('btn', t('Choose line'), () => ctx.open('racepick')), ride = small(t('Ride'), () => ctx.ride()), grow = small(t('Bigger room'), () => ctx.open('roomsize'));
  const room = h('div.salon.dolu', null, h('div.kadro', null, row, alone), ctx.voice.row, h('div.oalt', null, call, grow, state, h('i'), ride, pick, race)), figures = new Map(), sight = new IntersectionObserver(L => { for (const q of L) q.target.seen?.(q.isIntersecting || figures.size <= CROWD); }, { rootMargin: '200px' });
  const from = h('p'), ask = h('div.oda', null, h('h3', null, t('Your friend rides on another server')), from, h('div.ikili', null, ctx.btn('btn.yellow', t('Go there'), () => { going = true; net().accept(); }), small(t('Not now'), () => net().refuse())));
  const wait = h('div.oda', null, h('h3', null, t('Going to the room')), h('div.ikili', null, small(t('Cancel'), () => { going = false; net()?.leave(); })));

  /** Uzaklık yalnız sayfa açılırken ve biri gelip gidince yazılır: menüde kimse durmadan değişen sayı okumaz. */
  function people(n) {
    const me = { id: 'ben', name: n.account.me.name, seat: n.room.seat, wear: ctx.act('wear'), sub: n.room.owner === n.room.seat ? t('You, owner of the room') : t('You') }, L = [me, ...n.others().slice(0, n.room.city ? BESIDE : 99).map(({ r, d }) => ({ id: r.id, name: r.name, seat: r.s, wear: r.wear, gone: r.away || r.lost, sub: [r.s === n.room.owner && t('Owner'), r.away || r.lost ? t('Away') : r.hidden ? t('Hidden') : Number.isFinite(d) ? t('{m} m away', { m: Math.round(d) }) : t('Not riding yet')].filter(Boolean).join(', ') }))];
    for (const [id, f] of figures) if (!L.some(q => q.id === id)) { sight.unobserve(f.el); f.el.remove(); figures.delete(id); } L.forEach((q, i) => { let f = figures.get(q.id); if (!f) { figures.set(q.id, f = figure(ctx, () => ctx.open('person', q === me || q.id === 'ben' ? '' : q.id), true)); sight.observe(f.el); } f.set(q); if (row.children[i] !== f.el) row.insertBefore(f.el, row.children[i] || null); });
    alone.hidden = L.length > 1; row.classList.toggle('tek', L.length === 1); row.classList.toggle('cok', L.length > 4);
  }
  /** Arkadaş odası doldu: çağırmanın yerine sahibine büyük oda durur, herkes nedenini okur. Yalnız bu sayfada, sürüşte hiçbir şey çıkmaz. */
  function brim(n) {
    const r = n.room, own = !r.open && r.owner === r.seat, full = !r.open && n.count >= r.size; call.hidden = full; grow.hidden = !(full && own && r.size < MOST && n.account.pass.size <= r.size);
    return !full ? '' : own && r.knock ? t('The room is full, someone could not get in.') : n.count > r.size ? t('No one new can come in now.') : t('The room is full.');
  }
  function draw() {
    const n = net(), S = n?.server, T = ctx.together; if (el.hidden) return; let show = server.el;
    if (n?.invite) { show = ask; text(from, n.invite.code ? t('Room {code} on {name}', n.invite) : n.invite.name); } else if (n?.room && !address) {
      show = room; plate.replaceChildren(h('small', null, t('Room')), h('b', null, n.room.code), h('small', null, n.room.city || n.count > n.room.size ? tn('{n} rider here|{n} riders here', n.count) : t('{n} of {m} riders', { n: n.count, m: n.room.size })), n.room.city ? '' : h('small.gokyazi', null, skyText(n.sky))); people(n); const full = brim(n), busy = T?.busy, solo = !n.riders.size, back = n.phase === 'back'; go.draw(); race.hidden = busy || solo || back; /* hat kopukken yarış başlatılamaz */ pick.hidden = race.hidden || n.room.open; call.classList.toggle('yellow', solo); call.classList.toggle('sona', solo); ride.classList.toggle('yellow', !solo && race.hidden); state.hidden = !busy && !back && !full; if (back) text(state, sentence('net')); else if (busy) text(state, T.race.phase === 'open' ? t('Race starting: {name}', { name: t(T.item?.name || '') }) : t('Race on: {name}', { name: t(T.item?.name || '') })); else text(state, full);
    } else if (n?.phase === 'busy') show = wait; else if (S?.state === 'on' && !address) { show = lobby; const m = n.account.me; self.set({ name: m.name || t('You'), seat: 0, wear: ctx.act('wear'), sub: m.token ? t('Change name') : '' }); text(many, tn('{n} rider online|{n} riders online', S.riders)); many.hidden = !S.riders; }
    plate.hidden = out.hidden = show !== room; ayar.hidden = show !== room || !n.sky?.mine; mine.hidden = show !== lobby; times.hidden = show !== room && show !== lobby; if (body.firstChild !== show) body.replaceChildren(show); where.hidden = !S?.name; text(where, t('Server')); server.draw();
  }
  ctx.bus.on('net', e => {
    if (e.what === 'no' && ['quick', 'create', 'join'].includes(e.to)) { going = false; const s = sentence(e.why, e.more); text(said, s); if (!el.hidden && body.firstChild !== lobby || el.hidden) ctx.toast({ text: s, kind: 'bad' }); }
    if (e.what === 'server' && net()?.server.state === 'on' && net().server.from === 'typed') address = false; if (e.what === 'riders' && (net()?.room?.city || net()?.riders.size > CROWD)) late ||= setTimeout(() => { late = 0; draw(); }, CALM); else if (e.what !== 'gate' && e.what !== 'call') draw(); if (e.what === 'room' && net()?.room && going) { going = false; if (!el.hidden) ctx.ride(); }
  });
  return { el, draw, open(o) { address = false; if (o === 'davet') going = true; if (o === 'yeni') enter({ t: 'create' }); draw(); server.open(); draw(); }, close: server.close, esc() { if (!address) return false; address = false; draw(); return true; } };
}
