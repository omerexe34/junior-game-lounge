import { byId } from '../data/catalog.js';
import { ROOMS } from '../data/market.js';
import { t, tn } from '../i18n/index.js';
import { sentence } from '../net/words.js';
import { h, icon, text } from './dom.js';
import { skyText } from './gok.js';
import { empty, figure } from './kisiler.js';
import { bant } from './oge.js';
import { createRaceButton } from './yarissec.js';
import { createServer } from './sunucu.js';
import { backdrop } from './zemin.js';

/**
 * Online ekranı: başlıkta ve molada hep vardır. Dört hâli: sunucu yokken sunucu.js'in gövdesi · odaya giriş (kendin, birlikte sür, oda kur, kodla gel) · oda (herkes bisikletiyle dizili, birlikte yarış, davet) · başka sunucudan gelen davet.
 * Dördü de aynı kurulur: üst şeride bitişik beyaz levhada odanın kodu ya da kodun, adresin yazıldığı kutu · altta basamak basamak inen levhalar · sağ alt köşede tek sarı iş · altındaki koyu şeritte küçük işler.
 * Odaya girilince sürüş kendiliğinden başlar; oda kuran önce davet eder, sayfada kalır.
 */
const PLACES = 4; // yarış çıkışındaki yer: dolmayanın numarası durur
const BESIDE = 11, CROWD = 16, MOST = ROOMS[ROOMS.length - 1].seats, CALM = 4000; // açık şehirde sayfada duran yakındaki; CROWD: bundan kalabalıkta resimler yalnız görünürken durur; MOST: en büyük arkadaş odası; ms: kalabalıkta gelip geçenler için bu arayla yeniden çizilir
export function createOnline(ctx) {
  const net = () => ctx.net, code = h('input.kutu.odakod', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: false, enterkeyhint: 'go', maxlength: 300, 'aria-label': t('Room code'), placeholder: t('Room code'), oninput: () => text(said, ''), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); join(); } } }), said = h('p.uyari', { 'aria-live': 'polite' });
  const server = createServer(ctx), plate = h('div.odaplaka', { hidden: true }), entry = h('div.girdi', null, h('div', null, code, ctx.btn('btn.bos', t('Join'), () => join())), said), body = h('div.online'), el = ctx.page('cevrimici', t('Online'), body, [plate, entry, server.form]), see = backdrop(el); let address = false, going = false, late = 0; // address: sunucu varken adres kutusu açıldı; going: odaya girince sürülecek
  const enter = how => { going = how.t !== 'create'; text(said, ''); net()?.enter(how); }, join = () => { const s = code.value.replace(/[^a-z]/gi, '').slice(-5); if (!s) return code.focus(); code.blur(); going = true; text(said, ''); const all = code.value; code.value = s.toUpperCase(); if (!ctx.net.invited(all)) enter({ t: 'join', code: s.toUpperCase() }); }; // davetin bütünü de yapıştırılabilir
  async function invite() { const i = net()?.invitation(); if (!i) return; const r = await ctx.native?.share?.(i.text); if (r === 'copied') ctx.toast({ text: t('Invitation copied'), sub: t('Now send it to your friend') }); else if (!r) ctx.toast({ text: t('Could not copy'), kind: 'bad' }); }

  const small = (label, fn) => ctx.btn('btn', label, fn), big = (label, fn, sub) => ctx.btn('ok', [h('b', null, label), sub].filter(Boolean), fn, { 'data-focus': true }), where = small(t('Server'), () => { address = true; draw(); });
  // Üst şerit: odanın ayarları (yalnız sahibinde: boyu, saati ve havası, gok.js), dereceler ve çıkış. Odadayken hesabın yeri burası değildir, oyuncunun kendi sayfasıdır (kisi.js): yüz kişilik plakanın yanında "Odadan çık" da sığsın
  const times = small(t('Best times'), () => ctx.open('board')), ayar = ctx.btn('btn.dar', [icon('ayar'), h('span', null, t('Room settings'))], () => ctx.open('sky'), { 'aria-label': t('Room settings') }), mine = ctx.btn('btn.dar', [icon('kisi'), h('span', null, t('Account'))], () => ctx.open('account'), { 'aria-label': t('Account') }), out = small(t('Leave the room'), () => net()?.leave()), corner = h('div.kose', null, ayar, times, mine, out); el.querySelector('.ust').append(corner);
  // Giriş: solda oyuncunun kendisi, sağda iki yol
  const self = figure(ctx, () => ctx.open('person', '')), many = h('small'), lobby = h('div.salon', null, h('div.sira.tek', null, self.el), h('div.oalt', null, small(t('Change name'), () => ctx.open('person', '')), where), h('div.sagalt', null, ctx.btn('levha', h('b', null, t('New room for friends')), () => ctx.open('roomsize')), big(t('Ride together'), () => enter({ t: 'quick' }), many)));
  // Oda: yerler basamak basamak iner; sağda hattın adı, bandı ve yarış. Tek başınayken asıl iş çağırmaktır, yarış sürerken sürmek
  const row = h('div.sira.scroll'), alone = h('p.durumu', null, t('Nobody else is here yet. Send the code to a friend.')), state = h('p.durumu', { 'aria-live': 'polite' }), go = createRaceButton(ctx, { 'data-focus': true }, true), race = go.btn, line = h('b'), pick = ctx.btn('hatsec', [line, h('span', null, t('Change|line'))], () => ctx.open('racepick')), tape = bant();
  const call = small(t('Invite a friend'), () => invite()), callBig = big(t('Invite a friend'), () => invite()), grow = small(t('Bigger room'), () => ctx.open('roomsize')), ride = small(t('Ride'), () => ctx.ride()), rideBig = big(t('Ride'), () => ctx.ride());
  const room = h('div.salon', null, row, h('div.oalt', null, call, grow, ride, ctx.voice.row), h('div.sagalt', null, alone, state, pick, tape, race, callBig, rideBig)), figures = new Map(), sight = new IntersectionObserver(L => { for (const q of L) q.target.seen?.(q.isIntersecting || figures.size <= CROWD); }, { rootMargin: '200px' });
  // Tek soruluk hâller: solda levha, sağda işi
  const slab = (title, more, main) => h('div.salon', null, h('div.levhada.koyu.basamak', null, h('h3', null, title), ...more), main && h('div.sagalt', null, main));
  const from = h('p'), ask = slab(t('Your friend rides on another server'), [from, small(t('Not now'), () => net().refuse())], big(t('Go there'), () => { going = true; net().accept(); }));
  const wait = slab(t('Going to the room'), [small(t('Cancel'), () => { going = false; net()?.leave(); })]);

  /** Herkes numarasının yerinde, sıra herkesin ekranında aynıdır. Uzaklık yalnız sayfa açılırken ve biri gelip gidince yazılır: menüde kimse durmadan değişen sayı okumaz. */
  function people(n) {
    const city = n.room.city, own = n.room.owner, numb = s => (city ? null : s + 1), talk = n.room.voice && n.voice?.able, me = { id: 'ben', me: true, name: n.account.me.name || t('You'), no: numb(n.room.seat), wear: ctx.act('wear'), sub: own === n.room.seat ? t('You, owner of the room') : t('You') }, L = [me, ...n.others().slice(0, city ? BESIDE : 99).map(({ r, d }) => ({ id: r.id, name: r.name, no: numb(r.s), wear: r.wear, ses: talk && !r.hidden ? (r.muted ? 'sesyok' : 'ses') : '', talks: r.talks, gone: r.away || r.lost, sub: [r.s === own && t('Owner'), r.away || r.lost ? t('Away') : r.hidden ? t('Hidden') : Number.isFinite(d) ? t('{m} m away', { m: Math.round(d) }) : t('Not riding yet')].filter(Boolean).join(', ') }))];
    if (!city) { for (let no = 1; no <= PLACES && L.length < PLACES; no++) if (!L.some(q => q.no === no)) L.push({ id: 'bos' + no, no, none: true }); L.sort((a, b) => a.no - b.no); } // açık şehirde numara yoktur: önce kendin, sonra en yakındakiler
    row.classList.toggle('cok', L.length > PLACES);
    for (const [id, f] of figures) if (!L.some(q => q.id === id)) { sight.unobserve(f.el); f.el.remove(); figures.delete(id); } L.forEach((q, i) => { let f = figures.get(q.id); if (!f) { figures.set(q.id, f = q.none ? { el: empty(q.no) } : figure(ctx, () => ctx.open('person', q.me ? '' : q.id), true)); if (!q.none) sight.observe(f.el); } f.set?.(q); f.el.style.setProperty('--i', Math.min(i, 3)); if (row.children[i] !== f.el) row.insertBefore(f.el, row.children[i] || null); });
  }
  /** Arkadaş odası doldu: çağırmanın yerine sahibine büyük oda durur, herkes nedenini okur. Yalnız bu sayfada, sürüşte hiçbir şey çıkmaz. */
  function brim(n) {
    const r = n.room, own = !r.open && r.owner === r.seat, full = !r.open && n.count >= r.size; grow.hidden = !(full && own && r.size < MOST && n.account.pass.size <= r.size);
    return !full ? '' : own && r.knock ? t('The room is full, someone could not get in.') : n.count > r.size ? t('No one new can come in now.') : t('The room is full.');
  }
  function draw() {
    const n = net(), S = n?.server, T = ctx.together; if (el.hidden) return; let show = server.el;
    if (n?.invite) { show = ask; text(from, n.invite.code ? t('Room {code} on {name}', n.invite) : n.invite.name); } else if (n?.room && !address) {
      show = room; plate.replaceChildren(h('small', null, h('span', null, t('Room') + ' · '), n.room.city || n.count > n.room.size ? tn('{n} rider here|{n} riders here', n.count) : t('{n} of {m} riders', { n: n.count, m: n.room.size }), n.sky && !n.room.city ? h('span', null, ' · ' + skyText(n.sky)) : null), h('b', null, n.room.code)); people(n); const full = brim(n), busy = !!T?.busy, solo = !n.riders.size, back = n.phase === 'back'; go.draw(); race.hidden = tape.hidden = busy || solo || back; /* hat kopukken yarış başlatılamaz */ pick.hidden = race.hidden || n.room.open; text(line, t(T?.next?.name || ''));
      callBig.hidden = !solo; call.hidden = solo || !!full; alone.hidden = !solo || back; rideBig.hidden = solo || !race.hidden; ride.hidden = !rideBig.hidden; state.hidden = !busy && !back && !full; if (back) text(state, sentence('net')); else if (busy) text(state, T.race.phase === 'open' ? t('Race starting: {name}', { name: t(T.item?.name || '') }) : t('Race on: {name}', { name: t(T.item?.name || '') })); else text(state, full);
    } else if (n?.phase === 'busy') show = wait; else if (S?.state === 'on' && !address) { show = lobby; self.set({ me: true, name: n.account.me.name || t('You'), wear: ctx.act('wear'), sub: byId[ctx.store.data.loadout.bike]?.name || '' }); text(many, tn('{n} rider online|{n} riders online', S.riders)); many.hidden = !S.riders; }
    plate.hidden = out.hidden = show !== room; entry.hidden = show !== lobby; ayar.hidden = show !== room || !n.sky?.mine; mine.hidden = show === room; server.form.hidden = show !== server.el; corner.hidden = show !== room && show !== lobby; if (body.firstChild !== show) body.replaceChildren(show); where.hidden = !S?.name; server.draw();
  }
  ctx.bus.on('net', e => {
    if (e.what === 'no' && ['quick', 'create', 'join'].includes(e.to)) { going = false; const s = sentence(e.why, e.more); text(said, s); if (!el.hidden && body.firstChild !== lobby || el.hidden) ctx.toast({ text: s, kind: 'bad' }); }
    if (e.what === 'server' && net()?.server.state === 'on' && net().server.from === 'typed') address = false; if (e.what === 'riders' && (net()?.room?.city || net()?.riders.size > CROWD)) late ||= setTimeout(() => { late = 0; draw(); }, CALM); else if (e.what !== 'gate' && e.what !== 'call') draw(); if (e.what === 'room' && net()?.room && going) { going = false; if (!el.hidden) ctx.ride(); }
  });
  return { el, draw, open(o) { see(); address = false; if (o === 'davet') going = true; if (o === 'yeni') enter({ t: 'create' }); draw(); server.open(); draw(); }, close: server.close, esc() { if (!address) return false; address = false; draw(); return true; } };
}
