// Telefona kurulabilir, imzalı APK üretir. Android Studio ve Gradle gerekmez; internet yalnız ilk seferde (çatı jar'ı için) gerekir.
// Kullanım: node tools/android/build-apk.mjs [--debug] [--magaza] [--out dosya.apk] [--www klasör]
//   --debug: bilgisayardaki Chrome'dan (chrome://inspect) incelenebilir sürüm.
//   --magaza: Google Play'in yapımı. Sınırsız para kapalıdır (deneme kaydında açıksa da kapanır), APK'nın yanına yüklenecek .aab da konur.
//     Bu yoldan çıkan pakette satış yoktur (Play Billing kitaplığı Google'ın deposundan iner); satışlısını Gradle yapar: docs/ANDROID.md "Mağaza paketi".
//   Oyunun dosyaları www/ klasöründen gelir (tools/app.mjs); kaynaktan burada yenilenir, gerekirse hazır dünya da pişer (Playwright ister).
//     --www verilirse o klasör olduğu gibi paketlenir; içinde bu kaynağa ait iki hazır dünya da olmalıdır, yoksa durur (yayın sürümünde bunu kullan).
//   --yanina: adı "Stepdown Deneme" olan ayrı uygulama; telefondaki asıl oyunun yanına kurulur, kaydına dokunmaz (asıl imza anahtarı elde yokken bunu ver).
//   Uzaktan güncelleme (docs/GUNCELLEME.md) ortam değişkenleriyle açılır: GUNCELLE=https://yayının/adresi/ (boş: kapalı), GUNCELLE_ANAHTAR=açık anahtarın dosyası
//     (varsayılan ~/.junior-freeride/guncelleme-acik.pem), GUNCELLE_KANAL (varsayılan deneme; --aab ile magaza).
// Araçlar: ANDROID_HOME altındaki SDK (build-tools + platform) varsa o; yoksa Ubuntu paketleri:
//   apt-get install aapt android-framework-res apksigner zipalign dalvik-exchange   (aapt paketi aapt2'yi de getirir)
// Anahtar: ~/.junior-freeride/debug.keystore, yoksa üretilir. Depoya KONMAZ. Aynı anahtarla imzalanan yeni sürüm eskisinin üstüne
//   kurulur; anahtar değişirse telefon önce eskisini kaldırmanı ister. Başka anahtar için ortam değişkenleri:
//   JF_KEYSTORE, JF_KEYSTORE_PASS, JF_KEY_ALIAS.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { LEVELS, prepareApp, readApp } from '../app.mjs';
import { ROOT, STORE_MARK, VERSION, sourceStamp } from '../build.mjs';
import { KABUK } from '../../src/core/guncelle.js';
import { buildNow, hostOf, listText, publicKey, serversOf, split } from '../guncelle/liste.mjs';
import { makeBundle } from './aab.mjs';
import { unzip } from './zip.mjs';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf('--' + name); return i < 0 ? null : args[i + 1]; };
const DEBUG = args.includes('--debug'), MAGAZA = args.includes('--magaza'), OUT = resolve(opt('out') || join(ROOT, `.preview/apk/${MAGAZA ? 'stepdown-magaza' : 'junior-freeride'}.apk`));
if (args.includes('--aab') && !MAGAZA) throw new Error('AAB yalnız mağazaya gider, orada sınırsız para olmaz: --aab yerine --magaza ver');
const AAB = MAGAZA && OUT.replace(/\.apk$/, '') + '.aab'; if (AAB && DEBUG) throw new Error('Mağaza paketi incelenebilir olamaz: --magaza ile --debug birlikte verilmez');

const APP = join(ROOT, 'android/app'), MAIN = join(APP, 'src/main');
const WORK = join(ROOT, '.preview/apk/ara'), work = (...p) => join(WORK, ...p);
const HOME = join(homedir(), '.junior-freeride');

/** Ubuntu'nun aapt2'si API 36'nın sıkıştırılmış kaynak tablosunu okuyamaz; kullandığımız bütün öznitelikler API 33 kaynaklarında var. */
const FRAMEWORK_RES = '/usr/share/android-framework-res/framework-res.apk';
/** Android 16 (API 36) sınıfları: derleme sırasında başvurulur, uygulamaya girmez. Maven Central'dan, Apache 2.0. */
const FRAMEWORK = 'android-all-16-robolectric-13921718-2.jar';
const FRAMEWORK_URL = 'https://repo1.maven.org/maven2/org/robolectric/android-all/16-robolectric-13921718-2/' + FRAMEWORK;

