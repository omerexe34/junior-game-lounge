// İşçi paketi (world/crew-worker.js) tarayıcıdaki işçi gibi boş bir ortamda çalıştırılır: eşya sürüsü ana iş parçacığındakiyle bayt bayt aynı çıkmalıdır.
import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { build } from 'esbuild'; import { Matrix4 } from 'three';
import { ROOT, workers } from '../tools/build.mjs'; import { gatherKit, jobBuffers, kitBuffers, kitJob } from '../src/world/kit-gather.js'; import { FIELDS } from '../src/world/swarm-build.js'; import { Sculpt, compose } from '../src/world/kit-sculpt.js'; import { PROPS } from '../src/world/kit-props.js';

const bytes = v => Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64'), plain = v => (ArrayBuffer.isView(v) ? bytes(v) : JSON.stringify(v));
test('eşya sürüsü işçide ve ana iş parçacığında aynı', async () => {
  const code = (await build({ stdin: { contents: "import kod from './src/world/crew-worker.js?isci'; globalThis.kod = kod;", resolveDir: ROOT }, bundle: true, write: false, format: 'iife', logLevel: 'error', plugins: [workers(true)] })).outputFiles[0].text; const box = {}; box.globalThis = box; vm.runInNewContext(code, box);
  assert.ok(box.kod.length < 260e3, 'işçi kodu büyüdü (three bütünüyle mi girdi?): ' + box.kod.length); const sent = [], self = { postMessage: (r, move) => sent.push([r, move]) }; vm.runInNewContext(box.kod, { self, TextDecoder, performance }); assert.equal(sent.pop()[0], 'hazir');
  const T = Object.keys(PROPS), props = Array.from({ length: T.length * 3 }, (_, i) => ({ type: T[i % T.length], color: ['#c8302a', '#ffffff', '#2c2e33'][i % 3], matrix: compose(new Matrix4(), (i * 37) % 210 - 100, i % 5, (i * 53) % 190 - 90, i, 0, 0, 0.8 + (i % 4) * 0.1) })), S = new Sculpt();
  for (let i = 0; i < 40; i++) S.brush('#9a5b2c').beam(i * 2, 0, 0, i * 2, 1, 3, 0.04 + (i % 7) * 0.02); const trims = [S.bufs.fx];
  for (const low of [false, true]) {
    const o = { props, trims, low, lodK: low ? 0.65 : 0.85, px: 0.004 }, a = gatherKit(kitJob(o)), job = kitJob(o); self.onmessage({ data: { name: 'esya', job: structuredClone(job, { transfer: jobBuffers(job) }) } }); const [b, move] = sent.pop();
    assert.equal(new Set(move).size, move.length); assert.equal(kitBuffers(b).length, move.length); assert.equal(bytes(b.ids), bytes(a.ids)); for (const k of ['solid', 'leaves']) for (const f of FIELDS) assert.ok(plain(b[k][f]) === plain(a[k][f]), k + '.' + f + ' farklı'); assert.ok(a.solid.n > 100 && a.leaves.n > 10);
  }
});
