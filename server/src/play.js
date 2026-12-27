import { pong } from '../../src/net/clock.js';
import { PACK, PING, PROTOCOL, SIZE, STATE, VOICE, VOICE_MAX, eachFrame } from '../../src/net/codec.js';
import { createLimiter } from './limits.js';
import { Refusal, refuse } from './refusal.js';
import { readWear } from './rooms.js';

const HELLO = 8000, BEAT = 2000, LATE = 2500, DEAD = 12000; // ms: kendini tanıtma süresi, yoklama aralığı, yanıtı bu kadar geciken telefona durum yollanmaz, bu kadar susan kopmuş sayılır
const MUTE = 6000, LONG = 4096; // ms: hattın yoklaması yoksa bu kadar durum yollamayan telefonun hattı tıkalı sayılır; bir iletinin en büyük boyu (bayt)
const THIN = 4e3, QUIET = 7000; // bayt: bu kadar bekleyeni olan hatta ses gitmez, yeri durumlarındır; ms: yoklaması olmayan hat bu kadar susunca ses gitmez (oyun beş saniyede bir saat sorar)
const PILE = 16e3, HEAP = 1e6; // bayt: birikince durum atlanır, taşınca bağlantı kapanır

/**
 * Birlikte sürüşün bağlantıları (WebSocket, /ride). Oda kuralları rooms.js'te; burada kim olduğu, hızı ve hattın durumu denetlenir.
 * flood: [saniyede, birikimi]; taşan bağlantı kapatılır. crowd: bir adresten en çok bağlantı. doors: bir adresten yeni bağlantının hızı.
 * Soketi taşıyan verir (node.js, bulut/src/isci.js): serve({ send(yazı ya da bayt), open, piled yollanamadan bekleyen bayt, close(kod, neden), kill() beklemeden, ping() }, adresi) -> { message(yazı ya da bayt), pong(), close() }.
 * Cloudflare'in soketinde yoklama yoktur (ping: null): tıkalı hattı telefon anlar, saat sorusuna yanıt alamayınca durum yollamayı keser (src/net/line.js weak); o zaman ona da yollanmaz.
 */
export function createPlay({ accounts, rooms, max = 1500, day = null, flood: [fast, most] = [120, 600], crowd = Infinity, doors: door = [1, 60], now = () => performance.now(), log = console }) {
  const lines = new Set(), homes = new Map(), doors = createLimiter(...door, now), rare = createLimiter(4, 24, now);

  function serve(ws, from = '') {
    let rider = null, strikes = 0, flood = 0, heard = now(), asked = 0, late = false, posed = heard; const born = heard;
    const link = {
      text(s) { if (ws.open) ws.send(s); }, bytes(b) { ws.send(b); },
      /** Yavaş hatta durum biriktirilmez: telefon birkaç saniye geriden gelen bir odayı değil, şimdiyi görsün. */
      get open() { return ws.open && !late && ws.piled < PILE; },
      get free() { return ws.open && ws.piled < THIN && (ws.ping ? !late : now() - heard < QUIET); },
      bye(why, more) { link.text(JSON.stringify({ t: 'bye', why, ...more })); ws.close(why === 'restart' ? 1012 : 4000, why); setTimeout(() => ws.kill(), 3000).unref?.(); },
    };
    const strike = () => { if (++strikes > 20) link.bye('bad'); };
    function hello(m) {
      if (m.v !== PROTOCOL) refuse('version', 400, { v: PROTOCOL }); const user = accounts.who(m.token) || refuse('auth'); if (typeof m.map !== 'string' || !/^[\w.-]{1,16}$/.test(m.map)) refuse('bad'); if (rooms.live() >= (day?.fresh(user) ? max * 0.6 : max) && !rooms.people.get(user.id)?.link) refuse('busy'); const full = day?.enter(user); if (full) refuse('day', 503, full);
      rider = rooms.hello(user, { map: m.map, wear: readWear(m.wear), back: m.back === true, voice: m.voice === true, sky: m.sky === true, city: m.city === true, rooms: m.rooms === true, friends: m.friends, from }, link);
    }
    function message(data) {
      if (!ws.open) return; heard = now(); if (++flood > most) return link.bye('flood'); if (data.length > LONG) return ws.close(1009, 'big');
      if (typeof data !== 'string') { if (data[0] === PING && data.length === 5) link.bytes(pong(data, heard)); else if (data[0] === STATE && rider && data.length > 1 && data.length <= 1 + PACK * SIZE && data.length % SIZE === 1) { posed = heard; if (!ws.ping) late = false; rooms.state(rider, data.subarray(1)); } else if (data[0] === VOICE && rider && data.length <= VOICE_MAX && eachFrame(data, 1) >= 0) rooms.voice(rider, data); else strike(); return; }
      let m; try { m = JSON.parse(data); } catch { return strike(); } if (!m || typeof m !== 'object' || typeof m.t !== 'string' || !rider && m.t !== 'hello') return strike();
      try {
        if (!rider) return hello(m); if (!Object.hasOwn(rooms.on, m.t)) refuse('bad'); const wait = rare.take(rider.user); if (wait) refuse('slow', 429, { wait }); rider.moved = heard; rooms.on[m.t](rider, m);
      } catch (e) {
        const known = e instanceof Refusal; if (!known) log.error('ileti', m.t.slice(0, 20), e.stack); const why = known ? e.message : 'server'; if (rider) link.text(JSON.stringify({ t: 'no', to: m.t.slice(0, 20), why, ...(known && e.more) })); else link.bye(why, known && e.more);
      }
    }
    const line = {
      end: why => link.bye(why),
      check(t) {
        flood = Math.max(0, flood - fast / 2); if (!rider && t - born > HELLO || t - heard > DEAD || ws.piled > HEAP) return ws.kill();
        if (!ws.ping) late = t - posed > MUTE; else if (!asked && ws.open) { if (t - line.at >= BEAT) { line.at = asked = t; ws.ping(); } } else late = t - asked > LATE;
      }, at: 0,
    }; lines.add(line); homes.set(from, (homes.get(from) || 0) + 1);
    return { message, pong() { heard = now(); asked = 0; late = false; }, close() { if (!lines.delete(line)) return; const n = homes.get(from) - 1; if (n) homes.set(from, n); else homes.delete(from); if (rider) rooms.lost(rider, link); } };
  }

  return {
    serve, /** Bu adresten yeni bağlantı alınır mı? */ admit: address => !doors.take(address) && (homes.get(address) || 0) < crowd,
    /** Yarım saniyede bir. */
    check() { const t = now(); for (const l of lines) l.check(t); }, sweep() { doors.sweep(); rare.sweep(); }, close(why) { for (const l of lines) l.end(why); }, get size() { return lines.size; },
  };
}
