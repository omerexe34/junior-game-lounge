// Dükkân kartlarının resimleri: katalogdaki ürünlerin gerçek modellerinden (assets/models) çekilir.
//   node tools/models/kart.mjs [--only kimlik,kimlik] [--out .preview/kart.webp] [--size 208x156]   (--only: yazmadan yalnız önizleme)
// Çıktı: assets/kart/<bölüm>.webp + src/ui/kartlar.js. Katalog, model ya da boya değişince yeniden çalıştır.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ITEMS, SLOTS } from '../../src/data/catalog.js';
import { LOADERS } from '../build.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const [sw, sh] = opt('size', '208x156').split('x').map(Number), SIZE = { w: sw, h: sh }, COLS = 8, Q = 0.84, JOBS = 4, only = opt('only', null)?.split(','), GROUPS = [...new Set(SLOTS.map(s => s.group))], shown = i => i.style !== 'none' || i.slot === 'helmet';
const all = ITEMS.filter(i => shown(i) && (!only || only.includes(i.id) || only.includes(i.slot))), dir = mkdtempSync(join(tmpdir(), 'kart-'));
const r = await build({ stdin: { contents: `import * as K from ${JSON.stringify(resolve('tools/models/kart-scene.js'))}; window.K = K;`, resolveDir: resolve('.'), loader: 'js' }, bundle: true, format: 'esm', write: false, logLevel: 'error', loader: LOADERS });
writeFileSync(join(dir, 'b.js'), r.outputFiles[0].text); writeFileSync(join(dir, 'p.html'), '<!DOCTYPE html><meta charset=utf8><body><script type=module src=b.js></script>');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
const open = async () => { const p = await browser.newPage(); p.on('console', m => { if (!/GPU stall|GL Driver/.test(m.text())) console.log(m.text()); }); p.on('pageerror', e => { console.log('HATA', e.message); process.exitCode = 1; }); await p.goto(pathToFileURL(join(dir, 'p.html')).href); await p.waitForFunction('window.K'); return p; };
const pics = {}, pages = await Promise.all(Array.from({ length: Math.min(JOBS, all.length) }, open)); await Promise.all(pages.map(async (p, k) => Object.assign(pics, await p.evaluate(([ids, s]) => K.shoot(ids, s), [all.filter((_, i) => i % pages.length === k).map(i => i.id), SIZE]))));
if (only) { const s = await pages[0].evaluate(([l, o]) => K.sheet(l, o), [all.map(i => pics[i.id]), { ...SIZE, cols: Math.min(6, all.length), q: 0.95 }]); writeFileSync(opt('out', '.preview/kart.webp'), Buffer.from(s, 'base64')); } else {
  const names = {}; for (const g of GROUPS) { const l = all.filter(i => SLOTS.find(s => s.id === i.slot).group === g), s = Buffer.from(await pages[0].evaluate(([l, o]) => K.sheet(l, o), [l.map(i => pics[i.id]), { ...SIZE, cols: COLS, q: Q }]), 'base64'); names[g] = l.map(i => i.id); writeFileSync(`assets/kart/${g}.webp`, s); console.log(g, l.length, (s.length / 1024).toFixed(0), 'KB'); }
  writeFileSync('src/ui/kartlar.js', `/** Üretilmiş dosya: node tools/models/kart.mjs. Dükkân kartlarının resimleri: ürünlerin gerçek modellerinden çekilmiş dizgiler. */\n${GROUPS.map(g => `import ${g} from '../../assets/kart/${g}.webp';`).join('\n')}\nexport const KART = { w: ${SIZE.w}, h: ${SIZE.h}, cols: ${COLS} };\nexport const DIZGI = {\n${GROUPS.map(g => `  ${g}: { bytes: ${g}, ids: '${names[g].join(' ')}'.split(' ') },`).join('\n')}\n};\n`);
}
await browser.close(); rmSync(dir, { recursive: true, force: true });
