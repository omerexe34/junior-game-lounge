// Android kabuğunun içindeki hayatı başsız Chromium'da canlandırır: sayfa https kökeninden, istek yakalanarak verilir;
// window.JFNative taklittir. Denetlenenler: dışarı istek yok, açılış sırası, çentik payı, her ekranda geri tuşu, duraklatma, ses,
// kaydın yedeklenip geri gelmesi, eski WebView iletisi, Chrome 88'in işlevleriyle açılış, birlikte sürüş (gerçek sunucu, https üstünden).
// Kullanım: node tools/android/webview.mjs [bölüm...] [--apk dosya.apk | --www klasör] [--shots]
//   bölümler: acilis geri ses kayit eski online guncelle (JDK ister: güncellemeyi kabuğun kendi sınıfları yerel https sunucudan indirir)     --apk, --www: derlemek yerine paketin ya da klasörün (tools/app.mjs) içindeki oyun     --shots: .preview/android/kabuk-*.png
//   İkisi de verilmezse oyun şimdiki kaynaktan derlenir, hazır dünya güncelse www/ klasöründen alınır; yoksa oyun dünyayı kendisi kurar
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { createServer as createTls } from 'node:tls';
import { join, resolve } from 'node:path';
import { WWW, readApp } from '../app.mjs';
import { ROOT, bundleApp } from '../build.mjs';
import { packsOf } from '../pisir.mjs';
import { publicKey } from '../guncelle/liste.mjs';
import { publish } from '../guncelle/yayinla.mjs';
import { hasJava, host as statics, pack, phone, prepare } from '../../tests/guncelle/yardim.mjs';
import { createApp } from '../../server/src/app.js';
import { POINTER } from '../../src/net/config.js';
import { entries } from './zip.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), path = name => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : null), apk = path('--apk'), dir = path('--www'), SHOTS = args.includes('--shots');
const picked = args.filter((a, i) => !a.startsWith('--') && !['--apk', '--www'].includes(args[i - 1]));
const ORIGIN = 'https://appassets.androidplatform.net/', KEY = 'junior-freeride', DIR = join(ROOT, '.preview/android');
const POLICY = /POLICY = "([^"]+)"/.exec(readFileSync(join(ROOT, 'android/app/src/main/java/com/juniorfreeride/game/GameWeb.java'), 'utf8'))[1]; // sayfanın kuralı kabuktakinin aynısıdır
const PHONE = {
  viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, locale: 'tr-TR', // düğmeler Türkçe sözleriyle aranır
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A256B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
    + 'Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36',
};
/** Oyunun dosyaları (ad: baytlar): GameWeb.java'nın assets/www altından verdikleri. */
const IN = 'assets/www/', PACK = /\/dunya-(low|mid)\.bin$/, MIME = { html: 'text/html', js: 'text/javascript', webp: 'image/webp' };
const files = apk ? Object.fromEntries([...entries(apk)].filter(([name]) => name.startsWith(IN) && !name.endsWith('/')).map(([name, read]) => [name.slice(IN.length), read()])) : dir ? readApp(dir) : await bundleApp();
if (!apk && !dir) Object.assign(files, packsOf(files['index.html'], WWW).packs);
const packs = Object.keys(files).filter(name => PACK.test('/' + name)), own = url => (url === ORIGIN ? 'index.html' : url.slice(ORIGIN.length)); console.log('hazır dünya: ' + (packs.join(', ') || 'yok'));

let failed = 0;
function check(ok, text, got) {
  if (!ok) failed++;
  console.log(ok ? '  tamam ' : '  HATA  ', text, ok || got === undefined ? '' : '-> ' + JSON.stringify(got));
}

/** Sahte mikrofonun duyduğu: hece hece bir insan sesi (konuşma kapısı gürültüye açılmaz). */
function talker() {
  const RATE = 48000, b = Buffer.alloc(44 + RATE * 4), path = join(mkdtempSync(join(tmpdir(), 'jf-mik-')), 'ses.wav'); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40);
  for (let i = 0; i < RATE * 2; i++) { const t = i / RATE; let v = 0; for (let k = 1; k < 14; k++) v += Math.sin(2 * Math.PI * 130 * k * t + k) / (1 + Math.abs(k - 5)); b.writeInt16LE(Math.round(v * 2600 * (0.65 + 0.35 * Math.sin(2 * Math.PI * 4 * t))), 44 + i * 2); } writeFileSync(path, b); return path;
}
const browser = await chromium.launch({
  args: ['--disable-features=LocalNetworkAccessChecks', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + talker()],
});

/**
 * Bridge.java'nın karşılığı; sayfanın kendi kodundan önce çalışır. Yedek, SharedPreferences gibi localStorage'dan bağımsız durur
 * (sessionStorage: sayfa yenilenince kalır).
 */
