import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { STEPS } from '../src/schema.js';
import { open } from './yerel.mjs';

/**
 * Sunucuyu Cloudflare'e yükler. Bir kez: npm ci --prefix server/bulut. Sonra her yeni sürümde: node server/bulut/yolla.mjs
 *   CLOUDFLARE_API_TOKEN   "Edit Cloudflare Workers" yetkili anahtar. Yoksa "dummy" gider: bulut oturumunda ağ geçidi yerine gerçeğini koyar. Dosyaya yazılmaz, ekrana basılmaz.
 *   CLOUDFLARE_ACCOUNT_ID  birden çok hesap varsa hangisi
 *   AYRINTI=1              olmayan işte Cloudflare'in kendi sözlerini de yazar
 * --sina: hiçbir şey yollamaz, yalnız sınar ve paketler · --durum: ayakta mı, kaç kişi sürüyor · --geri: bir önceki sürüme döner (veriler yerinde kalır).
 * Adresi ekrana yazar, dosyaya yazmaz: depo herkese açıktır, adres sahibinin hesap adını taşır. Oyuna derlerken verilir (ONLINE=wss://adres).
 * Hesapta sahibinin başka siteleri olabilir: yalnız wrangler.jsonc'deki ada dokunulur, hesabın workers.dev adı varsa hiç değiştirilmez.
 */
const here = fileURLToPath(new URL('.', import.meta.url)), API = process.env.CLOUDFLARE_API_BASE_URL || 'https://api.cloudflare.com/client/v4', token = process.env.CLOUDFLARE_API_TOKEN || 'dummy', NAME = /"name": "([\w-]+)"/.exec(readFileSync(here + 'wrangler.jsonc', 'utf8'))[1];
const job = process.argv[2] || '', sleep = ms => new Promise(ok => setTimeout(ok, ms)), PATIENCE = +(process.env.BEKLE || 360e3);
const { EnvHttpProxyAgent, fetch } = await import(new URL('./node_modules/undici/index.js', import.meta.url).href).then(m => m.default ?? m, () => ({})), dispatcher = EnvHttpProxyAgent && new EnvHttpProxyAgent();

/** Sahibine söylenecek tek cümle. detail: Cloudflare'in kendi sözü, yalnız AYRINTI=1 ile yazılır. */
class Plain extends Error { constructor(text, detail = '') { super(text); this.detail = detail; } }
const SAME = 'Hiçbir şey değişmedi.', later = why => new Plain(`Cloudflare şu an yanıt veremiyor. ${SAME} On dakika sonra yeniden dene.`, why);
/** En içteki neden: undici dıştakine yalnız "fetch failed" yazar. */
const root = e => { while (e.cause) e = e.cause; return e.message; };

async function api(method, path, body) {
  const r = await fetch(API + path, { method, dispatcher, signal: AbortSignal.timeout(30000), headers: { authorization: 'Bearer ' + token, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) }).catch(e => { throw new Plain(`Cloudflare'e ulaşılamadı: bu bilgisayarın interneti ya da ağ izni yok. ${SAME}`, root(e)); });
  const text = await r.text(); let m = null; try { m = JSON.parse(text); } catch { /* aşağıda: Cloudflare'in hata sayfası */ } if (!m || r.status >= 500 || r.status === 429) throw later(`${path}: ${r.status} ${text.slice(0, 200)}`);
  return { ok: r.ok && m.success, status: r.status, result: m.result, code: m.errors?.[0]?.code, why: (m.errors || []).map(e => `${e.code} ${e.message}`).join(', ') };
}
/** Cloudflare geçersiz anahtara da yetkisi eksik olana da aynı yanıtı verir ("Authentication error"): hangisi olduğu anahtarın kendisine sorulur. */
async function locked(detail) { return (await api('GET', '/user/tokens/verify')).ok ? new Plain(`Anahtarın yetkisi eksik: Cloudflare'de "Edit Cloudflare Workers" kalıbıyla yeni bir anahtar al. ${SAME}`, detail) : new Plain(`Anahtar geçersiz ya da süresi dolmuş: Cloudflare'de yenisini al ve güvenli kutuya yapıştır. ${SAME}`, detail); }
async function need(r, what) { if (r.ok) return r.result; if ([401, 403].includes(r.status) || [6003, 6111, 9106, 10000].includes(r.code)) throw await locked(r.why); throw new Plain(`${what}. ${SAME}`, `${r.status} ${r.why}`); }

