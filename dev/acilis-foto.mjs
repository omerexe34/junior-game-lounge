// Yükleme ekranının resmi: başlığın ilk karesi, arayüzsüz (assets/acilis.webp). Bisiklet, sürücü ya da merdiven değişince yeniden çekilir.
// node tools/play.mjs dev/acilis-foto.mjs --size 1280x592 --q high --url sayfa.html
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
export default async h => {
  await h.load();
  await h.eval(() => { const g = __game; g.manual(true); g.ui.el.style.display = 'none'; g.cinema.start(); const draw = g.renderer.render; g.renderer.render = () => {}; for (let i = 0; i < 40; i++) g.frame(1 / 60); g.renderer.render = draw; g.frame(1 / 60); });
  await h.page.waitForTimeout(400); await h.page.screenshot({ path: '.preview/acilis.png', timeout: 120000 });
  execFileSync('convert', ['.preview/acilis.png', '-quality', '58', '-define', 'webp:method=6', 'assets/acilis.webp']); rmSync('.preview/acilis.png');
};