// Kimlik ve sürümler Gradle'la aynı yerden okunur
const gradle = readFileSync(join(APP, 'build.gradle'), 'utf8');
function fromGradle(pattern) {
  const found = pattern.exec(gradle); if (!found) throw new Error('app/build.gradle içinde bulunamadı: ' + pattern);
  return found[1];
}
const YANINA = args.includes('--yanina'), LABEL = YANINA ? 'Stepdown Deneme' : 'Stepdown'; if (YANINA && AAB) throw new Error('Deneme uygulaması mağazaya gitmez: --magaza ile --yanina birlikte verilmez');
const BASE = fromGradle(/applicationId = '([^']+)'/), ID = BASE + (YANINA ? '.deneme' : ''), MIN = +fromGradle(/minSdk = (\d+)/), TARGET = +fromGradle(/targetSdk = (\d+)/);
const [major, minor, patch] = VERSION.split('.').map(Number), CODE = major * 10000 + minor * 100 + patch;

/** Komutu çalıştırıp çıktısını döndürür. Java araçları hata akışına not da düşer: o akış yalnız komut başarısızsa yazdırılır. */
function run(tool, params, options = {}) {
  try { return execFileSync(tool, params.map(String), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64e6, ...options }); }
  catch (e) {
    console.error([e.stdout, e.stderr].join('\n').split('\n').filter(line => !line.startsWith('Picked up')).join('\n').trim());
    throw new Error(`Komut başarısız: ${tool} ${params[0]}`);
  }
}
const files = (dir, ext) => readdirSync(dir, { recursive: true }).map(f => join(dir, String(f))).filter(f => f.endsWith(ext));
const kb = size => (size / 1024).toFixed(0) + ' KB', step = text => console.log('·', text);

// --- Araçlar ---

/** Android SDK kuruluysa onun araçları, değilse null. */
function sdkTools() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT; if (!sdk) return null;
  const byVersion = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  const newest = (dir, pattern) => (existsSync(join(sdk, dir)) ? readdirSync(join(sdk, dir)) : []).filter(n => pattern.test(n)).sort(byVersion).pop();
  const tools = newest('build-tools', /^\d/), platform = newest('platforms', /^android-\d+(\.\d+)?$/);
  if (!tools || !platform || parseFloat(platform.slice('android-'.length)) < TARGET) return null;
  const tool = name => join(sdk, 'build-tools', tools, name), jar = join(sdk, 'platforms', platform, 'android.jar');
  return { aapt2: tool('aapt2'), zipalign: tool('zipalign'), apksigner: tool('apksigner'), d8: tool('d8'), jar, res: jar, from: `SDK ${tools}, ${platform}` };
}

function ubuntuTools() {
  const find = name => process.env.PATH.split(delimiter).map(dir => join(dir, name)).find(existsSync);
  const found = {
    aapt2: find('aapt2'), zipalign: find('zipalign'), apksigner: find('apksigner'), dx: find('dalvik-exchange') || find('dx'),
    res: existsSync(FRAMEWORK_RES) && FRAMEWORK_RES,
  };
  const lost = Object.keys(found).filter(k => !found[k]);
  if (lost.length) {
    throw new Error(`Eksik: ${lost.join(', ')}. Kur: apt-get install -y aapt android-framework-res apksigner zipalign dalvik-exchange`
      + ' (ya da Android SDK kurup ANDROID_HOME ver)');
  }
  return { ...found, jar: framework(), from: 'Ubuntu paketleri' };
}

/** Android sınıflarının jar'ı: ilk seferde indirilir, özeti denetlenir, ev dizininde saklanır. */
function framework() {
  const file = join(HOME, 'lib', FRAMEWORK), half = file + '.yarim'; if (existsSync(file)) return file;
  mkdirSync(dirname(file), { recursive: true }); step('Android sınıfları indiriliyor (200 MB, bir kez)');
  run('curl', ['-fsSL', '-o', half, FRAMEWORK_URL]);
  const want = run('curl', ['-fsSL', FRAMEWORK_URL + '.sha1']).trim().slice(0, 40);
  if (createHash('sha1').update(readFileSync(half)).digest('hex') !== want) { rmSync(half); throw new Error('İnen dosya bozuk: ' + FRAMEWORK); }
  renameSync(half, file); return file;
}

