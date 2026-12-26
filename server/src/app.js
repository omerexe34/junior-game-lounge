import { createServer } from 'node:http';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { createAccounts } from './accounts.js';
import { openDb } from './db.js';
import { createApi } from './http.js';
import { createPlay } from './play.js';
import { createRooms } from './rooms.js';
import { createSaves } from './saves.js';
import { createScores } from './scores.js';

/** Sunucunun bütün parçaları. listen(port) dinlenen kapıyı verir. Sınamalar da bunu çalıştırır. */
export function createApp({ file = ':memory:', mail = '', version, max = 1500, logN = 16, times, log = console } = {}) {
  const db = openDb(file), accounts = createAccounts({ db, logN, onRename: u => rooms.renamed(u) }), saves = createSaves({ db }), scores = createScores({ db });
  const rooms = createRooms({ scores, times }), loop = monitorEventLoopDelay({ resolution: 10 }), api = createApi({ accounts, saves, scores, rooms, mail, version, log, lag: () => Math.max(0, Math.round(loop.percentile(99) / 1e6 - 10)) || 0 }), play = createPlay({ accounts, rooms, max, log });
  // Yarım bırakılan istekler kapatılır. keepAlive, Caddy'nin boşta tuttuğundan (2 dk) uzundur; kısa olsa tam kapanırken gelen istek kaybolurdu.
  const server = createServer({ headersTimeout: 8000, requestTimeout: 20000, keepAliveTimeout: 130e3, connectionsCheckingInterval: 2000, maxHeaderSize: 8192 }, api.handle); server.on('upgrade', play.upgrade); server.on('clientError', (e, s) => { if (s.writable) s.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); else s.destroy(); });
  let day = 0; loop.enable();
  /** Yasak ve ad düzeltmesi başka süreçten (yonet.js) gelebilir: bağlı oyuncular dakikada bir yoklanır. */
  function minute() {
    for (const r of [...rooms.people.values()]) { const u = db.get('SELECT * FROM user WHERE id = ?', r.user); if (!u) rooms.gone(r.user, 'auth'); else if (u.banned > Date.now() / 1000) rooms.gone(r.user, 'banned'); else rooms.renamed(u); }
    for (const x of [rooms, api, play, scores]) x.sweep(); loop.reset(); if (Date.now() - day > 864e5) { day = Date.now(); accounts.sweep(); }
  }
  const guard = f => () => { try { f(); } catch (e) { log.error('iş', e.stack); } }, timers = [setInterval(guard(play.check), 500), setInterval(guard(minute), 60e3)];
  return {
    db, accounts, rooms, scores, server, minute,
    listen: (port = 0, host = '127.0.0.1') => new Promise((ok, no) => { server.once('error', no); server.listen(port, host, () => ok(server.address().port)); }),
    /** Oyunculara haber verip kapanır; oyun birkaç saniye sonra yeniden bağlanır. */
    async close(why = 'restart') { timers.forEach(clearInterval); loop.disable(); play.close(why); rooms.close(why); const done = new Promise(ok => server.close(ok)); server.closeIdleConnections(); const force = setTimeout(() => server.closeAllConnections(), 3500); await done; clearTimeout(force); db.close(); },
  };
}
