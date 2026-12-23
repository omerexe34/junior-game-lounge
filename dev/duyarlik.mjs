/**
 * Telefon çipleri mediump'ı 16 bit, SwiftShader 32 bit hesaplar: duyarlık kusuru başsız tarayıcıda görünmez, telefonda görünür. Aynı on altı kare
 * (sekiz yer, gündüz ve gece) iki çizicide çekilir, resimler karşılaştırılır; fark gözle görülüyorsa bir mediump değer taşıyor ya da kabalaşıyordur.
 *   AD=sw node tools/play.mjs dev/duyarlik.mjs --size 844x390 --touch --q mid
 *   AD=me node tools/play.mjs dev/duyarlik.mjs --size 844x390 --touch --q mid --mesa <kök>      (kök: tools/play.mjs'nin başında)
 *   compare -metric MAE .preview/duyarlik/sw-orman-17.png .preview/duyarlik/me-orman-17.png null:      (beklenen: %0,2 - %2; fark yapraklarda ve hareketlilerde)
 */
export default async h => {
  const ad = process.env.AD || 'dy'; await h.page.addInitScript(() => { let s = 12345; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; });
  await h.start(); await h.page.evaluate(() => { const g = __game, d = g.store.data; d.settings.hints = false; g.missions.skipTutorial(); d.loadout = { ...d.loadout, bike: 'ida', helmet: 'he_karbon', goggles: 'go_mavi', armor: 'ar_zirh', pads: 'pa_sert', jersey: 'je_korfez', pants: 'pt_dh', gloves: 'gl_mavi', shoes: 'sh_dh' }; g.avatar.dress(d.loadout); });
  await h.page.addStyleTag({ content: 'body>*:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}' });
  const T = await h.page.evaluate(() => { const w = __game.world, o = {}, r = id => w.races.find(r => r.id === id).points, at = (p, k) => { const a = p[Math.floor(p.length * k)]; return [a.x, a.z, a.yaw]; }; o.zirve = at(r('dag_sarikiz'), 0.02); o.dag = at(r('dag_kaz'), 0.3); o.orman = at(r('dag_cam'), 0.35); o.park = [w.places.park.x, w.places.park.z, w.places.park.yaw || 0]; o.liman = [w.places.harbor.x, w.places.harbor.z, w.places.harbor.yaw || 0]; o.meydan = [w.places.square.x, w.places.square.z, 0.6]; o.dalgakiran = [w.places.breakwater.x, w.places.breakwater.z, 2.2]; o.yol = at(r('gecitler'), 0.4); return o; });
  for (const saat of [17, 22]) for (const [n, [x, z, yaw]] of Object.entries(T)) {
    await h.page.evaluate(([x, z, yaw, s]) => { const g = __game; g.world.env.setHour(s); if (g.P.mode === 'crash') g.bus.emit('respawn', {}); g.ph.place(x, g.ground.height(x, z, 400), z, yaw, 0); g.cam.snap(g.P); for (let i = 0; i < 12; i++) g.frame(1 / 30); }, [x, z, yaw, saat]); await h.shot(`duyarlik/${ad}-${n}-${saat}`);
  }
};
