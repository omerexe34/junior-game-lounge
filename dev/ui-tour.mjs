// Arayüz turu: bütün görünümler, bütün boylar; görüntü yaprağı çıkarır ve taşma, kırpılma, küçük yazı, küçük hedef, üst üste binme arar.
// node dev/ui-tour.mjs [--size 844x390,568x320] [--v ride,shop] [--out .preview/arayuz] [--dpr 1] [--cols 3] [--kabuk] [--pay üst,sağ,alt,sol] [--dil tr]
// --dil: o dilde. --dil ham: her söz ⟦köşeli⟧ görünür, ayraçsız kalan yazı t()'den geçmemiştir ve yazdırılır. --dil uzun: her söz %35 uzar (Almanca, Rusça gibi), taşan yer aranır
// --kabuk: Android kabuğu varmış gibi · --pay: çentik payları (px), örneğin yatay telefonda delikli kamera 0,30,16,44
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LOADERS, opening, workers } from '../tools/build.mjs';

const { chromium } = createRequire(import.meta.url)('playwright'), a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const out = resolve(opt('out', '.preview/arayuz')), sizes = opt('size', '844x390').split(','), cols = +opt('cols', 3); mkdirSync(out, { recursive: true });
const dil = opt('dil', 'en'), FAKE = { ham: "'⟦' + s + '⟧'", uzun: "s.replace(/(\\p{L})(?=[^\\p{L}{]*$)/u, m => m + 'e'.repeat(Math.ceil(s.replace(/\\{\\w+\\}/g, '').length * 0.35)))" }[dil]; // sahte dil Türkçe tablosunun yerine geçer
const fake = { name: 'sahte-dil', setup: b => { if (FAKE) b.onLoad({ filter: /src[\\/]i18n[\\/]tr\.js$/ }, () => ({ contents: `export default new Proxy({}, { get: (o, k) => { if (typeof k !== 'string') return; const p = k.split('|'), s = /\\{n\\}.*\\|/.test(k) || /\\|.*\\{/.test(k) ? p[p.length - 1] : p[0]; return ${FAKE}; } });` })); } };
const js = (await build({ entryPoints: ['dev/ui-screens.js'], bundle: true, format: 'esm', write: false, target: 'es2021', logLevel: 'warning', loader: LOADERS, plugins: [fake, workers(false)] })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const names = [...readFileSync('dev/ui-screens.js', 'utf8').split('const VIEWS')[1].split('\n};')[0].matchAll(/(?:^ {2}|(?<=[)}], ))(\w+): (?:async )?e =>/gm)].map(m => m[1]), views = opt('v', names.join()).split(',');
const dunya = execFileSync(process.execPath, ['--import', './tools/node-assets.mjs', 'dev/ui-dunya.mjs'], { maxBuffer: 1e7 }).toString();
const acilis = opening(readFileSync('src/index.html', 'utf8')).match(/<div id="loading"[\s\S]*?(?=\s*<noscript>)/)[0].replace('role=', 'hidden style="display:none" role=');
const face = (f, w, n) => `@font-face{font-family:'${f}';font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`src/fonts/${n}.woff2`).toString('base64')}) format('woff2')}`;
const css = [face('Asap Condensed', 500, 'asap-condensed-500'), face('Asap Condensed', 700, 'asap-condensed-700'), face('Rowdies', 700, 'rowdies-700'), readFileSync('src/ui/style.css', 'utf8')].join('\n'), file = resolve(out, `tur-${process.pid}.html`);
writeFileSync(file, `<!DOCTYPE html><html lang="${FAKE ? 'tr' : dil}"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>${css}</style><div id=app><canvas id=game></canvas><div id=ui></div>${acilis}</div><script>window.__dunya=${dunya}</script><script type=module>${js}</script>`);
/** Ayraçsız görünen yazılar: sayı, oyunun adı ve marka adları dışında hepsi t()'den geçmiş olmalı. */
const RAW = `(() => { const out = new Set(), w = document.createTreeWalker(document.querySelector('.ui, #ui'), NodeFilter.SHOW_TEXT), see = (s, e) => { const q = s.replace(/⟦[^⟦⟧]*(?:⟦[^⟦⟧]*⟧[^⟦⟧]*)*⟧/g, '').trim(); if (/\\p{L}{2,}/u.test(q) && !/^(\\/ Language|Türkçe|English)$/.test(q) && !e.closest('.namesign, [hidden]')) out.add(q.slice(0, 80)); }; while (w.nextNode()) see(w.currentNode.data, w.currentNode.parentElement); for (const e of document.querySelectorAll('#ui [aria-label], #ui [title], #ui [placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) if (e.hasAttribute(a)) see(e.getAttribute(a), e); return [...out]; })()`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
try {
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number), touch = width < 1000 && !a.includes('--fare'), ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: +opt('dpr', 1) }), shots = [];
    const pay = opt('pay', '').split(',').filter(Boolean); if (pay.length) await ctx.addInitScript(l => { const put = () => ['--st', '--sr', '--sb', '--sl'].forEach((k, i) => document.documentElement.style.setProperty(k, l[i] + 'px')); document.documentElement ? put() : addEventListener('DOMContentLoaded', put, { once: true }); new MutationObserver((_, o) => { if (document.documentElement) { put(); o.disconnect(); } }).observe(document, { childList: true }); }, pay);
    for (const v of views) {
      const page = await ctx.newPage(); page.on('pageerror', e => { bad++; console.log(`${size} ${v} HATA`, e.message); }); page.on('console', m => { if (/error|warning/.test(m.type()) && !/GL Driver|GPU stall/.test(m.text())) { bad++; console.log(`${size} ${v}`, m.text().slice(0, 500)); } });
      await page.goto(pathToFileURL(file).href + `?v=${v}&dokun=${touch ? 1 : 0}&kabuk=${a.includes('--kabuk') ? 1 : 0}`); await page.waitForFunction('window.__done', null, { timeout: 60000 });
      if (pay.length) await page.addStyleTag({ content: `body::after{content:'';position:fixed;inset:0;z-index:99;pointer-events:none;border:solid #ff2d2d55;border-width:${pay.map(p => p + 'px').join(' ')}}` });
      for (const line of await page.evaluate('window.__denetle()')) { bad++; console.log(`${size} ${v}`, line); } if (dil === 'ham') for (const line of await page.evaluate(RAW)) { bad++; console.log(`${size} ${v} ham:`, line); } shots.push([v, (await page.screenshot({ path: `${out}/${v}-${size}.png` })).toString('base64')]); await page.close();
    }
    const sheet = await ctx.newPage(), n = Math.min(height > width && !a.includes('--cols') ? 7 : cols, shots.length); await sheet.setViewportSize({ width: n * (width + 8) + 8, height: 400 });
    await sheet.setContent(`<body style="margin:0;padding:8px;background:#777;display:grid;grid-template-columns:repeat(${n},${width}px);gap:8px;font:700 15px sans-serif;color:#fff">` + shots.map(([v, b]) => `<div style="line-height:18px">${v}<img style="display:block" src="data:image/png;base64,${b}"></div>`).join(''));
    await sheet.screenshot({ path: `${out}/yaprak-${size}.png`, fullPage: true }); await ctx.close();
  }
} finally { await browser.close(); (await import('node:fs')).rmSync(file, { force: true }); }
console.log(views.length, 'görünüm,', sizes.length, 'boy, sorun', bad);
