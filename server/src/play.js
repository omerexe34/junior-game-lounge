import { WebSocketServer } from 'ws';
import { pong } from '../../src/net/clock.js';
import { PING, PROTOCOL, SIZE, STATE } from '../../src/net/codec.js';
import { addressOf, createLimiter } from './limits.js';
import { Refusal, refuse } from './refusal.js';
import { readWear } from './rooms.js';

const HELLO = 8000, BEAT = 2000, LATE = 2500, DEAD = 12000; // ms: kendini tanıtma süresi, yoklama aralığı, yanıtı bu kadar geciken telefona durum yollanmaz, bu kadar susan kopmuş sayılır
const PILE = 16e3, HEAP = 1e6, FLOOD = 600; // bayt: birikince durum atlanır, taşınca bağlantı kapanır; beş saniyede en çok ileti
const BINARY = { binary: true };

/** Birlikte sürüşün bağlantıları (WebSocket, /ride). Oda kuralları rooms.js'te; burada kim olduğu, hızı ve hattın durumu denetlenir. */
export function createPlay({ accounts, rooms, max = 1500, now = () => performance.now(), log = console }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false, clientTracking: false }), lines = new Set(), doors = createLimiter(1, 60, now), rare = createLimiter(4, 24, now);

  function serve(ws) {
    let rider = null, strikes = 0, flood = 0, heard = now(), asked = 0, late = false; const born = heard;
    const link = {
      text(s) { if (ws.readyState === 1) ws.send(s); }, bytes(b) { ws.send(b, BINARY); },
      /** Yavaş hatta durum biriktirilmez: telefon birkaç saniye geriden gelen bir odayı değil, şimdiyi görsün. */
      get open() { return ws.readyState === 1 && !late && ws.bufferedAmount < PILE; },
      bye(why, more) { link.text(JSON.stringify({ t: 'bye', why, ...more })); ws.close(why === 'restart' ? 1012 : 4000, why); setTimeout(() => ws.terminate(), 3000).unref(); },
    };
    const strike = () => { if (++strikes > 20) link.bye('bad'); };
    function hello(m) {
      if (m.v !== PROTOCOL) refuse('version', 400, { v: PROTOCOL }); const user = accounts.who(m.token) || refuse('auth'); if (typeof m.map !== 'string' || !/^[\w.-]{1,16}$/.test(m.map)) refuse('bad'); if (rooms.live() >= max && !rooms.people.get(user.id)?.link) refuse('busy');
      rider = rooms.hello(user, { map: m.map, wear: readWear(m.wear), back: m.back === true }, link);
    }
    ws.on('message', (data, binary) => {
      if (ws.readyState !== 1) return; heard = now(); if (++flood > FLOOD) return link.bye('flood');
      if (binary) { if (data[0] === PING && data.length === 5) link.bytes(pong(data, heard)); else if (data[0] === STATE && data.length === SIZE + 1 && rider) rooms.state(rider, data.subarray(1)); else strike(); return; }
      let m; try { m = JSON.parse(data.toString()); } catch { return strike(); } if (!m || typeof m !== 'object' || typeof m.t !== 'string' || !rider && m.t !== 'hello') return strike();
      try {
        if (!rider) return hello(m); if (!Object.hasOwn(rooms.on, m.t)) refuse('bad'); const wait = rare.take(rider.user); if (wait) refuse('slow', 429, { wait }); rider.moved = heard; rooms.on[m.t](rider, m);
      } catch (e) {
        const known = e instanceof Refusal; if (!known) log.error('ileti', m.t.slice(0, 20), e.stack); const why = known ? e.message : 'server'; if (rider) link.text(JSON.stringify({ t: 'no', to: m.t.slice(0, 20), why, ...(known && e.more) })); else link.bye(why, known && e.more);
      }
    });
    ws.on('pong', () => { heard = now(); asked = 0; late = false; }); ws.on('error', () => {}); // bozuk çerçeve: ws kendisi kapatır, close gelir
    const line = {
      end: why => link.bye(why),
      check(t) {
        flood = Math.max(0, flood - FLOOD / 10); if (!rider && t - born > HELLO || t - heard > DEAD || ws.bufferedAmount > HEAP) return ws.terminate();
        if (!asked && ws.readyState === 1) { if (t - line.at >= BEAT) { line.at = asked = t; ws.ping(); } } else late = t - asked > LATE;
      }, at: 0,
    }; lines.add(line); ws.on('close', () => { lines.delete(line); if (rider) rooms.lost(rider, link); });
  }

  return {
    upgrade(req, socket, head) {
      const no = status => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); socket.on('error', () => socket.destroy()); if ((req.url || '').split('?')[0] !== '/ride') return no('404 Not Found'); if (doors.take(addressOf(req))) return no('429 Too Many Requests');
      wss.handleUpgrade(req, socket, head, serve);
    },
    /** Yarım saniyede bir. */
    check() { const t = now(); for (const l of lines) l.check(t); }, sweep() { doors.sweep(); rare.sweep(); }, close(why) { for (const l of lines) l.end(why); }, get size() { return lines.size; },
  };
}
