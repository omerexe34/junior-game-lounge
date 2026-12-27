// src/ -> oyun. İki yerleşimi vardır: tek dosyalık index.html (depo kökü; sınama ve geliştirme aracı, sunucusuz açılır) ve uygulamanın içine giren klasör (tools/app.mjs).
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGS } from '../src/i18n/index.js';
import { readServer } from '../src/net/config.js';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Dosya türleri. Resimler bayt dizisidir. Model paketleri (.bin) base64 yazısı kalır: açılışta çözülmez, ilk gerektiğinde açılır (packs.js). Arkadaşın sesleri (.ses) resim gibi istenince okunur (audio/konus.js). Oyunda hepsi betiğin dışında durur (crates). */
export const LOADERS = { '.css': 'text', '.bin': 'base64', '.webp': 'binary', '.jpg': 'binary', '.png': 'binary', '.ses': 'binary' };
export const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

/** Birlikte sürüş sunucusu: ONLINE=wss://sunucu.adresi; verilmezse src/net/config.js'teki. Yanlış yazılan adres sessizce kapalı bir oyun üretmesin. */
export const ONLINE = readServer(process.env.ONLINE); if (process.env.ONLINE && !ONLINE) throw new Error('ONLINE adresi wss://sunucu.adresi biçiminde olmalı: ' + process.env.ONLINE);
/** Herkese açık adres dosyasının yeri: POINTER=https://…/online.json; verilmezse src/net/config.js'teki. */
export const POINTER = process.env.POINTER || ''; if (POINTER && !/^https:\/\/\S+$/.test(POINTER)) throw new Error('POINTER https:// ile başlamalı: ' + POINTER);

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
const bare = { name: 'arsivsiz', setup(b) { b.onLoad({ filter: /\.(bin|webp|png|jpg|ses)$/ }, () => ({ loader: 'js', contents: 'export default null;' })); b.onLoad({ filter: TABLE }, () => ({ loader: 'js', contents: 'export default {};' })); } };
export const workers = minify => ({ name: 'isci', setup(b) {
  b.onResolve({ filter: /\?isci$/ }, a => ({ path: join(a.resolveDir, a.path.slice(0, -5)), namespace: 'isci' }));
  b.onLoad({ filter: /.*/, namespace: 'isci' }, async a => ({ loader: 'text', contents: (await build({ entryPoints: [a.path], bundle: true, format: 'iife', minify, write: false, alias: { three: join(ROOT, 'src/core/three-math.js') }, plugins: [bare], target: 'es2021', legalComments: 'none', logLevel: 'warning' })).outputFiles[0].text }));
} });

/**
 * Paketler ve resimler betiğin dışında durur (src/core/crate.js): sayfada kendi kutularında, uygulamada (apart) kendi dosyalarında. .bin içe aktarınca içeriği veren işlev gelir;
 * resim içe aktarınca bayt dizisi, uygulamada adresi. Dil tablosu iki yerleşimde de sayfada düz yazı kutusudur, yalnız seçilen dilinki okunur. into: kutunun ya da dosyanın adı -> baytlar (tabloda yazı).
 */
