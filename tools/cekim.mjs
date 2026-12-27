// Oyunun bütün resimlerini yeniden çeker. Model, harita, bisiklet ya da ışık değişince tek komut:
//   node tools/cekim.mjs                      hepsi: yükleme resimleri, görev ve durak fotoğrafları, dükkân rafı, simgeler, mağaza görselleri (yazılımla çizimde yaklaşık 40 dakika)
//   node tools/cekim.mjs acilis foto          yalnız adı yazılanlar: acilis | foto | raf | simge | magaza
//   … --ne tepedenLimana,2                    yalnız o fotoğraflar (foto) ve yükleme resimleri (1-4)
//   … --hizli                                 küçük ve tek örnek, .preview/cekim'e: kadraja bakmak için, depoya yazmaz
//   … --sikistir                              çekmeden, duran ham karelerden yeniden sıkıştırır
//   … --url sayfa.html                        hazır sayfayı kullanır (yoksa kendisi derler)
// Kadrajlar tools/cekim/kadraj.mjs'te, fotoğrafçı tools/cekim/sahne.js'te. Resimler Ultra ayrıntıyla, piksel başına 4 kat örnekle (kenarlar ayrıca 4 örnek) çizilir. Bitince hepsine gözle bak.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bundle } from './build.mjs';

const ALL = ['acilis', 'foto', 'raf', 'simge', 'magaza'], a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? null : a[i + 1]; }, has = n => a.includes('--' + n), jobs = ALL.filter(j => a.includes(j)), want = jobs.length ? jobs : ALL;
const HOOK = ['--import', './tools/node-assets.mjs'], bad = [], run = (name, args, env = {}) => { console.log(`\n== ${name}`); if (spawnSync(process.execPath, [...HOOK, ...args], { stdio: 'inherit', env: { ...process.env, ...env } }).status) bad.push(name); };
const weigh = () => Object.fromEntries(['acilis', 'foto', 'kart'].map(d => [d, readdirSync(`assets/${d}`).reduce((n, f) => n + statSync(`assets/${d}/${f}`).size, 0)])), before = weigh();
mkdirSync('.preview', { recursive: true }); let page = opt('url'); const temp = !page, look = want.filter(j => j === 'acilis' || j === 'foto');
if (want.includes('raf') && !has('hizli')) run('dükkân rafı', ['tools/models/kart.mjs']);
if (look.length) {
  if (temp) { page = resolve(`.preview/cekim-${process.pid}.html`); writeFileSync(page, await bundle({ minify: false })); }
  run('fotoğraflar', ['tools/play.mjs', 'tools/cekim/cek.mjs', '--size', '1280x720', '--q', 'high', '--url', page], { IS: look.join(), ...(opt('ne') && { NE: opt('ne') }), ...(has('hizli') && { HIZLI: '1' }), ...(has('sikistir') && { SIKISTIR: '1' }) });
  if (temp) rmSync(page, { force: true });
}
if (want.includes('simge')) run('simgeler', ['tools/android/icons.mjs']);
if (want.includes('magaza') && !has('hizli')) { // mağaza resminde yükleme resmi de görünebilir: en son, yeni resimlerle derlenmiş sayfadan çekilir
  const file = resolve(`.preview/cekim-m-${process.pid}.html`); writeFileSync(file, await bundle({ minify: false }));
  run('mağaza ekranları', ['tools/play.mjs', 'tools/android/store-shots.mjs', '--size', '960x540', '--dpr', '2', '--touch', '--q', 'high', '--url', file]); run('mağaza kapağı', ['tools/play.mjs', 'tools/android/store-shots.mjs', '--size', '1024x500', '--q', 'high', '--url', file]); rmSync(file, { force: true });
}
const after = weigh(), mb = n => (n / 1e6).toFixed(2); for (const d in after) console.log(`assets/${d}: ${mb(before[d])} -> ${mb(after[d])} MB`);
console.log(bad.length ? `EKSİK KALAN: ${bad.join(', ')}` : 'hepsi çekildi; şimdi hepsine tek tek bak'); process.exit(bad.length ? 1 : 0);
