import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url'; import { build } from 'esbuild';
import { bankOrder, loadBank, workerSource } from '../src/audio/bank-load.js'; import { openPack } from '../src/audio/ornek.js'; import { peak, rms } from '../src/audio/dsp.js'; import { readFileSync } from 'node:fs'; import { HITS, LOOPS, renderHit, renderLoop } from '../src/audio/bank.js';
/** İşçi kaynağını boş bir ortamda çalıştırır: dışarıdan bir ad kullanıyorsa burada patlar. */
function run(code, list, pack = null) { const out = [], scope = { postMessage: m => out.push(m) }; vm.runInNewContext(code, { self: scope }); scope.onmessage({ data: { list, pack } }); return out; }
const same = (a, b, n) => { assert.equal(a.length, b.length, n); for (let i = 0; i < a.length; i += 37) assert.ok(Math.abs(a[i] - b[i]) < 1e-6, `${n} ${i}`); };
const LIST = [['tik0', 'tik', 0], ['land2', 'land', 2], ['saz31', 'saz3', 1], ['marti1', 'marti', 1], ['cobble.a', 'cobble.a', -1], ['dirt', 'dirt', -1], ['gravel', 'gravel', -1]];

test('işçi kaynağı kendine yeter ve aynı sesi üretir', () => {
  const out = run(workerSource(), LIST); assert.equal(out.length, LIST.length + 1); assert.equal(out.at(-1), null); LIST.forEach(([k, n, i], j) => { assert.equal(out[j][0], k); same(out[j][1], i < 0 ? renderLoop(n) : renderHit(n, i), k); });
});
test('küçültülmüş yapıda da çalışır', async () => {
  const r = await build({ entryPoints: [fileURLToPath(new URL('../src/audio/bank-load.js', import.meta.url))], bundle: true, loader: { '.bin': 'base64' }, format: 'iife', globalName: 'Y', minify: true, write: false, target: 'es2021' });
  const box = {}; vm.runInNewContext(r.outputFiles[0].text + ';out.code = Y.workerSource();', { out: box }); const out = run(box.code, LIST.slice(0, 3)); assert.equal(out.length, 4); same(out[1][1], renderHit('land', 2), 'land2');
});
test('gerçek kayıtlar: paket açılır, adları ve varyantları bankanınkiyle aynıdır, işçi onları verir', () => {
  const raw = readFileSync(new URL('../assets/ses.bin', import.meta.url)), P = openPack(raw), keys = new Set(bankOrder().map(q => q[0])); assert.ok(raw.length < 900 * 1024); for (const k of P.names()) assert.ok(keys.has(k), k + ' bankada yok');
  for (const [k, n, i] of bankOrder()) if (P.has(k)) { const d = P.get(k), hit = i >= 0; assert.ok(d.every(Number.isFinite), k); assert.ok(peak(d) > 0.2 && peak(d) <= 1.02, `${k} tepe ${peak(d)}`); if (hit) { assert.ok(Math.abs(d[0]) < 0.05 && Math.abs(d.at(-1)) < 0.02, k); let at = 0; while (Math.abs(d[at]) < peak(d) * 0.25) at++; if (!/psss|chain|takir/.test(n)) assert.ok(at / 32000 < 0.012, `${k} geç başlıyor ${at / 32} ms`); } else assert.ok(Math.abs(rms(d) - 0.165) < 0.03, `${k} rms ${rms(d)}`), assert.ok(Math.abs(d[0] - d.at(-1)) < 1.5 * d.slice(1).map((x, j) => Math.abs(x - d[j])).sort()[Math.floor(d.length * 0.99)], `${k} dikişte çıtlıyor`); }
  for (const n in HITS) { const v = Array.from({ length: HITS[n][0] }, (_, i) => P.has(n + i)); if (n !== 'saz' && v.some(Boolean)) assert.ok(v.every(Boolean), n + ' yarım'); }
  const out = run(workerSource(), [['tac0', 'tac', 0], ['tik0', 'tik', 0]], raw); same(out[0][1], P.get('tac0'), 'tac0'); same(out[1][1], renderHit('tik', 0), 'tik0');
});
test('sıra: her ses bir kez, uzun döngüler en sonda', () => {
  const o = bankOrder(), n = Object.values(HITS).reduce((s, h) => s + h[0], 0) + Object.keys(LOOPS).length; assert.equal(o.length, n); assert.equal(new Set(o.map(q => q[0])).size, n); assert.deepEqual(o.slice(-2).map(q => q[0]), ['town', 'sea']); assert.equal(o[0][1], 'tik');
});
test('işçi açılamazsa kare kare burada üretilir, uzunlar molayı bekler', () => {
  const b = loadBank(); assert.equal(b.done, false); assert.equal(b.take('tik0'), null); b.step(1e9, false); assert.ok(b.take('tik0')); assert.equal(b.take('tik0'), null); assert.equal(b.done, false); assert.ok(b.left.every(q => q[2] < 0)); b.step(1e9, true); assert.equal(b.done, true); assert.ok(b.take('sea'));
});