const crates = (into, apart) => ({ name: 'kutu', setup(b) {
  b.onLoad({ filter: TABLE }, async a => {
    const id = a.path.slice(ROOT.length + 1).replace(/[^\w]+/g, '-'), at = JSON.stringify(join(ROOT, 'src/core/crate.js')); into.set(id, JSON.stringify((await import(pathToFileURL(a.path))).default).replace(/</g, '\\u003c'));
    return { loader: 'js', resolveDir: ROOT, contents: `import { crate } from ${at};\nexport default () => JSON.parse(crate(${JSON.stringify(id)}));` };
  });
  b.onLoad({ filter: /\.(bin|webp|png|jpg|ses)$/ }, a => {
    const path = a.path.slice(ROOT.length + 1).replaceAll('\\', '/'), lazy = LOADERS[extname(path)] === 'base64', id = apart ? 'veri/' + path.replace(/^(assets|src)\//, '').replaceAll('/', '-') : path.replace(/[^\w]+/g, '-'), name = JSON.stringify(id);
    if (into.has(id)) throw new Error('aynı adlı iki veri: ' + id); into.set(id, readFileSync(a.path)); const at = (what, f) => `import { ${what} } from ${JSON.stringify(join(ROOT, f))};\n`, crate = at('crate', 'src/core/crate.js');
    return { loader: 'js', resolveDir: ROOT, contents: apart ? (lazy ? `${at('shelf', 'src/core/crate.js')}export default () => shelf(${name});` : `export default ${name};`)
      : lazy ? `${crate}export default () => crate(${name});` : `${crate}${at('fromBase64', 'src/models/inflate.js')}export default fromBase64(crate(${name}));` };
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

/** Mağaza yapımının sayfadaki işareti: paketleyen (build-apk.mjs, build.gradle) klasörde hangi yapımın durduğunu bundan anlar. */
export const STORE_MARK = '<meta name="magaza" content="1">';

/** Bir giriş dosyasının betiği. magaza: sınırsız parasız, satılan sürüm. Latin-1 dışında tek harf bile kalırsa tarayıcı bütün metni harf başına iki baytla tutar (fazladan 15 MB); esbuild düzenli ifadelere dokunmuyor. */
async function script(entry, options, magaza = false) {
  const r = await build({ entryPoints: [join(ROOT, entry)], absWorkingDir: ROOT, bundle: true, write: false, target: 'es2021', legalComments: 'none', logLevel: 'warning', loader: LOADERS, define: { __SURUM__: JSON.stringify(VERSION), __ONLINE__: JSON.stringify(ONLINE), __POINTER__: JSON.stringify(POINTER), __MAGAZA__: JSON.stringify(!!magaza) }, ...options });
  return r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--').replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}
/** Yükleme resimleri (tools/cekim.mjs çeker): [{ on: küçük hâli (base64), at: kırpılırken tutulan yer, file }]. */
export const openings = () => JSON.parse(read('assets/acilis/on.json')).map((q, i) => ({ ...q, file: `assets/acilis/${i + 1}.webp` }));
/** Yükleme ekranının adı ve resimleri. Küçük hâlleri hep sayfanın içindedir; büyükleri uygulamada (apart) sayfanın yanında durur, tek dosyalık sayfaya yalnız ilki konur. */
export const opening = (html, apart = false) => html.replace('/*ACILIS*/[]', () => JSON.stringify((apart ? openings() : openings().slice(0, 1)).map(({ file, ...q }, i) => ({ ...q, src: apart ? `veri/acilis-${i + 1}.webp` : 'data:image/webp;base64,' + read(file).toString('base64') })))).replace('<!--LOGO-->', () => /'(<svg.*<\/svg>)'/.exec(read('src/ui/logo.js'))[1]);
/** Dönen: js; page: betiği konmamış sayfa, dil tablolarıyla; boxes: [ad, baytlar] (yalnız betiğin okudukları). */
async function compile({ minify, apart = false, magaza = false }) {
  const boxes = new Map(), js = await script('src/main.js', { format: 'esm', minify, plugins: [workers(minify), crates(boxes, apart)] }, magaza);
  let css = readFileSync(join(ROOT, 'src/ui/style.css'), 'utf8');
  if (minify) css = (await transform(css, { loader: 'css', minify: true, charset: 'utf8', target: 'chrome85' })).code.trim();
  const raw = readFileSync(join(ROOT, 'src/index.html'), 'utf8'), used = [...boxes].filter(([id]) => js.includes(id)).sort(), words = used.filter(([, b]) => typeof b === 'string'), page = opening(raw, apart).replace('/*DIL*/{}', () => pageWords(raw)).replace('<!--JS-->', () => words.map(([id, text]) => `<script type="text/plain" id="${id}">${text}</script>\n`).join('') + '<!--JS-->');
  if (minify) warnGlyphs(js, css + page);
  return { js, boxes: used.filter(q => !words.includes(q)), page: page.replace('<!--ICON-->', () => `<meta name="kaynak" content="${sourceStamp()}">\n${magaza ? STORE_MARK + '\n' : ''}${iconTag()}`).replace('<!--CSS-->', () => `<style>\n${fontCss()}\n${css}\n</style>`) };
}
/** Tek dosyalık sayfa (yazı). */
export async function bundle({ minify = true } = {}) {
  const { js, page, boxes } = await compile({ minify }); return page.replace('<!--JS-->', () => boxes.map(([id, body]) => `<script type="text/plain" id="${id}">${body.toString('base64')}</script>\n`).join('') + `<script type="module">\n${js}\n</script>`);
}
/**
 * Uygulamanın dosyaları: { 'index.html', 'oyun.js', 'veri/...' } (ad: baytlar). Sayfa küçüktür: açılış ekranı hemen görünür; betik ve paketler yan yana okunur, base64 çözülmez.
 * Paketleri sayfanın başı ister, betik daha inerken gelirler (src/core/crate.js). Hazır dünyayı da sayfanın içindeki küçük betik (src/erken.js) istemeye ve açmaya başlar.
 */
export async function bundleApp({ minify = true, magaza = false } = {}) {
  const { js, page, boxes } = await compile({ minify, apart: true, magaza }), early = await script('src/erken.js', { format: 'iife', minify, plugins: [workers(minify)] }), packs = boxes.map(([name]) => name).filter(name => name.endsWith('.bin'));
  const ask = `<script>window.__veri={};${JSON.stringify(packs)}.forEach(function(f){__veri[f]=fetch(f).then(function(r){if(!r.ok)throw new Error(f+' yok');return r.arrayBuffer()});__veri[f]['catch'](function(){})})</script>`;
  return { 'index.html': Buffer.from(page.replace('<link rel="icon"', () => ask + '\n<link rel="icon"').replace('<!--JS-->', () => `<script>\n${early}\n</script>\n<script type="module" src="oyun.js"></script>`)), 'oyun.js': Buffer.from(js), ...Object.fromEntries(openings().map((q, i) => [`veri/acilis-${i + 1}.webp`, read(q.file)])), ...Object.fromEntries(boxes) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] || join(ROOT, 'index.html')), html = await bundle();
  writeFileSync(out, html); console.log(out, (Buffer.byteLength(html) / 1024).toFixed(0), 'KB', 'sürüm', VERSION);
}
