// Android kabuğunun içindeki hayatı başsız Chromium'da canlandırır: sayfa https kökeninden, istek yakalanarak verilir;
// window.JFNative taklittir. Denetlenenler: dışarı istek yok, açılış sırası, çentik payı, her ekranda geri tuşu, duraklatma, ses,
// kaydın yedeklenip geri gelmesi, eski WebView iletisi, Chrome 88'in işlevleriyle açılış.
// Kullanım: node tools/android/webview.mjs [bölüm...] [--apk dosya.apk | --www klasör] [--shots]
//   bölümler: acilis geri ses kayit eski     --apk, --www: derlemek yerine paketin ya da klasörün (tools/app.mjs) içindeki oyun     --shots: .preview/android/kabuk-*.png
//   İkisi de verilmezse oyun şimdiki kaynaktan derlenir, hazır dünya güncelse www/ klasöründen alınır; yoksa oyun dünyayı kendisi kurar
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { WWW, readApp } from '../app.mjs';
import { ROOT, bundleApp } from '../build.mjs';
import { packsOf } from '../pisir.mjs';
import { entries } from './zip.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), path = name => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : null), apk = path('--apk'), dir = path('--www'), SHOTS = args.includes('--shots');
const picked = args.filter((a, i) => !a.startsWith('--') && !['--apk', '--www'].includes(args[i - 1]));
const ORIGIN = 'https://appassets.androidplatform.net/', KEY = 'junior-freeride', DIR = join(ROOT, '.preview/android');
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

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});

/**
 * Bridge.java'nın karşılığı; sayfanın kendi kodundan önce çalışır. Yedek, SharedPreferences gibi localStorage'dan bağımsız durur
 * (sessionStorage: sayfa yenilenince kalır).
 */
