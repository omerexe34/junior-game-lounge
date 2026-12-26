import { hourAt } from './clock.js';
import { CALLS, SIZE, STATE, eachState, writeState } from './codec.js';
import { createAccount } from './account.js';
import { serverOf } from './config.js';
import { createLine } from './line.js';
import { blankPose, poseOf, same } from './pose.js';
import { Track } from './remotes.js';

const REST = 2000, GIVE_UP = 12000, TRIES = 3, SETTLE = 700; // ms: duran oyuncunun durumu bu arayla gider; bu sürede ya da bu kadar denemede girilemeyen odadan vazgeçilir; hat dönünce odanın iletisi bu kadar beklenir
const HOUR = 5, DRIFT = 0.03; // sn: günün saatine bakma arası; saat bundan çok şaşmışsa düzeltilir (oyun kendi akıtıyor, menüde durduğu kadar geri kalıyor)

/**
 * Birlikte sürüş: kimlik, oda, sürücüler, hazır sözler, kendi durumunu yollama. Ekranlar buradaki işlevleri çağırır ve bus'ta 'net' olayını dinler:
 *   { what: 'phase' }                        phase değişti; why: nedeni (words.js)
 *   { what: 'room' }  { what: 'riders' }     odaya girildi ya da çıkıldı; sürücüler değişti
 *   { what: 'in' | 'out', rider }            biri geldi, gitti
 *   { what: 'call', rider, k }               hazır söz
 *   { what: 'race' | 'gate', … }             odadaki yarış (docs/ONLINE.md)
 *   { what: 'no', to, why, more }            sunucu isteği geri çevirdi
 * phase: 'off' odada değil · 'busy' bağlanıyor, giriyor · 'in' odada · 'back' odadaydı, hattı koptu, dönüyor.
 * Adres yoksa ya da oyuncu birlikte sürmek istemediyse buradan ağa tek istek çıkmaz.
 */
