/**
 * Ortak ağ kendi ağın yerini tutuyor mu: aynı dört kişi, gözden 5, 8, 12 ve 22 metrede, bir kendi ağıyla bir kalabalığın ortak ağıyla. Sunucu gerekmez; sürücüler yan durur, yer değiştirmez.
 * Her uzaklıkta iki resim çıkar (5-kendi.png, 5-ortak.png): kişilerin çevresi kesilir, ekranda durduğu büyüklüktedir. Geçiş uzaklıkları (others.js TINY, CROSS, CROWD) bu resimlere bakılarak konur.
 *   FOTO=<klasör> [UZAK=5,8,12,22] [YER=x,z,yön] node --import ./tools/node-assets.mjs tools/play.mjs dev/kalabalik-yakin.mjs --size 844x390 --touch --dpr 2 --q mid [--url x.html]
 */
import { ITEMS } from '../src/data/catalog.js';
export default async h => {
  const D = process.env.FOTO || '.preview', FAR = (process.env.UZAK || '5,8,12,22').split(',').map(Number), [X, Z, YAW] = (process.env.YER || '0,172,3.14').split(',').map(Number), id = (slot, k) => { const L = ITEMS.filter(i => i.slot === slot); return L[k % L.length].id; };
  const folk = ['marti', 'poyraz', 'firtina', 'kasirga'].map((bike, k) => ({ bike, helmet: k & 1 ? 'he_mahalle' : id('helmet', k * 3 + 2), jersey: id('jersey', k * 3 + 1), pants: id('pants', k * 2 + 1) }));
  await h.start(); await h.eval(() => { const g = __game; g.missions?.skipTutorial?.(); if (g.missions.active) g.missions.abort(); }); await h.go(X, await h.eval(([x, z]) => __game.ground.height(x, z, 400), [X, Z]), Z, YAW); await h.sim(0.3);
  // Yerleşme karelerinde çizim komutları yutulur (yazılım ekran kartında saatler sürerdi), yalnız resim çekilirken geri verilir
  await h.eval(() => { const gl = __game.renderer.getContext(), real = {}, e = gl.getExtension('WEBGL_multi_draw'), T = [[gl, ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']], [e, ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']]]; __game.yut9 = on => { for (const [o, L] of T) if (o) for (const n of L) { real[n] ||= o[n]; o[n] = on ? () => {} : real[n].bind(o); } }; __game.yut9(true); });
  await h.eval(async folk => {
    const g = __game, O = await g.drawOthers(), riders = new Map(), src = { room: { code: 'x' }, seats: 25, riders }, blank = () => ({ mode: 'ride', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, lean: 0, steer: 0, crouch: 0.2, manual: 0, trick: null, k: 0, spin: 0, compF: 0.2, compR: 0.2, air: false, pedal: false, brake: false, stairs: false, skid: false, still: true, speed: 0, fresh: false, hidden: false });
    folk.forEach((wear, i) => riders.set(i + 1, { s: i + 1, id: 'k' + i, name: 'Rider' + i, wear, look: JSON.stringify(wear), call: -1, track: { n: 1, shown: 1, view: blank() } }));
    // Oyun her karede kaynağı kendi odasına çevirir: bizimki de her karede yeniden verilir. Ortak ağ istenince kendi ağların hepsi başkasında sayılır
    const u = O.update, none = { d: 0, place: -1, kept: 0, pose: { doll: 1 } }; let shared = false; O.update = (dt, ...a) => { O.source(src); O.tags.mesh.visible = false; for (const o of O.owns) if (shared) { if (o.q && o.q !== none) o.q.own = o.q.left = null; o.far.mesh.visible = false; o.q = none; } else if (o.q === none) o.q = null; u(dt, ...a); O.tags.mesh.visible = false; };
    g.kos9 = async s => { for (let i = 0; i < s * 60 || O.busy && i < 3000; i++) { g.frame(1 / 60); if (i % 4 === 0) await new Promise(r => setTimeout(r)); } };
    /** Kişileri gözden d metreye, oyuncunun önüne dizer; oyuncu ekrandan çıkmasın diye sıra biraz sağa kayar. */
    g.diz9 = d => { const e = g.camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]), fx = -e[8] / l, fz = -e[10] / l, w = Math.min(1.75, d * 0.2); let i = 0; for (const { track: { view: v } } of riders.values()) { const a = (i++ - 1.5) * w, f = Math.sqrt(Math.max(1, d * d - 4)); v.x = e[12] + fx * f - fz * a; v.z = e[14] + fz * f + fx * a; v.y = g.ground.height(v.x, v.z, g.P.pos.y + 4); v.yaw = Math.atan2(fx, fz) + 1.75; v.fresh = false; } };
    g.ortak9 = on => { shared = on; }; g.nerede9 = () => { const c = g.camera, V = g.P.pos.clone(); return [...riders.values()].map(({ track: { view: v } }) => { V.set(v.x, v.y + 0.85, v.z).project(c); return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight, Math.hypot(v.x - c.matrixWorld.elements[12], v.y - c.matrixWorld.elements[13], v.z - c.matrixWorld.elements[14])]; }); };
    g.bus.emit('net', {}); await g.kos9(2);
  }, folk);
  for (const d of FAR) for (const kind of ['kendi', 'ortak']) {
    await h.eval(async ([d, on]) => { __game.ortak9(on); __game.diz9(d); await __game.kos9(5); }, [d, kind === 'ortak']); const at = await h.eval(() => __game.nerede9()), say = await h.eval(() => { const O = __game.others; return `kendi ağıyla ${O.list.filter(q => q.shown === 'own').length}, ortak ağla ${O.crowd.count}, biçimler ${O.list.map(q => q.shape)}`; });
    const s = 390 * 1.05 / d, x0 = Math.max(0, Math.min(...at.map(p => p[0])) - s), x1 = Math.min(844, Math.max(...at.map(p => p[0])) + s), y = at[0][1], y0 = Math.max(0, y - s * 0.8); await h.eval(() => { __game.yut9(false); for (let i = 0; i < 3; i++) __game.frame(1 / 60); }); await h.page.screenshot({ path: `${D}/${d}-${kind}.png`, timeout: 200000, clip: { x: x0, y: y0, width: Math.max(40, x1 - x0), height: Math.max(30, Math.min(390 - y0, s * 1.6)) } }); await h.eval(() => __game.yut9(true)); h.log(`${d} m ${kind}: ${say}; gözden ${at.map(p => p[2].toFixed(1))}`);
  }
};
