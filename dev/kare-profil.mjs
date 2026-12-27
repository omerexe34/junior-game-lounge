/**
 * Karenin işlemci zamanı kimde: kasabada otomatik sürüş (perf.mjs'inki), çizim komutları yutulur, tarayıcının örnekleyicisi açık. İki liste: işlevin kendisi ve altındakilerle birlikte.
 * Adlar okunsun diye küçültülmemiş derleme ister: node -e "import('./tools/build.mjs').then(async m => (await import('node:fs')).writeFileSync('x.html', await m.bundle({ minify: false })))"
 *   KARE=1200 HZ=144 node tools/play.mjs dev/kare-profil.mjs --size 844x390 --touch --q mid --url x.html
 */
export default async h => {
  const N = +process.env.KARE || 1200, HZ = +process.env.HZ || 144; await h.start(); await h.sim(0.6, { pedal: true });
  await h.eval(() => { const g = __game, gl = g.renderer.getContext(); g.missions?.skipTutorial?.(); for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[n] = () => {}; const e = gl.getExtension('WEBGL_multi_draw'); if (e) for (const n of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) e[n] = () => {}; });
  const run = n => h.page.evaluate(([n, HZ]) => { const g = __game, real = g.input.update; let t = 0; const S = g.world.spawn; g.ph.place(S.x, S.y, S.z, S.yaw || 0); g.cam.snap(g.P); g.input.update = dt => { real.call(g.input, dt); const s = g.input.state || g.input; s.pedal = 1; s.steer = Math.sin(t * 0.7) * 0.4; }; const a = performance.now(); for (let i = 0; i < n; i++) { g.frame(1 / HZ); t += 1 / HZ; } g.input.update = real; return performance.now() - a; }, [n, HZ]);
  await run(400); const c = await h.page.context().newCDPSession(h.page); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 200 }); await c.send('Profiler.start'); const ms = await run(N), { profile: p } = await c.send('Profiler.stop');
  const by = new Map(p.nodes.map(n => [n.id, n])), up = new Map(); for (const n of p.nodes) for (const k of n.children || []) up.set(k, n.id); const self = new Map(), all = new Map(), name = n => `${n.callFrame.functionName || 'adsız'}:${n.callFrame.lineNumber + 1}`, idle = new Set(['(idle)', '(program)', '(root)']); let sum = 0;
  p.samples.forEach((id, i) => { const n = by.get(id), d = p.timeDeltas[i] / 1000; if (idle.has(n.callFrame.functionName)) return; sum += d; self.set(name(n), (self.get(name(n)) || 0) + d); const seen = new Set(); for (let q = id; q; q = up.get(q)) { const k = name(by.get(q)); if (!seen.has(k)) { seen.add(k); all.set(k, (all.get(k) || 0) + d); } } });
  h.log('kare başına', (sum / N).toFixed(3), 'ms (duvar saati', (ms / N).toFixed(3) + ')'); for (const [t, M] of [['kendisi', self], ['altıyla', all]]) { h.log('--', t); for (const [k, v] of [...M].sort((a, b) => b[1] - a[1]).slice(0, 45)) h.log((v / N).toFixed(3).padStart(8), (v / sum * 100).toFixed(1).padStart(5) + '%', k); }
};
