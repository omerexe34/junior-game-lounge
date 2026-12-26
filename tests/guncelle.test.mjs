import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto'; import { execFileSync, spawnSync } from 'node:child_process'; import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { fileOf, hostOf, openList, piecesOf, publicKey, readList, signList, split } from '../tools/guncelle/liste.mjs'; import { publish } from '../tools/guncelle/yayinla.mjs'; import { KABUK, readUpdate } from '../src/core/guncelle.js'; import { setLang } from '../src/i18n/index.js'; import { hasJava, host, pack, phone, prepare } from './guncelle/yardim.mjs';

const DIR = mkdtempSync(join(tmpdir(), 'jf-guncelle-')), at = (...p) => join(DIR, ...p), sha = b => createHash('sha256').update(b).digest('hex'), read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const keys = () => generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }), KEY = keys(), OTHER = keys(), SPKI = publicKey(KEY.publicKey); after(() => rmSync(DIR, { recursive: true, force: true }));

/** Küçük bir oyun: hazır dünyası gerçek biçimde (başlık, sonra bölümler), öteki dosyaları sıkışan ve sıkışmayan. */
const NOISE = randomBytes(900000), PARTS = [NOISE.subarray(0, 300000), NOISE.subarray(300000, 420000), NOISE.subarray(420000, 420000), NOISE.subarray(420000, 500000)];
function world(stamp) { let p = 0; const parts = Object.fromEntries(PARTS.map((b, i) => { const r = [p, b.length, b.length * 2]; p += b.length; return ['bolum' + i, r]; })), head = Buffer.from(JSON.stringify({ kaynak: stamp, seviye: 'low', parts })), start = Buffer.alloc(8); start.write('JFD1'); start.writeUInt32LE(head.length, 4); return Buffer.concat([start, head, ...PARTS]); }
const game = (n, { size = 200000, more = {} } = {}) => ({ 'index.html': Buffer.from(`<!doctype html><meta name="kaynak" content="${sha('' + n).slice(0, 16)}">\n<p>${'sabit yazı '.repeat(400)}`), 'oyun.js': Buffer.from(`const surum=${n},ev="wss://ornek.example/ws";` + NOISE.subarray(500000, 500000 + size / 2).toString('hex')), 'dunya-low.bin': world('s' + n), 'veri/model.bin': NOISE.subarray(800000), 'veri/bos.bin': Buffer.alloc(0), ...more });
const send = (out, n, o = {}) => publish({ files: o.files || game(n), out, pem: KEY.privateKey, version: `1.${n}.0`, build: 1000 + n, ...o });

