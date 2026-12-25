// Titreşim: elin duyduğu, ortak basamak sayacının (stair-beat.js) ve inişin enerjisinin kendisidir. Köprünün yerine çağrıları yazan sahte bir motor.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createHaptics } from '../src/ui/haptics.js'; import { createBus } from '../src/core/events.js'; import { accent, clearBeats, countBeats } from '../src/game/stair-beat.js';
const LEAD = 25;
/** v hızıyla sn boyunca iner. calls: [ms, desen]; beats: vuruşların gerçek anı ve sırası. */
function descend(v, sec) {
  const bus = createBus(), calls = [], beats = [], S = { on: true, step: 0, rate: 0, t: 0 }; let now = 0; clearBeats(S); const H = createHaptics({ bus, buzz: p => calls.push([now, p]) }); bus.emit('stairs', { phase: 'in', v, stair: S }); let last = -1;
  for (; now < sec * 1000; now += 1000 / 60) { S.t += 1 / 60; S.step += v / 0.34 / 60; S.rate += (v / 0.34 - S.rate) * 0.15; countBeats(S, v); if (S.last !== last) beats.push([now, last = S.last]); H.update(S.rate, v, now); } S.on = false; H.update(0, v, now); return { calls, beats };
}
test('merdivende titreşim ortak vuruşlardadır, gücü onlarınkidir; zayıflar atlanır, motor aralıksız dönmez', () => {
  for (const v of [5, 8, 11]) {
    const { calls, beats } = descend(v, 3); if (process.env.DBG) console.log(v, calls.map(c => c[0].toFixed(0) + ':' + c[1]).join(' | ')); assert.ok(calls.length < 10, `${calls.length} çağrı`); assert.equal(calls.at(-1)[1], 0, 'basamak bitince susar'); const hits = []; let busy = 0, all = 0;
    for (let c = 0; c < calls.length - 1; c++) { const [t0, p] = calls[c]; if (p.length < 4 || p[0]) continue; let t = t0 + p[1] + LEAD; for (let i = 2; i < p.length; i += 2) { if (t < calls[c + 1][0]) hits.push([t, p[i]]); busy += p[i]; all += p[i] + (p[i + 1] || 60); assert.ok(p[i] >= 15 && p[i] <= 36, `vuruş ${p[i]} ms`); if (p[i + 1]) assert.ok(p[i + 1] >= 55, `ara ${p[i + 1]} ms`); t += p[i] + (p[i + 1] || 0); } }
    assert.ok(hits.length > 12, `${hits.length} vuruş`); for (const [t, on] of hits.slice(3)) { const b = beats.reduce((a, q) => (Math.abs(q[0] - t) < Math.abs(a[0] - t) ? q : a)); assert.ok(Math.abs(b[0] - t) < 26, `${v} m/s: titreşim vuruştan ${(b[0] - t).toFixed(0)} ms uzakta`); assert.ok(accent(b[1]) > 0.6, 'zayıf vuruş titremez'); assert.ok(on); }
    assert.ok(busy / all < 0.3, `motor zamanın %${(100 * busy / all).toFixed(0)}'inde dönüyor`); const w = hits.map(h => h[1]); assert.ok(Math.max(...w) - Math.min(...w) >= 6, 'hepsi aynı güçte');
  }
});
test('iniş düşüşün enerjisi kadar uzundur; duvar bir kez, kayma kesik kesik, kaza ardışık vurur', () => {
  const one = (k, e) => { const bus = createBus(), out = [], H = createHaptics({ bus, buzz: p => out.push(p) }); bus.emit(k, e); H.update(0, 8, 0); return out[0]; }, fall = h => one('land', { quality: 'clean', airTime: 0.6, impact: Math.sqrt(24 * h), score: 0 });
  assert.ok(fall(0.8) > 20 && fall(0.8) < 34); assert.ok(fall(3) > fall(0.8) * 2.2, `${fall(0.8)} / ${fall(3)} ms`); assert.ok(fall(1.5) > 34, 'orta iniş kısa tıktan uzun'); const s = one('skid', {}); assert.ok(s.length > 4 && Math.max(...s.filter((x, i) => i % 2 === 0)) < 16); const c = one('crash', {}); assert.ok(c[0] > 55 && c.length >= 5 && c[2] < c[0]);
  const bus = createBus(), out = [], H = createHaptics({ bus, buzz: p => out.push(p) }); H.update(0, 8, 990); for (let t = 0; t < 240; t += 1000 / 60) { bus.emit('bump', { impact: 5 }); H.update(0, 8, 1000 + t); } assert.equal(out.length, 1, 'duvara sürtünürken aralıksız titremez');
});
