// Dağ hatlarını sürücünün gözünden çeker: her durakta yarım saniye gerçekten sürülür, sonra resim alınır (hat-foto.mjs'in dağ kardeşi).
//   D=klasör HAT=cam,sarikiz,kaz,kucuk [YER=30,120,...: metre] [N=8: eşit aralıklı durak; verilmezse seçilmiş yerler] [HIZ=8] [YUK=1: çizim ve üçgen] [SAAT=21.5: günün saati] node tools/play.mjs dev/harita/dag-foto.mjs --size 844x390 --touch --q mid --url sayfa.html
import { mountainField } from '../../src/world/mountain-field.js';
export default async h => {
  const SEC = { cam: [28, 84, 118, 178, 262, 360, 468, 632], sarikiz: [4, 34, 78, 108, 128, 176, 222, 318], kaz: [22, 36, 60, 126, 188, 268, 328, 458], kucuk: [4, 26, 42, 64, 90, 110, 128, 146] }; // her hattın yüzünü gösteren sekiz yer
  const { page } = h, E = process.env, D = E.D, v = +(E.HIZ || 8), N = +(E.N || 8), T = mountainField().trails, out = []; await h.start();
  await page.evaluate(() => { const g = __game; g.missions?.skipTutorial?.(); g.missions.active && g.missions.abort(); const s = document.createElement('style'); s.textContent = '#ui, .perde { visibility: hidden !important }'; document.head.append(s); });
  await page.evaluate(() => { const g = __game; for (let i = 0; i < 90; i++) g.frame(1 / 30); }); // açılışın kamerası biter
  if (E.SAAT) await page.evaluate(h => { const g = __game; g.store.setting('hour', h); for (let i = 0; i < 60; i++) g.frame(1 / 30); }, +E.SAAT);
  for (const id of (E.HAT || 'cam,sarikiz,kaz,kucuk').split(',')) {
    const t = T.find(q => q.id === id), at = E.YER ? E.YER.split(',').map(Number) : !E.N && SEC[id] || Array.from({ length: N }, (_, i) => 12 + (t.length - 40) * i / (N - 1));
    for (const s of at) {
      const p = t.point(s), n = await page.evaluate(([p, v]) => { const g = __game; g.ph.place(p.x, p.y + 0.05, p.z, p.yaw, v); g.cam.snap(g.P); g.sim(0.4, { auto: true }); for (let i = 0; i < 12; i++) g.frame(1 / 60); const I = g.renderer.info; I.autoReset = false; I.reset(); g.frame(1 / 60); const r = [I.render.calls, I.render.triangles]; I.autoReset = true; return r; }, [p, v]);
      out.push(`${id} ${Math.round(s)}: ${n[0]} çizim ${Math.round(n[1] / 1000)} bin`); if (D) await page.screenshot({ path: `${D}/${id}-${String(Math.round(s)).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 84 });
    }
  }
  if (E.YUK) h.log('\n' + out.join('\n'));
};
