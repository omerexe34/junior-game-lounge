// Uygulamanın içine giren klasörü (www/) hazırlar: sayfa, betik, model paketleri, resimler ve hazır dünya. Android ve iOS kabuğu bu klasörü olduğu gibi paketler, oyun komşu dosyalarını oradan okur.
// Kullanım: node tools/app.mjs [--out klasör] [--paket klasör (dunya-*.bin oradan alınsın)] [--paketsiz] [--yeniden] [--magaza]
//   Hazır dünya yalnız oyunun kaynağı değişince yeniden pişirilir (--yeniden: yine de). Pişirmek Playwright ister; yoksa klasör onsuz hazırlanır, oyun kasabayı telefonda kurar ve geç açılır.
//   --magaza: mağazada satılan yapım: sınırsız para yoktur (src/main.js BOL_PARA). Google Play'e yalnız bu gider.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, bundleApp } from './build.mjs';
import { bake, launch, packsOf } from './pisir.mjs';

export const WWW = join(ROOT, 'www'), LEVELS = ['low', 'mid'];
const kb = n => (n / 1024).toFixed(0) + ' KB';

/** Klasördeki bütün dosyalar: { 'index.html', 'oyun.js', 'veri/...', 'dunya-low.bin' ... } (ad: baytlar). Yarım ya da eski hazır dünya alınmaz. */
export function readApp(dir) {
  const files = {}; for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) if (e.isFile()) { const at = join(e.parentPath, e.name), name = at.slice(resolve(dir).length + 1).replaceAll('\\', '/'); if (/^(index\.html|oyun\.js|veri\/[\w-][\w.-]*)$/.test(name)) files[name] = readFileSync(at); }
  return { ...files, ...packsOf(files['index.html'], dir).packs };
}
/** Klasörü şimdiki kaynaktan hazırlar. packs: hazır dünya bu klasörden alınır; ready: false ise hiç konmaz. Dönen: { dir, files, missing: konamayan hazır dünyalar }. */
export async function prepareApp({ out = WWW, packs = null, ready = true, again = false, magaza = false, say = () => {} } = {}) {
  const files = await bundleApp({ magaza }), page = files['index.html'], old = again || !existsSync(out) ? {} : packsOf(page, out).packs, given = packs ? packsOf(page, packs).packs : {};
  for (const name of ['index.html', 'oyun.js', 'acilis.webp', 'veri', ...LEVELS.map(l => `dunya-${l}.bin`)]) rmSync(join(out, name), { recursive: true, force: true });
  const put = (name, body) => { mkdirSync(dirname(join(out, name)), { recursive: true }); writeFileSync(join(out, name), body); };
  for (const [name, body] of Object.entries(files)) put(name, body); say(`sayfa ${kb(page.length)}, betik ${kb(files['oyun.js'].length)}, ${Object.keys(files).length - 2} veri dosyası ${kb(Object.entries(files).reduce((n, [name, b]) => n + (name.startsWith('veri/') ? b.length : 0), 0))}`);
  let browser = null; const missing = [];
  try {
    for (const level of ready ? LEVELS : []) {
      const name = `dunya-${level}.bin`; let body = given[name] || old[name], how = given[name] ? 'verilen klasörden' : 'kaynak aynı, eldeki kaldı';
      if (!body && packs) throw new Error(`${name} verilen klasörde yok ya da başka derlemenin: ${packs}`);
      if (!body) { try { browser ||= await launch(); } catch (e) { missing.push(name); say(`! ${name} pişirilemedi, tarayıcı yok: ${String(e.message).split('\n')[0]}`); continue; } const t = Date.now(); body = (await bake(browser, out, level)).file; how = `pişirildi, ${((Date.now() - t) / 1000).toFixed(0)} sn`; }
      put(name, body); files[name] = body; say(`${name} ${kb(body.length)} (${how})`);
    }
  } finally { await browser?.close(); }
  return { dir: out, files, missing };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? null : resolve(a[i + 1]); };
  const { dir, files, missing } = await prepareApp({ out: opt('out') || WWW, packs: opt('paket'), ready: !a.includes('--paketsiz'), again: a.includes('--yeniden'), magaza: a.includes('--magaza'), say: t => console.log('·', t) });
  console.log(`${dir}: ${Object.keys(files).length} dosya, ${kb(Object.values(files).reduce((n, b) => n + b.length, 0))}`); if (missing.length) console.log('Hazır dünya eksik: npm install --no-save playwright && npx playwright install chromium, sonra yeniden çalıştır.');
}