export function createOnline({ store, bus, map, wear, player = null, ground = null, socket, fetch, address = serverOf(store.data.net?.server) }) {
  const account = createAccount({ store, bus, server: address, fetch }), tell = (what, more) => bus.emit('net', { what, ...more });
  let phase = 'off', why = '', want = null, giving = 0, room = null, race = null, worn = '', wearing = 0, renewed = false, settle = 0, hidden = false, hourT = 0, env = null;
  const riders = new Map(), pose = blankPose(), sent = blankPose(), packet = new Uint8Array(SIZE + 1); packet[0] = STATE; let slot = -1, restAt = -1e9, frame = 16.5, resting = false;

  const line = address ? createLine({ url: address + '/ride', socket, on: { message: heard, states, state: moved }, hello: () => { const w = wear(); worn = JSON.stringify(w); return { map: map(), token: account.me.token, wear: w }; } }) : null, { clock } = line || {};
  function set(p, reason = '') { if (p === phase && reason === why) return; phase = p; why = reason; tell('phase', { why }); }

  /* ---- Odaya girmek ---- */
  /** how: { t: 'quick', not } | { t: 'create' } | { t: 'join', code }. Kimlik yoksa misafir kimliği şimdi alınır; oyuncuya bir şey sorulmaz. */
  async function enter(how) {
    if (!line) return false; clearTimeout(giving); want = how; const mine = how; set('busy'); giving = setTimeout(() => fail('net'), GIVE_UP);
    if (!account.me.token) { const r = await account.guest(); if (want !== mine) return false; if (!r.ok) return fail(r.error, r); }
    if (line.state === 'on') line.send(ask(how)); else line.start(); return true;
  }
  const ask = how => ({ hour: env ? env.hour : undefined, ...how });
  function fail(reason, more) { clearTimeout(giving); const was = want; want = null; if (room) set('in'); else { line.stop(); set('off', reason); } tell('no', { to: was?.t || '', why: reason, more: more || {} }); return false; }
  function out(reason = '') { clearTimeout(giving); clearTimeout(settle); want = null; const had = room; room = null; race = null; riders.clear(); hourT = 0; if (had) { tell('room'); tell('race', { race: null, why: '' }); } line?.stop(); set('off', reason); }

  function moved(state, reason) {
    if (state === 'off') { if (reason === 'auth' && account.me.guest && !renewed) { renewed = true; account.forget(); const back = want || (room ? { t: 'join', code: room.code, again: true, open: room.open } : null); if (back) { room = null; riders.clear(); enter(back); return; } } if (reason) { const was = want; out(reason); if (was) tell('no', { to: was.t, why: reason, more: lastBye }); else tell('no', { to: '', why: reason, more: lastBye }); } }
    else if (state === 'wait' || state === 'join') { clearTimeout(settle); for (const r of riders.values()) r.track.present(false); if (room) set('back', reason); else if (want && (reason === 'busy' || line.tries >= TRIES)) fail(reason || 'net', lastBye); }
  }
  let lastBye = {};
  function heard(m) { const f = Object.hasOwn(on, m.t) && on[m.t]; if (f) f(m); }
  const on = {
    bye(m) { lastBye = m; },
    hello(m) {
      renewed = false; account.card(m.me); if (want) line.send(ask(want));
      else if (room) { clearTimeout(settle); settle = setTimeout(() => { if (room && line.state === 'on') { want = { t: 'join', code: room.code, again: true, open: room.open }; giving = setTimeout(() => fail('net'), GIVE_UP); line.send(ask(want)); } }, SETTLE); } // yeri tutulduysa oda kendiliğinden gelir; gelmediyse kodundan bulunur
      if (hidden) line.send({ t: 'away', on: true });
    },
    room(m) {
      clearTimeout(giving); clearTimeout(settle); want = null; const again = room?.code === m.code, old = new Map(again ? [...riders].map(([, r]) => [r.id, r]) : []); riders.clear();
      room = { code: m.code, open: !!m.open, seat: m.seat, hour: m.hour, at: m.at, tick: m.tick }; for (const r of m.riders) if (r.s !== m.seat) riders.set(r.s, rider(r, old.get(r.id))); slot = -1; restAt = -1e9; hourT = 0; dress(); set('in'); tell('room', { again }); take(m.race, '');
    },
    in(m) { if (!room || m.r.s === room.seat) return; const was = riders.get(m.r.s), same = was?.id === m.r.id, r = rider(m.r, same ? was : null); riders.set(m.r.s, r); tell('riders'); if (!same) tell('in', { rider: r }); },
    out(m) { const r = riders.get(m.s); if (!r) return; riders.delete(m.s); tell('riders'); tell('out', { rider: r }); },
    call(m) { const r = riders.get(m.s); if (r && !r.hidden && CALLS[m.k]) { r.call = m.k; r.callT = 4; tell('call', { rider: r, k: m.k }); } },
    name(m) { account.card({ ...account.me, name: m.name }); },
    race(m) { take(m.race, m.why || ''); },
    gate(m) { const q = race?.riders.find(r => r.s === m.s); if (q && m.i > q.g) { q.g = m.i; q.ms = m.ms; } tell('gate', m); },
    no(m) {
      if (m.to === 'wear') { wearing = setTimeout(() => { worn = ''; dress(); }, Math.min(30, m.wait || 3) * 1000); return; }
      if (want && ['quick', 'create', 'join'].includes(m.to)) { if (room && phase !== 'in') { clearTimeout(giving); want = null; return out(m.why); } return void fail(m.why, m); } tell('no', { to: m.to, why: m.why, more: m });
    },
  };
  function take(r, reason) { const was = race; race = r; if (was || r) tell('race', { race: r, was, why: reason }); }
  /** Bir sürücünün kartı. was: aynı sürücünün eskisi; hareketi sürsün diye izi ona kalır. */
  function rider(f, was) { const r = was || { track: new Track(), call: -1, callT: 0 }; r.s = f.s; r.id = f.id; r.name = f.name; r.wear = f.wear || {}; r.look = JSON.stringify(r.wear); r.away = !!f.away; r.lost = !!f.lost; r.hidden = account.hides(f.id); r.track.present(!r.away && !r.lost); return r; }
  function states(b) { if (!room) return; const now = clock.now(); eachState(b, (seat, o) => riders.get(seat)?.track.push(b, o, now)); }
  /** Giysi değişti mi: değiştiyse odaya haber verir. */
  function dress() { clearTimeout(wearing); if (line?.state !== 'on') return; const w = wear(), k = JSON.stringify(w); if (k === worn) return; worn = k; line.send({ t: 'wear', wear: w }); }
  bus.on('equip', () => { if (room) { clearTimeout(wearing); wearing = setTimeout(dress, 800); } }); // dükkânda art arda denenen parçalar tek iletide gider

  /* ---- Kendi durumu ---- */
  /** Odanın vuruşundan hemen önce yollanır: sunucuda en az bekleyen durum karşıda en taze görünür. Yarım yol, bir kare ve küçük bir pay önce. */
  function send(paused) {
    const { every, at } = room.tick, k = Math.floor((clock.now() + clock.rtt / 2 + Math.min(40, frame) + 4 - at) / every); if (k === slot) return; slot = k; const now = clock.now(); poseOf(player, pose, paused, ground); pose.t = now;
    if (pose.still = same(pose, sent)) { if (resting && now - restAt < REST) return; resting = true; restAt = now; } else resting = false; writeState(pose, packet, 1); if (line.bytes(packet)) Object.assign(sent, pose);
  }

  const doc = globalThis.document; doc?.addEventListener?.('visibilitychange', () => { hidden = doc.visibilityState === 'hidden'; if (!line || line.state === 'off') return; if (hidden) line.send({ t: 'away', on: true }); else { line.send({ t: 'away', on: false }); restAt = -1e9; line.poke(); } });
  globalThis.addEventListener?.('online', () => line?.poke());

  const api = {
    /** Sunucu adresi var mı: yoksa birlikte sürüşle ilgili hiçbir düğme görünmez. */
    available: !!line, address, account, clock, riders, get phase() { return phase; }, get why() { return why; }, get room() { return room; }, get race() { return race; }, get state() { return line?.state || 'off'; },
    enter, leave() { if (line?.state === 'on') line.send({ t: 'leave' }); out(); },
    send: m => !!line?.send(m), call: k => line?.send({ t: 'call', k }) || false,
    /** Sunucu ayakta mı, kaç kişi sürüyor. Kimlik istemez. */
    async look() { const r = await account.api('GET', '/health', undefined, { as: '', wait: 6000 }); return r.ok ? { ok: true, riders: r.riders || 0 } : { ok: false }; },
    hide(id, on) { account.hide(id, on); for (const r of riders.values()) if (r.id === id) r.hidden = on; tell('riders'); },
    /** Odadaki kendisi dışındakiler, yakından uzağa. */
    others() { const P = player?.pos; return [...riders.values()].map(r => ({ r, d: r.track.n && P ? Math.hypot(r.track.at(0).x - P.x, r.track.at(0).z - P.z) : Infinity })).sort((a, b) => a.d - b.d); },
    /** Oyunun ortamı (world.env): oda herkesle aynı saatte olsun diye. */
    use(e) { env = e; },
    /** Her karede. dt gerçek saniye; paused: oyuncu menüde. */
    update(dt, paused) {
      if (!room) return; frame += (dt * 1000 - frame) * 0.05; const now = clock.now(); if (line.state === 'on' && clock.ready && player && !hidden) send(paused);
      for (const r of riders.values()) { r.track.sample(now, dt); if (r.callT > 0 && (r.callT -= dt) <= 0) r.call = -1; }
      if (env && clock.ready && (hourT -= dt) <= 0) { hourT = HOUR; const h = hourAt(room.hour, now - room.at), d = Math.abs(h - env.hour); if (Math.min(d, 24 - d) > DRIFT) env.setHour(h); }
    },
  };
  return api;
}
