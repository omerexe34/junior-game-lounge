// Derlenmiş oyunu başsız tarayıcıda çalıştırır ve bir senaryo dosyası uygular.
// Kullanım: node tools/play.mjs <senaryo.mjs> [--size 960x540] [--touch] [--q high|auto] [--url dosya ya da uygulama klasörü] [--dpr 1] [--throttle 4 (işlemciyi yavaşlat)]
//   [--paket klasör]: sayfayı http ile, o klasördeki dünya paketleriyle (dunya-*.bin, tools/pisir.mjs) açar.
//   [--mesa kök | --mesa sistem]: SwiftShader yerine Mesa llvmpipe. Telefon çipleri gibi mediump'ı 16 bit hesaplar; duyarlık kusurları yalnız burada görünür.
//   kök: libegl-mesa0 libegl1 libgles2 libglvnd0 paketlerinin açıldığı klasör (apt-get download + dpkg -x); sistem: paketler kuruluysa.
// Senaryo: export default async (h) => {...}; h = { page, eval, start, sim, shot, keys, go, log }
import { createRequire } from 'node:module'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import { rmSync, writeFileSync } from 'node:fs'; import { bundle } from './build.mjs'; import { host, isFolder } from './host.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const [w, h] = opt('size', '960x540').split('x').map(Number), touch = a.includes('--touch'), q = opt('q', 'mid');
let file = opt('url', null); const temp = !file; if (temp) { file = resolve(`.preview/build-${process.pid}.html`); writeFileSync(file, await bundle({ minify: false })); }
const packs = opt('paket', null), server = packs || isFolder(file) ? await host(resolve(file), { packs: packs && resolve(packs) }) : null, at = server?.url || pathToFileURL(file).href;
const mesa = opt('mesa', null), lib = mesa && mesa !== 'sistem' ? { LD_LIBRARY_PATH: resolve(mesa, 'usr/lib/x86_64-linux-gnu'), __EGL_VENDOR_LIBRARY_DIRS: resolve(mesa, 'usr/share/glvnd/egl_vendor.d') } : {};
const b = await chromium.launch({ env: mesa ? { ...process.env, ...lib, EGL_PLATFORM: 'surfaceless', LIBGL_ALWAYS_SOFTWARE: '1', GALLIUM_DRIVER: 'llvmpipe' } : process.env, args: ['--use-gl=angle', ...(mesa ? ['--use-angle=gles-egl', '--enable-gpu', '--in-process-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: +opt('dpr', 1) }), page = await ctx.newPage(); let errors = 0;
if (opt('throttle', null)) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +opt('throttle', 4) });
page.on('console', m => { const t = m.text(); if (/GPU stall|GL Driver|Failed to load resource|ERR_/.test(t)) return; if (m.type() === 'error') errors++; console.log(`[${m.type()}]`, t.slice(0, 600)); }); page.on('pageerror', e => { errors++; console.log('[HATA]', e.stack?.slice(0, 900)); });
const H = {
  page, w, h, eval: (f, x) => page.evaluate(f, x), log: (...x) => console.log(...x),
  async load() { const t = Date.now(); await page.goto(at + '?q=' + q); await page.waitForFunction('!!window.__game', null, { timeout: +process.env.YUKLEME || 240000 }); console.log('yükleme', ((Date.now() - t) / 1000).toFixed(1), 'sn'); },
  /** Başlık ekranını geçip oyunu elle adımlanır hâle getirir. */
  async start() { await H.load(); await page.evaluate(() => { const g = __game; g.manual(true); g.actions.play(); if (g.ui.screen) g.ui.close(); g.sim = (sec, over = {}, stop) => { const real = g.input.update; g.input.update = () => Object.assign(g.input.state, { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false }, typeof over === 'function' ? over(g.P) : over); const rr = g.renderer.render; g.renderer.render = () => {}; let t = 0; for (; t < sec; t += 1 / 60) { g.frame(1 / 60); if (stop && stop(g.P)) break; } g.renderer.render = rr; g.input.update = real; return t; }; }); },
  /** sec saniye boyunca girdiyle ilerlet (çizmeden) ve oyuncu durumunu döndür. */
  sim: (sec, over = {}) => page.evaluate(([s, o]) => { __game.sim(s, o); const P = __game.P; return { mode: P.mode, x: +P.pos.x.toFixed(1), y: +P.pos.y.toFixed(2), z: +P.pos.z.toFixed(1), yaw: +P.yaw.toFixed(2), v: +P.speed.toFixed(1), air: +P.airTime.toFixed(2), mat: P.mat }; }, [sec, over]),
  async shot(name) { const info = await page.evaluate(() => { const g = __game; g.input.update = (u => (...x) => { g.input.update = u; return g.input.state; })(g.input.update); g.renderer.info.autoReset = false; g.renderer.info.reset(); g.frame(1e-4); g.renderer.info.autoReset = true; return [g.renderer.info.render.calls, g.renderer.info.render.triangles]; }); await page.waitForTimeout(350); await page.screenshot({ path: `.preview/${name}.png`, timeout: 120000 }); console.log('görüntü', name, 'çizim', info[0], 'üçgen', info[1]); },
  go: (x, y, z, yaw, v = 0) => page.evaluate(([x, y, z, yaw, v]) => { const g = __game; if (g.P.mode === 'crash') g.bus.emit('respawn', {}); g.ph.place(x, y, z, yaw, v); g.cam.snap(g.P); }, [x, y, z, yaw, v]),
};
try { await (await import(pathToFileURL(resolve(a[0])))).default(H); } catch (e) { errors++; console.log('[SENARYO]', e.stack); }
await b.close(); server?.close(); if (temp) rmSync(file, { force: true }); console.log('hata sayısı', errors); process.exit(errors ? 1 : 0);
