/** Gerçek oyunda: maliyet, yayaya dalış, araç, ses akışı. node tools/play.mjs dev/life-play.mjs --q mid */
export default async h => {
  await h.start(); await h.sim(1);
  const cost = () => h.eval(() => { const g = __game, R = g.renderer, S = [...g.life.meshes, ...g.scene.children.filter(o => o.name === 'temas' || o.name === 'balon')], vis = S.map(o => o.visible), m = () => { R.info.autoReset = false; R.info.reset(); R.shadowMap.needsUpdate = true; R.render(g.scene, g.camera); return [R.info.render.calls, R.info.render.triangles]; }; const a = m(); S.forEach(o => { o.visible = false; }); const b = m(); S.forEach((o, i) => { o.visible = vis[i]; }); return { stats: g.life.stats, cizim: a[0] - b[0], ucgen: a[1] - b[1], toplam: a }; });
  console.log('başlangıç', JSON.stringify(await cost())); await h.shot('life-play-0');
  // Kalabalığa sürüş: yayaların en çok olduğu yere
  const t = await h.eval(() => { const g = __game, W = g.life.walkers.list, w = W.filter(q => q.y < 12).sort((a, b) => Math.hypot(a.x - g.P.pos.x, a.z - g.P.pos.z) - Math.hypot(b.x - g.P.pos.x, b.z - g.P.pos.z))[0], i = W.indexOf(w); return { i, x: w.x, y: w.y, z: w.z, yaw: w.yaw + Math.PI, type: w.d.type }; }); console.log('hedef', JSON.stringify(t));
  await h.go(t.x - Math.sin(t.yaw) * 9, t.y + 0.05, t.z - Math.cos(t.yaw) * 9, t.yaw, 7); await h.sim(0.95, { throttle: 1 }); await h.shot('life-play-1'); await h.sim(0.5); await h.shot('life-play-2');
  console.log('dalış sonrası', JSON.stringify(await h.eval(i => { const g = __game, w = g.life.walkers.list[i]; return { mode: g.P.mode, uzak: +Math.hypot(w.x - g.P.pos.x, w.z - g.P.pos.z).toFixed(2), wm: w.mode, balon: g.life.talk.slots.filter(b => b.t > 0).map(b => b.text), cues: g.life.cues.n }; }, t.i)), JSON.stringify(await cost()));
  // Araca çarpma: önünden değil yandan
  const c = await h.eval(() => { const c = __game.life.traffic.cars[0]; return { x: c.x, y: c.y, z: c.z, yaw: c.yaw, W: c.d.W }; }); const s = [Math.cos(c.yaw), -Math.sin(c.yaw)]; await h.go(c.x + s[0] * 5, c.y + 0.1, c.z + s[1] * 5, Math.atan2(-s[0], -s[1]), 3); console.log('araca', JSON.stringify(await h.sim(1.6))); await h.shot('life-play-3');
  console.log('araca uzaklık', await h.eval(() => { const g = __game, c = g.life.traffic.cars[0]; return [Math.hypot(c.x - g.P.pos.x, c.z - g.P.pos.z).toFixed(2), c.v.toFixed(2), c.blocked]; }));
  await h.go(8, 2.8, 160, 0, 0); await h.sim(2); await h.shot('life-play-4'); await h.eval(() => __game.world.env.setHour?.(21.5)); await h.sim(1); await h.shot('life-play-5');
  console.log('kare JS maliyeti (life)', await h.eval(() => { const g = __game, v = { camera: g.camera, player: g.P, time: 1 }, t = performance.now(); for (let i = 0; i < 300; i++) g.life.update(1 / 60, v); return ((performance.now() - t) / 300).toFixed(3) + ' ms'; }));
};
