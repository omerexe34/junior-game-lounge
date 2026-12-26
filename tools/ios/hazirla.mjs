// iPhone uygulamasının içine girecekleri hazırlar: www/ (tools/app.mjs) ve ios/Surum.xcconfig. Sonrası Xcode'un ya da .github/workflows/ios.yml'nin işidir.
// Kullanım: node tools/ios/hazirla.mjs [--paket klasör] [--paketsiz]     ortam: ONLINE=wss://sunucu, DERLEME=sayı (TestFlight her yüklemede büyüyen bir numara ister)
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, VERSION } from '../build.mjs';

const r = spawnSync(process.execPath, [join(ROOT, 'tools/app.mjs'), ...process.argv.slice(2)], { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1);
if (!process.argv.includes('--paketsiz')) for (const level of ['low', 'mid']) if (!existsSync(join(ROOT, `www/dunya-${level}.bin`))) console.warn(`! dunya-${level}.bin yok: oyun açılır ama şehri telefon kurar, ilk açılış uzun sürer`);
const [a, b, c] = VERSION.split('.').map(Number), code = a * 10000 + b * 100 + c; // Android'deki sürüm koduyla aynı hesap
const build = process.env.DERLEME ? `${code}.${process.env.DERLEME}` : code; writeFileSync(join(ROOT, 'ios/Surum.xcconfig'), `MARKETING_VERSION = ${VERSION}\nCURRENT_PROJECT_VERSION = ${build}\n`);
console.log(`ios/Surum.xcconfig: ${VERSION} (${build})`);
