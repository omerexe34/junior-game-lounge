// iPhone kabuğunun Swift'ini Mac olmadan denetler: gerçek Swift derleyicisi (WebAssembly'ye derlenmişi, npm'den) bütün dosyaların sözdizimine ve türlerine bakar. Apple'ın çatıları yerine
// tools/ios/apple.swift içindeki imzalar kullanılır; bu yüzden "tamam" demek Xcode'un da kabul edeceği anlamına gelmez, ama yazım, tür ve eksik işlev hataları burada yakalanır.
// Telefona dokunmayan dosyalar (GamePack, PageCall) ayrıca çalıştırılıp sınanır: tools/ios/sinama.swift.
// Kullanım: node tools/ios/denetle.mjs [--arac klasör]
//   Araç bir kez kurulur (450 MB, depoya konmaz): mkdir -p ~/.stepdown-swift && cd ~/.stepdown-swift && npm init -y && npm i --ignore-scripts @swiftbrowser/wasm-compiler @swiftbrowser/wasm-sdk @swiftbrowser/wasm-sdk-foundation @swiftbrowser/wasm-sdk-icu
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../build.mjs';

const at = process.argv.indexOf('--arac'), HOME = at > 0 ? resolve(process.argv[at + 1]) : join(homedir(), '.stepdown-swift'), PACKS = join(HOME, 'node_modules/@swiftbrowser'), SDK = join(HOME, 'sdk'), SRC = join(ROOT, 'ios/JuniorFreeride');
if (!existsSync(join(PACKS, 'wasm-compiler'))) { console.error('Swift derleyicisi yok: ' + HOME + '\nKurmak için bu dosyanın başındaki komuta bak.'); process.exit(2); }
if (!existsSync(SDK)) for (const p of readdirSync(PACKS).filter(n => n.startsWith('wasm-sdk'))) cpSync(join(PACKS, p, 'wasm32-unknown-wasip1'), SDK, { recursive: true });

const from = f => import(pathToFileURL(join(PACKS, 'wasm-compiler/dist', f))), [{ compile }, { dataObject }, { wasiHost, runWasiCommand }, { toolFile }] = await Promise.all(['compile.js', 'object.js', 'node/wasi-host.js', 'node/tools.js'].map(from));
const work = mkdtempSync(join(tmpdir(), 'ios-denetim-')), TOOLS = join(PACKS, 'wasm-tools');
/** Klasördeki bütün .swift dosyaları, Xcode projesindeki dil kipiyle. out: çalıştırılacak dosya da üretilir. Dönen: hata var mı. */
async function swiftc(name, dir, out) {
  const host = wasiHost({ tools: { 'swift-frontend': toolFile(TOOLS, 'swift-frontend'), 'wasm-ld': toolFile(TOOLS, 'wasm-ld') }, mounts: { '/sdk': SDK, '/work': work, '/src': dir }, sdkRoot: '/sdk', moduleCacheDir: join(HOME, 'cache') });
  writeFileSync(join(work, 'icu.o'), dataObject('icudt76_dat', new Uint8Array(16))); // dil verisi (30 MB) gerekmez, yalnız adı aranır
  const r = await compile(host, { moduleName: 'Stepdown', sources: readdirSync(dir).map(f => '/src/' + f), objectDir: '/work', wholeModule: true, frontendFlags: ['-swift-version', '5'], ...(out && { output: '/work/' + out, objects: ['/work/icu.o'] }) });
  console.log(`${r.ok ? 'tamam' : 'HATA '} ${name}`); if (r.output.trim()) console.log(r.output.replaceAll('/src/', '').trim()); return !r.ok;
}
let failed = false;
try {
  const all = join(work, 'kabuk'); mkdirSync(all); // satır sayısı değişmez: hatanın yeri doğru yazılır
  for (const f of readdirSync(SRC).filter(n => n.endsWith('.swift'))) writeFileSync(join(all, f), readFileSync(join(SRC, f), 'utf8').replace(/^import (?!Foundation$)\w+$/gm, 'import Foundation').replace(/@objc\([\w:]+\)/g, '').replaceAll('options: .atomic', 'options: []'));
  cpSync(join(ROOT, 'tools/ios/apple.swift'), join(all, 'apple.swift')); failed = await swiftc('türler', all);

  const pure = join(work, 'saf'); mkdirSync(pure); for (const f of ['GamePack.swift', 'PageCall.swift']) cpSync(join(SRC, f), join(pure, f)); cpSync(join(ROOT, 'tools/ios/sinama.swift'), join(pure, 'main.swift'));
  if (await swiftc('sınama derlendi', pure, 'sinama.wasm')) failed = true;
  else { const r = await runWasiCommand({ module: await WebAssembly.compile(readFileSync(join(work, 'sinama.wasm'))), args: ['sinama'], mounts: {} }); console.log(r.output.trim()); if (r.exitCode) failed = true; }
} finally { rmSync(work, { recursive: true, force: true }); }
process.exit(failed ? 1 : 0);