function keystore() {
  const { JF_KEYSTORE: own, JF_KEYSTORE_PASS: pass = 'android', JF_KEY_ALIAS: alias = 'junior' } = process.env;
  const file = own || join(HOME, 'debug.keystore'); if (existsSync(file)) return { file, pass, alias };
  if (own) throw new Error('Anahtar dosyası yok: ' + own);
  mkdirSync(HOME, { recursive: true }); step('Deneme anahtarı üretiliyor: ' + file);
  run('keytool', ['-genkeypair', '-keystore', file, '-storetype', 'PKCS12', '-storepass', pass, '-alias', alias,
    '-keyalg', 'RSA', '-keysize', 2048, '-validity', 10950, '-dname', 'CN=Junior Freeride Deneme']);
  return { file, pass, alias };
}

// --- Derle ---

const tools = sdkTools() || ubuntuTools(); console.log(`Stepdown ${VERSION} (${CODE}), araçlar: ${tools.from}`);
rmSync(WORK, { recursive: true, force: true });
for (const dir of ['assets/www', 'gen', 'classes', 'dex']) mkdirSync(work(dir), { recursive: true });
mkdirSync(dirname(OUT), { recursive: true });

const www = opt('www') ? readApp(resolve(opt('www'))) : (await prepareApp({ say: step, magaza: MAGAZA })).files, missing = LEVELS.filter(l => !www[`dunya-${l}.bin`]);
if (!www['index.html'].includes(`name="kaynak" content="${sourceStamp()}"`)) throw new Error('Klasördeki oyun eski: şimdiki kaynaktan üretilmemiş. Önce: npm run app');
if (www['index.html'].includes(STORE_MARK) !== MAGAZA) throw new Error(MAGAZA ? 'Klasördeki oyun deneme yapımı, sınırsız para açık gelirdi. Önce: npm run app -- --magaza' : 'Klasördeki oyun mağaza yapımı. Önce: npm run app');
if (missing.length) {
  const text = `Hazır dünya eksik ya da eski (${missing.join(', ')}): oyun dünyayı telefonda kurar, açılış iki kat uzun sürer. Önce: npm run app`;
  if (opt('www')) throw new Error(text); console.warn('! ' + text);
}
for (const [name, body] of Object.entries(www)) { mkdirSync(dirname(work('assets/www', name)), { recursive: true }); writeFileSync(work('assets/www', name), body); }
step(`oyun: ${Object.keys(www).length} dosya, ${kb(Object.values(www).reduce((n, b) => n + b.length, 0))}`);

// Uzaktan güncelleme: paketin kendi dosya listesi, yayın adresi ve açık anahtar (UpdateList.java okur). Adres yoksa dosya da yoktur, kabuk hiç bakmaz.
const extra = {}, UPDATE = hostOf(process.env.GUNCELLE), CHANNEL = process.env.GUNCELLE_KANAL || (AAB ? 'magaza' : 'deneme');
if (UPDATE) {
  const pem = process.env.GUNCELLE_ANAHTAR || join(HOME, 'guncelleme-acik.pem'); if (!existsSync(pem)) throw new Error(`Uzaktan güncellemenin açık anahtarı yok: ${pem} (node tools/guncelle/anahtar.mjs)`);
  extra['guncelle.txt'] = Buffer.from(listText({ channel: CHANNEL, version: VERSION, build: buildNow(), shell: KABUK, address: UPDATE, key: publicKey(readFileSync(pem)), servers: serversOf(www['oyun.js']), entries: split(www) }));
  writeFileSync(work('assets/guncelle.txt'), extra['guncelle.txt']); step(`uzaktan güncelleme: ${UPDATE}${CHANNEL}/`);
} else step('uzaktan güncelleme kapalı (GUNCELLE verilmedi)');

// Gradle paket adını kendisi ekler; burada elle eklenir
const manifest = readFileSync(join(MAIN, 'AndroidManifest.xml'), 'utf8').replace('<manifest ', `<manifest package="${BASE}" `).replaceAll('${applicationId}', ID);
writeFileSync(work('AndroidManifest.xml'), manifest);
const RES = YANINA ? work('res') : join(MAIN, 'res');
if (YANINA) { cpSync(join(MAIN, 'res'), RES, { recursive: true }); const f = join(RES, 'values/strings.xml'); writeFileSync(f, readFileSync(f, 'utf8').replace('>Stepdown<', `>${LABEL}<`)); }
run(tools.aapt2, ['compile', '--dir', RES, '-o', work('res.zip')]);
const link = ['-I', tools.res, '--manifest', work('AndroidManifest.xml'),
  '--min-sdk-version', MIN, '--target-sdk-version', TARGET, '--compile-sdk-version-code', TARGET, '--compile-sdk-version-name', '16',
  '--version-code', CODE, '--version-name', VERSION, ...(DEBUG ? ['--debug-mode'] : []), ...(YANINA ? ['--rename-manifest-package', ID] : []), work('res.zip')];
