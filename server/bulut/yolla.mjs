import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from './yerel.mjs';

/**
 * Sunucuyu Cloudflare'e yükler ve oyunun bakacağı adresi yazar. Bir kez: npm ci --prefix server/bulut. Sonra her yeni sürümde: node server/bulut/yolla.mjs
 *   CLOUDFLARE_API_TOKEN   "Edit Cloudflare Workers" yetkili anahtar. Yoksa "dummy" gider: bulut oturumunda ağ geçidi yerine gerçeğini koyar. Dosyaya yazılmaz, ekrana basılmaz.
 *   CLOUDFLARE_ACCOUNT_ID  birden çok hesap varsa hangisi
 * --sina: hiçbir şey yollamaz, yalnız sınar ve paketler · --durum: ayakta mı, kaç kişi sürüyor · --geri: bir önceki sürüme döner (veriler yerinde kalır; server/src/schema.js'e adım ekleyen bir sürümün gerisine dönülmez, eski sunucu yeni depoyu açmaz).
 * Sırası: burada sına, hesabı bul, workers.dev adını al (hiç alınmamışsa), yükle, yanıt verene dek bekle, online.json'a yaz.
 */
const here = fileURLToPath(new URL('.', import.meta.url)), API = process.env.CLOUDFLARE_API_BASE_URL || 'https://api.cloudflare.com/client/v4', token = process.env.CLOUDFLARE_API_TOKEN || 'dummy', NAME = /"name": "([\w-]+)"/.exec(readFileSync(here + 'wrangler.jsonc', 'utf8'))[1];
const job = process.argv[2] || '', {  EnvHttpProxyAgent, fetch } = await import(new URL('./node_modules/undici/index.js', import.meta.url).href).then(m => m.default ?? m), dispatcher = new EnvHttpProxyAgent(), sleep = ms => new Promise(ok => setTimeout(ok, ms));

async function api(method, path, body) {
  const r = await fetch(API + path, { method, dispatcher, signal: AbortSignal.timeout(30000), headers: { authorization: 'Bearer ' + token, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) }).catch(e => { throw new Error(`Cloudflare'e ulaşılamadı: ${root(e)}`); });
  const text = await r.text(); let m; try { m = JSON.parse(text); } catch { throw new Error(`${path}: ${r.status} ${text.slice(0, 200)}`); } return { ok: r.ok && m.success, status: r.status, result: m.result, code: m.errors?.[0]?.code, why: (m.errors || []).map(e => `${e.code} ${e.message}`).join(', ') };
}
/** En içteki neden: undici dıştakine yalnız "fetch failed" yazar. */
const root = e => { while (e.cause) e = e.cause; return e.message; };
const need = (r, what) => { if (!r.ok) throw new Error(`${what}: ${r.status} ${r.why}`); return r.result; };

