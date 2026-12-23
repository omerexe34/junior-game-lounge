// src/ -> tek dosyalık index.html (depo kökü). Sunucusuz ve internetsiz açılır.
import { build, transform } from 'esbuild';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Dosya türleri. Resimler bayt dizisi olarak gömülür. Model paketleri (.bin) base64 yazısı kalır: açılışta çözülmez, ilk gerektiğinde açılır (packs.js). */
export const LOADERS = { '.css': 'text', '.bin': 'base64', '.webp': 'binary', '.jpg': 'binary', '.png': 'binary' };
export const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

/** Gömülü yazı tipleri. Alt kümeler tools/fonts.py ile üretilir. */
const FACES = [['Asap Condensed', 500, 'asap-condensed-500'], ['Asap Condensed', 700, 'asap-condensed-700'], ['Rowdies', 700, 'rowdies-700']];
const read = path => readFileSync(join(ROOT, path));
const fontCss = () => FACES.map(([family, weight, file]) =>
  `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;font-display:block;`
  + `src:url(data:font/woff2;base64,${read(`src/fonts/${file}.woff2`).toString('base64')}) format('woff2')}`).join('\n');

/** Sekme simgesi (tools/android/icons.mjs üretir). Gömülü olmazsa tarayıcı /favicon.ico ister. */
function iconTag() {
  const file = join(ROOT, 'src/icon-64.png');
  return `<link rel="icon" href="data:${existsSync(file) ? `image/png;base64,${readFileSync(file).toString('base64')}` : ','}">`;
}

/** Yazı tiplerinde bulunmayan harfler telefondan telefona değişen bir yedekle çizilir: derlerken haber ver. */
function warnGlyphs(js, rest) {
  const known = new Set(readFileSync(join(ROOT, 'src/fonts/harfler.txt'), 'utf8')), lost = new Set();
  const see = c => { if (/[\p{L}\p{N}\p{P}\p{S}]/u.test(c) && c > '\x7e' && !known.has(c)) lost.add(c); };
  for (const m of js.matchAll(/\\u([0-9a-f]{4})/gi)) see(String.fromCharCode(parseInt(m[1], 16)));
  for (const c of rest) see(c);
  if (lost.size) console.warn('Yazı tipinde olmayan harf:', [...lost].join(' '), '(tools/fonts.py)');
}

/** `import kod from './x.js?isci'`: x.js bağımlılıklarıyla paketlenir ve yazı olarak gelir; işçi (Worker) bundan kurulur, ayrı dosya gerekmez. */
export const workers = minify => ({ name: 'isci', setup(b) {
  b.onResolve({ filter: /\?isci$/ }, a => ({ path: join(a.resolveDir, a.path.slice(0, -5)), namespace: 'isci' }));
  b.onLoad({ filter: /.*/, namespace: 'isci' }, async a => ({ loader: 'text', contents: (await build({ entryPoints: [a.path], bundle: true, format: 'iife', minify, write: false, target: 'es2021', legalComments: 'none', logLevel: 'warning' })).outputFiles[0].text }));
} });

export async function bundle({ minify = true } = {}) {
  const r = await build({
    entryPoints: [join(ROOT, 'src/main.js')], absWorkingDir: ROOT, bundle: true, format: 'esm', minify, write: false, target: 'es2021',
    legalComments: 'none', logLevel: 'warning', loader: LOADERS, plugins: [workers(minify)], define: { __SURUM__: JSON.stringify(VERSION) },
  });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  let css = readFileSync(join(ROOT, 'src/ui/style.css'), 'utf8');
  if (minify) css = (await transform(css, { loader: 'css', minify: true, charset: 'utf8', target: 'chrome85' })).code.trim();
  const page = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
  if (minify) warnGlyphs(js, css + page);
  return page.replace('<!--ICON-->', iconTag).replace('<!--CSS-->', () => `<style>\n${fontCss()}\n${css}\n</style>`)
    .replace('<!--JS-->', () => `<script type="module">\n${js}\n</script>`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] || join(ROOT, 'index.html')), html = await bundle();
  writeFileSync(out, html); console.log(out, (Buffer.byteLength(html) / 1024).toFixed(0), 'KB', 'sürüm', VERSION);
}
