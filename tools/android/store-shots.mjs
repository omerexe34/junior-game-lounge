// Google Play görselleri: oyunun kendisinden çekilir, modeller ya da arayüz değişince yeniden çalıştırılır.
//   node tools/play.mjs tools/android/store-shots.mjs --size 960x540 --dpr 2 --touch --q high        -> magaza/ekran-1..8.jpg (1920x1080)
//   node tools/play.mjs tools/android/store-shots.mjs --size 1024x500 --q high                       -> magaza/kapak.jpg (1024x500, "öne çıkan görsel")
// Yazılımla çizildiği için birkaç dakika sürer. JF_STORE=1,3 yalnız o ekranları çeker.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../build.mjs';
import { PRO_LOADOUT } from '../../src/data/catalog.js';

const OUT = join(ROOT, 'magaza'), only = process.env.JF_STORE?.split(',').map(Number);

/** Kapak: başlık sinemasından bir atlayış, solda emaye tabela. */
async function cover(h) {
  await h.load();
  await h.eval(async () => {
    const g = __game, real = g.renderer.render, flying = () => g.cinema.shot !== 'poz' && g.P.airborne && g.P.airTime > 0.42 && g.P.landing?.t < 0.5;
    g.manual(true); g.renderer.render = () => {}; // atlayışı ararken çizme: yazılımla çizim kare başına saniyeler sürer
    for (let i = 0; i < 6000 && !flying(); i++) g.frame(1 / 60);
    g.renderer.render = real; const sign = document.querySelector('.marka').cloneNode(true); g.ui.el.style.display = 'none';
    sign.style.cssText = 'position:fixed;left:40px;top:40px;width:46%;margin:0;z-index:3';
    document.body.append(sign); g.frame(1e-4); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await h.page.screenshot({ path: join(OUT, 'kapak.jpg'), type: 'jpeg', quality: 92, timeout: 120000 }); h.log('kapak.jpg');
}

/** Bir transferi gerçek fizikle yapar ve havadayken durur. air: havadaki girdi, at: uçuşun kaçıncı saniyesi. */
const fly = (h, id, air, at = 0.5) => h.eval(([id, air, at]) => {
  const g = __game, f = g.world.transfers.find(t => t.id === id), a = f.from, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  let run = 0, y = a.y; // düz yaklaşma payı: basamak ya da duvar çıkana kadar geriye
  for (; run < 6; run += 0.25) {
    const n = g.ground.height(a.x - s * (run + 0.25), a.z - c * (run + 0.25), y + 0.35); if (Math.abs(n - y) > 0.4) break; y = n;
  }
  for (let i = 0; !i || (i < 4 && !g.P.airborne); i++) { // kalkışı kaçırırsa baştan
    g.bus.emit('respawn', {}); g.ph.place(a.x - s * run, y, a.z - c * run, a.yaw, f.minSpeed * 1.12); g.cam.snap(g.P);
    g.sim(4, P => (P.airborne ? air : { pedal: true }), P => P.airborne && P.airTime > at);
  }
  if (!g.P.airborne) throw new Error(id + ': uçmadı');
}, [id, air, at]);

/** Bir yarış hattını yolun k katından (0-1) sürer; yarış başlamaz. */
const trail = (h, id, k, sec = 0.9) => h.eval(([id, k, sec]) => {
  const g = __game, p = g.world.races.find(r => r.id === id).points, i = Math.floor(p.length * k), a = p[i], b = p[i + 1];
  g.bus.emit('respawn', {}); g.ph.place(a.x, a.y, a.z, Math.atan2(b.x - a.x, b.z - a.z), 9); g.cam.snap(g.P); g.sim(sec, { pedal: true });
}, [id, k, sec]);

const open = (h, name, frames) => h.eval(([name, frames]) => { const g = __game; g.ui.open(name); for (let i = 0; i < frames; i++) g.frame(1 / 30); }, [name, frames]);

/** [sahne, göstergeler görünsün mü] Mağazada bu sırayla durur. */
const SCENES = [
  [h => fly(h, 'over7', { trick: 'superman' })], [h => fly(h, 'high4', { trick: 'tabletop' })], [h => open(h, 'garage', 60), true], [h => fly(h, 'macka1', { trick: 'nohander' })],
  [h => trail(h, 'tepedenLimana', 0.65), true], [h => trail(h, 'dag_slalom', 0.3)], [h => trail(h, 'dag_cam', 0.3)], [h => fly(h, 'c1b', { trick: 'tailwhip' })],
];

/** Gösterim için dolu bir kayıt: ilerlemiş oyuncu, tam donanım, ilk sürüş ipuçları görülmüş. */
const fillSave = (h, kit) => h.eval(kit => {
  const { store } = __game, d = store.data; Object.assign(d, { money: 48250, xp: 33000, level: 12 }); store.setting('bol', 'kapali'); // mağaza sürümünde sınırsız para yoktur
  Object.assign(d.done, { 'ders:steer': 1, 'ders:hop': 1, 'ders:trick': 1, ip_yon: 1, ip_zipla: 1, ip_hareket: 1 }); __game.missions.abort(); // Oyna ilk hattı başlatır, görüntüde görev kalmasın
  for (const id of kit) { if (!store.owned(id)) d.owned.push(id); store.equip(id); }
  const g = __game; g.ui.open('map'); for (let i = 0; i < 4; i++) g.frame(1 / 30); g.ui.close(); // giysi ve bisiklet ancak sürüş dururken değişir
}, kit);

export default async h => {
  mkdirSync(OUT, { recursive: true }); if (h.w / h.h > 2) return cover(h);
  await h.start(); await fillSave(h, Object.values(PRO_LOADOUT)); await h.sim(5); // kuşanma bildirimleri geçsin
  for (const [i, [scene, hud]] of SCENES.entries()) {
    if (only && !only.includes(i + 1)) continue;
    await h.eval(hud => { const g = __game; if (g.ui.screen) g.ui.close(); for (const e of [g.ui.el, g.hud?.el]) if (e) e.style.display = hud ? '' : 'none'; }, !!hud); await scene(h); await h.eval(() => __game.frame(1e-4)); await h.page.waitForTimeout(400);
    await h.page.screenshot({ path: join(OUT, `ekran-${i + 1}.jpg`), type: 'jpeg', quality: 86, timeout: 120000 }); h.log(`ekran-${i + 1}.jpg`);
  }
};
