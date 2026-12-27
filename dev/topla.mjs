// Kendi bisikletini toplama, gerçek oyunda ve gerçek dokunuşla: iki fiyat, kadroyu al, tek tek ve tek dokunuşla tak, bin. Resimler OUT klasörüne.
// OUT=klasör node tools/play.mjs dev/topla.mjs --size 844x390 --touch --q mid --dpr 2
import { mkdirSync } from 'node:fs';
const OUT = process.env.OUT || '.preview/topla'; mkdirSync(OUT, { recursive: true });
export default async h => {
  const { page } = h, nap = ms => page.waitForTimeout(ms), pic = async n => { await page.screenshot({ path: `${OUT}/${n}.png` }); h.log('resim', n); };
  await page.addInitScript(() => { try { if (!localStorage.getItem('junior-freeride')) localStorage.setItem('junior-freeride', JSON.stringify({ v: 6, money: 7200, xp: 9000, level: 6, owned: ['marti', 'kartal', 'lodos', 'el_kor'], loadout: { bike: 'kartal' }, done: {}, settings: { bol: 'kapali', lang: 'tr' } })); } catch { /* kayıt yoksa oyun yine açılır */ } });
  await h.load(); const tap = async (sel, text) => { const l = page.locator(`.garaj ${sel}`, text ? { hasText: text } : undefined).first(); await l.tap(); await nap(250); }, ready = async () => { await page.waitForFunction(() => __game.showroom && !__game.showroom.busy, null, { timeout: 240000 }); await nap(1500); };
  const say = () => h.eval(() => ({ bike: __game.store.data.loadout.bike, frame: __game.store.data.loadout.frame, money: __game.store.data.money, build: __game.store.data.builds.kasirga, sari: document.querySelector('.garaj .yap .ok')?.innerText, soz: document.querySelector('.garaj .yani b')?.innerText }));
  await h.eval(() => { __game.bus?.on('money', e => console.warn('PARA', JSON.stringify(e))); __game.ui.open('garage'); }); await nap(3000); await ready(); const pick = id => page.evaluate(id => { const c = [...document.querySelectorAll('.garaj .urun')].find(c => c._id === id); c.scrollIntoView(); c.click(); }, id);
  await pick('poyraz'); await tap('.ikili .seg:nth-child(2)'); await ready(); await pic('0-tutar'); h.log(await say()); await tap('.ikili .seg:nth-child(1)'); await pick('kasirga'); await ready(); await pic('1-iki-fiyat');
  await tap('.ikili .seg:nth-child(2)'); await ready(); await pic('2-kadro-secili'); h.log(await say()); await tap('.yap .ok'); await ready(); await pic('3-ciplak-kadro'); h.log(await say());
  await tap('.kanca:nth-child(1)'); await ready(); await pic('4-catal-bekliyor'); h.log(await say()); await tap('.yap .ok'); await pic('5-catal-oturuyor'); await nap(1500); await pic('6-catal-takili'); h.log(await say()); await tap('.yap .ok'); await ready(); await tap('.yap .ok'); await nap(1200); await tap('.geri'); await ready(); await nap(4000); await pic('7-yarim'); h.log(await say());
  await tap('.geri'); await ready(); await pic('8-eksik-kadro'); h.log(await say()); await tap('.rad', 'Parçalar'); await ready(); h.log(await say()); await tap('.yap .ok'); await nap(200); await pic('9-sonuncu'); await ready(); await nap(6000); await pic('10-bitti'); h.log(await say());
  await tap('.yap .ok'); await nap(4000); await pic('11-suruste'); h.log(await h.eval(() => ({ ekran: __game.ui.screen, bisiklet: __game.bike.spec.id, catal: __game.bike.spec.forkId, bike: __game.store.data.loadout.bike })));
};