function mock({ backup, insets, old, noWebgl, chrome88, music = false }) {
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
  Object.defineProperty(window, 'JFNative', { value: JFNative });
  const of = name => calls.filter(c => c[0] === name);
  window.shell = { music, calls, count: name => of(name).length, last: name => of(name).pop()?.[1] };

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
async function launch(options = {}, prepare = null) {
  const ctx = await browser.newContext(PHONE); if (prepare) await ctx.addInitScript(prepare);
  const page = await ctx.newPage(), asked = [], errors = [];
  page.on('console', m => { if (m.type() === 'error' && !PACK.test(m.location().url)) errors.push(m.text().slice(0, 300)); }); // paket yoksa 404: oyun dünyayı kendisi kurar
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { const url = r.url(); if (!/^(data|blob):/.test(url) && !PACK.test(url) && !(url.startsWith(ORIGIN) && files[own(url)])) asked.push(url); });
  await page.route('**/*', r => {
    const name = own(r.request().url()), body = files[name]; return (body ? r.fulfill({ contentType: MIME[name.split('.').pop()] || 'application/octet-stream', body }) : r.fulfill({ status: 404, body: '' })).catch(() => {}); // eski tarayıcıda sayfa okumayı yarıda keser
  });
  await page.addInitScript(mock, options);
  await page.goto(ORIGIN, { waitUntil: 'commit' });

  const ev = (f, x) => page.evaluate(f, x);
  return {
    page, asked, errors, ev,
    /** Açık ekranın adı; sürerken null. */
    screen: () => ev(() => __game.ui.screen),
    booted: () => page.waitForFunction(() => window.__game && document.querySelector('.ui').dataset.screen === 'title', null, { timeout: 120000 }),
    async reload() { await page.reload({ waitUntil: 'commit' }); await this.booted(); },
    /** Kabuğun yaptığı gibi sor: true ise oyun işledi, değilse uygulama küçülürdü. */
    back: () => ev(() => !!(window.JFHost && JFHost.back())),
    async play() {
      await ev(() => __game.manual(true)); // kareleri biz ilerletiriz
      await page.locator('.screen.title button', { hasText: 'Oyna' }).first().tap();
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

const PARTS = {
  async acilis() {
    const a = await launch({ insets: '0,0,0,44' });
    check(await a.back() === false, 'yüklenirken geri: uygulama küçülür');
    await a.booted();
    check(!a.asked.length, 'kendi dosyalarından başka istek yok', a.asked);
    const world = await a.ev(() => performance.getEntriesByType('mark').find(m => m.name.startsWith('jf:pismis'))?.name.slice(10));
    check(world === (packs.length ? 'hazır' : 'yok'), packs.length ? 'hazır dünya kullanıldı' : 'hazır dünya yok: oyun kendisi kurdu', world);
    const calls = await a.ev(() => shell.calls.map(c => c.join(':')).join());
    check(calls === 'playing:true,ready,fps:auto,playing:false', 'açılış sırası', calls);
    const fonts = await a.ev(() => [...document.fonts].map(f => f.status).join());
    check(fonts === 'loaded,loaded,loaded', 'yazı tipleri gömülü', fonts);
    const left = await a.ev(() => getComputedStyle(document.documentElement).getPropertyValue('--sl'));
    check(left === '44px', 'çentik payı sayfaya geçti', left);
    check(await a.ev(() => __game.native.version) === '9.8.7', 'sürüm kabuktan');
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

    for (const name of ['settings', 'more', 'quick', 'stops', 'garage', 'map', 'missions']) {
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
    const press = (p, name) => p.page.locator('.screen button:visible', { hasText: name }).first().tap(), saves = p => p.ev(() => __game.ui.open('more', 'save'));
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
    const a = await launch(); await a.booted(); await a.play(); const run = n => a.ev(k => { for (let i = 0; i < k; i++) __game.frame(1 / 60); }, n); await run(60);
    check(await a.ev(() => __game.tel.open()), 'dururken telefon çıkar'); await run(80); check(await a.ev(() => __game.tel.lens), 'camın içinden bakılıyor');
    await a.ev(() => __game.tel.shutter()); await a.page.waitForFunction(() => __game.tel.album.list.length === 1, null, { timeout: 60000 }); await a.ev(() => __game.ui.open('galeri')); await a.page.locator('button.cekim').tap();
    for (const [text, call] of [['Paylaş', 'share'], ['Telefonuma kaydet', 'keep']]) {
      await a.page.locator('.cyan button', { hasText: text }).tap(); await a.page.waitForFunction(c => shell.count(c) === 1, call); const same = await a.ev(async () => { const A = __game.tel.album, b = new Uint8Array(await (await A.file(A.list[0].id)).arrayBuffer()), f = shell.file, g = new Uint8Array(await new Blob(f.parts).arrayBuffer()); return [f.type, f.name.endsWith('.jpg'), b.length > 9e4 && b.length === g.length && b.every((x, i) => x === g[i])].join(); });
      check(same === 'image/jpeg,true,true', call + ': dosya eksiksiz geçti', same);
    }
    await a.shot('galeri'); check(await a.back() && await a.screen() === 'galeri', 'geri: tek çekimden galeriye'); check(await a.back() && !await a.screen() && await a.ev(() => __game.tel.up), 'geri: galeriden telefona'); check(await a.back(), 'geri: telefon cebe'); await run(40); check(!await a.ev(() => __game.tel.up), 'telefon cepte'); await a.close();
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
    for (const name of ['map', 'garage', 'settings', 'more', 'missions', 'pause', 'quick', 'kart']) {
      await a.ev(n => {
        const g = __game, p = g.P.pos; // kart için hattın bütün kapıları bir anda geçilir
        if (n === 'kart') for (const q of g.missions.active.run.item.src.points) for (const d of [-0.3, 0.3]) { p.set(q.x + Math.sin(q.yaw) * d, q.y + 0.05, q.z + Math.cos(q.yaw) * d); g.missions.active?.run.update(1 / 30, g.P, 0); }
        g.ui.open(n, n === 'kart' ? g.missions.result() : undefined); for (let i = 0; i < 4; i++) g.frame(1 / 30);
      }, name);
      await a.shot('88-' + name); await a.ev(() => __game.ui.close());
    }
    await a.close('Chrome 88, bütün ekranlar: ');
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
