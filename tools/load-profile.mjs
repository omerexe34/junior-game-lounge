// Açılış süresinin dökümü. node tools/load-profile.mjs [--q mid] [--url dosya.html] [--size 844x390]
// Oyunu telefon görünümünde açar, başlık ekranına kadar işlemci örnekleri toplar; en ağır işlevleri "toplam" ve "kendi" süresiyle yazar.
// Süreler örnek sayısından gelir ve makine doluyken şişer: payları (%) kıyaslayın. Telefon bu masaüstünün 4-6 katı sürede açar.
import { createRequire } from 'node:module'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import { mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { bundle } from './build.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
let file = opt('url', null); const temp = !file; if (temp) { mkdirSync('.preview', { recursive: true }); file = resolve(`.preview/build-${process.pid}.html`); writeFileSync(file, await bundle({ minify: false })); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), [w, h] = opt('size', '844x390').split('x').map(Number);
try {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); page.on('pageerror', e => console.log('[HATA]', e.message));
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' }); await cdp.send('Profiler.start');
  const t = Date.now(); await page.goto(pathToFileURL(resolve(file)).href + '?q=' + opt('q', 'mid')); await page.waitForFunction('window.__game', null, { timeout: 280000 }); const wall = Date.now() - t;
  const steps = await page.evaluate(() => [...performance.getEntriesByType('mark').filter(m => m.name.startsWith('jf:yukle')).map(m => [m.name.slice(9), m.startTime]), ['son', performance.now()]]);
  const { profile } = await cdp.send('Profiler.stop'), M = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const N = new Map(profile.nodes.map(n => [n.id, n])), up = new Map(), self = new Map(); for (const n of profile.nodes) for (const c of n.children || []) up.set(c, n.id);
  for (const id of profile.samples) self.set(id, (self.get(id) || 0) + 1); const total = profile.samples.length, own = new Map(), incl = new Map(), name = n => (n.callFrame.functionName || '(adsız)') + ':' + (n.callFrame.lineNumber + 1);
  for (const [id, k] of self) { own.set(name(N.get(id)), (own.get(name(N.get(id))) || 0) + k); const seen = new Set(); for (let q = id; q; q = up.get(q)) { const s = name(N.get(q)); if (!seen.has(s)) { seen.add(s); incl.set(s, (incl.get(s) || 0) + k); } } }
  const show = (title, m, n) => { console.log(title); for (const [k, v] of [...m].sort((x, y) => y[1] - x[1]).slice(0, n)) console.log('  ', (v / total * 100).toFixed(1).padStart(5) + '%', k); };
  console.log(`açılış ${(wall / 1000).toFixed(1)} s (duvar) · ana iş parçacığı ${(M.TaskDuration || 0).toFixed(2)} s işlemci · betik ${(M.ScriptDuration || 0).toFixed(2)} s`); for (let i = 1; i < steps.length; i++) console.log('  aşama', steps[i - 1][0].padEnd(5), ((steps[i][1] - steps[i - 1][1]) / 1000).toFixed(2).padStart(6), 's', ((steps[i][1] - steps[0][1]) / (steps.at(-1)[1] - steps[0][1]) * 100).toFixed(0).padStart(4) + '% sonunda'); show('toplam', incl, +opt('top', 60)); show('kendi', own, 30);
} finally { await b.close(); if (temp) rmSync(file, { force: true }); }