test('yayın: hazır dünya bölümlerinden kesilir, değişmeyen parça yeniden yazılmaz, parçalar birleşince aynı dosya olur', () => {
  const out = at('y1'), a = send(out, 1), b = send(out, 2), files = game(2), list = openList(readFileSync(join(out, 'deneme/surum.txt')), SPKI);
  assert.equal(a.first, true); assert.equal(b.first, false); assert.equal(list.build, 1002); assert.equal(list.version, '1.2.0'); assert.equal(list.shell, KABUK); assert.deepEqual(list.servers, ['wss://ornek.example/ws']);
  assert.deepEqual([...new Set(b.entries.flatMap(e => e.parts.filter(p => b.fresh.some(f => f.hash === p.hash)).map(() => e.name)))].sort(), ['dunya-low.bin', 'index.html', 'oyun.js']); assert.ok(b.bytes < 120000 && b.total > 600000, `${b.bytes} / ${b.total}`); // dünyanın 500 KB'ı inmez, yalnız başlığı
  for (const e of split(files)) { let size = 0; for (const p of e.parts) { assert.ok(existsSync(join(out, fileOf(p)))); assert.equal(statSync(join(out, fileOf(p))).size, p.load); size += p.size; } assert.equal(size, files[e.name].length); }
});
test('yayın: eski numara, sessizce değişen sunucu ve yabancı imza geri çevrilir; eski parçalar üç yayın sonra silinir', () => {
  const out = at('y2'); send(out, 5); assert.throws(() => send(out, 5), /büyümeli/); assert.throws(() => send(out, 4), /büyümeli/);
  const lost = { ...game(6), 'oyun.js': Buffer.from('const a=1') }; assert.throws(() => send(out, 6, { files: lost }), /sunucu/i); assert.throws(() => send(out, 6, { pem: OTHER.privateKey }), /imza/); assert.equal(send(out, 6, { files: lost, moved: true }).list.servers.length, 0);
  const first = fileOf(split(game(5)).find(e => e.name === 'oyun.js').parts[0]); assert.ok(existsSync(join(out, first))); for (const n of [7, 8]) send(out, n, { moved: true }); assert.ok(!existsSync(join(out, first))); assert.equal(readdirSync(join(out, 'deneme/eski')).length, 3);
  for (const p of piecesOf(openList(readFileSync(join(out, 'deneme/surum.txt')), SPKI))) assert.ok(existsSync(join(out, fileOf(p)))); send(out, 1, { channel: 'magaza' }); assert.ok(existsSync(join(out, 'magaza/surum.txt'))); assert.ok(existsSync(join(out, 'deneme/surum.txt')));
});
test('adres yalnız https olur; anahtar aracı depoya yazmaz, var olanın üstüne yazmaz, gizliyi yalnız sahibine açar', () => {
  assert.equal(hostOf(''), ''); assert.equal(hostOf('https://a.example/x'), 'https://a.example/x/'); for (const bad of ['http://a.example/', 'https://a.example/?x=1', 'https://a@b.example/']) assert.throws(() => hostOf(bad));
  const run = dir => spawnSync(process.execPath, ['tools/guncelle/anahtar.mjs', dir], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }), dir = at('anahtar'), r = run(dir); assert.equal(r.status, 0, r.stderr); assert.ok(!(r.stdout + r.stderr).includes('BEGIN')); assert.equal(statSync(join(dir, 'guncelleme-gizli.pem')).mode & 0o77, 0);
  assert.equal(run(dir).status, 1); assert.equal(run('docs').status, 1); assert.equal(publicKey(readFileSync(join(dir, 'guncelleme-gizli.pem'))), publicKey(readFileSync(join(dir, 'guncelleme-acik.pem'))));
});
test('oyunun istediği kabuk eldekinden yeni değil; iki yaka aynı durum adlarını bilir', async () => {
  const java = f => read(`android/app/src/main/java/com/juniorfreeride/game/${f}.java`); assert.ok(KABUK <= +/SHELL = (\d+)/.exec(java('UpdateStore'))[1]); setLang('en'); const { updateWords } = await import('../src/ui/guncelleme.js');
  const said = [...new Set([...java('UpdateFetcher').matchAll(/= "(\w+)"/g), ...java('Updates').matchAll(/tell\("(\w+)"|: "(\w+)"|\? "(\w+)"/g)].map(m => m[1] || m[2] || m[3]))].filter(k => !['bak', 'kur'].includes(k)); assert.ok(said.length >= 9, said.join());
  for (const k of said) assert.ok(updateWords({ durum: k, surum: '2.0.0', boy: 1e6 }, true), k); assert.equal(readUpdate(''), null); assert.equal(readUpdate(undefined), null); assert.deepEqual(readUpdate('{"durum":"hazir","surum":"2.0.0","boy":0}'), { durum: 'hazir', surum: '2.0.0', boy: 0 });
  for (const f of ['UpdateList', 'UpdateStore', 'UpdateFetcher']) assert.ok(!/import android|DexClassLoader|System\.load/.test(java(f)), f);
});

if (!hasJava) test('telefonun kuralları (JVM)', { skip: 'javac yok' }, () => {}); else {
  const tools = prepare(DIR), phones = []; let id = 0; after(() => phones.forEach(p => p.close()));
  /** Yeni telefon: 1.0.0 paketi kurulu (yapım 1000), açılmış. */
  async function born({ build = 1000, files = game(0), key = SPKI } = {}) {
    const n = 't' + ++id, out = at(n, 'yayin'), web = await host(tools.p12, out), p = phone(tools), apk = pack(at(n, 'apk'), files, { build, address: web.url, key }), dir = at(n, 'depo'); phones.push(p, web);
    const start = async (from = apk) => { assert.equal(await p('baslat', dir, from), 'tamam'); return p('sec'); }; assert.equal(await start(), 'surum paket');
    const same = async files => { for (const [name, b] of Object.entries(files)) assert.equal(await p('oku', name), `${b.length} ${b.length} ${sha(b)}`, name); }; return { p, web, out, apk, dir, start, same, name: n };
  }
  const list = async (T, n) => { const body = readFileSync(join(T.out, 'deneme/surum.txt')); return n ? body : openList(body, SPKI); };

  test('yalnız değişen parça iner, sonraki açılışta geçilir, açılınca kalıcı olur', async () => {
    const T = await born(); send(T.out, 1); assert.equal(await T.p('bak'), 'hazir 1.1.0 0'); assert.ok(T.web.bytes < 130000, T.web.bytes); assert.ok(T.web.log.every(([u]) => !u.includes(sha(NOISE.subarray(0, 300000)))));
    assert.equal(await T.start(), 'surum 1.1.0 denemede'); await T.same(game(1)); assert.match(await T.p('oku', 'yok.js'), /^HATA/); assert.match(await T.p('oku', '../durum.txt'), /^HATA/); await T.p('acildi'); assert.equal(await T.start(), 'surum 1.1.0'); assert.equal(await T.p('bak'), 'guncel  0');
    send(T.out, 2); assert.equal(await T.p('bak'), 'hazir 1.2.0 0'); assert.equal(await T.start(), 'surum 1.2.0 denemede'); await T.same(game(2)); await T.p('acildi'); await T.p('temizle'); assert.deepEqual(readdirSync(T.dir).filter(f => f.startsWith('liste')), ['liste-1002.txt']); assert.deepEqual(readdirSync(join(T.dir, 'yarim')), []);
    const L = await list(T), own = new Set(piecesOf(readList(readFileSync(join(T.apk, 'guncelle.txt'), 'utf8'))).map(p => p.hash)); assert.deepEqual(readdirSync(join(T.dir, 'parca')).sort(), piecesOf(L).map(p => p.hash).filter(h => !own.has(h)).sort());
  });
  test('imzası yanlış, listesi oynanmış ya da başka anahtarla imzalı yayın hiç indirilmez', async () => {
    const T = await born(); send(T.out, 1); const good = readFileSync(join(T.out, 'deneme/surum.txt')), evil = [Buffer.from(good.toString().replace('surum 1.1.0', 'surum 9.9.9')), Buffer.from(good.subarray(good.indexOf(10) + 1)), signList(good.subarray(good.indexOf(10) + 1).toString(), OTHER.privateKey), Buffer.from('imza AAAA\n' + good.subarray(good.indexOf(10) + 1)), Buffer.alloc(0), Buffer.alloc(3 << 20, 97)];
    for (const b of evil) { T.web.tweak = u => (u.endsWith('surum.txt') ? b : null); T.web.log.length = 0; assert.match(await T.p('bak'), /^hata/); assert.equal(T.web.log.length, 1); } assert.equal(await T.start(), 'surum paket');
  });
  test('özeti tutmayan parça kullanılmaz; düzelince iner', async () => {
    const T = await born(); send(T.out, 1); T.web.tweak = (u, b) => { if (u.includes('/p/')) { b = Buffer.from(b); b[b.length >> 1] ^= 1; } return b; }; assert.match(await T.p('bak'), /^hata/); assert.equal(await T.start(), 'surum paket'); T.web.tweak = null; assert.equal(await T.p('bak'), 'hazir 1.1.0 0');
    const U = await born(); send(U.out, 1); U.web.tweak = (u, b) => (u.includes('/p/') ? b.subarray(0, b.length - 3) : b); assert.match(await U.p('bak'), /^hata/); U.web.tweak = (u, b) => (u.includes('/p/') ? null : b); assert.match(await U.p('bak'), /^hata/); assert.equal(await U.start(), 'surum paket');
  });
  test('eski yapım, başka kanal ve kabuğa yeni gelen yayın alınmaz', async () => {
    const T = await born({ build: 1005 }); send(T.out, 4); assert.equal(await T.p('bak'), 'guncel  0'); send(T.out, 6); assert.equal(await T.p('bak'), 'hazir 1.6.0 0'); await T.start(); await T.p('acildi'); rmSync(T.out, { recursive: true }); send(T.out, 5); assert.equal(await T.p('bak'), 'guncel  0'); assert.equal(await T.start(), 'surum 1.6.0');
    send(T.out, 7, { shell: 99 }); assert.equal(await T.p('bak'), 'kabuk 1.7.0 0'); assert.equal(await T.start(), 'surum 1.6.0'); const shop = at(T.name, 'magaza'); send(shop, 9, { channel: 'magaza' }); T.web.tweak = u => (u.endsWith('surum.txt') ? readFileSync(join(shop, 'magaza/surum.txt')) : null); assert.match(await T.p('bak'), /^hata/);
  });
  test('içeriği aynı kalan yeni yayın güncelleme sayılmaz', async () => { const T = await born(); send(T.out, 3, { files: game(0) }); assert.equal(await T.p('bak'), 'guncel  0'); });
  test('açılamayan sürüm: iki çökmeden sonra öncekine dönülür, bir daha alınmaz; yenisi alınır', async () => {
    const T = await born(); send(T.out, 1); await T.p('bak'); await T.start(); await T.p('acildi'); send(T.out, 2); assert.equal(await T.p('bak'), 'hazir 1.2.0 0');
    assert.equal(await T.start(), 'surum 1.2.0 denemede'); assert.equal(await T.start(), 'surum 1.2.0 denemede'); assert.equal(await T.start(), 'surum 1.1.0 dondu'); await T.same(game(1)); assert.equal(await T.p('bak'), 'guncel  0'); assert.equal(await T.start(), 'surum 1.1.0 dondu');
    send(T.out, 3); assert.equal(await T.p('bak'), 'hazir 1.3.0 0'); assert.equal(await T.start(), 'surum 1.3.0 denemede'); assert.equal(await T.p('olmadi'), 'true'); assert.equal(await T.p('sec'), 'surum 1.1.0 dondu'); assert.equal(await T.p('olmadi'), 'false');
    const U = await born(); send(U.out, 1); await U.p('bak'); await U.start(); await U.start(); assert.equal(await U.start(), 'surum paket dondu');
  });
  test('oyuncunun hemen kapattığı açılış çökme sayılmaz', async () => {
    const T = await born(); send(T.out, 1); await T.p('bak'); for (let i = 0; i < 3; i++) { assert.equal(await T.start(), 'surum 1.1.0 denemede'); await T.p('bagisla', 1); } await T.start(); assert.equal(await T.start(), 'surum paket dondu');
    const U = await born(); send(U.out, 1); await U.p('bak'); for (let i = 0; i < 9; i++) { assert.equal(await U.start(), 'surum 1.1.0 denemede'); await U.p('bagisla', 2); }
  });
  test('yarım kalan indirme sürer: sürüş başlayınca, hat kopunca, uygulama kapanınca', async () => {
    const files = game(1, { more: { 'veri/yeni.bin': randomBytes(900000) } }), T = await born(); send(T.out, 1, { files }); const all = (await T.p('bak', 'dur=1')).split(' '); assert.equal(all[0], 'dur'); await T.start();
    T.web.cut = 400000; let r; for (let i = 0; i < 6 && !/^hazir/.test(r); i++) { r = await T.p('bak', ...(i === 1 ? ['dur=700000'] : [])); await T.start(); if (/^hazir/.test(r)) break; } assert.match(r, /^hazir/); assert.ok(T.web.log.some(([, range]) => +range.slice(6, -1) >= 300000), JSON.stringify(T.web.log)); assert.ok(T.web.bytes < 1500000, T.web.bytes); await T.same(files);
    const U = await born(); U.web.ranges = false; U.web.cut = 400000; send(U.out, 1, { files }); assert.match(await U.p('bak'), /^hata/); assert.equal(await U.p('bak'), 'hazir 1.1.0 0'); await U.start(); await U.same(files);
  });
  test('kotalı hatta yalnız küçük güncelleme iner', async () => {
    const T = await born(); send(T.out, 1); assert.equal(await T.p('bak', 'kotali'), 'hazir 1.1.0 0'); await T.start(); await T.p('acildi'); send(T.out, 2, { files: game(2, { more: { 'veri/buyuk.bin': randomBytes(6 << 20) } }) }); T.web.bytes = 0; assert.match(await T.p('bak', 'kotali'), /^bekliyor 1\.2\.0 6[34]\d{5}$/); assert.ok(T.web.bytes < 5000); assert.equal(await T.p('bak'), 'hazir 1.2.0 0');
  });
  test('sonradan kurulan yeni uygulama paketi eski indirmeyi geçer; indirme ondan yeniyse eksik parçası olmadan açılmaz', async () => {
    const T = await born(); send(T.out, 1); await T.p('bak'); await T.start(); await T.p('acildi'); const newer = pack(at(T.name, 'apk2'), game(5), { build: 1500, version: '1.5.0', address: T.web.url, key: SPKI }); assert.equal(await T.start(newer), 'surum paket'); await T.p('temizle'); assert.deepEqual(readdirSync(T.dir), ['durum.txt', 'parca', 'yarim'].filter(f => existsSync(join(T.dir, f)))); assert.deepEqual(readdirSync(join(T.dir, 'parca')), []);
    const U = await born(); send(U.out, 1); await U.p('bak'); await U.start(); await U.p('acildi'); const odd = pack(at(U.name, 'apk2'), { 'index.html': Buffer.from('<p>başka') }, { build: 1000, address: U.web.url, key: SPKI }); assert.equal(await U.start(odd), 'surum paket');
  });
  test('bozulan depo: durum dosyası, eksik ya da kısalmış parça, başka anahtarlı yeni paket; hepsinde paketin oyunu açılır', async () => {
    const T = await born(); send(T.out, 1); await T.p('bak'); await T.start(); await T.p('acildi'); const one = readdirSync(join(T.dir, 'parca'))[0], body = readFileSync(join(T.dir, 'parca', one)); writeFileSync(join(T.dir, 'parca', one), body.subarray(1)); assert.equal(await T.start(), 'surum paket'); assert.equal(await T.p('bak'), 'hazir 1.1.0 0'); assert.equal(await T.start(), 'surum 1.1.0 denemede'); await T.same(game(1));
    writeFileSync(join(T.dir, 'durum.txt'), 'etkin 10'); assert.equal(await T.start(), 'surum paket'); assert.equal(await T.p('bak'), 'hazir 1.1.0 0'); const swapped = pack(at(T.name, 'apk2'), game(0), { build: 1000, address: T.web.url, key: publicKey(OTHER.publicKey) }); assert.equal(await T.start(swapped), 'surum paket');
  });
  test('depo yazılamıyorsa (dolu): oyun açılır, denenmemiş sürüme geçilmez', { skip: process.getuid?.() === 0 && !existsSync('/dev/full') }, async () => {
    const T = await born(); send(T.out, 1); await T.p('bak'); rmSync(join(T.dir, 'durum.txt.yeni'), { force: true, recursive: true }); execFileSync('mkdir', [join(T.dir, 'durum.txt.yeni')]); writeFileSync(join(T.dir, 'durum.txt.yeni', 'x'), ''); assert.equal(await T.start(), 'surum paket denemede'.replace(' denemede', '')); assert.match(await T.p('bak'), /^(hazir|guncel)/); chmodSync(T.dir, 0o755);
  });
  test('yalnız https: adres de yönlendirme de şifresize düşemez', async () => {
    const T = await born(); send(T.out, 1); T.web.tweak = u => ({ to: 'http://localhost:9' + u }); assert.match(await T.p('bak'), /^hata/); T.web.tweak = u => ({ to: u }); assert.match(await T.p('bak'), /^hata/); assert.ok(T.web.log.length <= 5); const dir = at('duz'); pack(dir, game(0), { build: 1000, address: 'http://localhost:1/', key: SPKI }); await T.p('baslat', at('duzdepo'), dir); await T.p('sec'); assert.match(await T.p('bak'), /^hata/);
  });
}