run(tools.aapt2, ['link', '-o', work('ham.apk'), '--java', work('gen'), '-A', work('assets'), '-0', '.bin', '-0', '.webp', '--emit-ids', work('kimlik.txt'), ...link]);
step('kaynaklar ve manifest');

run('javac', ['--release', 8, '-encoding', 'UTF-8', '-nowarn', '-Xlint:none', '-cp', tools.jar, '-d', work('classes'),
  ...files(work('gen'), '.java'), ...files(join(MAIN, 'java'), '.java')]);
if (tools.d8) run(tools.d8, ['--release', '--min-api', MIN, '--lib', tools.jar, '--output', work('dex'), ...files(work('classes'), '.class')]);
else run(tools.dx, ['--dex', `--min-sdk-version=${MIN}`, `--output=${work('dex/classes.dex')}`, work('classes')]);
run('jar', ['--update', '--no-manifest', '--file', work('ham.apk'), '-C', work('dex'), 'classes.dex']);
step('kod ' + kb(statSync(work('dex/classes.dex')).size));

// minSdk 24: v2 imzası yeter, v3 anahtar yenilemeye izin verir; v1 yalnız Android 6 ve öncesi içindi
const key = keystore();
run(tools.zipalign, ['-f', '-p', 4, work('ham.apk'), work('hizali.apk')]);
run(tools.apksigner, ['sign', '--ks', key.file, '--ks-pass', 'env:JF_PASS', '--ks-key-alias', key.alias, '--min-sdk-version', MIN,
  '--v1-signing-enabled', false, '--v2-signing-enabled', true, '--v3-signing-enabled', true, '--v4-signing-enabled', false,
  '--out', OUT, work('hizali.apk')], { env: { ...process.env, JF_PASS: key.pass } });
step('hizalandı ve imzalandı');

// --- Denetle ---

run(tools.zipalign, ['-c', '-p', 4, OUT]);
const signed = run(tools.apksigner, ['verify', '--verbose', '--print-certs', '--min-sdk-version', MIN, OUT]);
if (!/v2 scheme[^\n]*: true/.test(signed) || !/v3 scheme[^\n]*: true/.test(signed)) throw new Error('İmza doğrulanamadı');
for (const [name, body] of Object.entries(www)) if (!unzip(OUT, 'assets/www/' + name).equals(body)) throw new Error('Paketteki dosya derlenenle aynı değil: ' + name);
for (const [name, body] of Object.entries(extra)) if (!unzip(OUT, 'assets/' + name).equals(body)) throw new Error('Paketteki dosya derlenenle aynı değil: ' + name);

const badging = run(tools.aapt2, ['dump', 'badging', OUT]);
const expected = [`name='${ID}'`, `versionCode='${CODE}'`, `targetSdkVersion:'${TARGET}'`, `application-label:'${LABEL}'`,
  `launchable-activity: name='${BASE}.MainActivity'`];
for (const text of expected) if (!badging.includes(text)) throw new Error('Pakette eksik: ' + text);
const permissions = [...badging.matchAll(/uses-permission: name='([^']+)'/g)].map(m => m[1]).join();
if (permissions !== 'android.permission.INTERNET,android.permission.ACCESS_NETWORK_STATE,android.permission.VIBRATE,android.permission.RECORD_AUDIO,android.permission.MODIFY_AUDIO_SETTINGS') throw new Error('Beklenmeyen izin: ' + permissions);

if (AAB) {
  makeBundle({ run, work, aapt2: tools.aapt2, link: ['--stable-ids', work('kimlik.txt'), ...link], dex: readFileSync(work('dex/classes.dex')), assets: { ...extra, ...Object.fromEntries(Object.entries(www).map(([name, body]) => ['www/' + name, body])) }, key, apk: OUT, out: AAB });
  step('mağaza paketi ' + (statSync(AAB).size / 1024 / 1024).toFixed(2) + ' MB: ' + AAB);
}

rmSync(WORK, { recursive: true, force: true });
console.log(`
${OUT}
${(statSync(OUT).size / 1024 / 1024).toFixed(2)} MB, Android ${MIN}+ (API), hedef ${TARGET}, izinler: ${permissions}
sertifika SHA-256: ${/certificate SHA-256 digest: (\w+)/.exec(signed)?.[1]}`);
