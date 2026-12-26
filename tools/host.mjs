// Derlenmiş oyunu yerel bir adresten sunar: file:// ile açılan sayfa komşu dosyayı okuyamaz. page: tek dosyalı sayfa (html) ya da uygulamanın klasörü (tools/app.mjs).
import { createServer } from 'node:http'; import { readFileSync, statSync } from 'node:fs'; import { dirname, extname, join } from 'node:path';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' }, OURS = /^(dunya-\w+\.bin|oyun\.js|veri\/[\w-][\w.-]*)?$/;
export const isFolder = page => { try { return statSync(page).isDirectory(); } catch { return false; } };
/** packs: dünya paketlerinin (dunya-*.bin) klasörü, verilmezse sayfanın yanı. answer(ad, istek): kendi yanıtını (bayt ya da yazı; null: yok) veren isteğe bağlı işlev; undefined dönerse dosyalara bakılır. Dönen: { url, close }. */
export async function host(page, { packs = null, answer = () => undefined } = {}) {
  if (isFolder(page)) page = join(page, 'index.html'); const read = name => { try { return readFileSync(name === '' ? page : join(packs && name.startsWith('dunya-') ? packs : dirname(page), name)); } catch { return null; } };
  const server = createServer(async (request, reply) => {
    const name = decodeURIComponent(new URL(request.url, 'http://x').pathname.slice(1)), own = await answer(name, request), body = own !== undefined ? own : OURS.test(name) ? read(name) : null; if (body === null) { reply.writeHead(404); return reply.end(); }
    reply.writeHead(200, { 'content-type': TYPES[extname(name || 'x.html')] || 'application/octet-stream', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store' }); reply.end(body);
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections?.(); server.close(); } };
}
