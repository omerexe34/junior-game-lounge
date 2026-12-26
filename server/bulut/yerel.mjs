import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Bulut sunucusunu bu bilgisayarda, Cloudflare'in kendi motorunda (workerd) açar. Elle: node server/bulut/yerel.mjs [kapı] [veritabanı klasörü]. Sınamalar: SUNUCU=bulut.
 * Önce bir kez: npm ci --prefix server/bulut
 */
const here = fileURLToPath(new URL('.', import.meta.url)), NEED = 'Önce: npm ci --prefix server/bulut', packed = {};
async function pack(test) {
  const { build } = await import('esbuild'); return packed[test] ||= (await build({ entryPoints: [here + 'src/isci.js'], bundle: true, write: false, format: 'esm', target: 'es2022', minifySyntax: true, external: ['cloudflare:*', 'node:*'], define: { __VERSION__: '"yerel"', __DENEME__: String(!!test) } })).outputFiles[0].text;
}
/** options: port, dir (yoksa geçici klasör), owner: sahibin anahtarının özeti, test: core.js seçenekleri; verilirse arka kapı açılır. -> { port, call(yol, ...değerler), restart() Cloudflare'in nesneyi taşıması gibi: bellek gider, depo kalır, stop() } */
export async function open({ port = 0, dir = '', test = null, owner = '' } = {}) {
  const { default: bin } = await import(new URL('./node_modules/workerd/lib/main.js', import.meta.url).href).catch(() => { throw new Error(NEED); });
  const workerd = bin.default ?? bin, own = mkdtempSync(join(tmpdir(), 'junior-bulut-')), depot = dir || join(own, 'depo'), q = JSON.stringify; mkdirSync(depot, { recursive: true }); writeFileSync(join(own, 'isci.js'), await pack(!!test));
  writeFileSync(join(own, 'ayar.capnp'), `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [(name = "main", worker = .main), (name = "depo", disk = (path = ${q(depot)}, writable = true)), (name = "internet", network = (allow = ["public"${test ? ', "private", "local"' : ''}], tlsOptions = (trustBrowserCas = true)))], sockets = [(name = "http", address = "127.0.0.1:0", http = (), service = "main")]);
const main :Workerd.Worker = (modules = [(name = "isci.js", esModule = embed "isci.js")], compatibilityDate = "2026-07-01", compatibilityFlags = ["nodejs_compat"], durableObjectStorage = (localDisk = "depo"),
  durableObjectNamespaces = [(className = "Sunucu", uniqueKey = "sunucu", enableSql = true)], bindings = [(name = "SUNUCU", durableObjectNamespace = "Sunucu"), (name = "DENEME", text = ${q(JSON.stringify(test || {}))}), (name = "YONET", text = ${q(owner)})]);
`);
  let child = null; const start = () => new Promise((ok, no) => {
    child = spawn(workerd, ['serve', join(own, 'ayar.capnp'), '--socket-addr', `http=127.0.0.1:${port}`, '--control-fd=3'], { stdio: ['ignore', 'inherit', 'inherit', 'pipe'] }); child.once('error', no); child.once('exit', c => c && no(new Error('workerd kapandı: ' + c)));
    child.stdio[3].on('data', d => { for (const l of String(d).split('\n')) if (l.includes('"listen"')) { port = JSON.parse(l).port; ok(); } });
  }), stop = () => new Promise(ok => { child.once('exit', ok); child.kill('SIGKILL'); }); const last = () => child.kill('SIGKILL'); process.once('exit', last); await start();
  return {
    get port() { return port; }, async restart() { await stop(); await start(); }, async stop() { process.off('exit', last); await stop(); rmSync(own, { recursive: true, force: true }); },
    async call(path, ...args) { const r = await (await fetch(`http://127.0.0.1:${port}/deneme`, { method: 'POST', body: JSON.stringify({ path, args }) })).json(); if ('error' in r) throw new Error(r.error); return r.value; },
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await open({ port: +process.argv[2] || 8787, dir: process.argv[3] || '' }); console.log(`Bulut sunucusu bu bilgisayarda: http://127.0.0.1:${s.port}`); }
