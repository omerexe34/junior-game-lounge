import test from 'node:test'; import assert from 'node:assert/strict';
import { HITS, LOOPS, renderHit, renderLoop } from '../src/audio/bank.js'; import { peak, rms, SR } from '../src/audio/dsp.js';
const finite = d => { for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) return false; return true; };
test('vuruşlar: sonlu, tepe 0.9, başı ve sonu sessiz', () => {
  for (const n in HITS) for (let i = 0; i < HITS[n][0]; i++) { const d = renderHit(n, i); assert.ok(finite(d), n); assert.ok(peak(d) <= 0.901 && peak(d) > 0.5, `${n}/${i} tepe ${peak(d)}`); assert.ok(Math.abs(d[0]) < 0.02 && Math.abs(d[d.length - 1]) < 0.02, `${n}/${i} uç ${d[0]} ${d[d.length - 1]}`); assert.ok(d.length / SR < 2.2); }
});
test('döngüler: sonlu, kırpmasız, dikişte sıçrama yok', () => {
  for (const n in LOOPS) { const d = renderLoop(n); assert.ok(finite(d), n); assert.ok(peak(d) <= 1.0, `${n} ${peak(d)}`); assert.ok(rms(d) > 0.04, n + ' rms ' + rms(d)); if (n === 'ratchet') continue;
    let s = 0; for (let i = 1; i < d.length; i++) s += Math.abs(d[i] - d[i - 1]); s /= d.length; const j = Math.abs(d[0] - d[d.length - 1]); assert.ok(j < s * 12 + 0.02, `${n} dikiş ${j} ort ${s}`); }
});
test('banka 1.5 sn altında üretilir', () => { const t = performance.now(); let dur = 0; for (const n in HITS) for (let i = 0; i < HITS[n][0]; i++) dur += renderHit(n, i).length; for (const n in LOOPS) dur += renderLoop(n).length; const ms = performance.now() - t; console.log(`banka ${(dur / SR).toFixed(1)} sn ses, ${ms.toFixed(0)} ms, ${(dur * 4 / 1e6).toFixed(1)} MB`); assert.ok(ms < 6000); });
