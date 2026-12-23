// Google Play görselleri: oyunun kendisinden çekilir, modeller ya da arayüz değişince yeniden çalıştırılır.
//   node tools/play.mjs tools/android/store-shots.mjs --size 960x540 --dpr 2 --touch --q high        -> android/store/ekran-1..6.jpg (1920x1080)
//   node tools/play.mjs tools/android/store-shots.mjs --size 1024x500 --q high                       -> android/store/kapak.jpg (1024x500, "öne çıkan görsel")
// Yazılımla çizildiği için birkaç dakika sürer. JF_STORE=1,3 yalnız o ekranları çeker.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../build.mjs';
import { PRO_LOADOUT } from '../../src/data/catalog.js';

const OUT = join(ROOT, 'android/store'), only = process.env.JF_STORE?.split(',').map(Number);

/** Kapak: başlık sinemasından bir atlayış, solda emaye tabela. */
async function cover(h) {
  await h.load();
  await h.eval(async () => {
    const g = __game, real = g.renderer.render, flying = () => g.cinema.shot !== 'poz' && g.P.airborne && g.P.airTime > 0.42 && g.P.landing?.t < 0.5;
    g.manual(true); g.renderer.render = () => {}; // atlayışı ararken çizme: yazılımla çizim kare başına saniyeler sürer
    for (let i = 0; i < 6000 && !flying(); i++) g.frame(1 / 60);
    g.renderer.render = real; const sign = document.querySelector('.namesign').cloneNode(true); g.ui.el.style.display = 'none';
    sign.style.cssText = 'position:fixed;left:54px;top:50%;margin:0;z-index:3;transform:translateY(-50%) scale(1.06);transform-origin:0 50%';
    document.body.append(sign); g.frame(1e-4); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await h.page.screenshot({ path: join(OUT, 'kapak.jpg'), type: 'jpeg', quality: 92, timeout: 120000 }); h.log('kapak.jpg');
}

/** Bir transferi gerçek fizikle yapar ve havadayken durur. air: havadaki girdi, at: uçuşun kaçıncı saniyesi. */
const fly = (h, id, air, at = 0.45) => h.eval(([id, air, at]) => {
  const g = __game, f = g.world.transfers.find(t => t.id === id), a = f.from, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  let run = 0, y = a.y; // düz yaklaşma payı: basamak ya da duvar çıkana kadar geriye
  for (; run < 6; run += 0.25) {
    const n = g.ground.height(a.x - s * (run + 0.25), a.z - c * (run + 0.25), y + 0.35); if (Math.abs(n - y) > 0.4) break; y = n;
  }
  if (g.ui.screen) g.ui.close();
  g.bus.emit('respawn', {}); g.ph.place(a.x - s * run, y, a.z - c * run, a.yaw, f.minSpeed * 1.12); g.cam.snap(g.P);
  g.sim(4, P => (P.airborne ? air : { pedal: true }), P => P.airborne && P.airTime > at);
}, [id, air, at]);

/** Bir yarış hattını verilen kapıdan sürer (yarış başlamaz, ekran sade kalır). */
const trail = (h, id, gate, sec = 1.2) => h.eval(([id, gate, sec]) => {
  const g = __game, p = g.world.races.find(r => r.id.includes(id)).points, a = p[gate], b = p[gate + 1]; if (g.ui.screen) g.ui.close();
  g.bus.emit('respawn', {}); g.ph.place(a.x, a.y, a.z, Math.atan2(b.x - a.x, b.z - a.z), 11); g.cam.snap(g.P); g.sim(sec, { pedal: true });
}, [id, gate, sec]);

const open = (h, name, frames) => h.eval(([name, frames]) => {
  const g = __game; if (g.ui.screen) g.ui.close(); g.ui.open(name); for (let i = 0; i < frames; i++) g.frame(1 / 30);
}, [name, frames]);

const SCENES = [
  h => fly(h, 'liman', { trick: 'superman' }), h => trail(h, 'kaz', 3), h => open(h, 'garage', 60),
  h => fly(h, 'cifte', { pitch: 1 }, 0.5), h => open(h, 'map', 20), h => fly(h, 'saatli', { trick: 'tabletop' }, 0.5),
];

/** Gösterim için dolu bir kayıt: ilerlemiş oyuncu, tam donanım, ilk sürüş ipuçları görülmüş. */
const fillSave = (h, kit) => h.eval(kit => {
  const { store } = __game, d = store.data; Object.assign(d, { money: 48250, xp: 33000, level: 12 });
  Object.assign(d.done, { 'ders:steer': 1, 'ders:hop': 1, 'ders:trick': 1, ip_yon: 1, ip_zipla: 1, ip_hareket: 1 }); __game.missions.abort(); // Oyna ilk hattı başlatır, görüntüde görev kalmasın
  for (const id of kit) { if (!store.owned(id)) d.owned.push(id); store.equip(id); }
}, kit);

export default async h => {
  mkdirSync(OUT, { recursive: true }); if (h.w / h.h > 2) return cover(h);
  await h.start(); await fillSave(h, Object.values(PRO_LOADOUT)); await h.sim(5); // kuşanma bildirimleri geçsin
  for (const [i, scene] of SCENES.entries()) {
    if (only && !only.includes(i + 1)) continue;
    await scene(h); await h.eval(() => __game.frame(1e-4)); await h.page.waitForTimeout(400);
    await h.page.screenshot({ path: join(OUT, `ekran-${i + 1}.jpg`), type: 'jpeg', quality: 86, timeout: 120000 }); h.log(`ekran-${i + 1}.jpg`);
  }
};
