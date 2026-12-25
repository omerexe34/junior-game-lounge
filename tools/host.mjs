// Derlenmiş sayfayı ve yanındaki dünya paketlerini (dunya-*.bin) yerel bir adresten sunar: file:// ile açılan sayfa komşu dosyayı okuyamaz.
import { createServer } from 'node:http'; import { readFileSync } from 'node:fs'; import { dirname, join } from 'node:path';
/** answer(ad, istek): kendi yanıtını (bayt ya da yazı; null: yok) veren isteğe bağlı işlev; undefined dönerse dosyalara bakılır. Dönen: { url, close }. */
export async function host(page, { packs = dirname(page), answer = () => undefined } = {}) {
  const read = name => { try { return readFileSync(name === '' ? page : join(packs, name)); } catch { return null; } };
  const server = createServer(async (request, reply) => {
    const name = decodeURIComponent(new URL(request.url, 'http://x').pathname.slice(1)), own = await answer(name, request), body = own !== undefined ? own : /^(dunya-\w+\.bin)?$/.test(name) ? read(name) : null; if (body === null) { reply.writeHead(404); return reply.end(); }
    reply.writeHead(200, { 'content-type': name === '' ? 'text/html; charset=utf-8' : /\.js$/.test(name) ? 'text/javascript' : 'application/octet-stream', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store' }); reply.end(body);
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections?.(); server.close(); } };
}