/** Bozuk sunucu yola çıkmasın: aynı motorda açılır, misafir alınır, odaya girilir mi diye bakılır. */
async function rehearse() {
  const s = await open(); try {
    const base = `http://127.0.0.1:${s.port}`, health = await (await fetch(base + '/health')).json(), guest = await (await fetch(base + '/api/guest', { method: 'POST' })).json(); if (!health.ok || !guest.token) throw new Error('yanıt beklenen gibi değil');
    const room = await new Promise((ok, no) => { const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ride`), late = setTimeout(() => no(new Error('oda açılmadı')), 8000); ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: health.protocol, map: 'dene', token: guest.token })); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'hello') ws.send('{"t":"create"}'); if (m.t === 'bye') no(new Error(m.why)); if (m.t === 'room') { clearTimeout(late); ws.close(); ok(m.code); } }; ws.onerror = () => no(new Error('bağlantı kurulmadı')); }); console.log(`Burada sınandı: sağlam (${health.game}, oda ${room})`);
  } finally { await s.stop(); }
}
async function account() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID; const all = need(await api('GET', '/accounts?per_page=50'), 'Hesap okunamadı'); if (all.length === 1) return all[0].id;
  throw new Error(all.length ? `Birden çok hesap var, CLOUDFLARE_ACCOUNT_ID ver: ${all.map(a => a.id).join(', ')}` : 'Anahtar hiçbir hesabı görmüyor: "Edit Cloudflare Workers" yetkisiyle al ya da CLOUDFLARE_ACCOUNT_ID ver');
}
/** Hesabın workers.dev adı. Hiç alınmamışsa alınır: adlar bütün dünyada tektir, tutulmuşsa sonuna sayı eklenir. Alınmamış olduğunu Cloudflare söylemelidir (10007): bir anlık hatada yeni ad istenseydi kurulu oyunların bildiği adres değişirdi. */
async function subdomain(id) {
  const now = await api('GET', `/accounts/${id}/workers/subdomain`); if (now.ok && now.result?.subdomain) return now.result.subdomain; if (!now.ok && now.code !== 10007) need(now, 'workers.dev adı okunamadı'); let last = now;
  for (const name of ['juniorfreeride', 'junior-freeride', ...Array.from({ length: 4 }, () => 'juniorfreeride' + Math.floor(100 + Math.random() * 900))]) { last = await api('PUT', `/accounts/${id}/workers/subdomain`, { subdomain: name }); if (last.ok) return last.result?.subdomain || name; } return need(last, 'workers.dev adı alınamadı');
}
function wrangler(args, id = '') {
  const r = spawnSync(process.execPath, [here + 'node_modules/wrangler/bin/wrangler.js', ...args], { cwd: here, encoding: 'utf8', timeout: 300e3, env: { ...process.env, CLOUDFLARE_API_TOKEN: token, ...(id && { CLOUDFLARE_ACCOUNT_ID: id }), CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } }); if (r.status !== 0) throw new Error('wrangler: ' + (r.stderr + r.stdout).trim().slice(-1500)); return r.stdout;
}
/** Yeni adın ilk açılışı birkaç dakika sürebilir. Buradaki ağ o adrese hiç izin vermiyorsa beklenmez. */
async function wait(address, version) { const end = Date.now() + +(process.env.BEKLE || 360e3); let last = ''; while (Date.now() < end) { try { const r = await fetch(`https://${address}/health`, { dispatcher, signal: AbortSignal.timeout(10000) }), m = await r.json(); if (m.ok && m.version === version) return ''; last = m.ok ? 'eski sürüm yanıt veriyor' : `${r.status} ${m.error || ''}`; } catch (e) { last = root(e); if (/^Proxy response \(40[37]\)/.test(last)) return 'bu bilgisayarın ağ geçidi adrese izin vermiyor'; } await sleep(4000); } return last; }

const jobs = {
  async ''() {
    const version = await prepare(), id = await account(), address = `${NAME}.${await subdomain(id)}.workers.dev`; wrangler(['deploy', '--durable-objects-code-update-mode', 'immediate', '--define', `__VERSION__:"${version}"`], id); console.log(`Yüklendi: https://${address}`);
    const why = await wait(address, version); if (why) { console.log(`Buradan yanıt alınamadı (${why}). Tarayıcıda dene: https://${address}/health`); process.exitCode = 2; } else console.log('Sunucu yanıt veriyor.');
    writeFileSync(new URL('../../online.json', import.meta.url), `{ "server": "wss://${address}" }\n`); console.log('online.json yazıldı. Gönderilince kurulu oyunlar bu sunucuyu bulur.');
  },
  '--sina': prepare,
  async '--durum'() { const id = await account(), address = `${NAME}.${await subdomain(id)}.workers.dev`, r = await fetch(`https://${address}/health`, { dispatcher, signal: AbortSignal.timeout(15000) }).catch(e => ({ status: 0, text: async () => root(e) })); console.log(`https://${address}: ${r.status} ${(await r.text()).slice(0, 300)}`); },
  async '--geri'() { wrangler(['rollback', '--yes', '--message', 'geri', '--durable-objects-code-update-mode', 'immediate'], await account()); console.log('Bir önceki sürüme dönüldü.'); await sleep(3000); await jobs['--durum'](); },
};
async function prepare() {
  await rehearse(); wrangler(['deploy', '--dry-run', '--outdir', 'dist']); const version = new Date().toISOString().slice(0, 10).replaceAll('-', '.') + '-' + createHash('sha256').update(readFileSync(here + 'dist/isci.js')).digest('hex').slice(0, 6); console.log(`Paket hazır: sürüm ${version}`); return version;
}
if (!Object.hasOwn(jobs, job)) { console.error('Bilinmeyen iş: ' + job); process.exitCode = 1; } else await jobs[job]().catch(e => { console.error(e.message); process.exitCode = 1; });