/** Bozuk sunucu yola çıkmasın: aynı motorda açılır, misafir alınır, odaya girilir mi diye bakılır. */
async function rehearse() {
  const s = await open(); try {
    const base = `http://127.0.0.1:${s.port}`, health = await (await fetch(base + '/health')).json(), guest = await (await fetch(base + '/api/guest', { method: 'POST' })).json(); if (!health.ok || !guest.token) throw new Error('yanıt beklenen gibi değil');
    const room = await new Promise((ok, no) => { const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ride`), late = setTimeout(() => no(new Error('oda açılmadı')), 8000); ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: health.protocol, map: 'dene', token: guest.token })); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'hello') ws.send('{"t":"create"}'); if (m.t === 'bye') no(new Error(m.why)); if (m.t === 'room') { clearTimeout(late); ws.close(); ok(m.code); } }; ws.onerror = () => no(new Error('bağlantı kurulmadı')); }); console.log(`Burada sınandı: sağlam (${health.game}, oda ${room})`);
  } finally { await s.stop(); }
}
async function account() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID; const all = await need(await api('GET', '/accounts?per_page=50'), 'Hesap okunamadı'); if (all.length === 1) return all[0].id;
  throw all.length ? new Plain(`Anahtar birden çok hesap görüyor: CLOUDFLARE_ACCOUNT_ID ile hangisi olduğunu söyle. ${SAME}`, all.map(a => a.id).join(', ')) : new Plain(`Anahtar hiçbir hesabı görmüyor: Cloudflare'de "Edit Cloudflare Workers" kalıbıyla yeni bir anahtar al. ${SAME}`);
}
/** Hesabın workers.dev adı. Hiç alınmamışsa alınır: adlar bütün dünyada tektir, tutulmuşsa sonuna sayı eklenir. Alınmamış olduğunu Cloudflare söylemelidir (10007): bir anlık hatada yeni ad istenseydi kurulu oyunların bildiği adres değişirdi. */
async function subdomain(id) {
  const now = await api('GET', `/accounts/${id}/workers/subdomain`); if (now.ok && now.result?.subdomain) return now.result.subdomain; if (!now.ok && now.code !== 10007) await need(now, 'Hesabın workers.dev adı okunamadı'); let last = now;
  for (const name of ['juniorfreeride', 'junior-freeride', ...Array.from({ length: 4 }, () => 'juniorfreeride' + Math.floor(100 + Math.random() * 900))]) { last = await api('PUT', `/accounts/${id}/workers/subdomain`, { subdomain: name }); if (last.ok) return last.result?.subdomain || name; if ([401, 403].includes(last.status)) break; } return need(last, 'workers.dev adı alınamadı');
}
async function wrangler(args, id = '', input) {
  const r = spawnSync(process.execPath, [here + 'node_modules/wrangler/bin/wrangler.js', ...args], { cwd: here, input, encoding: 'utf8', timeout: 300e3, env: { ...process.env, CLOUDFLARE_API_TOKEN: token, ...(id && { CLOUDFLARE_ACCOUNT_ID: id }), CI: '1', NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } }); if (r.status === 0) return r.stdout;
  const text = (r.stderr + r.stdout).trim(), code = +/\[code: (\d+)\]/.exec(text)?.[1], detail = text.slice(-1500); if ([10000, 9109, 9106, 1000, 1001].includes(code)) throw await locked(detail);
  if (code === 10027 || code === 10037) throw new Plain(`Hesabın bedava yeri dolu: Cloudflare yeni sunucu kabul etmedi. ${SAME}`, detail); if (/fetch failed|ETIMEDOUT|ECONN|malformed response|\b(50\d|429)\b|try again/i.test(text) || r.error) throw later(detail); throw new Plain(`Cloudflare bu sürümü kabul etmedi${code ? ` (${code})` : ''}. Eski sunucu çalışmayı sürdürüyor.`, detail);
}
const at = address => process.env.BULUT_ADRES || 'https://' + address; // sınamalar sunucuyu başka kapıda açar
/** Yeni adın ilk açılışı birkaç dakika sürebilir. Buradaki ağ o adrese hiç izin vermiyorsa beklenmez. */
async function wait(address, version) { const end = Date.now() + PATIENCE; let last = ''; do { try { const r = await fetch(`${at(address)}/health`, { dispatcher, signal: AbortSignal.timeout(10000) }), m = await r.json(); if (m.ok && m.version === version) return ''; last = m.ok ? 'eski sürüm yanıt veriyor' : m.error === 'day' ? 'günün bedava hakkı bitmiş, gece 03:00\'te açılır' : `${r.status} ${m.error || ''}`; } catch (e) { last = root(e); if (/^Proxy response \(40[37]\)/.test(last)) return 'bu bilgisayarın ağ geçidi adrese izin vermiyor'; } await sleep(Math.min(4000, PATIENCE)); } while (Date.now() < end); return last; }

/** Yayındaki sürümler, yeniden eskiye. Gizli anahtar konunca da sürüm sayılır ama kodu bir öncekinin aynısıdır: onlar atlanır. step: o sürümün bildiği veritabanı adımı; yazmayan ilk sürüm ikinci adımdadır. */
async function versions(id) {
  const path = `/accounts/${id}/workers/scripts/${NAME}`, r = await api('GET', path + '/deployments'); if (!r.ok && r.code === 10007) return []; const all = [], seen = new Set(), list = (await need(r, 'Sürümler okunamadı')).deployments.sort((a, b) => b.created_on.localeCompare(a.created_on));
  for (const d of list) { const v = d.versions.find(x => x.percentage === 100)?.version_id; if (!v || seen.has(v)) continue; seen.add(v); const { number, metadata, annotations: a = {} } = await need(await api('GET', `${path}/versions/${v}`), 'Sürüm okunamadı'); if (a['workers/triggered_by'] !== 'secret') all.push({ id: v, number, at: metadata.created_on, step: +/adım (\d+)/.exec(a['workers/message'])?.[1] || 2 }); if (all.length === 2 && all[1].number < all[0].number) break; } return all;
}

const jobs = {
  async ''() {
    const id = await account(), address = `${NAME}.${await subdomain(id)}.workers.dev`, version = await prepare(); await wrangler(['deploy', '--durable-objects-code-update-mode', 'immediate', '--tag', version, '--message', `adım ${STEPS.length}`, '--define', `__VERSION__:"${version}"`], id); console.log(`Yüklendi: https://${address}`); // hesap önce bakılır: yanlış anahtar yarım dakika bekletmesin
    const why = await wait(address, version); if (why) { console.log(`Yüklendi ama buradan yanıt alınamadı (${why}). Tarayıcıda dene: https://${address}/health`); process.exitCode = 2; } else console.log('Sunucu yanıt veriyor.');
  },
  '--sina': prepare,
  async '--durum'() {
    const address = `${NAME}.${await subdomain(await account())}.workers.dev`, r = await fetch(`${at(address)}/health`, { dispatcher, signal: AbortSignal.timeout(15000) }).catch(e => { throw new Plain(`https://${address} yanıt vermiyor.`, root(e)); }), m = await r.json().catch(() => ({}));
    if (m.error === 'day') throw new Plain('Sunucu ayakta ama bugünün bedava hakkı bitti: gece 03:00\'te kendiliğinden açılır.'); if (!m.ok) throw new Plain(`https://${address} yanıt vermiyor.`, `${r.status} ${JSON.stringify(m)}`); console.log(`Sunucu çalışıyor: https://${address}\nŞu an ${m.riders} kişi sürüyor, ${m.rooms} oda açık. Sürüm ${m.version}.`);
  },
  async '--geri'() {
    const id = await account(), [now, ...old] = await versions(id), to = old.find(v => v.number < now.number); if (!to) throw new Plain(`Dönülecek daha eski bir sürüm yok. ${SAME}`); if (to.step < now.step) throw new Plain(`Önceki sürüm şimdiki veritabanını okuyamaz, dönülmedi. ${SAME} Düzeltilmiş yeni bir sürüm yükle.`);
    await wrangler(['rollback', to.id, '--yes', '--message', `adım ${to.step}`, '--durable-objects-code-update-mode', 'immediate'], id); console.log(`Bir önceki sürüme dönüldü (${to.at.slice(0, 16).replace('T', ' ')} UTC).`); await sleep(Math.min(3000, PATIENCE)); await jobs['--durum']();
  },
};
async function prepare() {
  try { await rehearse(); } catch (e) { throw new Plain(`Sunucu bu bilgisayarda açılmadı, yüklenmedi. ${SAME}`, root(e)); } await wrangler(['deploy', '--dry-run', '--outdir', 'dist']); const version = new Date().toISOString().slice(0, 10).replaceAll('-', '.') + '-' + createHash('sha256').update(readFileSync(here + 'dist/isci.js')).digest('hex').slice(0, 6); console.log(`Paket hazır: sürüm ${version}`); return version;
}
const fail = e => { console.error(e instanceof Plain ? e.message : `Beklenmeyen hata: ${e.message}`); if (process.env.AYRINTI) console.error(e.detail || e.stack); process.exitCode = 1; };
if (!Object.hasOwn(jobs, job)) fail(new Plain(`Böyle bir iş yok: ${job} (olanlar: ${Object.keys(jobs).filter(Boolean).join(', ')}).`)); else if (!fetch) fail(new Plain('Önce bir kez: npm ci --prefix server/bulut')); else await jobs[job]().catch(fail);
