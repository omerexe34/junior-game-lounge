// Dükkân kartlarının resimleri: katalogdaki ürünlerin gerçek modellerinden (assets/models) çekilir.
//   node tools/models/kart.mjs [--only kimlik,kimlik] [--kat 4] [--out .preview/kart.webp]   (--only: yazmadan yalnız önizleme, --kat: önizleme kaç kat büyük)
// Boyanın resmi yoktur, garajda renk kartıdır. Bisiklet ve parçalar enine (SIZE), giyilenler kare çekilir: uzun parçalar (forma, göğüslük, pantolon) kartı doldurur.
// Çıktı: assets/kart/<bölüm>.webp + src/ui/kartlar.js. Katalog, model ya da boya değişince yeniden çalıştır.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FACTORY, ITEMS, SLOTS } from '../../src/data/catalog.js';
import { stockLook } from '../../src/models/bike-kit.js';
import { LOADERS } from '../build.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const only = opt('only', null)?.split(','), kat = only ? +opt('kat', 1) : 1, SIZE = { bisiklet: { w: 208 * kat, h: 156 * kat }, parca: { w: 176 * kat, h: 132 * kat }, koruma: { w: 184 * kat, h: 184 * kat }, kiyafet: { w: 184 * kat, h: 184 * kat } }, COLS = 8, Q = 0.84, JOBS = 4, GROUPS = [...new Set(SLOTS.map(s => s.group))], shown = i => (i.style !== 'none' || i.slot === 'helmet') && !/^paint/.test(i.slot) && i.id !== FACTORY[i.slot], groupOf = i => SLOTS.find(s => s.id === i.slot).group;
const looks = ['fork', 'shock', 'bar', 'grips', 'saddle', 'pedals'].flatMap(slot => [...new Set(ITEMS.filter(b => b.slot === 'bike').map(b => stockLook(b, slot)).filter(Boolean))].map(k => ({ slot, id: `${FACTORY[slot]}.${k}` }))); // bisikletlerin kendi parçaları: ad yerine modeliyle anılır
const all = [...ITEMS.filter(shown), ...looks].filter(i => !only || only.includes(i.id) || only.includes(i.slot)), dir = mkdtempSync(join(tmpdir(), 'kart-'));
const r = await build({ stdin: { contents: `import * as K from ${JSON.stringify(resolve('tools/models/kart-scene.js'))}; window.K = K;`, resolveDir: resolve('.'), loader: 'js' }, bundle: true, format: 'esm', write: false, logLevel: 'error', loader: LOADERS });
writeFileSync(join(dir, 'b.js'), r.outputFiles[0].text); writeFileSync(join(dir, 'p.html'), '<!DOCTYPE html><meta charset=utf8><body><script type=module src=b.js></script>');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
const open = async () => { const p = await browser.newPage(); p.on('console', m => { if (!/GPU stall|GL Driver/.test(m.text())) console.log(m.text()); }); p.on('pageerror', e => { console.log('HATA', e.message); process.exitCode = 1; }); await p.goto(pathToFileURL(join(dir, 'p.html')).href); await p.waitForFunction('window.K'); return p; };
const pics = {}, pages = await Promise.all(Array.from({ length: Math.min(JOBS, all.length) }, open)); await Promise.all(pages.map(async (p, k) => Object.assign(pics, await p.evaluate(ids => K.shoot(ids), all.filter((_, i) => i % pages.length === k).map(i => [i.id, SIZE[groupOf(i)]])))));
if (only) { const s = await pages[0].evaluate(([l, o]) => K.sheet(l, o), [all.map(i => pics[i.id]), { ...SIZE[groupOf(all[0])], cols: Math.min(6, all.length), q: 0.95 }]); writeFileSync(opt('out', '.preview/kart.webp'), Buffer.from(s, 'base64')); } else {
  const names = {}; for (const g of GROUPS) { const l = all.filter(i => groupOf(i) === g), s = Buffer.from(await pages[0].evaluate(([l, o]) => K.sheet(l, o), [l.map(i => pics[i.id]), { ...SIZE[g], cols: COLS, q: Q }]), 'base64'); names[g] = l.map(i => i.id); writeFileSync(`assets/kart/${g}.webp`, s); console.log(g, l.length, (s.length / 1024).toFixed(0), 'KB'); }
  writeFileSync('src/ui/kartlar.js', `/** Üretilmiş dosya: node tools/models/kart.mjs. Dükkân kartlarının resimleri: ürünlerin gerçek modellerinden çekilmiş dizgiler. */\n${GROUPS.map(g => `import ${g} from '../../assets/kart/${g}.webp';`).join('\n')}\nexport const COLS = ${COLS};\nexport const DIZGI = {\n${GROUPS.map(g => `  ${g}: { bytes: ${g}, w: ${SIZE[g].w}, h: ${SIZE[g].h}, ids: '${names[g].join(' ')}'.split(' ') },`).join('\n')}\n};\n`);
}
await browser.close(); rmSync(dir, { recursive: true, force: true });
