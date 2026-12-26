/**
 * Arkadaş odasında "Yarışı başlat": üç gerçek sayfa, gerçek sunucu. Biri sürerken, biri garajda, biri molada; ilk sayfa düğmeye basar, üçü de çizgiye gelir.
 * Her sayfanın 3, 2, 1 ve yeşil anları duvar saatiyle yazılır. SERVER'ı 127.0.0.1:18399 olan sayfa ister (ONLINE=ws://127.0.0.1:18399 node tools/build.mjs x.html).
 * D=<klasör> node --import ./tools/node-assets.mjs tools/play.mjs dev/uc-telefon.mjs --size 844x390 --touch --q low --url x.html
 */
import { createApp } from '../server/src/app.js';
const N = 3, nap = ms => new Promise(r => setTimeout(r, ms));
export default async h => {
  const app = createApp({ logN: 10 }), port = await app.listen(18399), extra = []; try {
    await h.load(); const url = h.page.url(), pages = [h.page]; for (let i = 1; i < N; i++) { const c = await h.page.context().browser().newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); extra.push(c); const p = await c.newPage(); p.on('pageerror', e => console.log('[HATA ' + i + ']', e.message)); await p.goto(url, { waitUntil: 'commit' }); pages.push(p); }
    for (const p of pages) {
      await p.waitForFunction('!!window.__game?.net', null, { timeout: 280000 });
      await p.evaluate(p => {
        const g = __game; g.manual(true); g.store.data.net = { server: 'ws://127.0.0.1:' + p }; g.draw9 = g.renderer.render; g.renderer.render = () => {}; let last = performance.now(); g.anlar = []; g.bus.on('countdown', e => g.anlar.push([e.n, performance.timeOrigin + performance.now(), g.missions.active?.phase]));
        g.at9 = 0; setInterval(() => { if (g.dur) return; const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; g.frame(dt); }, 16); g.net.server.find(true);
      }, port);
    }
    let code = ''; for (const p of pages) { await p.waitForFunction('__game.net.server.state === "on"', null, { timeout: 30000 }); code = await p.evaluate(async code => { const g = __game; g.ui.open('title'); g.ui.ride(); g.net.enter(code ? { t: 'join', code } : { t: 'create' }); for (let i = 0; i < 400 && g.net.phase !== 'in'; i++) await new Promise(r => setTimeout(r, 50)); return g.net.room?.code || 'YOK ' + g.net.why; }, code); } console.log('oda', code);
    await nap(4000); await pages[1].evaluate(() => __game.ui.open('garage')); await pages[2].evaluate(() => __game.ui.open('pause')); await nap(1500); console.log('ekranlar', await Promise.all(pages.map(p => p.evaluate(() => __game.ui.screen || 'sürüş'))));
    for (let tur = 1; tur <= 2; tur++) {
      await Promise.all(pages.map(p => p.evaluate(() => { __game.anlar.length = 0; }))); if (tur === 1) { await pages[0].evaluate(() => { __game.ui.open('pause'); [...document.querySelectorAll('.katli')].find(b => b.offsetParent).click(); }); } else await pages[1].evaluate(() => __game.together.propose(__game.together.last));
      for (const p of pages) await p.waitForFunction('__game.anlar.some(a => a[0] === 0)', null, { timeout: 60000, polling: 100 });
      const L = await Promise.all(pages.map(p => p.evaluate(() => { const g = __game, P = g.P.pos; return { anlar: g.anlar, x: P.x, z: P.z, ekran: g.ui.screen || 'sürüş', saat: g.net.clock.now() - (performance.timeOrigin + performance.now()), yol: g.net.clock.rtt, faz: g.net.race.phase, kisi: g.net.race.riders.length }; })));
      for (const n of [3, 2, 1, 0]) { const T = L.map(l => l.anlar.find(a => a[0] === n)?.[1]), min = Math.min(...T); console.log(`tur ${tur} ${n || 'yeşil'}: ` + T.map(t => (t - min).toFixed(0) + ' ms').join(' · ')); }
      console.log('saatlerin farkı', L.map(l => (l.saat - L[0].saat).toFixed(0) + ' ms (yol ' + l.yol.toFixed(0) + ')').join(' · ')); console.log('yarışta', L[0].kisi, 'ekranlar', L.map(l => l.ekran).join(' '), 'aralar', L.map((l, i) => Math.hypot(l.x - L[(i + 1) % N].x, l.z - L[(i + 1) % N].z).toFixed(1)).join(' ')); await nap(1500); await Promise.all(pages.map(p => p.evaluate(() => __game.together.quit()))); await nap(2500);
    }
  } finally { for (const c of extra) await c.close().catch(() => {}); await app.close(); }
};
