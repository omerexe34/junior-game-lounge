/** Transfer becerisi gerçek kasabada: dudakta zıplamayı bilen ama eli şaşan sürücü (feel-lab.mjs aimed) her yardım düzeyinde ustalaştıkça daha çok transfer yapar; daha yükseğe uçmaz (o beceri.test.mjs'te). Uzun ölçüm: STEP=1 TRY=3. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld } from './feel-world.mjs'; import { createLab } from './feel-lab.mjs';
const W = makeWorld(), lab = createLab(W), step = +process.env.STEP || 2, TRY = +process.env.TRY || 2, T = W.world.transfers.filter(t => !t.feat).filter((t, i) => i % step === 0);
const rate = (level, k) => { let ok = 0, n = 0; for (const t of T) { const r = lab.aimed(t, level, TRY, { skill: { transfer: k } }); ok += r.ok; n += r.n; } return ok / n; };
for (const [level, up, most] of [['kolay', 0.03, 0.97], ['normal', 0.1, 0.97], ['pro', 0.12, 0.9]]) test(`${level}: transfer ustası daha çok merdivene konar, yine de kaçırabilir`, () => {
  const Q = [0, 3, 5].map(k => rate(level, k)); console.log(`# transfer ${level}, 0/3/5. basamak: %${Q.map(q => Math.round(q * 100)).join('/')}`);
  assert.ok(Q[2] > Q[0] + up && Q[1] >= Q[0] + (level === 'kolay' ? 0 : up * 0.4), String(Q)); assert.ok(Q[2] >= Q[1] - 0.02 && Q[2] < most + 0.03, String(Q));
});
