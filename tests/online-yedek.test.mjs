import assert from 'node:assert/strict'; import { spawn, spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { createServer } from 'node:http'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import test from 'node:test'; import { fileURLToPath } from 'node:url'; import { gunzipSync, gzipSync } from 'node:zlib';
import { openDb } from '../server/src/db.js'; import { lock, unlock } from '../server/src/kilit.js'; import { counts, NAMES, page, pages, pour } from '../server/src/tasi.js'; import { createCore } from '../server/src/core.js'; import { createOwner } from '../server/src/sahip.js';
import { fake } from './bulut-sahte.mjs'; import { PASS } from './online-yardim.mjs';

/** Yedek: arkadaşların hesabı, kaydı ve derecesi kaybolmaz; bulut ile kiralık sunucu arasında gidip gelir. */
const root = fileURLToPath(new URL('..', import.meta.url)), own = mkdtempSync(join(tmpdir(), 'junior-yedek-sinama-')); process.on('exit', () => rmSync(own, { recursive: true, force: true }));
const rowsOf = db => Object.fromEntries(NAMES.map(t => [t, [...pages(db)].filter(p => p.table === t).flatMap(p => p.rows)]));
/** İçinde hesap, misafir, kayıt, derece, şikâyet, yasak olan bir sunucu. */
async function fill(db, n = 5) {
  const { accounts: A, saves, scores } = createCore({ db, logN: 10, up: () => 0, version: 'x' }), all = []; for (let i = 0; i < n; i++) all.push(A.who(A.guest().token)); const { token } = A.guest(), me = A.who(token); await A.register(me, 'Yılmaz', PASS); saves.write(me.id, 0, { v: 1, money: 7, stats: { time: 60 }, name: "ş'\"\u0000😀" });
  for (const u of all) db.run('INSERT INTO best VALUES (?, ?, ?, ?)', 'deneme.x', u.id, 9000 + u.id, 5); A.report(all[0], me.pub, 'name'); A.ban(all[1].id); scores.start(me.id, { key: 'k', min: 1 }); return token;
}

test('yedek: her tablo taşınır, sayfa sayfa okunan yarım kalan satırı atlar, eski veri tek hamlede değişir', async () => {
  const a = openDb(), b = openDb(); const real = a.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%'").map(r => r.name); assert.deepEqual([...NAMES].sort(), real.sort(), 'şemadaki her tablo tasi.js TABLES içinde olmalı');
  await fill(a, 1700); await fill(b, 3); assert.ok(page(a, 'user').next, 'sayfa bölünür'); assert.deepEqual(pour(b, pages(a)), counts(a)); assert.deepEqual(rowsOf(b), rowsOf(a));
  const half = [...pages(a)]; half[0] = { table: 'user', rows: half[0].rows.slice(5) }; const n = pour(b, half); assert.ok(n.user === counts(a).user - 5 && n.best === counts(a).best - 5, 'sahibi olmayan satır girmez'); const before = rowsOf(b); assert.throws(() => pour(b, [{ table: 'user', rows: [{ 'x) VALUES (1); --': 1 }] }])); assert.deepEqual(rowsOf(b), before, 'bozuk yedek hiçbir şeyi değiştirmez');
});
test('affet: yasağı da, şikâyetle ya da ad-sil ile kilitlenen adı da açar', async () => {
  const core = createCore({ db: openDb(), logN: 4, up: () => 0, version: 'x' }), { accounts: A } = core, jobs = createOwner(core), token = await fill(core.db, 3), plain = jobs['ad-sil']('yilmaz').split(' ').at(-1); assert.throws(() => A.rename(A.who(token), 'Yılmaz'), /name_locked/); jobs.yasakla(plain); assert.throws(() => A.who(token), /banned/); jobs.affet(plain); assert.equal(A.rename(A.who(token), 'Yılmaz').name, 'Yılmaz');
});
test('kilit: parola tutmazsa ya da dosya bozuksa açılmaz; kiralık sunucunun komutu da açar', () => {
  const data = Buffer.from('merhaba dünya'), box = lock(data, 'elma-armut'); assert.deepEqual(unlock(box, ' elma-armut\n'), data); assert.throws(() => unlock(box, 'elma'), /parola yanlış/); const bad = Buffer.from(box); bad[60] ^= 1; assert.throws(() => unlock(bad, 'elma-armut'), /bozuk/); assert.ok(!box.includes('merhaba'));
  const f = join(own, 'k'); writeFileSync(f, box); const r = spawnSync(process.execPath, ['server/src/main.js', 'kilit-ac', f, f + '2'], { cwd: root, input: 'elma-armut', encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); assert.deepEqual(readFileSync(f + '2'), data); assert.match(spawnSync(process.execPath, ['server/src/main.js', 'kilit-ac', f, f + '3'], { cwd: root, input: 'x', encoding: 'utf8' }).stderr, /Yedek açılmadı/);
});

test('bulut: yedek al, sil, geri yükle; kiralık sunucudan buluta, buluttan kiralığa; sahibin komutları', { skip: !existsSync(root + 'server/bulut/node_modules/wrangler') && 'server/bulut kurulu değil', timeout: 240e3 }, async () => {
  const { open } = await import('../server/bulut/yerel.mjs'), cf = await fake(), hash = () => cf.secrets.YONET || ''; cf.subdomain = 'x'; let s = await open({ dir: join(own, 'depo') }), given = '';
  // Gizli değişken konunca Cloudflare sunucuyu yeniden açar: burada da öyle
  const front = createServer(async (q, r) => { const parts = []; for await (const d of q) parts.push(d); if (hash() !== given) { given = hash(); await s.stop(); s = await open({ dir: join(own, 'depo'), owner: given }); } const a = await fetch(`http://127.0.0.1:${s.port}${q.url}`, { method: q.method, headers: { 'x-anahtar': q.headers['x-anahtar'] || '', authorization: q.headers.authorization || '' }, body: parts.length ? Buffer.concat(parts) : undefined }); r.writeHead(a.status, { 'content-type': 'application/json' }); r.end(await a.text()); }); await new Promise(go => front.listen(0, '127.0.0.1', go)); const base = `http://127.0.0.1:${front.address().port}`;
  const yolla = (args, env = {}) => { const { HTTPS_PROXY, HTTP_PROXY, https_proxy, http_proxy, ...clean } = process.env; return new Promise(ok => { const p = spawn(process.execPath, ['server/bulut/yolla.mjs', ...args], { cwd: root, env: { ...clean, CLOUDFLARE_API_BASE_URL: cf.url, BULUT_ADRES: base, JUNIOR_EV: join(own, 'ev'), BEKLE: '8000', ...env } }); let out = ''; for (const o of [p.stdout, p.stderr]) o.on('data', d => { out += d; }); p.on('exit', code => ok({ code, out })); }); };
  const api = async (method, path, token, body) => { const r = await fetch(base + path, { method, headers: { authorization: 'Bearer ' + token }, body: body && JSON.stringify(body) }); return r.json(); }; await cf.seed();
  try {
    // kiralık sunucunun yedeği buluta
    const vds = openDb(join(own, 'vds.db')), token = await fill(vds, 40), want = rowsOf(vds); vds.close(); const gz = join(own, 'junior-1.db.gz'); writeFileSync(gz, gzipSync(readFileSync(join(own, 'vds.db')))); const { token: early } = await api('POST', '/api/guest', '');
    for (const x of [{}, { 'x-anahtar': 'a'.repeat(43) }]) assert.equal((await fetch(base + '/yonet', { method: 'POST', headers: x, body: '{"job":"read","table":"user"}' })).status, 403);
    let r = await yolla(['--yukle', gz]); assert.equal(r.code, 0, r.out); assert.match(r.out, /yeni sahip anahtarı[\s\S]*saklandı \(1 oyuncu[\s\S]*Yedek yüklendi: 41 oyuncu, 1 bulut kaydı, 40 derece/); assert.equal((await api('GET', '/api/me', token)).name, 'Yılmaz', 'eski oturum geçer'); assert.equal((await api('GET', '/api/save', token)).save.money, 7); assert.equal((await api('GET', '/api/me', early)).error, 'auth');

    // buluttan dosyaya: aynı satırlar
    r = await yolla(['--yedek', join(own, 'cikan')]); assert.equal(r.code, 0, r.out); const [name] = readdirSync(join(own, 'cikan')), file = join(own, 'cikan', name), password = readFileSync(join(own, 'ev/yedek.parola'), 'utf8'); assert.doesNotMatch(r.out, new RegExp(password.trim())); assert.doesNotMatch(r.out, /anahtarı kondu/, 'anahtar ikinci kez değişmez');
    writeFileSync(join(own, 'geri.db'), gunzipSync(unlock(readFileSync(file), password))); const back = openDb(join(own, 'geri.db')); assert.deepEqual(rowsOf(back), want); back.close();

    // sahibin komutları, sonra kaza ve dönüş
    r = await yolla(['--yonet', 'yasakla', 'yilmaz', '3']); assert.match(r.out, /Yılmaz 3 gün uzaklaştırıldı/); assert.equal((await api('GET', '/api/me', token)).error, 'banned'); r = await yolla(['--yonet', 'affet', 'yilmaz']); assert.equal((await api('GET', '/api/me', token)).name, 'Yılmaz'); r = await yolla(['--yonet', 'yasakla', 'kimse']); assert.equal(r.code, 1); assert.match(r.out, /Bu adla bir oyuncu yok: kimse\.\n$/);
    r = await yolla(['--yonet', 'hesap-sil', 'yilmaz']); assert.equal((await api('GET', '/api/me', token)).error, 'auth'); r = await yolla(['--yukle', file], { YEDEK_PAROLA: 'yanlış' }); assert.match(r.out, /^Yedek açılmadı/); r = await yolla(['--yukle', file]); assert.equal(r.code, 0, r.out); assert.equal((await api('GET', '/api/me', token)).name, 'Yılmaz');
    writeFileSync(join(own, 'cop.gz'), 'çöp'); r = await yolla(['--yukle', join(own, 'cop.gz')]); assert.match(r.out, /^Bu dosya sağlam bir yedek değil/); r = await yolla(['--yukle', join(own, 'yok')]); assert.match(r.out, /^Yedek dosyası bulunamadı/);
  } finally { front.closeAllConnections(); front.close(); await s.stop(); await cf.stop(); }
});