function mock({ backup, insets, old, noWebgl, chrome88, music = false, link = '', update = null }) {
  let id = 0; const calls = [], log = (name, ...a) => { calls.push([name, ...a]); };
  const read = () => JSON.parse(sessionStorage.getItem('kabuk') || 'null') || backup || ['', '0'];
  const JFNative = {
    buzz: ms => log('buzz', ms), pattern: (parts, power) => log('pattern', parts, power), exit: () => log('exit'), version: () => '9.8.7', insets: () => insets || '0,0,0,0',
    ready: () => log('ready'), playing: on => log('playing', on), fps: mode => log('fps', mode),
    otherMusic: () => window.shell.music, updateWebView: () => log('updateWebView'),
    load: () => read()[0], saved: () => read()[1],
    copy: text => { sessionStorage.setItem('pano', text); return true; }, paste: () => sessionStorage.getItem('pano') || '',
    fileOpen: (name, type) => { window.shell.file = { name, type, parts: [] }; return ++id; }, filePart: (n, b64) => { if (n !== id) return false; window.shell.file.parts.push(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); return true; },
    fileShare: n => { log('share', n); return n === id; }, canKeep: () => true, fileKeep: n => { log('keep', n); return n === id; },
    save: (json, stamp) => { log('save'); sessionStorage.setItem('kabuk', JSON.stringify([json, stamp])); },
  };
  Object.assign(JFNative, { reach: list => log('reach', list), mic: on => log('mic', on), update: what => { if (what) log('update', what); return window.shell.up ? JSON.stringify(window.shell.up) : ''; }, share: text => { log('share', text); return true; }, link: () => { const was = link; link = ''; return was; } });
  Object.defineProperty(window, 'JFNative', { value: JFNative });
  const of = name => calls.filter(c => c[0] === name);
  window.shell = { music, calls, up: update, count: name => of(name).length, last: name => of(name).pop()?.[1] };

  if (old) delete Promise.any;
  if (noWebgl) {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type === 'webgl2' ? null : real.call(this, type, ...a); };
  }
  if (chrome88) { // 88'den sonra gelen işlevleri sök: oyun bunlara yaslanıyorsa açılışta kırılır
    const P = 'prototype', lists = ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with'];
    const later = [
      [Array[P], lists], [Object.getPrototypeOf(Int8Array)[P], lists], [String[P], ['at', 'isWellFormed', 'toWellFormed']],
      [Object, ['hasOwn', 'groupBy']], [Map, ['groupBy']], [Array, ['fromAsync']], [Promise, ['withResolvers', 'try']],
      [Set[P], ['union', 'intersection', 'difference', 'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom']],
      [window.Iterator?.[P], ['map', 'filter', 'take', 'drop', 'flatMap', 'reduce', 'toArray', 'forEach', 'some', 'every', 'find']],
      [AbortSignal, ['any', 'timeout', 'abort']], [window, ['structuredClone', 'Float16Array']],
      [CanvasRenderingContext2D[P], ['roundRect', 'reset', 'createConicGradient']],
      [Element[P], ['checkVisibility']], [Document[P], ['startViewTransition']],
    ];
    for (const [from, names] of later) if (from) for (const name of names) delete from[name];
  }
}

/** Yeni bir "uygulama": kendi deposu, kabuk taklidi ve istek kaydıyla açılır. */
async function launch({ game = files, ...options } = {}, prepare = null) {
  const page0 = { game }; // sayfanın okuduğu dosyalar; güncellenince değişir
  const ctx = await browser.newContext({ ...PHONE, ignoreHTTPSErrors: !!options.online }); if (prepare) await ctx.addInitScript(prepare);
  const page = await ctx.newPage(), asked = [], errors = [];
  page.on('console', m => { if (m.type() === 'error' && !PACK.test(m.location().url)) errors.push(m.text().slice(0, 300)); }); // paket yoksa 404: oyun dünyayı kendisi kurar
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { const url = r.url(); if (!/^(data|blob):/.test(url) && !PACK.test(url) && !(url.startsWith(ORIGIN) && page0.game[own(url)])) asked.push(url); });
  await page.route('**/*', async r => {
    const url = r.request().url(), { origin } = new URL(url); if (options.online && origin + '/' !== ORIGIN) { // GameWeb.serve: yalnız oyunun söylediği kökenler ağa çıkar
      const open = (await page.evaluate(() => shell.last('reach')).catch(() => '') || '').split(' ').includes(origin); if (!open) return r.fulfill({ status: 404, body: '' }).catch(() => {}); if (url === POINTER) return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: options.online.pointer }); return r.continue().catch(() => {});
    }
    const name = own(r.request().url()), body = page0.game[name]; return (body ? r.fulfill({ contentType: MIME[name.split('.').pop()] || 'application/octet-stream', body, headers: name.endsWith('.html') ? { 'content-security-policy': POLICY } : {} }) : r.fulfill({ status: 404, body: '' })).catch(() => {}); // eski tarayıcıda sayfa okumayı yarıda keser
  });
  await page.addInitScript(mock, options);
  await page.goto(ORIGIN, { waitUntil: 'commit' });

  const ev = (f, x) => page.evaluate(f, x);
  return {
    page, asked, errors, ev, serve: next => { page0.game = next; },
    /** Açık ekranın adı; sürerken null. */
    screen: () => ev(() => __game.ui.screen),
    booted: () => page.waitForFunction(() => window.__game && document.querySelector('.ui').dataset.screen === 'title', null, { timeout: 240000 }),
    async reload() { await page.reload({ waitUntil: 'commit' }); await this.booted(); },
    /** Kabuğun yaptığı gibi sor: true ise oyun işledi, değilse uygulama küçülürdü. */
    back: () => ev(() => !!(window.JFHost && JFHost.back())),
    async play() {
      await ev(() => __game.manual(true)); // kareleri biz ilerletiriz
      await page.locator('.screen.title button', { hasText: 'Sür' }).first().tap();
      await page.waitForFunction(() => !__game.ui.screen);
    },
    async shot(name) {
      if (!SHOTS) return;
      mkdirSync(DIR, { recursive: true }); await page.screenshot({ path: join(DIR, `kabuk-${name}.png`), timeout: 120000 });
    },
    async close(label = '') {
      check(!errors.length, label + 'konsolda hata yok', errors); await ctx.close();
    },
  };
}

