// Arayüzün kare maliyeti: stil, yerleşim, boyama, işleme ve betik süreleri. Sahne çizimi kapalıdır; tarayıcı arayüzü gerçekten boyar.
// node tools/play.mjs dev/ui-perf.mjs --size 844x390 --touch --q low [--slow 6] [--url derlenmiş.html]
// Ölçü iş parçacığının işlemci süresidir (tdur) ve oyun saati kare başına tam 16,7 ms ilerler: makine dolu olsa da sonuç,
// telefonda 60 kare akan oyunun kare başına yüküdür. --slow N: işlemciyi yükleme bittikten sonra N kat yavaşlatır. "arayüz kapalı" satırı oyunun kendi yüküdür; aradaki fark arayüzündür.
const SLOW = +process.argv[process.argv.indexOf('--slow') + 1] || 1, FRAMES = SLOW > 1 ? 240 : 600, STEPS = ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit'], NAMES = [...STEPS, 'RasterTask'];
export default async function (h) {
  const { page } = h; await h.start(); await h.sim(0.5, { pedal: true }); await page.waitForTimeout(300); const cdp = await page.context().newCDPSession(page); if (SLOW > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  async function trace(work) {
    const ev = []; cdp.on('Tracing.dataCollected', e => ev.push(...e.value)); const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'cc'] } });
    await work(); await cdp.send('Tracing.end'); await done; cdp.removeAllListeners('Tracing.dataCollected'); return ev;
  }
  await h.eval(() => { // kasabada kavisli, zıplamalı sürüş; sahne çizilmez
    const g = __game, real = performance.now.bind(performance); let vt = real(), t = 0; window.__saat = real; performance.now = () => vt; g.manual(true); g.renderer.render = () => {};
    g.input.update = dt => { t += dt; return Object.assign(g.input.state, { steer: Math.sin(t * 0.7) * 0.5, pitch: 0, moveY: 0, pedal: true, brake: 0, jump: t % 3 > 2.5, press: false, manual: false, trick: g.P.airborne && t % 6 > 3 ? 'superman' : null, run: false }); };
    window.__kos = (frames, off) => new Promise(done => {
      const sp = g.world.spawn, ui = g.ui.update; if (off) g.ui.update = () => {}; g.ph.place(sp.x, sp.y, sp.z, sp.yaw); g.cam.snap(g.P); t = 0; let n = 0;
      const tick = () => { vt += 1000 / 60; g.frame(1 / 60); if (++n < frames) requestAnimationFrame(tick); else { g.ui.update = ui; done(); } }; requestAnimationFrame(tick);
    });
  });
  /** DOM'a kaç kez yazılıyor? Değişmeyen değer yazılmamalı: kare başına bir iki yazma demek, her karede değişen bir şey var demektir. */
  const writes = () => h.eval(async n => {
    const by = {}; let all = 0; const o = new MutationObserver(l => { for (const m of l) { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement, k = '.' + (e.getAttribute('class') || e.parentElement.className).split(' ').slice(0, 2).join('.'); by[k] = (by[k] || 0) + 1; all++; } });
    o.observe(document.querySelector('.ui'), { subtree: true, attributes: true, childList: true, characterData: true }); await window.__kos(n, false); o.disconnect();
    return `${(all / n).toFixed(2)} yazma/kare  ` + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${(v / n).toFixed(2)}`).join('  ');
  }, FRAMES);
  /** Sol başparmak çubukta gezer: gerçek dokunuş olayları. */
  async function thumb(on) {
    const x0 = h.w * 0.17, y = h.h * 0.72, send = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ id: 1, x, y }] }); await send('touchStart', x0);
    for (let i = 0; on(); i++) { await send('touchMove', x0 + Math.sin(i * 0.2) * 40); await new Promise(r => setTimeout(r, 16)); } await send('touchEnd');
  }
  /** Betik payı: kaydedilmiş gösterge durumlarını art arda oynatır, en hızlı turu alır (dolu makinede ortalama yanıltır). */
  const script = () => h.eval(async () => {
    const g = __game, ui = g.ui.update, log = [], now = performance.now; g.ui.update = s => { log.push(JSON.parse(JSON.stringify(s))); ui(s); }; await window.__kos(300, false); g.ui.update = ui;
    let best = 1e9, vt = now(); const chan = new MessageChannel(), pause = () => new Promise(r => { chan.port1.onmessage = r; chan.port2.postMessage(0); });
    for (let k = 0; k < 15; k++) { const t0 = window.__saat(); for (const s of log) { vt += 1000 / 60; performance.now = () => vt; ui(s); } best = Math.min(best, window.__saat() - t0); await pause(); } performance.now = now; return best / log.length;
  });
  let base = null;
  async function run(label, { off = false, finger = false } = {}) {
    let going = true; const ev = await trace(async () => { const p = h.eval(([n, off]) => window.__kos(n, off), [FRAMES, off]).then(() => { going = false; }); if (finger) await thumb(() => going); await p; });
    const sum = {}, cnt = {}; for (const e of ev) if (e.ph === 'X' && NAMES.includes(e.name)) { sum[e.name] = (sum[e.name] || 0) + (e.tdur ?? e.dur) / 1000; cnt[e.name] = (cnt[e.name] || 0) + 1; }
    const per = k => (sum[k] || 0) / FRAMES, r = { dom: STEPS.reduce((a, k) => a + per(k), 0), raster: per('RasterTask') }; if (off) base = r;
    h.log(label.padEnd(18), `| arayüzün payı, ms/kare: tarayıcı ${(r.dom - base.dom).toFixed(3)}  işleme ${(r.raster - base.raster).toFixed(3)} |`, STEPS.map(k => `${k} ${per(k).toFixed(3)} (${((cnt[k] || 0) / FRAMES).toFixed(2)})`).join('  '));
  }
  await h.eval(() => window.__kos(240, false)); await run('arayüz kapalı', { off: true }); await run('arayüz açık'); await run('arayüz açık 2'); await run('parmak çubukta', { finger: true });
  h.log('ui.update betiği', (await script()).toFixed(4), 'ms/kare'); h.log('DOM', await writes());
}
