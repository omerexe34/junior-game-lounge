// Bir iniş hattını baştan sona sürücünün gözünden çeker: her durakta gerçekten sürülür (yarım saniye), sonra resim alınır. Şehrin görünüşünü bununla değerlendir.
//   D=klasör HAT=A,B,C,D ADIM=22 [HIZ=7] [BAS=0 SON=999: metre] node tools/play.mjs dev/harita/hat-foto.mjs --size 844x390 --touch --q mid --url sayfa.html
//   Sonra: montage $D/A-*.jpg -tile 3x -geometry 640x296+4+4 sayfa.jpg
import { LINES } from '../../src/world/town-plan.js';
export default async h => {
  const { page } = h, E = process.env, D = E.D, step = +(E.ADIM || 22), v = +(E.HIZ || 7), from = +(E.BAS || 0), to = +(E.SON || 1e9); await h.start();
  await page.evaluate(() => { const g = __game; g.missions?.skipTutorial?.(); g.missions.active && g.missions.abort(); const s = document.createElement('style'); s.textContent = '#ui, .perde { visibility: hidden !important }'; document.head.append(s); });
  for (const l of LINES.filter(l => (E.HAT || 'A').split(',').includes(l.id))) {
    const P = l.pts, at = [0]; for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    for (let d = from, n = 0; d < Math.min(at.at(-1), to); d += step, n++) {
      let i = 1; while (at[i] < d) i++; const k = (d - at[i - 1]) / (at[i] - at[i - 1] || 1), [a, b] = [P[i - 1], P[i]], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      await page.evaluate(([x, z, yaw, v]) => { const g = __game; g.ph.place(x, g.ground.height(x, z, 400), z, yaw, v); g.cam.snap(g.P); g.sim(0.5, { auto: true }); for (let i = 0; i < 3; i++) g.frame(1 / 60); }, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, yaw, v]);
      await page.screenshot({ path: `${D}/${l.id}-${String(Math.round(d)).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 82 });
    }
  }
};
