import { createBeat, hourAt } from './clock.js';
import { BESIDE, CALLS, DOTS, PACK, RAINS, SEATS, SIZE, STATE, VOICES, eachState, writeState } from './codec.js';
import { createAccount } from './account.js';
import { nameOf } from './config.js';
import { createCrowd } from './crowd.js';
import { createLine } from './line.js';
import { inviteLink, readInvite } from './invite.js';
import { blankPose, poseOf, same } from './pose.js';
import { Track } from './remotes.js';
import { createFinder } from './server.js';
import { createVoice } from './voice.js';
import { t } from '../i18n/index.js';

const REST = 2000, GIVE_UP = 12000, TRIES = 3, SETTLE = 700, FORGET = 300e3; // ms: duran oyuncunun durumu bu arayla gider; bu sürede ya da bu kadar denemede girilemeyen odadan vazgeçilir; hat dönünce odanın iletisi bu kadar beklenir; bu kadar dönemeyen odadan çıkmış sayılır
const LONELY = 30e3, WANDER = 2000, FOLK = 8000, WIDE = 150, SPARSE = 4; // ms: odada bakan yokken durum bu arayla gider (sunucu, hiç kımıldamayanı çıkarır); ms: açık şehirde yanında kimse yokken süren bu arayla yazar (sunucu kime yaklaştığını bilsin); ms: kodlu odada bu kadar birlikte duran arkadaş sayılır; m: herkes bundan uzaktaysa dört vuruşta bir yazılır, sunucu zaten fazlasını geçirmez
const TOLD = new Set(['day', 'idle', 'elsewhere', 'banned', 'auth', 'net']); // odadan bunlarla düşen oyuncu nedenini duymalıdır; çıkış, hesap silme gibi kendi yaptıkları sessizdir
const HOUR = 5, DRIFT = 0.03; // sn: günün saatine bakma arası; saat bundan çok şaşmışsa düzeltilir (oyun kendi akıtıyor, menüde durduğu kadar geri kalıyor)

/**
 * Birlikte sürüş: kimlik, oda, sürücüler, hazır sözler, kendi durumunu yollama. Ekranlar buradaki işlevleri çağırır ve bus'ta 'net' olayını dinler:
 *   { what: 'phase' }                        phase değişti; why: nedeni (words.js)
 *   { what: 'room' }  { what: 'riders' }     odaya girildi ya da çıkıldı; sürücüler değişti
 *   { what: 'in' | 'out', rider }            biri geldi, gitti (açık şehirde yalnız arkadaşlar için 'in': yabancılar hep gelip geçer, orada 'riders' yeter)
 *   { what: 'call', rider, k }               hazır söz
 *   { what: 'race' | 'gate', … }             odadaki yarış (docs/ONLINE.md)
 *   { what: 'voice' }  { what: 'talk', rider } konuşma: düğmenin hâli; arkadaş konuştu, sustu (voice.js, net.voice)
 *   { what: 'sky' }  { what: 'owner', mine }   odanın saati ya da havası değişti; odanın sahibi değişti (mine: artık sensin)
 *   { what: 'size', size }                     arkadaş odası kaç kişilik, değişti (sahibi geçiş aldı, geçişi bitti); room.size
 *   { what: 'knock' }                        odamın sahibiyim, biri dolu olduğu için giremedi; room.knock
 *   { what: 'pass' }                         kendi oda geçişim değişti: account.pass
 *   { what: 'no', to, why, more }            sunucu isteği geri çevirdi. Odadan düşen oyuncuya to: 'join' (hangi nedenlerde: TOLD). why 'full': more { size, count }
 *   { what: 'server' }                       net.server değişti (server.js)
 *   { what: 'invite' }                       net.invite: başka sunucudan davet geldi, oyuncuya sorulur
 * phase: 'off' odada değil · 'busy' bağlanıyor, giriyor · 'in' odada · 'back' odadaydı, hattı koptu, dönüyor.
 * Oyuncu birlikte sürmek istemediyse buradan ağa tek istek çıkmaz.
 */
