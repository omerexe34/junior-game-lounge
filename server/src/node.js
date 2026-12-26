import { WebSocketServer } from 'ws';
import { addressOf } from './limits.js';
import { Refusal } from './refusal.js';

const BINARY = { binary: true }, LONG = 4096; // bayt: bir iletinin en büyük boyu

/** Node'un isteği ile soketi, http.js'in ve play.js'in beklediği düz hâle. (Bulutta aynı işi bulut/src/isci.js görür.) */
export function readBody(req, limit) {
  return new Promise((ok, no) => {
    const parts = []; let n = 0; if (+req.headers['content-length'] > limit) return no(new Refusal('big', 413));
    req.on('data', d => { n += d.length; if (n > limit) { req.pause(); no(new Refusal('big', 413)); } else parts.push(d); }).on('end', () => ok(Buffer.concat(parts).toString('utf8'))).on('error', no).on('aborted', () => no(new Refusal('bad')));
  });
}
export const answerWith = api => async (req, res) => {
  const { status, head, text } = await api.handle({ method: req.method, url: req.url || '', address: addressOf(req), head: k => String(req.headers[k] || ''), body: limit => readBody(req, limit) });
  if (res.headersSent || res.destroyed) return; const b = Buffer.from(text); res.writeHead(status, { ...head, 'content-length': b.length, ...(!req.complete && { connection: 'close' }) }); res.end(req.method === 'HEAD' ? undefined : b); if (!req.complete) res.once('finish', () => req.destroy()); // gövdesi yarım bırakılan bağlantı yeniden kullanılmaz
};
export function upgradeWith(play) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: LONG, perMessageDeflate: false, clientTracking: false });
  return (req, socket, head) => {
    const no = status => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); socket.on('error', () => socket.destroy()); if ((req.url || '').split('?')[0] !== '/ride') return no('404 Not Found'); if (!play.admit(addressOf(req))) return no('429 Too Many Requests');
    wss.handleUpgrade(req, socket, head, ws => {
      const line = play.serve({ get open() { return ws.readyState === 1; }, get piled() { return ws.bufferedAmount; }, send(d) { if (typeof d === 'string') ws.send(d); else ws.send(d, BINARY); }, close: (code, why) => ws.close(code, why), kill: () => ws.terminate(), ping: () => ws.ping() }, addressOf(req));
      ws.on('message', (d, binary) => line.message(binary ? d : d.toString())); ws.on('pong', line.pong); ws.on('close', line.close); ws.on('error', () => {}); // bozuk çerçeve: ws kendisi kapatır, close gelir
    });
  };
}
