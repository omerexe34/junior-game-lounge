import { createServer } from 'node:http';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { createCore } from './core.js';
import { openDb } from './db.js';
import { answerWith, upgradeWith } from './node.js';

/** Sunucunun Node'daki evi (kiralık sunucu, geliştirenin bilgisayarı, sınamalar). listen(port) dinlenen kapıyı verir. options: core.js. */
export function createApp({ file = ':memory:', ...options } = {}) {
  const db = openDb(file), loop = monitorEventLoopDelay({ resolution: 10 }), core = createCore({ ...options, db, up: () => Math.round(process.uptime()), lag: () => Math.max(0, Math.round(loop.percentile(99) / 1e6 - 10)) || 0 });
  // Yarım bırakılan istekler kapatılır. keepAlive, Caddy'nin boşta tuttuğundan (2 dk) uzundur; kısa olsa tam kapanırken gelen istek kaybolurdu.
  const server = createServer({ headersTimeout: 8000, requestTimeout: 20000, keepAliveTimeout: 130e3, connectionsCheckingInterval: 2000, maxHeaderSize: 8192 }, answerWith(core.api)); server.on('upgrade', upgradeWith(core.play)); server.on('clientError', (e, s) => { if (s.writable) s.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); else s.destroy(); });
  loop.enable(); const timers = [setInterval(core.check, 500), setInterval(() => { core.minute(); loop.reset(); }, 60e3)];
  return {
    ...core, server,
    listen: (port = 0, host = '127.0.0.1') => new Promise((ok, no) => { server.once('error', no); server.listen(port, host, () => ok(server.address().port)); }),
    async close(why = 'restart') { timers.forEach(clearInterval); loop.disable(); core.close(why); const done = new Promise(ok => server.close(ok)); server.closeIdleConnections(); const force = setTimeout(() => server.closeAllConnections(), 3500); await done; clearTimeout(force); db.close(); },
  };
}