/** Gerçek sunucu, önünde https (sertifikayı deneme için kendisi imzalar). */
async function secure() {
  const dir = mkdtempSync(join(tmpdir(), 'jf-')), at = f => join(dir, f); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', at('k'), '-out', at('c')], { stdio: 'ignore' });
  const app = createApp({ logN: 10 }), port = await app.listen(), front = createTls({ key: readFileSync(at('k')), cert: readFileSync(at('c')) }, a => { const b = connect(port, '127.0.0.1'); a.pipe(b).pipe(a); for (const s of [a, b]) s.on('error', () => { a.destroy(); b.destroy(); }); }); await new Promise(ok => front.listen(0, '127.0.0.1', ok)); rmSync(dir, { recursive: true });
  return { app, url: 'https://localhost:' + front.address().port, async close() { front.close(); await app.close(); } };
}

const PARTS = {
  async acilis() {
    const a = await launch({ insets: '0,0,0,44' });
    check(await a.back() === false, 'yüklenirken geri: uygulama küçülür');
    await a.booted();
    check(!a.asked.length, 'kendi dosyalarından başka istek yok', a.asked);
    const world = await a.ev(() => performance.getEntriesByType('mark').find(m => m.name.startsWith('jf:pismis'))?.name.slice(10));
    check(world === (packs.length ? 'hazır' : 'yok'), packs.length ? 'hazır dünya kullanıldı' : 'hazır dünya yok: oyun kendisi kurdu', world);
    const calls = await a.ev(() => shell.calls.map(c => c.join(':')).join());
    check(calls.replace(/,reach:[^,]*/g, '') === 'playing:true,ready,fps:auto,playing:false', 'açılış sırası', calls); // sunucu adresiyle derlenen oyun izinli adreslerini de söyler
    const fonts = await a.ev(() => [...document.fonts].map(f => f.status).join());
    check(fonts === 'loaded,loaded,loaded', 'yazı tipleri gömülü', fonts);
    const left = await a.ev(() => getComputedStyle(document.documentElement).getPropertyValue('--sl'));
    check(left === '44px', 'çentik payı sayfaya geçti', left);
    const version = await a.ev(() => __game.native.version); check(/^\d+\.\d+\.\d+$/.test(version) && version !== '9.8.7' && files['oyun.js'].includes(`"${version}"`), 'sürüm oyunun kendisinden: uzaktan gelen oyun uygulamadan yenidir', version);
    await a.shot('baslik');

    await a.play(); await a.ev(() => { for (let i = 0; i < 30; i++) __game.frame(1 / 60); });
    const margins = () => a.ev(() => {
      const r = document.querySelector('.hud').getBoundingClientRect(); return [r.left, innerWidth - r.right].map(Math.round);
    });
    const before = await margins(); await a.shot('surus');
    await a.ev(() => JFHost.insets(0, 44, 0, 0));
    const after = await margins();
    check(before[0] - before[1] === 44 && after[1] - after[0] === 44, 'telefon ters çevrilince pay öbür yana geçti', [before, after]);
    check(await a.ev(() => shell.last('playing')) === true, 'sürüşe geçince kabuk bilir');
    await a.ev(() => __game.store.setting('fps', 'max'));
    check(await a.ev(() => shell.last('fps')) === 'max', 'kare hızı ayarı kabuğa gider');
    check(!a.asked.length, 'oyun boyunca başka istek yok', a.asked);
    await a.close();
  },

  async geri() {
    // Yüklenirken pencere değişir (dönen tablet, bölünmüş ekran): oyun son ölçüyle açılır
    const a = await launch(); await a.page.waitForFunction(() => performance.getEntriesByType('mark').some(m => m.name > 'jf:yukle 0.3' && m.name.startsWith('jf:yukle')), null, { timeout: 60000 });
    await a.page.setViewportSize({ width: 600, height: 390 }); await a.booted();
    const size = await a.ev(() => { const c = document.querySelector('#game'), q = __game.stage.size; return [c.clientWidth / c.clientHeight, q.width / q.height, __game.camera.aspect].map(v => v.toFixed(2)).join(); });
    check(size === '1.54,1.54,1.54', 'yüklenirken değişen ekran: resim doğru ölçüde', size); await a.page.setViewportSize(PHONE.viewport); await a.page.waitForTimeout(400);
    check(await a.back() === false, 'başlıkta geri: uygulama küçülür');
    check(await a.screen() === 'title', 'başlık yerinde kaldı');
    await a.ev(() => __game.ui.open('settings'));
    check(await a.back() && await a.screen() === 'title', 'başlıktan açılan ayarlar kapanır');

    await a.play();
    check(await a.back() && await a.screen() === 'pause', 'sürerken geri: mola', await a.screen());
    check(await a.back() && await a.screen() === null, 'molada geri: sürüşe döner', await a.screen());

    // Zıpla basılıyken mola: parmak molada kalkar, dönüşte bisiklet kendiliğinden zıplamaz (basılı tutarak dolan zıplama klasik kumandadadır)
    const hops = await a.ev(() => {
      const g = __game, T = g.input.touch, run = n => { for (let i = 0; i < n; i++) g.frame(1 / 60); }; let n = 0; const was = g.store.data.settings.controls; g.store.setting('controls', 'klasik'); g.bus.on('jump', () => n++); g.missions.abort(); run(60);
      T.jump = true; run(20); const full = g.P.charge; g.ui.open('pause'); run(3); T.jump = false; g.ui.close(); run(30); g.store.setting('controls', was); return [full > 0.3, n].join();
    });
    check(hops === 'true,0', 'molada bırakılan Zıpla boşa gider', hops);

    for (const name of ['settings', 'quick', 'stops', 'garage', 'map', 'missions']) {
      await a.ev(n => { __game.ui.open('pause'); __game.ui.open(n); __game.frame(1 / 60); }, name);
      const at = await a.screen(); if (at !== name) { check(false, name + ' açılmadı', at); continue; }
      let steps = 0; while (steps < 4 && await a.screen() === name && await a.back()) steps++;
      check(await a.screen() === 'pause', `${name}: geri ile molaya döner (${steps} basış)`, await a.screen());
      await a.back();
    }

    await a.ev(() => { __game.ph.crash('deneme', 9); __game.frame(1 / 60); });
    check(await a.back() && await a.screen() === 'pause', 'düşmüşken geri: mola');
    await a.ev(() => __game.actions.title()); await a.page.waitForFunction(() => __game.ui.screen === 'title');
    check(await a.back() === false, 'ana ekrana dönünce geri yine küçültür');
    await a.close();
  },

  async ses() {
    const a = await launch({}, () => { // oyunun açtığı ses bağlamlarını say
      const Real = window.AudioContext; window.contexts = [];
      window.AudioContext = class extends Real { constructor(...x) { super(...x); window.contexts.push(this); } };
    });
    const sound = async (want, text) => {
      await a.page.waitForTimeout(250); const now = await a.ev(() => contexts.map(c => c.state).join()); check(now === want, text, now);
    };
    const hide = hidden => a.ev(h => {
      Object.defineProperty(document, 'hidden', { value: h, configurable: true });
      Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await a.booted(); await a.play();
    await sound('running', 'sürüşte ses çalışır');
    check(await a.ev(() => __game.audio.debug.other) === false, 'başka müzik yok: oyunun müziği çalar');
    await a.ev(() => { JFHost.pause(); JFHost.sound(false); });
    await sound('suspended', 'telefon çaldı: ses susar'); check(await a.screen() === 'pause', 'telefon çaldı: oyun molada');
    await a.page.mouse.click(8, 200); await a.page.touchscreen?.tap(8, 200).catch(() => {}); await sound('suspended', 'görüşme sürerken ekrana dokunmak sesi açmaz');
    await hide(true); await hide(false); await sound('suspended', 'görüşme sürerken oyuna dönmek sesi açmaz');
    await a.ev(() => JFHost.sound(true)); await sound('running', 'görüşme bitti: ses geri geldi');
    await hide(true); await sound('suspended', 'arka planda ses durur');
    await a.ev(() => JFHost.sound(true)); await sound('suspended', 'arka plandayken ses açılmaz');
    await hide(false); await sound('running', 'geri dönünce ses açılır');
    await a.ev(() => { shell.music = true; JFHost.pause(); JFHost.resume(); }); check(await a.ev(() => __game.audio.debug.other) === true, 'arkadayken başka müzik açıldı: dönünce oyunun müziği susar');
    await a.close();
    const b = await launch({ music: true }); await b.booted(); check(await b.ev(() => __game.audio.debug.other) === true, 'açılışta başka müzik çalıyordu: başlıkta oyunun müziği susar');
    await b.play(); await b.ev(() => JFHost.sound(false)); await b.page.waitForTimeout(250); check(await b.screen() === null, 'görüşme sürerken sürülür: yalnız ses kapalı', await b.screen()); await b.close();
  },

  async kayit() {
    const a = await launch(), money = () => a.ev(() => __game.store.data.money);
    await a.booted(); await a.play();
    await a.ev(() => { __game.store.money(4321, 'deneme'); JFHost.pause(); });
    const want = await money();
    await a.ev(() => { __game.store.money(5, 'deneme'); __game.native.exit(); }); check(JSON.parse(await a.ev(() => JFNative.load())).money === want + 5, 'Çık: son kazanılan da kaydedilir'); await a.ev(() => { __game.store.money(-5, 'deneme'); JFHost.pause(); });
    check(await a.screen() === 'pause', 'uygulama arkaya geçince mola');
    check(JSON.parse(await a.ev(() => JFNative.load())).money === want, 'yedek güncel');
    check(await a.ev(key => JFNative.saved() === localStorage.getItem(key + '.an'), KEY), 'damgalar eşit');

    await a.reload();
    check(await money() === want && !await a.ev(() => __game.native.restored), 'yeniden açılınca kayıt yerinde', await money());
    await a.ev(() => { __game.store.save = () => {}; addEventListener('pagehide', () => localStorage.clear()); });
    await a.reload();
    check(await money() === want && await a.ev(() => __game.native.restored), 'WebView deposu silindi: kayıt yedekten geldi', await money());
    await a.ev(key => { addEventListener('pagehide', () => localStorage.setItem(key, '{"v":1,"mon')); }, KEY);
    await a.reload();
    check(await money() === want, 'yarım kalmış kayıt yedekle onarıldı', await money());

    // Kayıt taşıma: kod panoya gider, yeni kurulan uygulamada tek dokunuşla okunur
    const press = (p, name) => p.page.locator('.screen button:visible', { hasText: name }).first().tap(), saves = p => p.ev(() => __game.ui.open('settings', 'save'));
    await saves(a); await press(a, 'Kopyala'); const code = await a.ev(() => JFNative.paste()); check(/^JF1\./.test(code), 'Kopyala: kod telefonun panosunda', code.slice(0, 12));
    const backup = await a.ev(() => [JFNative.load(), JFNative.saved()]); await a.close();
    const c = await launch(); await c.booted(); await saves(c); await press(c, 'Yapıştır'); check(await c.ev(() => !!document.querySelector('.kod')), 'panoda kod yoksa kutu açılır'); await press(c, 'Vazgeç');
    await c.ev(t => { JFNative.copy('Kaydım: ' + t); }, code); await press(c, 'Yapıştır'); await press(c, 'Yükle'); check(await c.ev(() => __game.store.data.money) === want, 'panodaki kod tek dokunuşla yüklendi', await c.ev(() => __game.store.data.money)); await c.close();
    const b = await launch({ backup }); await b.booted();
    check(await b.ev(() => __game.store.data.money) === want, 'yeni telefon (Android yedeği): kayıt geldi');
    check(!b.asked.length, 'başka istek yok', b.asked);
    await b.close();
  },

  /** Oyundaki telefon: çekilen fotoğraf köprüden parça parça ve eksiksiz geçer; geri hareketi telefonu cebe koyar. */
  async telefon() {
    const a = await launch(); await a.booted(); await a.play(); const run = n => a.ev(k => { for (let i = 0; i < k; i++) __game.frame(1 / 60); }, n); await a.ev(() => { const g = __game, p = g.P.pos; g.missions.abort?.(); g.ph.place(p.x, p.y, p.z, g.P.yaw); }); await run(60); // kapının önünde durur
    check(await a.ev(() => __game.tel.open()), 'dururken telefon çıkar'); await run(80); check(await a.ev(() => __game.tel.lens), 'camın içinden bakılıyor');
    await a.ev(() => __game.tel.shutter()); await a.page.waitForFunction(() => __game.tel.album.list.length === 1, null, { timeout: 60000 }); await a.ev(() => __game.ui.open('galeri')); await a.page.locator('button.cekim').tap();
    for (const [text, call] of [['Paylaş', 'share'], ['Telefonuma kaydet', 'keep']]) {
      await a.page.locator('.cyan button', { hasText: text }).tap(); await a.page.waitForFunction(c => shell.count(c) === 1, call); const same = await a.ev(async () => { const A = __game.tel.album, b = new Uint8Array(await (await A.file(A.list[0].id)).arrayBuffer()), f = shell.file, g = new Uint8Array(await new Blob(f.parts).arrayBuffer()); return [f.type, f.name.endsWith('.jpg'), b.length > 9e4 && b.length === g.length && b.every((x, i) => x === g[i])].join(); });
      check(same === 'image/jpeg,true,true', call + ': dosya eksiksiz geçti', same);
    }
    await a.shot('galeri'); check(await a.back() && await a.screen() === 'galeri', 'geri: tek çekimden galeriye'); check(await a.back() && !await a.screen() && await a.ev(() => __game.tel.up), 'geri: galeriden telefona'); check(await a.back(), 'geri: telefon cebe'); await run(40); check(!await a.ev(() => __game.tel.up), 'telefon cepte'); await a.close();
  },
  async online() {
    const s = await secure(), online = { pointer: '{ "server": "" }' }; try {
      const a = await launch({ online }), tap = (p, name) => p.page.locator('.ui button:visible', { hasText: name }).first().tap(), shows = (p, words) => p.page.locator('.cevrimici', { hasText: words }).waitFor({ timeout: 20000 }).then(() => true, () => false), room = p => p.page.waitForFunction(() => window.__game?.net?.room?.code, null, { timeout: 240000 }).then(j => j.jsonValue());
      await a.booted(); check(!a.asked.length, 'açılışta ağa çıkılmaz', a.asked); await a.shot('online-baslik'); await tap(a, 'Çevrimiçi'); check(await shows(a, 'Sunucu daha açılmadı'), 'sunucu yokken sakin bir sayfa açılır'); await a.page.waitForTimeout(300); await a.shot('online-yok'); check(a.asked.join() === POINTER, 'yalnız herkese açık adres dosyası soruldu', a.asked);
      const type = async text => { await a.page.locator('.kutu:visible').fill(text); await a.page.locator('.kutu:visible').press('Enter'); };
      await type('sunucum'); check(await shows(a, 'Bu bir adrese benzemiyor'), 'yanlış yazılan adres hemen söylenir'); await type('https://localhost:9'); check(await shows(a, 'Bu adreste yanıt veren yok'), 'yanıt vermeyen adres söylenir'); await a.shot('online-yanlis');
      await type(' ' + s.url.toUpperCase().replace('HTTPS', 'https') + '/ '); check(await shows(a, 'Birlikte sür'), 'yazılan adrese bağlanıldı'); await a.page.waitForTimeout(3400); await a.shot('online-acik'); await tap(a, 'Yeni oda'); const code = await room(a); await a.shot('online-oda'); await tap(a, 'Arkadaş çağır'); const said = await a.ev(() => shell.last('share')); check(said?.endsWith(`${s.url}/k/${code}`), 'davet kabuğun paylaş sayfasına gider', said);
      const blocked = await a.ev(async () => { const no = f => f().then(() => false, () => true), sock = u => new Promise(ok => { try { const w = new WebSocket(u); w.onopen = () => ok(false); w.onerror = () => ok(true); } catch { ok(true); } }); return [await no(() => fetch('http://example.com/')), await sock('ws://example.com/'), await fetch('https://example.com/').then(r => r.status === 404, () => true)].join(); }); check(blocked === 'true,true,true', 'şifresiz ve başka adresler kapalı', blocked); a.errors.length = 0; // tarayıcı engellediğini konsola yazar

      await a.ev(() => __game.manual(true)); // ikinci oyun yüklenirken birincisi çizmesin
      const b = await launch({ online: { pointer: '' }, link: `juniorfreeride://k/${code}?s=${encodeURIComponent(s.url)}` }); const there = await room(b).catch(() => b.ev(() => { const g = window.__game, n = g?.net; return [document.querySelector('#loading') ? 'yükleniyor' : 'açık', g?.ui.screen, n?.phase, n?.why, n?.server.state, n?.server.why, n?.address, !!n?.invite, shell.last('reach')].join(' | '); })); check(there === code, 'davet: oyunu yeni kuran arkadaş aynı odada', [there, ...b.errors, ...b.asked]); await b.page.waitForFunction(() => !__game.ui.screen, null, { timeout: 20000 }).catch(() => {}); check(await b.screen() === null, 'davetle gelen hemen sürer', await b.screen());
      await a.ev(() => __game.manual(false));
      await a.page.waitForFunction(() => __game.net.riders.size === 1, null, { timeout: 20000 }).catch(() => {}); await a.shot('online-iki'); check(await a.ev(() => __game.net.riders.size) === 1, 'ikisi birbirini görüyor'); await tap(a, 'Sür'); await a.page.waitForFunction(() => [...__game.net.riders.values()][0]?.track.live, null, { timeout: 30000 }).catch(() => {}); check(await a.ev(() => !!([...__game.net.riders.values()][0]?.track.live)), 'arkadaşın hareketi geliyor');
      const till = (p, f) => p.page.waitForFunction(f, null, { timeout: 20000 }).then(() => true, () => false); check(await a.ev(() => __game.net.voice.state) === 'ask' && await a.ev(() => shell.count('mic')) === 0, 'mikrofon sorulmadan açılmaz'); await a.shot('ses-soru'); await tap(a, 'Evet'); check(await till(a, () => __game.net.voice.live && shell.last('mic') === true), 'evet deyince mikrofon açıldı, kabuk biliyor', await a.ev(() => [__game.net.voice.state, __game.net.voice.why]));
      check(await till(b, () => [...__game.net.riders.values()][0].talks), 'kabuğun kökeninde ve kuralıyla ses ipi çalışıyor: arkadaş duyuldu', await b.ev(() => __game.net.voice.debug.ctx?.state)); await a.ev(() => __game.net.voice.toggle()); check(await till(a, () => !__game.net.voice.live && shell.last('mic') === false), 'düğmeyle mikrofon bırakıldı'); check(await till(b, () => ![...__game.net.riders.values()][0].talks), 'susunca işareti söndü');
      await b.close('davet: '); await a.close();
    } finally { await s.close(); }
  },

  async eski() {
    for (const [options, name, words] of [[{ old: true }, 'eski', /güncelleme gerekiyor/i], [{ noWebgl: true }, 'webgl', /Görüntü açılamadı/]]) {
      const a = await launch(options); await a.page.waitForSelector('#loading button', { timeout: 20000 });
      const text = await a.ev(() => document.querySelector('#loading').innerText);
      check(words.test(text), name + ': ne yapılacağı yazıyor', text);
      await a.page.waitForTimeout(600); check(!await a.ev(() => window.__game), name + ': oyun boşuna başlamadı');
      await a.shot(name);
      await a.page.locator('#loading button').first().tap();
      check(await a.ev(() => shell.count('updateWebView')) === 1, name + ': Play Store düğmesi kabuğa gider');
      await a.close(name + ': ');
    }

    const a = await launch({ chrome88: true }); await a.booted();
    check(await a.ev(() => !window.structuredClone), 'Chrome 88 işlevleriyle oyun açılır');
    await a.play();
    for (const name of ['map', 'garage', 'settings', 'missions', 'pause', 'quick', 'kart']) {
      await a.ev(n => {
        const g = __game, p = g.P.pos; // kart için hattın bütün kapıları bir anda geçilir
        if (n === 'kart') for (const q of g.missions.active.run.item.src.points) for (const d of [-0.3, 0.3]) { p.set(q.x + Math.sin(q.yaw) * d, q.y + 0.05, q.z + Math.cos(q.yaw) * d); g.missions.active?.run.update(1 / 30, g.P, 0); }
        g.ui.open(n, n === 'kart' ? g.missions.result() : undefined); for (let i = 0; i < 4; i++) g.frame(1 / 30);
      }, name);
      await a.shot('88-' + name); await a.ev(() => __game.ui.close());
    }
    await a.close('Chrome 88, bütün ekranlar: ');
  },

  async guncelle() {
    if (!hasJava) return console.log('  atlandı: javac yok');
    const dir = mkdtempSync(join(tmpdir(), 'jf-guncelle-')), at = (...p) => join(dir, ...p), pem = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }), version = /"(\d+\.\d+\.\d+)"/.exec(files['oyun.js'].toString('latin1'))[1];
    // Telefondaki oyun bir önceki sürümdür: betiği ve derleme özeti başka, gerisi aynı
    const swap = (b, from, to) => Buffer.from(b.toString('latin1').replaceAll(from, to), 'latin1'), stamp = /name="kaynak" content="(\w+)"/.exec(files['index.html'].toString('latin1'))[1], was = Object.fromEntries(Object.entries(files).map(([n, b]) => [n, n === 'oyun.js' ? swap(b, `"${version}"`, '"0.0.1"') : n === 'index.html' || PACK.test('/' + n) ? swap(b, stamp, '0'.repeat(stamp.length)) : b]));
    const tools = prepare(dir), web = await statics(tools.p12, at('yayin')), apk = pack(at('apk'), was, { version: '0.0.1', build: 1000, address: web.url, key: publicKey(pem.publicKey) }), p = phone(tools); let a = null;
    try {
      publish({ files, out: at('yayin'), pem: pem.privateKey, version, build: 1001 }); await p('baslat', at('depo'), apk); check(await p('sec') === 'surum paket', 'kabuk önce paketin oyununu açar'); const t = Date.now(), got = await p('bak'); check(got === `hazir ${version} 0`, 'yayın bulundu, imzası ve parçaları denetlendi', got); check(web.bytes < 3 << 20, `yalnız betik değişince inen ${(web.bytes / 1048576).toFixed(2)} MB (${web.log.length} istek, ${((Date.now() - t) / 1000).toFixed(1)} sn); bütün oyun ${(Object.values(files).reduce((n, b) => n + b.length, 0) / 1048576).toFixed(1)} MB`, web.log);
      const next = async () => { const how = await p('sec'); await p('dok', at('acik')); return [how, Object.fromEntries(Object.keys(files).map(n => [n, existsSync(at('acik', n)) ? readFileSync(at('acik', n)) : null]))]; };

      a = await launch({ game: was, update: { durum: 'guncel', surum: '', boy: 0 } }); await a.booted(); check(await a.ev(() => __game.native.version) === '0.0.1', 'eski sürüm açık'); const sign = a.page.locator('.guncel'), told = (durum, surum = '', boy = 0) => a.ev(u => { shell.up = u; JFHost.update(); }, { durum, surum, boy });
      check(!await sign.isVisible(), 'güncelken başlıkta haber yok'); await told('iniyor', version, 1e6); check(!await sign.isVisible(), 'inerken de yok'); await told('kabuk', '9.0.0'); check(/Yeni uygulamayı kur/.test(await sign.innerText()) && await sign.isDisabled(), 'yeni kabuk isteyen sürüm: yeni uygulamayı kur'); await a.shot('guncel-kabuk');
      const line = () => a.page.locator('.diger .sat', { has: a.page.locator('.surumu') }), settings = async () => { await a.ev(() => __game.ui.open('settings', 'save')); return (await line().innerText()).replace(/\s+/g, ' '); };
      await told('bekliyor', version, 9e6); check(/Wi-Fi/.test(await settings()), 'ayarlar: büyük güncelleme Wi-Fi bekliyor', await settings()); await line().scrollIntoViewIfNeeded(); await a.shot('guncel-ayar-bekliyor'); await line().locator('button').tap(); check(await a.ev(() => shell.last('update')) === 'bak', 'şimdi bak kabuğa gider');
      await told('hazir', version); check(/hazır/.test(await line().innerText()) && /yeniden başlat/.test(await line().innerText()), 'açık ayarlar kendiliğinden yenilenir', await line().innerText()); await a.shot('guncel-ayar-hazir'); await a.back();

      await a.play(); check(!await sign.isVisible(), 'sürerken haber yok'); await a.ev(() => __game.ui.open('pause')); check(/bir sonraki açılışta/.test(await settings()) && !await line().locator('button').isVisible(), 'moladan açılan ayarlarda yeniden başlatma düğmesi yok', await settings());
      await a.ev(() => { __game.store.data.money = 4321; __game.store.save(); __game.ui.back(); __game.ui.actions?.title?.(); }); if (await a.screen() !== 'title') await a.ev(() => __game.ui.open('title')); check(await sign.isVisible(), 'başlıkta güncelleme hazır'); await a.shot('guncel-hazir');
      await sign.tap(); check(await a.ev(() => shell.last('update')) === 'kur' && await a.ev(() => shell.count('save')) > 0, 'yeniden başlat: önce kayıt yedeklenir, sonra kabuğa söylenir');
      const [how, game] = await next(); check(how === `surum ${version} denemede`, 'kabuk yeni sürüme geçti', how); check(Object.entries(files).every(([n, b]) => game[n]?.equals(b)), 'birleşen dosyalar yayımlananla bit bit aynı'); a.serve(game); await a.reload(); await p('acildi');
      check(await a.ev(() => __game.native.version) === version, 'yeni sürüm aynı adreste açıldı'); check(await a.ev(() => __game.store.data.money) === 4321, 'kayıt duruyor', await a.ev(() => __game.store.data.money)); const world = await a.ev(() => performance.getEntriesByType('mark').find(m => m.name.startsWith('jf:pismis'))?.name.slice(10)); check(world === (packs.length ? 'hazır' : 'yok'), 'hazır dünya parçalardan birleşti ve kullanıldı', world); await a.close();
    } finally { p.close(); web.close(); rmSync(dir, { recursive: true, force: true }); }
  },
};

try {
  for (const name of picked.length ? picked : Object.keys(PARTS)) {
    const started = Date.now(); console.log(name);
    await PARTS[name](); console.log(`  ${((Date.now() - started) / 1000).toFixed(1)} sn`);
  }
} finally { await browser.close(); }
console.log(failed ? `${failed} hata` : 'hepsi tamam');
process.exit(failed ? 1 : 0);
