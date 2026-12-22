import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url'; import { build } from 'esbuild';
import { bankOrder, loadBank, workerSource } from '../src/audio/bank-load.js'; import { HITS, LOOPS, renderHit, renderLoop } from '../src/audio/bank.js';
/** İşçi kaynağını boş bir ortamda çalıştırır: dışarıdan bir ad kullanıyorsa burada patlar. */
function run(code, list) { const out = [], scope = { postMessage: m => out.push(m) }; vm.runInNewContext(code, { self: scope }); scope.onmessage({ data: list }); return out; }
const same = (a, b, n) => { assert.equal(a.length, b.length, n); for (let i = 0; i < a.length; i += 37) assert.ok(Math.abs(a[i] - b[i]) < 1e-6, `${n} ${i}`); };
const LIST = [['tik0', 'tik', 0], ['land2', 'land', 2], ['saz31', 'saz3', 1], ['marti1', 'marti', 1], ['cobble.a', 'cobble.a', -1], ['dirt', 'dirt', -1], ['ratchet', 'ratchet', -1]];

test('işçi kaynağı kendine yeter ve aynı sesi üretir', () => {
  const out = run(workerSource(), LIST); assert.equal(out.length, LIST.length + 1); assert.equal(out.at(-1), null); LIST.forEach(([k, n, i], j) => { assert.equal(out[j][0], k); same(out[j][1], i < 0 ? renderLoop(n) : renderHit(n, i), k); });
});
test('küçültülmüş yapıda da çalışır', async () => {
  const r = await build({ entryPoints: [fileURLToPath(new URL('../src/audio/bank-load.js', import.meta.url))], bundle: true, format: 'iife', globalName: 'Y', minify: true, write: false, target: 'es2021' });
  const box = {}; vm.runInNewContext(r.outputFiles[0].text + ';out.code = Y.workerSource();', { out: box }); const out = run(box.code, LIST.slice(0, 3)); assert.equal(out.length, 4); same(out[1][1], renderHit('land', 2), 'land2');
});
test('sıra: her ses bir kez, uzun döngüler en sonda', () => {
  const o = bankOrder(), n = Object.values(HITS).reduce((s, h) => s + h[0], 0) + Object.keys(LOOPS).length; assert.equal(o.length, n); assert.equal(new Set(o.map(q => q[0])).size, n); assert.deepEqual(o.slice(-2).map(q => q[0]), ['town', 'sea']); assert.equal(o[0][1], 'tik');
});
test('işçi açılamazsa kare kare burada üretilir, uzunlar molayı bekler', () => {
  const b = loadBank(); assert.equal(b.done, false); assert.equal(b.take('tik0'), null); b.step(1e9, false); assert.ok(b.take('tik0')); assert.equal(b.take('tik0'), null); assert.equal(b.done, false); assert.ok(b.left.every(q => q[2] < 0)); b.step(1e9, true); assert.equal(b.done, true); assert.ok(b.take('sea'));
});
