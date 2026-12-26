import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import test from 'node:test'; import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { STEPS } from '../server/src/schema.js'; import { fake } from './bulut-sahte.mjs';

/** Yükleyici (server/bulut/yolla.mjs) Cloudflare'in sahtesine karşı, gerçek wrangler ile. Kurulu değilse atlanır: npm ci --prefix server/bulut */
const root = fileURLToPath(new URL('..', import.meta.url)), skip = !existsSync(root + 'server/bulut/node_modules/wrangler') && 'server/bulut kurulu değil', POINTER = readFileSync(root + 'online.json', 'utf8');
const own = mkdtempSync(join(tmpdir(), 'junior-yolla-')); process.on('exit', () => rmSync(own, { recursive: true, force: true }));
function yolla(cf, args = [], env = {}) {
  const { HTTPS_PROXY, HTTP_PROXY, https_proxy, http_proxy, ...clean } = process.env; return new Promise(ok => { const p = spawn(process.execPath, ['server/bulut/yolla.mjs', ...args], { cwd: root, env: { ...clean, CLOUDFLARE_API_BASE_URL: cf.url, CLOUDFLARE_API_TOKEN: 'sahte-anahtar', BULUT_ADRES: cf.url, JUNIOR_EV: own, BEKLE: '1500', WRANGLER_LOG_PATH: own, ...env } }); let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; }); p.on('exit', code => ok({ code, out, err })); });
}
/** Her aksilik tek, sade cümleyle biter: yığın dökümü, İngilizce hata, anahtar görünmez. */
function plain(r, re) { assert.equal(r.code, 1, r.out + r.err); assert.match(r.err, re); assert.equal(r.err.trim().split('\n').length, 1, r.err); assert.doesNotMatch(r.out + r.err, /sahte-anahtar|\n\s+at |Error|undefined/); assert.match(r.err.trim(), /\.$/); }

