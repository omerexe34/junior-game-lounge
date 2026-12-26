// src/ -> tek dosyalık index.html (depo kökü). Sunucusuz ve internetsiz açılır.
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGS } from '../src/i18n/index.js';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Dosya türleri. Resimler bayt dizisidir. Model paketleri (.bin) base64 yazısı kalır: açılışta çözülmez, ilk gerektiğinde açılır (packs.js). Oyunun sayfasında ikisi de betiğin dışında durur (crates). */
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

/**
 * `import kod from './x.js?isci'`: x.js bağımlılıklarıyla paketlenir ve yazı olarak gelir; işçi (Worker) bundan kurulur, ayrı dosya gerekmez.
 * İşçide 'three' yalnız matematik sınıflarıdır (src/core/three-math.js); arşivler pakete girmez, işle birlikte gönderilir.
 */
const TABLE = /src[\\/]i18n[\\/][a-z]{2}(-\w+)?\.js$/; // dil tabloları: tr.js, pt-BR.js; index.js değil
const bare = { name: 'arsivsiz', setup(b) { b.onLoad({ filter: /\.(bin|webp|png|jpg)$/ }, () => ({ loader: 'js', contents: 'export default null;' })); b.onLoad({ filter: TABLE }, () => ({ loader: 'js', contents: 'export default {};' })); } };
export const workers = minify => ({ name: 'isci', setup(b) {
  b.onResolve({ filter: /\?isci$/ }, a => ({ path: join(a.resolveDir, a.path.slice(0, -5)), namespace: 'isci' }));
  b.onLoad({ filter: /.*/, namespace: 'isci' }, async a => ({ loader: 'text', contents: (await build({ entryPoints: [a.path], bundle: true, format: 'iife', minify, write: false, alias: { three: join(ROOT, 'src/core/three-math.js') }, plugins: [bare], target: 'es2021', legalComments: 'none', logLevel: 'warning' })).outputFiles[0].text }));
} });

/** Paketler, resimler ve dil tabloları sayfada kendi kutularına (src/core/crate.js): .bin içe aktarınca yazıyı, dil tablosu içe aktarınca tabloyu veren işlev, resim içe aktarınca bayt dizisi gelir. Böylece on dilin yalnız biri çözülür. */
const crates = into => ({ name: 'kutu', setup(b) {
  b.onLoad({ filter: TABLE }, async a => {
    const id = a.path.slice(ROOT.length + 1).replace(/[^\w]+/g, '-'), at = JSON.stringify(join(ROOT, 'src/core/crate.js')); into.set(id, JSON.stringify((await import(pathToFileURL(a.path))).default).replace(/</g, '\\u003c'));
    return { loader: 'js', resolveDir: ROOT, contents: `import { crate } from ${at};\nexport default () => JSON.parse(crate(${JSON.stringify(id)}));` };
  });
  b.onLoad({ filter: /\.(bin|webp|png|jpg)$/ }, a => {
    const id = a.path.slice(ROOT.length + 1).replace(/[^\w]+/g, '-'), at = f => JSON.stringify(join(ROOT, f)); into.set(id, readFileSync(a.path).toString('base64'));
    const get = `crate(${JSON.stringify(id)})`, code = `import { crate } from ${at('src/core/crate.js')};\n`;
    return { loader: 'js', resolveDir: ROOT, contents: LOADERS[extname(a.path)] === 'base64' ? `${code}export default () => ${get};` : `${code}import { fromBase64 } from ${at('src/models/inflate.js')};\nexport default fromBase64(${get});` };
  });
} });

/** Sayfanın kendi sözleri (index.html T('…')): oyunun betiği okunmadan, eski tarayıcıda da görünür. Çevirileri sayfanın içine yazılır. */
function pageWords(page) {
  const keys = [...page.matchAll(/\bT\('((?:[^'\\]|\\.)*)'\)/g)].map(m => m[1]); return JSON.stringify(Object.fromEntries(LANGS.map(l => [l.code, Object.fromEntries(keys.filter(k => l.table[k]).map(k => [k, l.table[k]]))]))).replace(/</g, '\\u003c');
}

/**
 * Kaynakların özeti. Sayfanın başına yazılır; android/app/build.gradle aynı hesabı yapıp kökteki index.html'in eski kalmadığına bakar
 * (dosya tarihleri depodan indirince hep aynı olur). Satır sonları sayılmaz: Windows'ta git onları değiştirebilir.
 * Adında harf, rakam, _ - . dışında bir şey olan ya da noktayla başlayan dosyalar (.DS_Store, yedekler) da sayılmaz.
 */
export function sourceStamp() {
  const sum = createHash('sha256'), names = ['src', 'assets'].flatMap(d => readdirSync(join(ROOT, d), { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => join(e.parentPath, e.name).slice(ROOT.length + 1).replaceAll('\\', '/')).filter(n => n.split('/').every(q => /^[\w-][\w.-]*$/.test(q)))).sort();
  for (const name of names) { const b = read(name); sum.update(name); sum.update(/\.(js|css|html|txt|json)$/.test(name) ? b.toString('latin1').replaceAll('\r', '') : b, 'latin1'); }
  return sum.digest('hex').slice(0, 16);
}

export async function bundle({ minify = true } = {}) {
  const boxes = new Map(), r = await build({
    entryPoints: [join(ROOT, 'src/main.js')], absWorkingDir: ROOT, bundle: true, format: 'esm', minify, write: false, target: 'es2021',
    legalComments: 'none', logLevel: 'warning', loader: LOADERS, plugins: [workers(minify), crates(boxes)], define: { __SURUM__: JSON.stringify(VERSION) },
  });
  // Betikte Latin-1 dışında tek harf bile kalırsa tarayıcı bütün metni harf başına iki baytla tutar (fazladan 15 MB). esbuild düzenli ifadelere dokunmuyor.
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--').replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  let css = readFileSync(join(ROOT, 'src/ui/style.css'), 'utf8');
  if (minify) css = (await transform(css, { loader: 'css', minify: true, charset: 'utf8', target: 'chrome85' })).code.trim();
  const raw = readFileSync(join(ROOT, 'src/index.html'), 'utf8'), page = raw.replace('/*DIL*/{}', () => pageWords(raw));
  if (minify) warnGlyphs(js, css + page + [...boxes].map(([id, text]) => (id.startsWith('src-i18n-') ? text : '')).join(''));
  return page.replace('<!--ICON-->', () => `<meta name="kaynak" content="${sourceStamp()}">\n${iconTag()}`).replace('<!--CSS-->', () => `<style>\n${fontCss()}\n${css}\n</style>`)
    .replace('<!--JS-->', () => [...boxes].filter(([id]) => js.includes(id)).sort().map(([id, text]) => `<script type="text/plain" id="${id}">${text}</script>\n`).join('') + `<script type="module">\n${js}\n</script>`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] || join(ROOT, 'index.html')), html = await bundle();
  writeFileSync(out, html); console.log(out, (Buffer.byteLength(html) / 1024).toFixed(0), 'KB', 'sürüm', VERSION);
}
