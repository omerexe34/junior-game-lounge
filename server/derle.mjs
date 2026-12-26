/**
 * Sunucuyu tek dosyaya paketler, kur.sh'in içine koyar: server/paket/junior-kur.sh. VDS'ye yalnız bu dosya gider; kurmak da yenilemek de onu çalıştırmaktır.
 *   node server/derle.mjs [çıktı klasörü]
 */
import { createHash } from 'node:crypto'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { gzipSync } from 'node:zlib'; import { build } from 'esbuild';

const here = fileURLToPath(new URL('.', import.meta.url)), out = process.argv[2] || join(here, 'paket'), MARK = 'BURAYA_SUNUCU_GELIR'; mkdirSync(out, { recursive: true });
/** Adlar kısaltılmaz: sunucunun kayıtlarındaki hata satırları okunabilsin. ws'nin isteğe bağlı eklentileri dışarıda kalır, yokluklarında kendi yolunu kullanır. */
const pack = version => build({ entryPoints: [join(here, 'src/main.js')], bundle: true, write: false, platform: 'node', target: 'node22', format: 'cjs', minifyWhitespace: true, minifySyntax: true, charset: 'utf8', legalComments: 'eof', external: ['bufferutil', 'utf-8-validate'], define: { __VERSION__: JSON.stringify(version) }, logLevel: 'warning' }).then(r => r.outputFiles[0].contents);
const version = new Date().toISOString().slice(0, 10).replaceAll('-', '.') + '-' + createHash('sha256').update(await pack('')).digest('hex').slice(0, 6), code = await pack(version), script = readFileSync(join(here, 'kur.sh'), 'utf8'); if (!script.includes(MARK)) throw new Error('kur.sh içinde sunucunun yeri yok');
writeFileSync(join(out, 'sunucu.cjs'), code); const full = script.replace(MARK, () => gzipSync(code, { level: 9 }).toString('base64').replace(/.{100}/g, '$&\n')); writeFileSync(join(out, 'junior-kur.sh'), full, { mode: 0o755 });
console.log(`sürüm ${version}: sunucu ${(code.length / 1024).toFixed(0)} KB, kurulum dosyası ${(full.length / 1024).toFixed(0)} KB -> ${join(out, 'junior-kur.sh')}`);
