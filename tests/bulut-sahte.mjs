import { createServer } from 'node:http';

/**
 * Cloudflare'in API'sinin küçük sahtesi: server/bulut/yolla.mjs ile içindeki wrangler buna karşı koşar. Yüklenen sunucunun kendisi çalıştırılmaz, /health yüklenen paketin sürümünü söyler.
 * Hesapta sahibinin iki eski sitesi vardır (OTHERS): onlara giden her istek touched'a düşer. mode: '' sağlam · 'bad' anahtar geçersiz · 'weak' anahtarın yetkisi yok · 'readonly' okur ama yükleyemez · 'down' Cloudflare'in hata sayfası · 'dies' yükleme sırasında düşer.
 */
const OTHERS = ['eski-site', 'oteki-site'];
export async function fake() {
  const it = { mode: '', subdomain: null, versions: [], deployments: [], secrets: {}, calls: [], touched: [], live: null, down: false };
  const json = (r, status, body) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify(body)); }, ok = (r, result) => json(r, 200, { success: true, errors: [], messages: [], result }), no = (r, status, code, message = 'yok') => json(r, status, { success: false, errors: [{ code, message }], messages: [], result: null });
  const stamp = n => new Date(Date.UTC(2026, 11, 26, 12, n)).toISOString(), current = () => it.versions.find(v => v.id === it.deployments[0]?.versions[0].version_id);
  function add(code, notes) { const n = it.versions.length + 1, v = { id: `0000000${n}-0000-4000-8000-000000000000`, number: n, metadata: { created_on: stamp(n), author_email: 'x@example.com', source: 'wrangler' }, annotations: notes, resources: { bindings: [], script: { handlers: ['fetch'] }, script_runtime: {} }, code }; it.versions.push(v); return v; }
  function deploy(id, notes) { const n = it.deployments.length + 1; it.deployments.unshift({ id: 'd' + n, source: 'wrangler', strategy: 'percentage', author_email: 'x@example.com', created_on: stamp(n), annotations: notes, versions: [{ version_id: id, percentage: 100 }] }); }
  const server = createServer((q, r) => {
    const parts = []; q.on('data', d => parts.push(d)).on('end', () => { try {
      const body = Buffer.concat(parts).toString('utf8'), path = q.url.split('?')[0], call = `${q.method} ${path}`; if (path === '/yonet') return json(r, 403, { error: 'key' }); if (path === '/health') return it.live && !it.down ? json(r, 200, it.live) : json(r, 503, { ok: false, error: it.down || 'busy' });
      it.calls.push(call); if (OTHERS.some(o => path.includes(o))) it.touched.push(call); const u = path.replace('/accounts/acc1', '');
      if (it.mode === 'down') { r.writeHead(502, { 'content-type': 'text/html' }); return r.end('<html>502 Bad Gateway</html>'); } if (u === '/user/tokens/verify') return it.mode === 'bad' ? no(r, 401, 1000, 'Invalid API Token') : ok(r, { id: 't', status: 'active' });
      if (it.mode === 'bad') return no(r, 403, 9109, 'Invalid access token'); if (u === '/accounts') return ok(r, it.mode === 'none' ? [] : [{ id: 'acc1', name: 'x' }]); if (it.mode === 'weak') return no(r, 403, 10000, 'Authentication error');
      if (u === '/workers/subdomain') { if (it.mode === 'hiccup') return no(r, 400, 10013, 'unknown'); if (q.method === 'PUT') it.subdomain = JSON.parse(body).subdomain; return it.subdomain ? ok(r, { subdomain: it.subdomain }) : no(r, 404, 10007); }
      if (q.method === 'PUT' && u === '/workers/scripts/ride/secrets') { if (current() !== it.versions.at(-1)) return no(r, 400, 10215, "Secret edit failed. latest version isn't deployed"); const s = JSON.parse(body); it.secrets[s.name] = s.text; deploy(add(current().code, { 'workers/triggered_by': 'secret' }).id, {}); return ok(r, { name: s.name, type: 'secret_text' }); }
      if (u === '/workers/scripts/ride/secrets') return ok(r, Object.keys(it.secrets).map(name => ({ name, type: 'secret_text' })));
      if (q.method === 'PUT' && u === '/workers/scripts/ride' || q.method === 'POST' && u === '/workers/scripts/ride/versions') { // ilk yükleme PUT, sonrakiler önce sürüm sonra yayın
        if (it.mode === 'readonly') return no(r, 403, 10000, 'Authentication error'); if (it.mode === 'dies') { r.writeHead(503); return r.end('upstream'); } if (it.mode === 'refuse') return no(r, 400, 10021, 'Uncaught SyntaxError'); const meta = JSON.parse(/name="metadata"[^{]*(\{[\s\S]*?)\r\n--/.exec(body)[1]); it.meta = meta;
        const version = /"(20\d\d\.\d\d\.\d\d-[0-9a-f]{6})"/.exec(body)[1], v = add(version, meta.annotations || {}); it.live ||= { ok: true, game: 'junior-freeride', protocol: 1, version, riders: 0, rooms: 0 }; if (q.method === 'POST') return ok(r, { ...v, startup_time_ms: 5 }); deploy(v.id, {}); return ok(r, { id: 'ride', etag: 'e', deployment_id: 'd', version_id: v.id, startup_time_ms: 5, entry_point: 'isci.js' });
      }
      if (u === '/workers/scripts/ride/deployments' && q.method === 'POST') { const b = JSON.parse(body), v = it.versions.find(x => x.id === b.versions[0].version_id); if (it.versions.slice(v.number).some(x => x.annotations['workers/triggered_by'] === 'secret') && !q.url.includes('force=true')) return no(r, 400, 10220, 'The following secrets have changed: YONET'); deploy(v.id, b.annotations); it.live.version = v.code; return ok(r, { id: 'd' + it.deployments.length }); }
      if (u === '/workers/scripts/ride/deployments') return it.deployments.length ? ok(r, { deployments: it.deployments }) : no(r, 404, 10007); if (u.startsWith('/workers/scripts/ride/versions')) { const id = u.split('/')[5], v = it.versions.find(x => x.id === id); return id ? (v ? ok(r, v) : no(r, 404, 10007)) : ok(r, { items: it.versions }); }
      if (/^\/workers\/workers\/ride/.test(u)) return ok(r, { id: 'w', name: 'ride', subdomain: { enabled: true, previews_enabled: true }, references: {} }); if (u === '/workers/scripts') return ok(r, OTHERS.map(id => ({ id }))); if (/\/subdomain$/.test(u)) return ok(r, { enabled: true, previews_enabled: true }); if (/^\/workers\/(services|scripts)\/ride/.test(u)) return it.versions.length ? ok(r, { id: 'ride', default_environment: { environment: 'production', script: { id: 'ride', tag: 'e', last_deployed_from: 'wrangler', migration_tag: 'v1' } } }) : no(r, 404, 10007); return ok(r, {});
    } catch (e) { it.calls.push('HATA ' + e.stack); no(r, 418, 1, 'sahte'); } });
  });
  await new Promise(go => server.listen(0, '127.0.0.1', go)); it.url = `http://127.0.0.1:${server.address().port}`; it.seed = () => deploy(add('ilk', {}).id, {}); /** Sahip anahtarı konmuş gibi: aynı kodun yeni sürümü. */ it.secret = () => deploy(add(current().code, { 'workers/triggered_by': 'secret' }).id, {}); it.stop = () => new Promise(go => { server.closeAllConnections(); server.close(go); }); return it;
}
