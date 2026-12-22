// Geliştirme sunucusu: her yenilemede yeniden derler. Aynı Wi-Fi'daki telefonun tarayıcısından da açılır.
// Kullanım: node tools/serve.mjs [kapı]
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { bundle } from './build.mjs';

const port = +process.argv[2] || 5173;
createServer(async (request, reply) => {
  if (!/^\/(\?|$)/.test(request.url)) { reply.writeHead(404); return reply.end(); }
  let code = 200, page; try { page = await bundle({ minify: false }); } catch (e) { code = 500; page = '<pre>' + String(e).replace(/</g, '&lt;'); }
  reply.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); reply.end(page);
}).listen(port, () => {
  console.log(`Bu bilgisayarda: http://localhost:${port}`);
  const lan = Object.values(networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal);
  for (const a of lan) console.log(`Telefonda (aynı Wi-Fi): http://${a.address}:${port}`);
});
