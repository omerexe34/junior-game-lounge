// Geliştirme sunucusu: her yenilemede yeniden derler. http://localhost:5173
import { createServer } from 'node:http'; import { bundle } from './build.mjs';
createServer(async (q, r) => { if (!/^\/(\?|$)/.test(q.url)) { r.writeHead(404); return r.end(); } try { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(await bundle({ minify: false })); } catch (e) { r.end('<pre>' + String(e).replace(/</g, '&lt;')); } }).listen(5173, () => console.log('http://localhost:5173'));
