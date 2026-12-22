// Başarım ölçüsü. node tools/play.mjs tools/perf.mjs --size 844x390 --touch --q mid [--throttle 4]
// Sabit bakışlarda çizim/üçgen ve yazılım ekran kartında kare süresi (yalnız kıyas içindir, telefondaki süre değildir);
// ardından kasabada otomatik bir sürüşte kare başına JS süresi, çizim komutu süresi ve üretilen çöp.
const SPOTS = [ // ad, x, y, z, yön, ek bakış
  ['dogus', null], ['dukkan', 'shop'], ['liman', 'harbor'], ['park', 'park'], ['zirve', 'summit'], ['kahve', 'cafe'],
];
export default async h => {
  await h.start(); await h.sim(0.6, { pedal: true });
  const views = await h.page.evaluate(async spots => {
    const g = __game, W = g.world, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), list = [];
    for (const [n, k] of spots) { const p = k ? W.places[k] : W.spawn; if (p) list.push([n, [p.x, p.y, p.z, p.yaw || 0]]); }
    for (const i of [2, 8, 14, 20]) { const t = W.transfers[i % W.transfers.length].from; list.push(['transfer' + i, [t.x, t.y, t.z, t.yaw]]); }
    for (const r of W.races.slice(-2)) { const t = r.points[Math.floor(r.points.length / 2)]; list.push(['yaris-' + r.id, [t.x, t.y, t.z, t.yaw]]); }
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), out = [];
    for (const [n, p] of list) {
      g.ph.place(...p); g.cam.snap(g.P); g.sim(0.4); R.info.autoReset = false; let best = 1e9, calls = 0, tris = 0; g.frame(1 / 60); sync();
      for (let i = 0; i < 4; i++) { R.info.reset(); const t = performance.now(); g.frame(1 / 60); sync(); best = Math.min(best, performance.now() - t); calls = Math.max(calls, R.info.render.calls); tris = Math.max(tris, R.info.render.triangles); }
      R.info.autoReset = true; out.push([n, calls, tris, +best.toFixed(1)]); await new Promise(r => setTimeout(r));
    }
    return out;
  }, SPOTS);
  h.log('bakış            çizim   üçgen    ms(yazılım GPU)'); for (const [n, c, t, m] of views) h.log(n.padEnd(16), String(c).padStart(5), String(t).padStart(8), String(m).padStart(8));
  const mx = i => Math.max(...views.map(v => v[i])), av = i => views.reduce((a, v) => a + v[i], 0) / views.length;
  h.log('en çok / ort', mx(1), '/', av(1).toFixed(0), ' ', mx(2), '/', av(2).toFixed(0), ' ', mx(3), '/', av(3).toFixed(1));
  const js = await h.page.evaluate(() => { // kasabada kavisli sürüş; çizim komutları gönderilir ama ekran kartı beklenmez
    const g = __game, sp = g.world.spawn, R = g.renderer, real = g.input.update, rr = R.render, F = [], D = []; g.ph.place(sp.x, sp.y, sp.z, sp.yaw); g.cam.snap(g.P); let t = 0, d = 0;
    g.input.update = () => Object.assign(g.input.state, { steer: Math.sin(t * 0.7) * 0.5, pitch: 0, moveY: 0, pedal: true, brake: 0, jump: t % 3 > 2.8, press: false, manual: false, trick: null, run: false });
    R.render = (...a) => { const q = performance.now(); rr.apply(R, a); d += performance.now() - q; }; globalThis.gc?.(); const m0 = performance.memory.usedJSHeapSize; let peak = 0, garbage = 0, prev = m0;
    for (let i = 0; i < 600; i++) { d = 0; const a = performance.now(); g.frame(1 / 60); const all = performance.now() - a; t += 1 / 60; if (i > 20) { F.push(all - d); D.push(d); } const m = performance.memory.usedJSHeapSize; if (m > prev) garbage += m - prev; prev = m; peak = Math.max(peak, m); }
    R.render = rr; g.input.update = real; const st = a => { a.sort((x, y) => x - y); const q = k => a[Math.floor(a.length * k)].toFixed(2); return `ort ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2)} p50 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} en çok ${a[a.length - 1].toFixed(2)}`; };
    return { oyun: st(F), cizim: st(D), cop: (garbage / 600 / 1024).toFixed(0) + ' KB/kare', yigin: (peak / 1e6).toFixed(0) + ' MB', program: R.info.programs.length, geo: R.info.memory.geometries, doku: R.info.memory.textures };
  });
  h.log('JS oyun  (ms)', js.oyun); h.log('JS çizim (ms)', js.cizim); h.log('çöp', js.cop, '· yığın', js.yigin, '· program', js.program, '· geometri', js.geo, '· doku', js.doku);
};