export function createOnline({ store, bus, built = '', pointer, reach, map, wear, player = null, ground = null, env = null, socket, fetch, mic }) {
  const finder = createFinder({ store, bus, built, pointer, reach, fetch, move: change, engaged: () => !!room || line.state !== 'off' }), account = createAccount({ store, bus, server: () => finder.address, fetch, silent: () => { finder.lost(); } }), tell = (what, more) => bus.emit('net', { what, ...more });
  let phase = 'off', why = '', want = null, giving = 0, room = null, race = null, worn = '', wearing = 0, renewed = false, passing = false, settle = 0, hidden = false, hourT = 0, since = 0, bye = {}, moving = null, ended = null, who = '', invite = null, mine0 = null, synced = false; // mine0: oyuncunun kendi günü { hour, at }, odadan çıkınca ona dönülür; synced: sunucunun saati bir kez öğrenildi; passing: girilen oda istenen değil, istenen birazdan gelir; since: hattın koptuğu an; moving: kimlik değişirken dönülecek oda; ended: yanıtı görülmemiş bitiş; who: hattın kimliği
  const crowd = createCrowd(), near = new Set(), met = new Set(), shown = new Map(), points = []; let folkT = 0, lookT = 0, dotAt = -1e9; const riders = new Map(), pose = blankPose(), sent = blankPose(), packet = new Uint8Array(1 + PACK * SIZE); packet[0] = STATE; let packed = 0; const beat = createBeat(); let slot = -1, restAt = -1e9, frame = 16.5, resting = false;

  const line = createLine({ url: () => finder.address + '/ride', socket, on: { message: heard, states, state: moved }, hello: () => { const w = wear(); worn = JSON.stringify(w); who = account.me.id; return { map: map(), token: account.me.token, wear: w, voice: voice.hears, sky: true, city: true, rooms: true, friends: account.friends }; } }), { clock } = line, voice = createVoice({ store, bus, line, riders, account, player, mic });
  function set(p, reason = '') { if (p === phase && reason === why) return; phase = p; why = reason; tell('phase', { why }); }

  /* ---- Odaya girmek ---- */
  /** how: { t: 'quick', not } | { t: 'create' } | { t: 'join', code }. Kimlik yoksa misafir kimliği şimdi alınır; oyuncuya bir şey sorulmaz. */
  async function enter(how) {
    want = how; clearTimeout(giving); set('busy'); if (line.state === 'off') { const r = await finder.find(); if (want !== how) return false; if (!r.ok && (!r.address || r.why !== 'net')) return fail(r.why || 'closed', r); } wait(); // susan sunucu yenileniyor olabilir: hat birkaç kez dener
    if (!account.me.token) { if (account.me.out) return fail('auth'); const r = await account.guest(); if (want !== how) return false; if (!r.ok) return fail(r.error, r); }
    if (line.state === 'on') line.send(ask(how)); else line.start(); return true;
  }
  const wait = () => { clearTimeout(giving); giving = setTimeout(() => fail('net'), GIVE_UP); }, ask = how => ({ ...(env && { hour: env.hour }), friends: account.friends, ...how }), ownerId = () => (room.owner === room.seat ? account.me.id : riders.get(room.owner)?.id);
  const home = () => ({ t: 'join', code: room.code, again: true, open: room.open, ...(!room.open && { hold: room.hold, rain: room.rain, ...(room.hold && { hour: room.hour }), owner: ownerId() }) }); // sunucu yenilendiyse ilk gelen odayı aynı kodla kurar
  function fail(reason, more = {}) { clearTimeout(giving); const was = want; if (room && !was?.again && !moving) { want = null; set(line.state === 'on' ? 'in' : 'back'); if (passing) { passing = false; tell('room', { again: false }); } } else out(reason); tell('no', { to: was?.t || '', why: reason, more }); return false; }
  function out(reason = '') {
    clearTimeout(giving); clearTimeout(settle); clearTimeout(wearing); want = moving = ended = null; passing = synced = false; if (room && env && mine0) env.setHour(hourAt(mine0.hour, performance.now() - mine0.at)); mine0 = null; const had = room, raced = race; room = race = null; since = 0; riders.clear(); shown.clear(); crowd.clear(); met.clear(); voice.enter(null); line.stop(); set('off', reason); if (had) tell('room'); if (raced) tell('race', { race: null, was: raced, why: '' });
  }

  /** Başka sunucuya geçildi. Kendiliğinden geçişte (sahibi taşınmış) aynı odaya orada dönülür: ilk gelen odayı aynı kodla kurar. */
  function change(to, own) {
    const busy = !!room || line.state !== 'off', back = busy && own ? want || (room ? home() : null) : null; if (busy) line.stop(); account.move(own); bus.emit('net', { what: 'sign' }); if (back) enter(back); else if (busy) out(); // boştayken geçildiyse enter zaten beklemededir ya da kimse bir şey istememiştir
  }
  /** Davetteki odaya. */
  async function come({ code, server }) { invite = null; if (room?.code === code && server === finder.address) return true; if (server !== finder.address) { const r = await finder.visit(server); if (!r.ok) { if (!r.why) return false; /* bağlantıya iki kez basıldı, sonraki sürüyor */ tell('no', { to: 'join', why: r.why === 'other' || r.why === 'silent' ? 'net' : r.why, more: r }); return false; } } return code ? enter({ t: 'join', code }) : true; }

  function moved(state, reason) {
    if (state === 'off' && reason) {
      const back = want || (room ? home() : null); if (back && reason === 'auth' && account.me.guest && !renewed) { renewed = true; account.forget(); return void enter(back); } // hükümsüz misafir: yenisi sessizce alınır
      if (back && reason === 'account') { if (account.me.id !== who) return void enter(back); want = null; moving = back; wait(); return set('busy'); } // hesaba giriliyor: yeni belirteç birazdan gelir
      if (reason === 'auth') account.expire(); const was = want?.t || (room && TOLD.has(reason) ? 'join' : ''); out(reason); tell('no', { to: was, why: reason, more: bye });
    } else if (state === 'wait' || state === 'join') {
      clearTimeout(settle); if (want?.again && room) { clearTimeout(giving); want = null; } if (want) { if (reason === 'busy' || line.tries >= TRIES) fail(reason || 'net', bye); } else if (room) { since ||= performance.now(); if (performance.now() - since > FORGET && line.tries > 8) { out('net'); tell('no', { to: 'join', why: 'net', more: {} }); } else { set('back', reason); if (line.tries > 2 && line.tries % 3 === 0) finder.lost(); } }
    }
  }
  bus.on('net', e => { if (e.what !== 'sign' || line.state === 'off' && !moving || account.me.id === who) return; const back = moving || want || (room ? home() : null); moving = null; line.stop(); if (back) enter(back); }); // başka kimliğe geçildi: aynı odaya onunla dönülür

  function heard(m) { if (Object.hasOwn(on, m.t)) on[m.t](m); }
  const on = {
    bye(m) { bye = m; },
    hello(m) {
      renewed = false; bye = {}; account.card(m.me); account.passed(m.pass); if (want) line.send(ask(want));
      else if (room) { clearTimeout(settle); settle = setTimeout(() => { if (!room || want || line.state !== 'on') return; want = home(); wait(); line.send(ask(want)); }, SETTLE); } // yeri tutulduysa oda kendiliğinden gelir; gelmediyse kodundan bulunur
      if (hidden) line.send({ t: 'away', on: true });
    },
    room(m) {
      if (!(m.tick?.every > 0) || !Array.isArray(m.riders)) throw new Error('bozuk oda');
      passing = !!want && (want.code ? want.code.toUpperCase() !== m.code : !!m.back); if (!passing) { clearTimeout(giving); want = null; } clearTimeout(settle); since = 0; // bağlanınca gelen eski oda ya da art arda iki istekten ilkinin yanıtı: sunucu oyuncuyu oraya koydu, sonraki istek geri çevrilirse orada kalınır
      const again = room?.code === m.code, old = new Map(again ? [...riders].map(([, r]) => [r.id, r]) : []); riders.clear();
      if (env && !mine0) mine0 = { hour: env.hour, at: performance.now() }; if (!again) { crowd.clear(); met.clear(); } crowd.count = m.count || 0; room = { size: m.size || m.city || SEATS, city: m.city || 0, n: m.n ?? -1, owner: m.owner ?? -1, hold: !!m.hold, rain: RAINS.includes(m.rain) ? m.rain : RAINS[0], code: m.code, open: !!m.open, seat: m.seat, hour: m.hour, at: m.at, tick: m.tick, voice: !!m.voice }; for (const r of m.riders) if (r.s !== m.seat) riders.set(r.s, card(r, old.get(r.id))); folk(); slot = -1; restAt = -1e9; resting = false; hourT = 0; dress(); if (!passing) { set('in'); tell('room', { again }); } voice.enter(room); take(m.race || null, '');
    },
    in({ r: f }) { if (!room || f.s === room.seat) return; const was = riders.get(f.s), same = was?.id === f.id, r = card(f, same ? was : null); riders.set(f.s, r); folk(); tell('riders'); if (!same) tell('in', { rider: r }); },
    /** Açık şehir: çevremdekiler değişti. Tek ileti, tek haber: kalabalıkta her gelen için ekran yeniden çizilmez. */
    near(m) {
      if (!room) return; for (const s of m.out || []) riders.delete(s); const pals = []; for (const f of m.in || []) { const was = riders.get(f.s), same = was?.id === f.id, r = card(f, same ? was : null); if (!same) for (const [s, q] of riders) if (q.id === f.id) riders.delete(s); riders.set(f.s, r); if (!same && account.friends.includes(f.id) && !met.has(f.id)) { met.add(f.id); pals.push(r); } }
      tell('riders'); for (const rider of pals) tell('in', { rider });
    },
    out(m) { const r = riders.get(m.s); if (!r) return; riders.delete(m.s); room.knock = false; folk(); tell('riders'); tell('out', { rider: r }); },
    size(m) { if (room && m.size > 0) { room.size = m.size; room.knock = false; tell('size', { size: m.size }); } }, /** Sahibiyim, biri dolu odama giremedi. room.knock yer açılana dek durur. */ knock() { if (room) { room.knock = true; tell('knock'); } }, pass(m) { account.passed(m.pass); },
    sky(m) { if (!room) return; room.hour = m.hour; room.at = m.at; room.hold = !!m.hold; room.rain = RAINS.includes(m.rain) ? m.rain : RAINS[0]; hourT = 0; tell('sky'); },
    owner(m) { if (room) { room.owner = m.s; tell('owner', { mine: m.s === room.seat }); } },
    voice(m) { if (room) { room.voice = !!m.on; voice.enter(room); } },
    call(m) { const r = riders.get(m.s); if (r && !r.hidden && CALLS[m.k]) { r.call = m.k; r.callT = 4; tell('call', { rider: r, k: m.k }); } },
    name(m) { account.card({ ...account.me, name: m.name }); },
    race(m) { take(m.race || null, m.why || ''); },
    gate(m) { const q = race?.riders.find(r => r.s === m.s); if (q && m.i > q.g) { q.g = m.i; q.ms = m.ms; } tell('gate', m); },
    no(m) {
      if (m.to === 'wear') { clearTimeout(wearing); wearing = setTimeout(() => { worn = ''; dress(); }, Math.min(30, m.wait || 3) * 1000); return; }
      if (!want || !['quick', 'create', 'join'].includes(m.to)) return tell('no', { to: m.to, why: m.why, more: m }); fail(m.why, m); // dönülecek oda artık yok ya da istenen odaya girilemedi
    },
  };
  /** Bir sürücünün kartı. was: aynı sürücünün eskisi; hareketi sürsün diye izi ona kalır. */
  function card(f, was) { const r = was || { track: new Track(), call: -1, callT: 0 }; r.s = f.s; r.n = f.n ?? -1; r.id = f.id; r.name = f.name; r.wear = f.wear || {}; r.look = JSON.stringify(r.wear); r.away = !!f.away; r.lost = !!f.lost; r.hidden = account.hides(f.id); r.muted = account.mutes(f.id); r.talks ||= false; r.track.present(!r.away); return r; }
  /** Kalabalık arkadaş odasında çizilecekler: en yakın BESIDE kişi (seçilmiş olan biraz daha yakın olana yerini vermez). Ötekiler listede vardır, haritada noktadır. Dönen: değişti mi. */
  function folk() {
    if (riders.size <= BESIDE) { shown.clear(); return false; } const P = player?.pos, L = [...riders.values()].map(r => { const at = r.track.n && P ? r.track.at(0) : null; return { r, d: at ? Math.hypot(at.x - P.x, at.z - P.z) * (shown.get(r.s) === r ? 0.72 : 1) : 1e9 }; }).sort((a, b) => a.d - b.d).slice(0, BESIDE);
    const same = shown.size === L.length && L.every(q => shown.get(q.r.s) === q.r); if (!same) { shown.clear(); for (const { r } of L) shown.set(r.s, r); } return !same;
  }
  function states(b) { if (b[0] === VOICES) return voice.take(b); if (b[0] === DOTS) { if (room) crowd.take(b, performance.now()); return; } if (!room || !clock.ready) return; const now = clock.now(); eachState(b, (seat, o) => riders.get(seat)?.track.push(b, o, now)); }
  /** Giysi değişti mi: değiştiyse odaya haber verir. */
  function dress() { clearTimeout(wearing); if (line.state !== 'on') return; const w = wear(), k = JSON.stringify(w); if (k === worn) return; worn = k; line.send({ t: 'wear', wear: w }); }
  bus.on('equip', () => { if (room) { clearTimeout(wearing); wearing = setTimeout(dress, 800); } }); // dükkânda art arda denenen parçalar tek iletide gider

  /* ---- Yarış ---- */
  const mine = () => race?.riders.find(q => q.s === room?.seat) || null, since0 = fine => (race?.at ? Math.max(0, Math.round(clock.now() - race.at)) + fine : 0);
  function take(r, reason) {
    const was = race; race = r; if (r?.phase === 'count' && was?.at !== r.at) line.sync(); if (was || r) tell('race', { race: r, was, why: reason }); if (!ended) return; const q = mine();
    if (!r || r.at !== ended.at || !q || q.end || q.out) ended = null; else if (r.phase === 'run') line.send({ t: 'end', ms: ended.ms, fine: ended.fine }); // bitiş yolda kalmıştı
  }

  /* ---- Kendi durumu ---- */
  /** Yazdığım durumu kim görecek? 0: odada bakan yok · 1: herkes uzakta, sunucu onlara dört durumdan birini geçirir (server/src/rooms.js FAR) · 2: yakında biri var. */
  function watched() { let w = 0; for (const r of riders.values()) if (!r.away && !r.lost) { const at = r.track.n ? r.track.at(0) : null; if (!at || Math.hypot(at.x - pose.x, at.z - pose.z) < WIDE) return 2; w = 1; } return w; }
  /**
   * Odanın vuruşundan hemen önce yollanır: sunucuda en az bekleyen durum karşıda en taze görünür. Yarım yol, bir kare ve küçük bir pay önce.
   * Her vuruşta bir durum yazılır, tick.pack tanesi bir iletide gider (bedava sunucu gelen iletiyi sayar). Kalkış, duruş ve uzaktaki sürücü beklemeden gider.
   */
  function send(paused, t) { // t: oyuncunun şu anki yerinin anı; dünya bu karede daha ilerlemedi, bir önceki karenindir
    const { every, at, pack = 1 } = room.tick, now = clock.now(), k = Math.floor((now + clock.rtt / 2 + Math.min(40, frame) + 4 - at) / every); if (k === slot) return; if (k > slot + 4) packed = 0; slot = k;
    const eyes = watched(); if (eyes === 1 && k % SPARSE || !eyes && now - restAt < (room.city && Math.hypot(player.pos.x - sent.x, player.pos.z - sent.z) > 1 ? WANDER : LONELY)) { packed = 0; return; } poseOf(player, pose, paused, ground); pose.t = t;
    if (pose.still = same(pose, sent)) { if (resting && (!eyes || now - restAt < REST)) return; } writeState(pose, packet, 1 + packed++ * SIZE); Object.assign(sent, pose);
    if (eyes > 1 && !pose.still && !resting && packed < Math.min(pack, PACK)) return; const gone = line.bytes(packet.subarray(0, 1 + packed * SIZE)); packed = 0; if (gone) { resting = pose.still; restAt = now; }
  }

  const doc = globalThis.document; doc?.addEventListener?.('visibilitychange', () => { hidden = doc.visibilityState === 'hidden'; if (line.state === 'off') return; if (hidden) line.send({ t: 'away', on: true }); else { line.send({ t: 'away', on: false }); restAt = -1e9; line.poke(); } });
  globalThis.addEventListener?.('online', () => line.poke());

  return {
    /** Sunucuyu bulan (server.js). */ server: finder, get address() { return finder.address; },
    /** Odaya çağıran hazır söz: { code, link, text } ya da odada değilse null. */
    invitation() { if (!room) return null; const link = inviteLink(finder.address, room.code); return { code: room.code, link, text: t('Ride with me in Stepdown. Room {code}', { code: room.code }) + '\n' + link }; },
    /** Davet bağlantısıyla gelindi. Sunucu aynıysa ya da bilinen sunucu yoksa doğrudan odaya; başkaysa invite { code, name } olur, oyuncu accept ya da refuse der. Dönen: bağlantı bizim mi. */
    invited(link) { const i = readInvite(link); if (!i) return false; if (!finder.address || i.server === finder.address) come(i); else if (i.code) { invite = { ...i, name: nameOf(i.server) }; tell('invite'); } return true; },
    get invite() { return invite && { code: invite.code, name: invite.name }; }, accept: () => (invite ? come(invite) : Promise.resolve(false)), refuse() { invite = null; tell('invite'); },
    voice, account, clock, riders, /** Çizilecekler (yer -> sürücü): kalabalık arkadaş odasında yakındakiler, öteki yerlerde herkes. */ get near() { return riders.size > BESIDE ? shown : riders; }, /** Çizilebilecek en çok öteki sürücü. */ seats: BESIDE + 1, /** Odada kaç kişi, ben dahil. */ get count() { return !room ? 0 : room.city ? Math.max(crowd.count, riders.size + 1) : riders.size + 1; },
    /** Açık şehirde ya da kalabalık arkadaş odasında yanımda olmayanların haritadaki yerleri: { x, z } dizisi. */
    get dots() { if (room && !room.city && shown.size) { points.length = 0; for (const r of riders.values()) if (shown.get(r.s) !== r && !r.hidden && r.track.n && !r.track.view.hidden) points.push(r.track.view); return points; } if (!room?.city) return null; const now = performance.now(); if (now - dotAt < 250) return crowd.list; dotAt = now; near.clear(); near.add(room.n); for (const r of riders.values()) near.add(r.n); return crowd.draw(now, near); },
    get phase() { return phase; }, get why() { return why; }, get room() { return room; }, get race() { return race; }, get state() { return line.state; }, /** Bağlı ama veri akmıyor: göstergede söylenir. */ get weak() { return !!room && (phase === 'back' || line.weak); },
    /** Odanın göğü: { hour, hold, rain, mine: seçen benim }; odada değilken ya da sunucunun saati daha bilinmezken null. */
    get sky() { return room && synced ? { hour: room.hour, hold: room.hold, rain: room.rain, mine: room.owner === room.seat } : null; },
    /** Yalnız odanın sahibi: { hour } bu saatte durur, { run: true } akar, { rain } codec.js RAINS. */
    setSky: m => line.send({ t: 'sky', ...m }),
    enter, leave() { line.send({ t: 'leave' }); out(); }, call: k => line.send({ t: 'call', k }),
    /** Odadaki yarış: m race { course: codec.js courseOf } | race-in | race-pass | race-go | race-out. */
    send: m => line.send(m), mine,
    /** Yarışta geçilen kapı ve bitiş. fine: kaçan kapıların cezası (ms); ms: çizginin geçildiği an (kareler arasında), verilmezse şu an sunucunun saatinden okunur. Dönen: süre ya da 0. */
    gate(i, fine = 0, ms = since0(fine)) { if (race?.phase !== 'run') return 0; line.send({ t: 'gate', i, ms, fine }); return ms; },
    finish(fine = 0, ms = since0(fine)) { if (race?.phase !== 'run' || ended) return 0; ended = { at: race.at, ms, fine }; line.send({ t: 'end', ms, fine }); return ms; },
    /** Sunucu ayakta mı, kaç kişi sürüyor. Kimlik istemez. */
    look: () => finder.find(true),
    hide(id, on) { account.hide(id, on); for (const r of riders.values()) if (r.id === id) r.hidden = on; tell('riders'); },
    /** Odadaki kendisi dışındakiler, yakından uzağa (ekranlar için; her karede çağrılmaz). */
    others() { const P = player?.pos; return [...riders.values()].map(r => ({ r, d: r.track.n && P ? Math.hypot(r.track.at(0).x - P.x, r.track.at(0).z - P.z) : Infinity })).sort((a, b) => a.d - b.d); },
    /** Her karede. dt gerçek saniye; paused: oyuncu menüde; absent: oyuncu değil başlık filmi sürüyor, durumu yollanmaz. */
    update(dt, paused, absent = false) {
      if (!room) return; frame += (dt * 1000 - frame) * 0.05; const now = beat(clock.now(), dt * 1000); voice.update(dt); if (line.state === 'on' && clock.ready && player && !hidden && !absent) send(paused, now - dt * 1000);
      const many = riders.size > BESIDE; for (const r of riders.values()) {
        // Kalabalık odada yanımda olmayan yalnız haritada noktadır: saniyede on kez, sırayla akar
        if (many && shown.get(r.s) !== r) { r.idle = (r.idle ?? r.s % 10 / 100) + dt; if (r.idle >= 0.1) { r.track.sample(now, r.idle); r.idle = 0; } } else r.track.sample(now, dt);
        if (r.callT > 0 && (r.callT -= dt) <= 0) r.call = -1; }
      if (!room.open && (folkT += dt) > FOLK / 1000) { folkT = 0; for (const r of (riders.size > BESIDE ? shown : riders).values()) if (!r.lost && !r.hidden) account.befriend(r.id); }
      if (riders.size > BESIDE && (lookT += dt) > 1) { lookT = 0; if (folk()) tell('riders'); }
      synced ||= clock.ready; if (env && clock.ready && (hourT -= dt) <= 0) { hourT = HOUR; const h = hourAt(room.hour, now - room.at), d = Math.abs(h - env.hour); if (Math.min(d, 24 - d) > DRIFT || env.flowing === room.hold) env.setHour(h, room.hold); }
    },
  };
}