test('yükleme: ilki adı alır, ikincisi adı değiştirmez, geri alma veriye dokunmadan döner, bozuk an hiçbir şeyi değiştirmez', { skip, timeout: 240e3 }, async () => {
  const cf = await fake(); try {
    let r = await yolla(cf); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /Yüklendi: https:\/\/ride\.juniorfreeride\.workers\.dev[\s\S]*yanıt veriyor/); assert.equal(cf.subdomain, 'juniorfreeride'); assert.equal(cf.meta.migrations.new_tag, 'v1'); const first = cf.live.version;
    r = await yolla(cf, ['--geri']); plain(r, /^Dönülecek daha eski bir sürüm yok/);

    cf.subdomain = 'sahibinin-adi'; r = await yolla(cf); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /ride\.sahibinin-adi\.workers\.dev/); assert.equal(cf.subdomain, 'sahibinin-adi', 'hesabın adı değişmez'); assert.equal(cf.versions.length, 2); assert.equal(cf.meta.migrations, undefined, 'veritabanı yeniden kurulmaz'); cf.versions[1].code = cf.live.version = 'yeni'; cf.versions[0].code = first;

    cf.mode = 'readonly'; plain(await yolla(cf), /^Anahtarın yetkisi eksik/); cf.mode = 'dies'; plain(await yolla(cf), /^Cloudflare şu an yanıt veremiyor/); cf.mode = 'refuse'; plain(await yolla(cf), /^Cloudflare bu sürümü kabul etmedi \(10021\)/); assert.equal(cf.versions.length, 2); assert.equal(cf.live.version, 'yeni');

    cf.mode = ''; r = await yolla(cf, ['--geri']); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /sürüme dönüldü[\s\S]*Sunucu çalışıyor/); assert.equal(cf.live.version, first); plain(await yolla(cf, ['--geri']), /^Dönülecek daha eski/);
    cf.deployments.shift(); cf.versions[1].annotations['workers/message'] = `adım ${STEPS.length + 1}`; plain(await yolla(cf, ['--geri']), /^Önceki sürüm şimdiki veritabanını okuyamaz/);
    // anahtar konduktan sonra geri dönülür; anahtarı olmayan başka bilgisayar nedenini duyar
    cf.versions[1].annotations['workers/message'] = `adım ${STEPS.length}`; cf.secret(); r = await yolla(cf, ['--geri']); assert.equal(r.code, 0, r.out + r.err); assert.equal(cf.live.version, first); plain(await yolla(cf, ['--yedek']), /^Eski sürüme dönülmüşken yeni sahip anahtarı konamıyor/);
    assert.deepEqual(cf.touched, [], 'sahibinin öteki sitelerine dokunulmaz'); assert.equal(readFileSync(root + 'online.json', 'utf8'), POINTER, 'adres depoya yazılmaz');
  } finally { await cf.stop(); }
});
test('yükleme: anahtar ve ağ aksilikleri tek sade cümleyle, hiçbir şeyi değiştirmeden biter', { skip, timeout: 120e3 }, async () => {
  const cf = await fake(); try {
    for (const [mode, re] of [['bad', /^Anahtar geçersiz ya da süresi dolmuş/], ['weak', /^Anahtarın yetkisi eksik/], ['none', /^Anahtar hiçbir hesabı görmüyor/], ['down', /^Cloudflare şu an yanıt veremiyor/], ['hiccup', /^Hesabın workers.dev adı okunamadı/]]) { cf.mode = mode; plain(await yolla(cf), re); }
    assert.ok(cf.calls.every(c => c.startsWith('GET ')), 'hiçbir şey yazılmadı: ' + cf.calls.filter(c => !c.startsWith('GET '))); plain(await yolla(cf, [], { CLOUDFLARE_API_BASE_URL: 'http://127.0.0.1:9' }), /^Cloudflare'e ulaşılamadı/); plain(await yolla(cf, ['--sil']), /^Böyle bir iş yok/);
    const gate = createServer().on('connect', (q, c) => c.end('HTTP/1.1 403 Forbidden\r\n\r\n')); await new Promise(go => gate.listen(0, '127.0.0.1', go)); cf.mode = ''; cf.subdomain = 'x'; for (const job of ['--durum', '--yedek']) plain(await yolla(cf, [job], { HTTPS_PROXY: `http://127.0.0.1:${gate.address().port}`, NO_PROXY: '127.0.0.1', BULUT_ADRES: '' }), /ağ geçidi sunucunun adresine izin vermiyor/); gate.close(); cf.subdomain = null;
    cf.mode = ''; cf.subdomain = 'x'; plain(await yolla(cf, ['--durum']), /^https:.* yanıt vermiyor/); cf.down = 'day'; plain(await yolla(cf, ['--durum']), /bugünün bedava hakkı bitti/);
  } finally { await cf.stop(); }
});
test('satış anahtarı: gizli değişken olur, ekranda görünmez; yanlış dosya hiçbir şeyi değiştirmez', { skip, timeout: 120e3 }, async () => {
  const cf = await fake(), f = join(own, 'anahtar.json'); try {
    cf.seed(); writeFileSync(f, '{"gizli":1}'); for (const a of [['--satis', f], ['--satis', f + '.yok'], ['--satis']]) plain(await yolla(cf, a), /^(Bu dosya Google'ın verdiği|Hangi dosya)/); assert.equal(cf.secrets.PLAY_KEY, undefined);
    const key = { client_email: 'satis@ornek', private_key: '-----BEGIN PRIVATE KEY-----\nc2FodGU=\n-----END PRIVATE KEY-----\n' }; writeFileSync(f, JSON.stringify(key, null, 2)); const r = await yolla(cf, ['--satis', f]); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /Satış anahtarı kondu/); assert.doesNotMatch(r.out + r.err, /PRIVATE|c2Fo/); assert.deepEqual(JSON.parse(cf.secrets.PLAY_KEY), key);
    plain(await yolla(cf, ['--eposta', 'adres']), /^Adresi de yaz/); assert.equal((await yolla(cf, ['--eposta', 'ad@ornek.com'])).code, 0); assert.equal(cf.secrets.MAIL, 'ad@ornek.com');
  } finally { await cf.stop(); }
});
