// Başarım ölçüsü. node tools/play.mjs tools/perf.mjs --size 844x390 --touch --q mid [--throttle 4]
// Sabit bakışlarda çizim/üçgen ve yazılım ekran kartında kare süresi (yalnız kıyas içindir, telefondaki süre değildir);
// ardından kasabada otomatik bir sürüşte kare başına JS süresi, çizim komutu süresi ve üretilen çöp. JS süreleri iş parçacığının işlemci
// zamanıdır (tools/cpu-time.mjs): makine doluyken de kıyaslanabilir. --url eski.html ile eski bir derleme de ölçülür.
// --only view: yalnız bakışlar · --only js: yalnız JS süreleri (bir dakikadan kısa sürer).
// "sürücü" sütunu: çoklu çizim (BatchedMesh) Android'de öykünülür, her parçası sürücüye ayrı bir çizim olarak gider; gerçek sayı budur.
import { markFrames, summary, traced } from './cpu-time.mjs';
const SPOTS = [ // ad, x, y, z, yön, ek bakış
  ['dogus', null], ['dukkan', 'shop'], ['liman', 'harbor'], ['park', 'park'], ['zirve', 'summit'], ['kahve', 'cafe'],
];
const only = (i => (i < 0 ? '' : process.argv[i + 1]))(process.argv.indexOf('--only'));
export default async h => {
  await h.start(); await h.sim(0.6, { pedal: true });
  if (only !== 'js') await measureViews(h);
  if (only !== 'view') await measureScript(h);
};

async function measureViews(h) {
  const views = await h.page.evaluate(async spots => {
    const g = __game, W = g.world, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), list = [];
    for (const [n, k] of spots) { const p = k ? W.places[k] : W.spawn; if (p) list.push([n, [p.x, p.y, p.z, p.yaw || 0]]); }
    for (const i of [2, 8, 14, 20]) { const t = W.transfers[i % W.transfers.length].from; list.push(['transfer' + i, [t.x, t.y, t.z, t.yaw]]); }
    for (const r of W.races.slice(-2)) { const t = r.points[Math.floor(r.points.length / 2)]; list.push(['yaris-' + r.id, [t.x, t.y, t.z, t.yaw]]); }
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), out = [], ext = gl.getExtension('WEBGL_multi_draw'); let subs = 0; // çoklu çizimin parçaları
    if (ext) for (const f of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) { const real = ext[f].bind(ext), at = f === 'multiDrawElementsWEBGL' ? 6 : 5; ext[f] = (...a) => { subs += (a[at] ?? 1) - 1; real(...a); }; }
    for (const [n, p] of list) {
      g.ph.place(...p); g.cam.snap(g.P); g.sim(0.4); R.info.autoReset = false; let best = 1e9, calls = 0, tris = 0, real = 0; g.frame(1 / 60); sync();
      for (let i = 0; i < 4; i++) { R.info.reset(); subs = 0; const t = performance.now(); g.frame(1 / 60); sync(); best = Math.min(best, performance.now() - t); calls = Math.max(calls, R.info.render.calls); real = Math.max(real, R.info.render.calls + subs); tris = Math.max(tris, R.info.render.triangles); }
      R.info.autoReset = true; out.push([n, calls, tris, +best.toFixed(1), real]); await new Promise(r => setTimeout(r));
    }
    return out;
  }, SPOTS);
  h.log('bakış            çizim   sürücü   üçgen    ms(yazılım GPU)'); for (const [n, c, t, m, r] of views) h.log(n.padEnd(16), String(c).padStart(5), String(r).padStart(7), String(t).padStart(8), String(m).padStart(8));
  const mx = i => Math.max(...views.map(v => v[i])), av = i => views.reduce((a, v) => a + v[i], 0) / views.length;
  h.log('en çok / ort', mx(1), '/', av(1).toFixed(0), ' ', mx(4), '/', av(4).toFixed(0), ' ', mx(2), '/', av(2).toFixed(0), ' ', mx(3), '/', av(3).toFixed(1));
}

async function measureScript(h) {
  // Çizim komutları yutulur: yazılım ekran kartı işlemciyi paylaşır ve ölçüyü boğar. three.js'in kendi işi aynen sürer.
  await h.page.evaluate(() => { const gl = __game.renderer.getContext(); for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[n] = () => {}; });
  await h.page.evaluate(markFrames);
  const run = await traced(h.page, () => { // kasabada kavisli sürüş; çizim komutları gönderilir ama ekran kartı beklenmez
    const g = __game, sp = g.world.spawn, R = g.renderer, real = g.input.update; g.ph.place(sp.x, sp.y, sp.z, sp.yaw); g.cam.snap(g.P); let t = 0;
    g.input.update = () => Object.assign(g.input.state, { steer: Math.sin(t * 0.7) * 0.5, pitch: 0, moveY: 0, pedal: true, brake: 0, jump: t % 3 > 2.8, press: false, manual: false, trick: null, run: false });
    globalThis.gc?.(); const m0 = performance.memory.usedJSHeapSize; let peak = 0, garbage = 0, prev = m0;
    for (let i = 0; i < 600; i++) {
      window.__kare(() => g.frame(1 / 60)); t += 1 / 60;
      const m = performance.memory.usedJSHeapSize; if (m > prev) garbage += m - prev; prev = m; peak = Math.max(peak, m);
    }
    g.input.update = real; const I = R.info;
    return { cop: (garbage / 600 / 1024).toFixed(0) + ' KB/kare', yigin: (peak / 1e6).toFixed(0) + ' MB', program: I.programs.length, geo: I.memory.geometries, doku: I.memory.textures };
  }, null, { stacks: true });
  const js = run.value, F = run.frames.slice(20), gc = F.reduce((a, f) => a + f.gc, 0);
  h.log('JS oyun  (ms)', summary(F.map(f => f.js))); h.log('JS çizim (ms)', summary(F.map(f => f.draw))); h.log('JS toplam(ms)', summary(F.map(f => f.js + f.draw)));
  h.log('çöp', js.cop, `(toplama ${gc.toFixed(0)} ms / ${F.length} kare)`, '· yığın', js.yigin, '· program', js.program, '· geometri', js.geo, '· doku', js.doku);
  const top = F.map((f, i) => ({ ...f, i: i + 20 })).sort((a, b) => b.js + b.draw - a.js - a.draw).slice(0, 6); // en uzun karelerin nedeni
  for (const f of top) h.log(`  kare ${f.i}: oyun ${f.js.toFixed(1)} çizim ${f.draw.toFixed(1)}${f.gc > 0.3 ? ` çöp ${f.gc.toFixed(1)}` : ''}  ${f.path || ''}`);
}
