// Işığın ve rengin ölçü yerleri: aynı sekiz bakış, değişiklikten önce ve sonra yan yana konur.
//   D=klasör [YER=1,8] [HAVA=rain] [CAMUR=.9] node tools/play.mjs dev/harita/renk-foto.mjs --size 844x390 --touch --q mid|low --url sayfa.html
// Yakın bakışlarda kamera bisiklete göre durur: [sola, yukarı, ileri] metre ve hedefin yüksekliği.
import { mountainField } from '../../src/world/mountain-field.js';
export default async h => {
  const { page } = h, D = process.env.D, ONLY = (process.env.YER || '').split(',').filter(Boolean); await h.start();
  await page.evaluate(async () => { const g = __game; g.manual?.(true); g.missions?.skipTutorial?.(); g.missions.active && g.missions.abort(); const { store } = g; for (const id of ['poyraz', 'am_rox_yay']) if (store.owned && !store.owned(id)) store.data.owned.push(id); store.equip('poyraz'); g.avatar.dress(store.data.loadout); await new Promise(r => setTimeout(r, 2500)); const s = document.createElement('style'); s.id = 'gizle'; s.textContent = '#ui, .perde { visibility: hidden !important }'; document.head.append(s); for (let i = 0; i < 90; i++) g.frame(1 / 30); });
  if (process.env.CAMUR) await page.evaluate(k => { __game.MUD.set(k, k * .85, k * .8); }, +process.env.CAMUR);
  if (process.env.HAVA) await page.evaluate(v => { __game.store.setting('weather', v); __game.weather.set = false; }, process.env.HAVA);
  const cam = mountainField().trails.find(t => t.id === 'cam').point(178);
  const yer = [
    ['1-kasaba-ogle', 13, 0, -95, 0], ['2-kasaba-aksam', 18.6, 0, -95, 0], ['3-carsi', 17.2, 0, 97, 0], ['4-dag-orman', 15.5, cam.x, cam.z, cam.yaw],
    ['5-liman', 16.5, 0, 172, 3.14], ['6-gece-sokak', 22, -6, 131, 0], ['8-yakin', 16.5, 0, 97, 0, [1.7, 0.75, 1.5], 0.55], ['9-gidis', 16.5, 0, 172, 2.4, [-1.1, 1.0, -2.3], 0.6], ['a-gece-carsi', 21.5, 0, 97, 0], ['b-kask', 14, 0, 6, 0],
  ];
  for (const [ad, saat, x, z, yaw, at, up] of yer) {
    if (ONLY.length && !ONLY.some(o => ad.startsWith(o))) continue;
    await page.evaluate(([saat, x, z, yaw, kask]) => { const g = __game, G = g.ground || g.world.ground; g.world.env.setHour(saat, true); if (kask !== undefined) g.cam.mode = kask; g.ph.place(x, G.height(x, z, 400) + 0.03, z, yaw, 5); g.cam.snap(g.P); g.sim(0.4, { auto: true }); for (let i = 0; i < 40; i++) g.frame(1 / 60); }, [saat, x, z, yaw, ad === 'b-kask' ? 3 : 0]);
    if (at) await page.evaluate(() => { for (let i = 0; i < 40; i++) __game.frame(1 / 60); });
    if (at) await page.evaluate(([at, up]) => { const g = __game, p = g.P.pos, a = g.P.yaw, c = g.camera, s = Math.sin(a), k = Math.cos(a); c.position.set(p.x + at[0] * k + at[2] * s, p.y + at[1], p.z - at[0] * s + at[2] * k); c.lookAt(p.x, p.y + up, p.z); c.fov = 42; c.updateProjectionMatrix(); c.updateMatrixWorld(); if (g.drawOnly) g.drawOnly(); else g.renderer.render(g.scene, c); }, [at, up]);
    await page.screenshot({ path: `${D}/${ad}.jpg`, type: 'jpeg', quality: 88 });
  }
  if (!ONLY.length || ONLY.includes('7')) { await page.evaluate(() => { const g = __game; document.getElementById('gizle').remove(); g.ui.open('garage'); for (let i = 0; i < 60; i++) g.frame(1 / 30); }); await page.waitForTimeout(700); await page.evaluate(() => { for (let i = 0; i < 60; i++) __game.frame(1 / 30); }); await page.screenshot({ path: `${D}/7-garaj.jpg`, type: 'jpeg', quality: 88 }); }
};
