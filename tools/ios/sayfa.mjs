// iPhone kabuğunun içindeki sayfayı başsız Chromium'da canlandırır: gerçek kopru.js, sahte kabuk. Swift ve WebKit'in kendisi burada yoktur; WebKit'te olmayan tarayıcı özellikleri sökülür ki oyun onlara yaslanıyorsa görülsün.
// Denetlenenler: açılış sırası, dışarı istek yok, hazır dünya, çentik payı, mola ve yedek, silinen deponun geri gelmesi, dosya paylaşma, eski WebKit (iOS 15), WebGL'siz telefonun iletisi.
// Kullanım: node tools/ios/sayfa.mjs [--shots]     önce www/ hazırlanır: npm run ios
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WWW, readApp } from '../app.mjs';
import { ROOT } from '../build.mjs';

const { chromium } = createRequire(import.meta.url)('playwright'), SHOTS = process.argv.includes('--shots'), DIR = join(ROOT, '.preview/ios'), ORIGIN = 'https://oyun.localhost/';
const read = f => readFileSync(join(ROOT, 'ios/JuniorFreeride', f), 'utf8'), kopru = read('kopru.js'), pack = read('GamePack.swift'), POLICY = /static let policy = "([^"]+)"/.exec(pack)[1], MIME = Object.fromEntries([...pack.matchAll(/case "(\w+)": return "([^";]+)/g)].map(m => [m[1], m[2]])), files = readApp(WWW);
const PHONE = { viewport: { width: 852, height: 393 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, locale: 'en-US', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' };
let failed = 0; const check = (ok, text, got) => { if (!ok) failed++; console.log(ok ? '  tamam ' : '  HATA  ', text, ok || got === undefined ? '' : '-> ' + JSON.stringify(got)?.slice(0, 600)); };

/** WebKit'te hiç olmayanlar; old: iOS 15'te de olmayanlar. Ekran kartının adı her iPhone'da "Apple GPU"dur. */
function webkitLike({ old, noWebgl }) {
  const drop = (o, ...names) => { for (const n of names) if (o) { try { delete o[n]; } catch { /* sökülemiyor */ } if (n in o) try { Object.defineProperty(o, n, { value: undefined, configurable: true }); } catch { /* kalsın */ } } };
  drop(window, 'requestIdleCallback', 'cancelIdleCallback', 'scheduler', 'navigation', 'documentPictureInPicture', 'showSaveFilePicker'); drop(Navigator.prototype, 'vibrate', 'deviceMemory', 'connection', 'userAgentData', 'getBattery', 'keyboard'); drop(Performance.prototype, 'memory'); drop(CanvasRenderingContext2D.prototype, 'filter');
  if (old) { drop(window, 'structuredClone', 'OffscreenCanvas', 'DecompressionStream', 'CompressionStream', 'AudioEncoder', 'AudioDecoder', 'VideoEncoder', 'EncodedAudioChunk'); drop(Array.prototype, 'at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with'); drop(Object.getPrototypeOf(Int8Array.prototype), 'at', 'findLast', 'toSorted'); drop(String.prototype, 'at'); drop(Object, 'hasOwn', 'groupBy'); drop(CanvasRenderingContext2D.prototype, 'roundRect', 'reset', 'createConicGradient'); drop(Navigator.prototype, 'userActivation', 'audioSession'); }
  const get = HTMLCanvasElement.prototype.getContext, param = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (p) { return p === 37446 ? 'Apple GPU' : param.call(this, p); };
  if (noWebgl) HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type === 'webgl2' ? null : get.call(this, type, ...a); };
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
/** Kabuk: GameScreen.swift'in yaptığını yapar. backup: kaydın kabuktaki kopyası, sayfa yenilense de yaşar. */
async function launch(options = {}) {
  const ctx = await browser.newContext({ ...PHONE, ...options.phone }), page = await ctx.newPage(), sent = [], asked = [], errors = [], outside = [], backup = options.backup || { json: '', stamp: '0' }; let file = null;
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push(e.message));
  const names = new Set(); await page.exposeFunction('__jf', words => { sent.push(words); names.add(words[0]); if (words[0] === 'save') [, backup.json, backup.stamp] = words; if (words[0] === 'fileOpen') file = { name: words[2], parts: [] }; if (words[0] === 'filePart') file.parts.push(Buffer.from(words[2], 'base64')); });
  page.on('dialog', d => { asked.push([d.message(), d.defaultValue()]); if (d.type() !== 'prompt') return d.dismiss(); d.accept(/^file/.test(d.message()) ? String(file?.parts.length === +d.defaultValue().split(',')[1]) : d.message() === 'paste' ? 'pano' : ''); });
  await page.route('**/*', r => { const url = r.request().url(), name = url === ORIGIN ? 'index.html' : url.slice(ORIGIN.length).split('?')[0], body = url.startsWith(ORIGIN) && files[name]; if (!body) { outside.push(url); return r.fulfill({ status: 404, body: '' }); } return r.fulfill({ body, contentType: MIME[name.split('.').pop()] || 'application/octet-stream', headers: name.endsWith('.html') ? { 'content-security-policy': POLICY } : {} }); });
  await page.addInitScript(webkitLike, options); await page.addInitScript(() => { window.webkit = { messageHandlers: { jf: { postMessage: m => { window.__jf([...m]); } } } }; });
  const state = () => JSON.stringify({ version: '9.8.7', insets: options.insets || '0.0,59.0,21.0,59.0', music: false, ...backup, shop: { prices: {}, owned: [] } }); const arm = () => page.addInitScript(`${kopru}(${state()});`); await arm();
  await page.goto(ORIGIN, { waitUntil: 'commit' }); const ev = (f, x) => page.evaluate(f, x);
  return { page, ev, sent, asked, errors, outside, backup, arm, get file() { return file; }, words: () => sent.map(s => s.join(':').slice(0, 60)), booted: () => page.waitForFunction(() => window.__game && document.querySelector('.ui').dataset.screen === 'title', null, { timeout: 100000 }),
    async shot(name) { if (!SHOTS) return; mkdirSync(DIR, { recursive: true }); await page.screenshot({ path: join(DIR, name + '.png'), timeout: 60000 }); }, close: () => ctx.close() };
}

try {
  console.log('açılış ve sürüş'); let a = await launch(); await a.booted();
  check(!a.outside.length, 'kendi dosyalarından başka istek yok', a.outside); const world = await a.ev(() => performance.getEntriesByType('mark').find(m => m.name.startsWith('jf:pismis'))?.name.slice(10)); check(world === 'hazır', 'Apple GPU: orta kademe, hazır dünya kullanıldı', world); check(await a.ev(() => __game.quality.level) === 'mid', 'kademe orta');
  const order = a.words(); check(order[0] === 'painted' && order.indexOf('ready') > 0 && order.at(-1) === 'playing:false', 'açılış sırası', order); check(await a.ev(() => getComputedStyle(document.documentElement).getPropertyValue('--sl')) === '59px', 'çentik payı sayfada'); check(await a.ev(() => /^\d+\.\d+\.\d+$/.test(__game.native.version)), 'sürüm okunuyor'); check(!await a.page.getByRole('button', { name: 'Quit' }).isVisible(), 'Çık düğmesi yok'); await a.shot('baslik');
  await a.ev(() => __game.manual(true)); await a.page.locator('.screen.title button', { hasText: 'Ride' }).first().tap(); await a.page.waitForFunction(() => !__game.ui.screen); await a.ev(() => { for (let i = 0; i < 40; i++) __game.frame(1 / 60); }); check(a.words().includes('playing:true'), 'sürüş kabuğa söylendi'); await a.shot('surus');
  await a.ev(() => { __game.store.money(1234); JFHost.pause(); }); await a.page.waitForTimeout(300); check(await a.ev(() => __game.ui.screen) === 'pause', 'öne başka şey gelince mola'); check(JSON.parse(a.backup.json || '{}').money >= 1234, 'mola yedeği yolladı'); await a.shot('mola');
  const kept = await a.ev(async () => { const b = new Blob([new Uint8Array(900000).fill(7)], { type: 'video/mp4' }); return [await __game.native.files.share(b, 'a.mp4'), await __game.native.files.keep(b, 'b.mp4'), __game.native.paste()]; }); check(kept.join() === 'true,true,pano' && Buffer.concat(a.file.parts).length === 900000, 'dosya bütün geçti, pano okundu', kept);
  await a.ev(() => { window.addEventListener('jf-mikrofon', () => { window.__mik = 1; }); JFHost.micAllowed(); JFHost.sound(false); JFHost.sound(true); JFHost.link(); }); check(await a.ev(() => window.__mik) === 1, 'mikrofon haberi'); check(!a.errors.length, 'konsolda hata yok', a.errors);
  console.log('WebKit depoyu sildi'); const money = JSON.parse(a.backup.json).money, b = await launch({ backup: a.backup }); await a.close(); await b.booted(); check(await b.ev(() => __game.store.data.money) === money, 'kayıt yedekten geldi'); check(!b.errors.length, 'konsolda hata yok', b.errors); await b.close();
  console.log('iPad'); const c = await launch({ phone: { viewport: { width: 1180, height: 820 } }, insets: '24.0,0.0,20.0,0.0' }); await c.booted(); await c.shot('ipad'); check(!c.errors.length, 'konsolda hata yok', c.errors); await c.close();
  console.log('eski WebKit (iOS 15)'); const d = await launch({ old: true }); await d.booted(); check(!d.errors.length, 'konsolda hata yok', d.errors); await d.close();
  console.log('WebGL yok'); const e = await launch({ noWebgl: true }); await e.page.waitForFunction(() => document.documentElement.dataset.jf === 'webgl'); const said = await e.ev(() => document.getElementById('loading').textContent); check(!/Play Store|WebView/.test(said) && /Settings/.test(said), 'iletide Android sözü yok', said); check(await e.ev(() => { const [h, p, b] = ['h1', 'p', 'button'].map(s => document.querySelector('#loading ' + s).getBoundingClientRect()); return h.bottom <= p.top && p.bottom <= b.top; }), 'başlık, yazı ve düğme üst üste binmez'); await e.shot('webgl-yok'); await e.close();
} finally { await browser.close(); }
console.log(failed ? `${failed} hata` : 'hepsi tamam'); process.exit(failed ? 1 : 0);
