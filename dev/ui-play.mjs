// Gerçek oyunda arayüz turu: başlık, sürüş, harita, görevler, garaj, mola; klavye ve Esc davranışı.
// node dev/ui-build.mjs x.html && node tools/play.mjs dev/ui-play.mjs --url x.html [--size 1280x720] [--touch]
export default async function (h) {
  const { page } = h, tag = h.w > h.h ? (h.h < 500 ? 'l' : 'd') : 'p', wait = ms => page.waitForTimeout(ms), scr = () => h.eval(() => __game.ui.screen || '-'), shot = n => page.screenshot({ path: `.preview/ui-play-${tag}-${n}.png`, timeout: 120000 });
  const draw = (n = 3, dt = 0.05) => h.eval(([n, dt]) => { const g = __game; g.manual(true); for (let i = 0; i < n; i++) g.frame(dt); }, [n, dt]);
  await h.load(); await h.eval(() => __game.manual(true)); await draw(4); h.log('açılış', await scr()); await shot('title');
  const tap = async sel => { const e = page.locator(sel).first(); await e.click({ timeout: 20000 }); }, check = async (n, want) => { const s = await scr(); h.log(s === want ? 'tamam' : 'HATA', n, '->', s); };
  const key = async (k, n, want) => { await page.keyboard.press(k); await draw(2); if (n) await check(n, want); };
  await page.keyboard.press('Tab'); h.log('odak', await h.eval(() => document.activeElement?.textContent?.trim().slice(0, 30))); await h.eval(() => __game.actions.play()); await h.eval(() => __game.ui.screen && __game.ui.close()); await draw(6); await check('oyna', '-'); await shot('ride');
  await key('Escape', 'Esc duraklatır', 'pause'); await shot('pause'); await key('Escape', 'Esc döner', '-'); await key('m', 'M harita', 'map'); await draw(4); await shot('map'); await page.mouse.move(h.w / 2, h.h / 2); for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -240); await draw(6); await shot('map2'); await key('m', 'M kapatır', '-'); await key('Tab', 'Tab görevler', 'missions'); await shot('tasks'); await key('Escape', 'Esc', '-');
  for (const s of ['garage']) { await h.eval(s => __game.ui.open(s), s); await wait(300); await draw(30); await wait(200); h.log(s, await h.eval(() => { const g = __game, i = g.renderer.info; i.autoReset = false; i.reset(); g.showroom.render(); const r = `${i.render.calls} çağrı ${i.render.triangles} üçgen`; i.autoReset = true; return r; })); await shot(s); await tap('.raf .rad:nth-child(6)'); await draw(60); await shot('gear'); await page.keyboard.press('ArrowRight'); await draw(2); h.log('ok tuşu', await h.eval(() => document.activeElement?.textContent)); await tap('.raf .rad:nth-child(10)'); await draw(60); await shot('wear'); await key('Escape', s + ' Esc', '-'); }
  await draw(3); await shot('back');
}
