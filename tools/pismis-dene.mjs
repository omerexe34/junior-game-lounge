// Pişmiş dünya paketleri gerçek sayfada: paketle açılan oyun, paketsiz açılanla aynı şeyi mi çiziyor (çizim komutu, üçgen, resim)? Eski, bozuk ve eksik dosyada oyun hatasız, kendi kurduğu dünyayla açılıyor mu?
// Kullanım: node tools/pismis-dene.mjs <sayfa.html ya da uygulama klasörü> [--paket klasör (yoksa sayfanın yanı)] [--seviye low,mid]
import { readFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { host, isFolder } from './host.mjs'; import { launch } from './pisir.mjs';
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; }, page = resolve(a[0] || 'index.html'), packs = resolve(opt('paket', isFolder(page) ? page : dirname(page))), browser = await launch(); let bad = 0; const say = (ok, ...x) => { if (!ok) bad++; console.log(ok ? '  tamam' : '  KUSUR', ...x); };

/** Sayfayı açar; edit(baytlar) paketi değiştirir (null: dosya yok). Dönen: { mark: paketin sonu, errors, sec, views: [{ calls, tris, pixels }] }. */
async function run(level, edit, views = 5) {
  const got = [], errors = [], s = await host(page, { answer: async (name, request) => { if (name === 'resim') { const L = []; for await (const c of request) L.push(c); got.push(Buffer.concat(L)); return 'tamam'; } return /^dunya-/.test(name) ? edit(readFileSync(join(packs, name))) : undefined; } });
  try {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), tab = await ctx.newPage(); tab.on('pageerror', e => errors.push(e.message)); tab.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    const t = Date.now(); await tab.goto(s.url + '?q=' + level); await tab.waitForFunction('window.__game', null, { timeout: 280000 }); const sec = (Date.now() - t) / 1000;
    const r = await tab.evaluate(async views => {
      const g = __game, w = g.world, out = []; g.manual(true); g.actions.play(); if (g.ui.screen) g.ui.close(); w.env.setHour?.(17.2);
      const spots = [w.zones[1], w.spawn, ...w.zones.filter((_, i) => i % 5 === 2)].slice(0, views + 1); // ilk durak ısınmadır: açılış filminden kalan kamera ve giysi hareketi dinsin
      for (const [i, q] of spots.entries()) {
        g.ph.place(q.x, q.y ?? g.ground.height(q.x, q.z, 400), q.z, q.yaw ?? 0.7); g.cam.snap(g.P); const real = g.input.update; g.input.update = () => Object.assign(g.input.state, { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 1, jump: false, press: false }); for (let k = 0; k < 20; k++) g.frame(1 / 60); g.input.update = real;
        g.renderer.info.autoReset = false; g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); g.renderer.info.autoReset = true; const c = g.renderer.getContext(), W = c.drawingBufferWidth, H = c.drawingBufferHeight, px = new Uint8Array(W * H * 4); c.readPixels(0, 0, W, H, c.RGBA, c.UNSIGNED_BYTE, px); if (!i) continue;
        await fetch('/resim', { method: 'POST', body: px }); out.push({ calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles });
      } return { views: out, mark: performance.getEntriesByType('mark').find(m => m.name.startsWith('jf:pismis'))?.name.slice(10) };
    }, views); await ctx.close(); return { ...r, errors, sec, views: r.views.map((v, i) => ({ ...v, pixels: got[i] })) };
  } finally { s.close(); }
}
/** Rengi gözle görülür farklı (24/255 üstü) noktaların payı. */
const apart = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 24) n++; return n / (p.length / 4); };
try {
  for (const level of opt('seviye', 'low,mid').split(',')) {
    const plain = await run(level, () => null), packed = await run(level, b => b); console.log(`${level}: paketsiz ${plain.sec.toFixed(1)} sn, paketle ${packed.sec.toFixed(1)} sn`);
    say(plain.mark === 'yok' && !plain.errors.length, 'dosya yok: oyun dünyayı kendisi kurdu', plain.mark, ...plain.errors); say(packed.mark === 'hazır' && !packed.errors.length, 'paket kullanıldı', packed.mark, ...packed.errors);
    plain.views.forEach((p, i) => { const q = packed.views[i], d = apart(p.pixels, q.pixels); say(p.calls === q.calls && p.tris === q.tris && d < 0.004, `bakış ${i}: çizim ${p.calls} / ${q.calls}, üçgen ${p.tris} / ${q.tris}, farklı nokta %${(d * 100).toFixed(2)}`); });
    if (level !== 'low') continue;
    for (const [name, edit] of [['eski derlemenin paketi', b => Buffer.from(b.toString('latin1').replace(/"kaynak":"\w{16}"/, '"kaynak":"0000000000000000"'), 'latin1')], ['ortası bozuk paket', b => { const c = Buffer.from(b); const at = Math.floor(c.length * 0.4); c.fill(7, at, at + 64); return c; }], ['yarım inen paket', b => b.subarray(0, b.length >> 1)]]) {
      const r = await run(level, edit, 1); say(r.mark === 'yok' && !r.errors.length && r.views[0].calls === plain.views[0].calls && r.views[0].tris === plain.views[0].tris, `${name}: ${r.mark}, ${r.sec.toFixed(1)} sn`, ...r.errors);
    }
  }
} finally { await browser.close(); }
console.log(bad ? `${bad} kusur` : 'paketler sağlam'); process.exit(bad ? 1 : 0);
