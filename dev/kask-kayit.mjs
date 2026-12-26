/**
 * Kaskın kamerası oyunda: garajdaki rafı, sürerken düğmesi, gerçek kayıt (dosyanın boyu, süresi, kare sayısı, kare süresi) ve albüm.
 *   D=klasör node tools/play.mjs dev/kask-kayit.mjs --size 844x390 --touch --q mid --url sayfa.html
 */
export default async h => {
  const D = process.env.D, { page } = h, pic = n => page.screenshot({ path: `${D}/${n}.png` }), wait = ms => page.waitForTimeout(ms); await h.start();
  await h.eval(() => { const g = __game; g.missions?.skipTutorial?.(); g.missions.active && g.missions.abort(); g.store.data.money = 9e4; g.store.buy('ca_hero13'); g.store.equip('ca_hero13'); g.sim(4, { auto: false }, () => !g.shots.busy); g.manual(false); }); // bundan sonrası oyunun kendi döngüsüdür
  const garaj = async (slot, helmet, n) => { await h.eval(([s, k]) => { const g = __game; g.store.data.owned.includes(k) || g.store.data.owned.push(k); g.store.equip(k); g.ui.open('garage'); }, [slot, helmet]); await wait(9000); await page.getByRole('tab', { name: 'Rider' }).click(); await wait(600); await page.locator('.asili .kanca', { hasText: 'Camera' }).click(); await wait(6000); await pic(n); await h.eval(() => __game.ui.close()); await wait(500); };
  if (!process.env.GARAJSIZ) { await garaj('camera', 'he_dh', 'garaj'); await garaj('camera', 'he_yarim', 'garaj-acik'); } await h.eval(() => __game.store.equip('he_dh')); await wait(4000);
  await h.eval(() => { const g = __game; g.ph.place(3.6, g.ground.height(3.6, -92, 400), -92, 0, 6); g.cam.snap(g.P); }); await wait(1500); await pic('hazir');
  const S = await h.eval(async () => { const g = __game, r = {}; r.tip = g.kask.rec.type; r.basla = g.kask.toggle(); g.store.setting('kayitsayi', true); const t = performance.now(); await new Promise(f => setTimeout(f, 6000)); r.on = g.kask.on; return r; }); h.log(JSON.stringify(S)); await pic('cekim');
  await h.eval(() => __game.store.setting('kayit', 'kask')); await wait(12000); await pic('cene');
  h.log(JSON.stringify(await h.eval(async () => { const g = __game; g.kask.toggle(); for (let i = 0; i < 60 && !g.kask.saved; i++) await new Promise(f => setTimeout(f, 200)); const s = g.tel.album.list[0], b = s && await g.tel.album.file(s.id), v = document.createElement('video'); let d = null; if (b) { v.src = URL.createObjectURL(b); await new Promise(f => { v.onloadedmetadata = f; v.onerror = f; setTimeout(f, 4000); }); d = [v.duration, v.videoWidth, v.videoHeight, v.error?.message]; } return { kare: g.kask.rec.frames, s: s && { ...s, thumb: s.thumb.size }, d }; })));
  await h.eval(() => __game.ui.open('galeri')); await wait(900); await page.locator('.cekim').first().click(); await wait(2500); await pic('album');
  await h.eval(() => { __game.ui.close(); __game.ui.open('settings'); }); await wait(900); await page.locator('button:visible', { hasText: /^More$/ }).first().click(); await wait(600); await page.locator('button:visible', { hasText: /^Camera$/ }).first().click(); await wait(500); await page.getByText('Speed and height on the film').scrollIntoViewIfNeeded(); await wait(400); await pic('ayar');
};
