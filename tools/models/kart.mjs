// Dükkân kartlarının resimleri: katalogdaki ürünlerin gerçek modellerinden (assets/models) çekilir.
//   node --import ./tools/node-assets.mjs tools/models/kart.mjs [fork brakes …]   adı yazılan dizgiler (yoksa hepsi); ötekiler olduğu gibi kalır
//   … kart.mjs --only kimlik,kimlik [--kat 2] [--out .preview/kart.webp]           yazmadan yalnız önizleme (--kat: kaç kat büyük)
// Boyanın resmi yoktur, garajda renk kartıdır. Bisiklet ve parçalar enine (SIZE), giyilenler kare çekilir: uzun parçalar (forma, göğüslük, pantolon) kartı doldurur.
// Çıktı: assets/kart/<dizgi>.webp + src/ui/kartlar.js. Dizginin içinde kareler uç uca ayrı WebP'lerdir (boyları kartlar.js'te): ekranda görünen kart tek başına çözülür, bütün raf bellekte açılmaz.
// Kare kartın iki katı pikseldir (3x ekranda da keskin). dizgi bisikletlerin, her parça yuvasının, korumaların ve giysilerindir. Katalog, model ya da boya değişince yeniden çalıştır.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FACTORY, ITEMS, SLOTS, byId, choices } from '../../src/data/catalog.js';
import { pictureOf } from '../../src/models/bike-kit.js';
import { LOADERS } from '../build.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const only = opt('only', null)?.split(','), want = only ? [] : a, kat = only ? +opt('kat', 1) : 1, SIZE = { bisiklet: { w: 416 * kat, h: 264 * kat }, parca: { w: 352 * kat, h: 264 * kat }, koruma: { w: 368 * kat, h: 368 * kat }, kamera: { w: 368 * kat, h: 368 * kat }, kiyafet: { w: 368 * kat, h: 368 * kat } }, Q = 0.76, JOBS = 4, groupOf = i => { const { group } = SLOTS.find(s => s.id === i.slot); return group === 'parca' ? i.slot : i.slot === 'camera' ? 'kamera' : group; }, sizeOf = i => SIZE[groupOf(i)] || SIZE.parca;
// Fabrika parçalarının resmi her bisiklette kendi parçasıdır (bike-kit.js pictureOf)
const bikes = ITEMS.filter(i => i.slot === 'bike'), parts = Object.keys(FACTORY).filter(s => !/^paint/.test(s)), stocks = parts.flatMap(slot => bikes.filter(b => choices(b, slot).length > 1).map(b => ({ slot, id: pictureOf(byId[FACTORY[slot]], b) })));
const pictured = [...ITEMS.filter(i => !/^paint/.test(i.slot) && i.id !== FACTORY[i.slot] && (i.style !== 'none' || i.slot === 'helmet')), ...stocks].filter((i, n, l) => l.findIndex(j => j.id === i.id) === n), all = pictured.filter(i => (only ? only.includes(i.id) || only.includes(i.slot) : !want.length || want.includes(groupOf(i)))), dir = mkdtempSync(join(tmpdir(), 'kart-'));
const r = await build({ stdin: { contents: `import * as K from ${JSON.stringify(resolve('tools/models/kart-scene.js'))}; window.K = K;`, resolveDir: resolve('.'), loader: 'js' }, bundle: true, format: 'esm', write: false, logLevel: 'error', loader: LOADERS });
writeFileSync(join(dir, 'b.js'), r.outputFiles[0].text); writeFileSync(join(dir, 'p.html'), '<!DOCTYPE html><meta charset=utf8><body><script type=module src=b.js></script>');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
const open = async () => { const p = await browser.newPage(); p.on('console', m => { if (!/GPU stall|GL Driver/.test(m.text())) console.log(m.text()); }); p.on('pageerror', e => { console.log('HATA', e.message); process.exitCode = 1; }); await p.goto(pathToFileURL(join(dir, 'p.html')).href); await p.waitForFunction('window.K'); return p; };
const pics = {}, pages = await Promise.all(Array.from({ length: Math.min(JOBS, all.length) }, open)); await Promise.all(pages.map(async (p, k) => Object.assign(pics, await p.evaluate(ids => K.shoot(ids), all.filter((_, i) => i % pages.length === k).map(i => [i.id, sizeOf(i)])))));
if (only) { const s = await pages[0].evaluate(([l, o]) => K.sheet(l, o), [all.map(i => pics[i.id]), { ...sizeOf(all[0]), cols: Math.min(6, all.length), q: 0.95 }]); writeFileSync(opt('out', '.preview/kart.webp'), Buffer.from(s, 'base64')); } else {
  const FILE = 'src/ui/kartlar.js', old = {}; for (const [, g, w, h, ids, len] of readFileSync(FILE, 'utf8').matchAll(/^  (\w+): \{ bytes: \w+, w: (\d+), h: (\d+), ids: '([^']*)'.*?len: '([^']*)'/gm)) old[g] = { w, h, ids, len };
  for (const g of new Set(all.map(groupOf))) { const l = all.filter(i => groupOf(i) === g), z = sizeOf(l[0]), each = (await pages[0].evaluate(([l, q]) => K.each(l, q), [l.map(i => pics[i.id]), Q])).map(b => Buffer.from(b, 'base64')), s = Buffer.concat(each); old[g] = { ...z, ids: l.map(i => i.id).join(' '), len: each.map(b => b.length).join(' ') }; writeFileSync(`assets/kart/${g}.webp`, s); console.log(g, l.length, (s.length / 1024).toFixed(0), 'KB'); }
  const groups = [...new Set(pictured.map(groupOf))].filter(g => old[g]); // sıra katalogdan gelir, katalogdan kalkan dizgi düşer
  writeFileSync(FILE, `/** Üretilmiş dosya: node tools/models/kart.mjs. Dükkân kartlarının resimleri: ürünlerin gerçek modellerinden çekilmiş dizgiler; len: uç uca duran karelerin boyları (bayt). */\n${groups.map(g => `import ${g} from '../../assets/kart/${g}.webp';`).join('\n')}\nexport const DIZGI = {\n${groups.map(g => `  ${g}: { bytes: ${g}, w: ${old[g].w}, h: ${old[g].h}, ids: '${old[g].ids}'.split(' '), len: '${old[g].len}'.split(' ') },`).join('\n')}\n};\n`);
}
await browser.close(); rmSync(dir, { recursive: true, force: true });
