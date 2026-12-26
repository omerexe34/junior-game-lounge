/**
 * Yarış, seleden: rakiplerle başlangıçtan bitişe film şeridi. tools/play.mjs ile: D=<klasör> YARIS=dag_kaz TUR=grid|fly ANLAR=0,2,4,8 (sn) [SINIR=8 (m/s)] node tools/play.mjs dev/rakip-foto.mjs --size 844x390 --touch --q mid --url x.html
 * Her resmin yanında sıra, rakiplerin uzaklığı ve o karenin çizim yükü yazılır.
 */
export default async h => {
  const D = process.env.D || '.preview', id = process.env.YARIS || 'tepedenLimana', how = process.env.TUR || 'fly', at = (process.env.ANLAR || '-1,1,3,6,10,16,24,32').split(',').map(Number), cap = +(process.env.SINIR || 99); await h.start(); await h.eval(() => { __game.drawOthers(); }); await h.page.waitForFunction('(__game.others?.update(1 / 60, true), __game.others?.ready)', null, { timeout: 60000 });
  await h.eval(([id, how, cap, off]) => {
    const g = __game, M = g.guide.marks, P = g.P, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), L = g.missions; if (off) g.store.data.settings.rivals = false; g.store.data.done['in:' + id] = 9; for (let i = 0; i < 600 && g.others?.busy; i++) g.others.update(1 / 60, true); const pace = L.pace; L.pace = p => Math.min(cap, pace(p));
    g.go2 = P => { let b = -1, bs = 1e9; for (let i = 0; i < M.live.length; i++) { const d = Math.hypot(M.x[i] - P.pos.x, M.z[i] - P.pos.z); if (M.live[i] && d > 4 + P.speed * 0.35 && d < 22 && M.s[i] < bs) { bs = M.s[i]; b = i; } } const H = L.hud(), t = b >= 0 ? [M.x[b], M.z[b]] : H?.x != null ? [H.x, H.z] : null, e = t ? wrap(Math.atan2(t[0] - P.pos.x, t[1] - P.pos.z) - P.yaw) : 0; return { pedal: !P.airborne && P.speed < Math.min(cap, 14), steer: P.airborne ? 0 : Math.max(-1, Math.min(1, e * 2.5)) }; };
    if (how === 'grid') { const a = L.startPoint(id); g.ph.place(a.x, a.y, a.z, a.yaw); g.bus.emit('respawn', { travel: true }); L.start(id); } else { const q = L.rollPoint(id); g.ph.place(q.x, q.y, q.z, q.yaw, q.v); g.bus.emit('respawn', { travel: true }); L.fly(id); } g.cam.snap(P); g.clock9 = how === 'grid' ? -3 : -1;
  }, [id, how, cap, !!process.env.KAPALI]);
  let prev = how === 'grid' ? -3.1 : -1; for (const [i, t] of at.entries()) {
    await h.eval(dt => { const g = __game; for (let s = dt; s > 0 && !g.ui.screen; s -= 1 / 60) g.sim(1 / 60, g.go2(g.P)); }, Math.max(0, t - prev)); prev = Math.max(prev, t);
    const s = await h.eval(() => { const g = __game, R = g.missions.rivals; return { yer: R.place, hiz: +g.P.speed.toFixed(1), r: R.field.map(q => `${q.c.id} ${q.d.toFixed(0)}m${q.view.hidden ? ' gizli' : ''}`).join(', '), hud: document.querySelector('.objective')?.textContent, ekran: g.ui.screen }; });
    await h.shot('rk' + i); await h.page.screenshot({ path: `${D}/${id}-${how}-${String(i).padStart(2, '0')}.png` }); h.log(t, JSON.stringify(s));
  }
};
