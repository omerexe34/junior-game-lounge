// Bir sahne modülünü derleyip başsız Chromium'da ekran görüntüsünü alır.
// Kullanım: node tools/preview.mjs dev/x.js cikti.png [--size 960x600] [--views 3] [--timeout 120]
// Modül: export default async function ({ THREE, scene, camera, renderer, view, size }) {...}
//   'view' 0'dan başlar; --views N her görünüm için cikti-0.png, cikti-1.png ... üretir.
//   İsteğe bağlı dönüş: { render() {} } -> varsayılan renderer.render yerine çağrılır.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { LOADERS, workers } from './build.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [entry, out] = args;
const [w, h] = opt('size', '960x600').split('x').map(Number);
const views = +opt('views', 1), timeout = +opt('timeout', 180) * 1000;
const dir = mkdtempSync(join(tmpdir(), 'prev-'));
const boot = `
import * as THREE from 'three';
import run from ${JSON.stringify(resolve(entry))};
const view = window.__view, size = [${w}, ${h}];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(${w}, ${h}); document.body.appendChild(renderer.domElement);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(50, ${w}/${h}, 0.05, 2000);
try { const r = await run({ THREE, scene, camera, renderer, view, size });
  if (r && r.render) r.render(); else renderer.render(scene, camera);
  console.log('[info] draw calls', renderer.info.render.calls, 'tris', renderer.info.render.triangles);
  window.__done = true; } catch (e) { console.error(e.stack || e); window.__done = 'err'; }
`;
const res = await build({ stdin: { contents: boot, resolveDir: resolve('.'), loader: 'js' }, bundle: true, format: 'esm', write: false, logLevel: 'error', loader: LOADERS, plugins: [workers(false)] });
writeFileSync(join(dir, 'b.js'), res.outputFiles[0].text);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
let bad = false;
for (let v = 0; v < views; v++) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', m => console.log(`[v${v}]`, m.text())); page.on('pageerror', e => { bad = true; console.log(`[v${v}] HATA`, e.message); });
  writeFileSync(join(dir, `p${v}.html`), `<!DOCTYPE html><meta charset=utf8><style>body{margin:0;overflow:hidden}canvas{display:block}</style><body><script>window.__view=${v}</script><script type=module src=b.js></script>`);
  await page.goto(pathToFileURL(join(dir, `p${v}.html`)).href);
  await page.waitForFunction('window.__done', null, { timeout });
  if (await page.evaluate('window.__done') === 'err') bad = true;
  await page.screenshot({ path: views > 1 ? out.replace(/\.png$/, `-${v}.png`) : out, timeout });
  await page.close();
}
await browser.close(); rmSync(dir, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
