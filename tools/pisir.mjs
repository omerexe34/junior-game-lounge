// Pişmiş dünya paketleri (src/world/pismis.js): derlenmiş sayfayı başsız tarayıcıda açar, kurduğu dünyayı kaydeder, sıkıştırıp sayfanın yanına dunya-low.bin ve dunya-mid.bin olarak yazar.
// Uygulama klasörü için tools/app.mjs bunu kendisi çağırır. Kullanım: node tools/pisir.mjs <sayfa.html ya da uygulama klasörü> [--out klasör] [--seviye low,mid] [--ayrinti (dizi dizi boylar)]
// Sıra önemlidir: önce tools/build.mjs, sonra bu. Paket sayfanın kaynak özetini (<meta name="kaynak">) taşır; sayfa yeniden derlenince eski paketi oyun kullanmaz, dünyayı kendisi kurar.
import { createRequire } from 'node:module'; import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url'; import { deflateSync } from 'node:zlib';
import { decode, encode } from '../src/core/paket.js'; import { GRAIN } from '../src/core/ground.js'; import { host, isFolder } from './host.mjs';

/**
 * Dizi başına denenecek paket ayarları (core/paket.js pack); en küçüğü seçilir. Yuvarlananlar yalnız çizilen şeylerdir: konum 0,5 mm'nin, doku yeri 1 mm'nin, renk 255'te 1'in altında oynar.
 * Çarpışma (yer.*) ve oyun verisi bit bit saklanır: paketten açılan dünya, hesaplanandan ayrı davranamaz. Seçenek işlevse parçanın ağacından satır boyunu okur.
 */
const EACH = [0, 1], FLAT = [0, 1, 4], RULES = [
  [/^arazi\.base$/, t => [{ s: 4, way: FLAT, row: t.W, mix: 1, step: 3 }]], [/^(arazi\.green|temas\.bare)$/, t => [{ way: FLAT, row: t.W }]], [/^temas\.dark$/, t => [{ way: FLAT, row: t.W, step: 3 }]],
  [/^arazi\.paint\.(soft|hard)$/, t => [{ s: 3, way: FLAT, row: t.nx, mix: 1, step: 3 }, { s: 3, way: FLAT, row: t.nx, step: 3 }]], [/^arazi\.paint\./, t => [{ way: FLAT, row: t.nx }]],
  [/^yaprak\./, { s: 4, way: FLAT, row: 1024, mix: 1, step: 3 }, { s: 4, way: FLAT, row: 1024, step: 3 }], [/^yer\.box$/, { s: 6, way: EACH }], [/^yer\.(top|skin)\.P$/, { s: 3, f: GRAIN, way: EACH }], [/^bitki\.stands\.\w+\.a$/, { s: 9, f: 1024, way: EACH }],
  [/^canli\.\w+\.points\.position$/, { s: 3, f: 1e4 / 3, way: EACH }], [/^canli\.\w+\.points\.uv$/, { s: 2, way: EACH }], [/^canli\.\w+\.points\./, { s: 4, way: EACH }],
  [/\.position$/, { s: 3, f: 1024, way: EACH }], [/\.uv$/, { s: 2, f: 512, way: EACH }], [/(\.|^)index$|^canli\.\w+\.levels\./, { way: 1 }, { s: 3, way: EACH }, { way: 2 }],
  [/\.(normal|soft|hard|lay|color|base)$/, { s: 4, way: EACH }], [/^esya\.(solid|leaves)\.data$/, { s: 4, way: 3 }], [/\.rec$/, { s: 8, f: -1, way: EACH }], [/./, { way: EACH }],
];
export const how = (name, path, tree = {}) => { const [, ...o] = RULES.find(r => r[0].test(name + '.' + path)); return typeof o[0] === 'function' ? o[0](tree) : o; };
const squeeze = u => deflateSync(u, { level: 6 }).length;

/** Kayıttan dosya: got { ad: ağaç }. Dönen: { file: baytlar, rows: [ad, dizi sayısı, ham, paketli, sıkışmış], detail: dizi dizi boylar }. */
export function wrap(got, stamp, level) {
  const rows = [], detail = [], parts = {}, packed = Object.entries(got).map(([name, tree]) => { let raw = 0, n = 0; return { name, u: encode(tree, path => how(name, path, tree), squeeze, (path, a, o, z) => { detail.push([name + '.' + path, a.byteLength, z, JSON.stringify(o)]); raw += a.byteLength; n++; }), raw, n }; }); let at = 0; const bodies = [];
  for (const { name, u, raw, n } of packed.sort((a, b) => b.u.length - a.u.length)) { const z = deflateSync(u, { level: 9 }); rows.push([name, n, raw, u.length, z.length]); parts[name] = [at, z.length, u.length]; at += z.length; bodies.push(z); } // en iri parça önce: iki açıcının yükü denk olsun
  const head = Buffer.from(JSON.stringify({ kaynak: stamp, seviye: level, parts })), start = Buffer.alloc(8); start.write('JFD1', 0, 'latin1'); start.writeUInt32LE(head.length, 4); return { file: Buffer.concat([start, head, ...bodies]), rows, detail };
}
/** Tek kademeyi pişirir. Dönen: wrap'inki ve stamp. */
export async function bake(browser, page, level) {
  const got = {}, server = await host(page, { answer: async (name, request) => {
    if (name === 'paket.js') return readFileSync(new URL('../src/core/paket.js', import.meta.url)); if (!name.startsWith('kayit/')) return name.startsWith('dunya-') ? null : undefined; const parts = []; for await (const c of request) parts.push(c); got[name.slice(6)] = decode(new Uint8Array(Buffer.concat(parts))).tree; return 'tamam';
  } });
  try {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), tab = await ctx.newPage(), bad = []; tab.on('pageerror', e => bad.push(e.message)); await tab.addInitScript(() => { window.__pisir = {}; });
    await tab.goto(server.url + '?q=' + level); await tab.waitForFunction('window.__game', null, { timeout: 280000 }); if (bad.length) throw new Error(`sayfa hata verdi: ${bad[0]}`);
    const stamp = await tab.evaluate(async () => { const { encode } = await import('/paket.js'); for (const k in __pisir) await fetch('/kayit/' + k, { method: 'POST', body: encode(__pisir[k]) }); return document.querySelector('meta[name=kaynak]')?.content; }); await ctx.close(); if (!stamp) throw new Error('sayfada <meta name="kaynak"> yok: tools/build.mjs ile derlenmemiş');
    return { stamp, ...wrap(got, stamp, level) };
  } finally { server.close(); }
}
/** Sayfanın kendi derlemesine ait paketler: { 'dunya-low.bin': baytlar }. stale: yanında duran ama başka derlemeye ait dosyaların adları. */
export function packsOf(html, dir) {
  const stamp = /<meta name="kaynak" content="(\w+)"/.exec(html.subarray(0, 8000).toString('latin1'))?.[1], packs = {}, stale = [];
  for (const level of ['low', 'mid']) { const name = `dunya-${level}.bin`, file = join(dir, name); if (!existsSync(file)) continue; const b = readFileSync(file), head = JSON.parse(b.toString('latin1', 8, 8 + b.readUInt32LE(4))); if (head.kaynak === stamp && head.seviye === level) packs[name] = b; else stale.push(name); }
  return { packs, stale };
}
export const launch = () => createRequire(import.meta.url)('playwright').chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; }, page = a[0] && !a[0].startsWith('--') ? resolve(a[0]) : null; if (!page) { console.error('Kullanım: node tools/pisir.mjs <sayfa.html> [--out klasör] [--seviye low,mid]'); process.exit(1); }
  const out = resolve(opt('out', isFolder(page) ? page : dirname(page))), kb = n => (n / 1024).toFixed(0).padStart(7), browser = await launch(); mkdirSync(out, { recursive: true });
  try {
    for (const level of opt('seviye', 'low,mid').split(',')) {
      const t = Date.now(), { file, stamp, rows, detail } = await bake(browser, page, level), to = join(out, `dunya-${level}.bin`); writeFileSync(to, file); console.log(`${to} ${kb(file.length).trim()} KB · kaynak ${stamp} · ${((Date.now() - t) / 1000).toFixed(1)} sn\n  parça                dizi  ham KB  paket KB  sıkı KB`); for (const [n, k, r, p, z] of rows) console.log('  ' + n.padEnd(20) + String(k).padStart(5) + kb(r) + kb(p) + '  ' + kb(z));
      if (a.includes('--ayrinti')) { const sum = new Map(); for (const [path, r, z, o] of detail) { const k = path.replace(/\.\d+(?=\.|$)/g, '.#') + ' ' + o, s = sum.get(k) || sum.set(k, [0, 0]).get(k); s[0] += r; s[1] += z; } for (const [k, [r, z]] of [...sum].sort((x, y) => y[1][1] - x[1][1]).slice(0, 40)) console.log('   ', kb(r), kb(z), k); }
    }
  } finally { await browser.close(); }
}
