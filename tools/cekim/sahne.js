/** Oyunun sayfasında çalışan fotoğrafçı (tools/cekim.mjs): sürücüyü gerçek fizikle işin ortasına getirir, zamanı durdurur, kamerayı kurar, büyük resmi karo karo çeker. */
export function setup() {
  const g = window.__game, { P, ground, world, camera, scene } = g, rad = Math.PI / 180, IDLE = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, auto: false };
  const real = g.input.update, render = g.renderer.render, D = g.store.data; g.manual(true); D.settings.weather = 'sunny'; g.ui.el.style.display = 'none'; g.world.setZoom?.(4); // en ince ayrıntı uzağa kadar
  for (const k of ['steer', 'hop', 'trick', 'teker', 'stoppie']) D.done['ders:' + k] = 1; for (const n of ['yol-oklari']) { const o = scene.getObjectByName(n); if (o) o.visible = false; }
  /** Çizmeden ilerlet; stop(P) true dönünce durur. */
  const run = (sec, input, stop) => { g.input.update = () => Object.assign(g.input.state, IDLE, input(P)); g.renderer.render = () => {}; let t = 0; for (; t < sec; t += 1 / 60) { g.frame(1 / 60); if (stop?.(P)) break; } g.renderer.render = render; g.input.update = real; return t; };
  const clear = () => { for (let i = 0; i < 4 && g.ui.screen; i++) g.ui.close(); if (g.missions.active) g.actions.abortMission(); g.bus.emit('respawn', {}); };
  const yawTo = w => Math.atan2(w.x - P.pos.x, w.z - P.pos.z) - P.yaw, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const act = {
    /** Transfer: gerisinden koşar, havada el girdisi, at sn sonra durur. */
    atla({ atla: id, el = {}, at = 0.5, hiz = 1.12 }) {
      const f = world.transfers.find(q => q.id === id), a = f.from, s = Math.sin(a.yaw), c = Math.cos(a.yaw); let L = 0, y = a.y; for (; L < 6; L += 0.25) { const n = ground.height(a.x - s * (L + 0.25), a.z - c * (L + 0.25), y + 0.35); if (Math.abs(n - y) > 0.4) break; y = n; }
      let ok = false; for (let i = 0; i < 4 && !ok; i++) { clear(); g.ph.place(a.x - s * L, y, a.z - c * L, a.yaw, f.minSpeed * hiz); g.cam.snap(P); run(4, () => (P.airborne ? el : { pedal: true, jump: !!f.hop && P.speed > 1 }), () => P.airborne && P.airTime > at); ok = P.airborne && P.airTime > at; } return ok;
    },
    /** Hat: robot hedef oka döner, `at`e varınca durur. */
    async hat({ hat, yol, k = 0.5, t = 130 }) {
      const q = world.races.find(r => r.id === hat), L = q.points, i = Math.min(L.length - 2, Math.floor(L.length * k)), at = yol || [L[i].x, L[i].z]; clear(); g.actions.lift(hat); await new Promise(r => setTimeout(r, 700)); let hit = false;
      run(t, () => { const w = g.hud.way || g.hud.objective; return { steer: w?.x == null ? 0 : Math.max(-1, Math.min(1, wrap(yawTo(w)) * 2.2)), auto: true }; }, () => (hit = Math.hypot(P.pos.x - at[0], P.pos.z - at[1]) < 1.2) || g.finale.phase || g.ui.screen); return hit;
    },
    /** Yer: [x, z, yön, hız], t sn boyunca el girdisi. */
    yer({ yer: [x, z, yaw, v = 6, top = 200], el = {}, t = 0.4 }) { clear(); g.ph.place(x, ground.height(x, z, top), z, yaw, v); g.cam.snap(P); run(t, () => el); return true; },
    /** Finalin denize atlayışı değil, başlığın bekleyen sürücüsü. */
    dur({ dur: [x, z, yaw] }) { clear(); g.ph.place(x, ground.height(x, z, 1e3), z, yaw, 0); g.cam.snap(P); run(0.6, () => ({ brake: 0.5 })); return true; },
  };
  let was = null, fresh = true;
  window.__poz = async s => {
    if (s.atla && !world.transfers.some(q => q.id === s.atla) || s.hat && !world.races.some(q => q.id === s.hat) || s.mil && !world.miles.some(q => q.id === s.mil)) return { yok: true };
    if (s.kilik !== was) { was = s.kilik; g.avatar.dress({ ...D.loadout, ...s.kilik }); } const signs = scene.getObjectByName('isaretler'); if (signs) signs.visible = !!s.isaret; world.env.setHour(s.saat ?? 17.6, true);
    fresh = true; const kind = ['atla', 'hat', 'yer', 'dur'].find(k => s[k]), ok = await act[kind](s); return { ok, x: +P.pos.x.toFixed(1), y: +P.pos.y.toFixed(1), z: +P.pos.z.toFixed(1), v: +P.speed.toFixed(1), mode: P.mode };
  };
  /** Kamera. c: { a: sürücünün yönüne göre açı (0 önü, 90 solu, 180 arkası) ya da w: dünya açısı, r: uzaklık, h: sürücüden yükseklik, fov, x, y: sürücünün karedeki yeri (0-1), b: bakılan yükseklik, e: eğim (derece) } */
  const settle = async (c, w, h) => {
    const upd = g.cam.update, a = c.w != null ? c.w * rad : P.yaw + (c.a ?? 40) * rad, x = P.pos.x + Math.sin(a) * c.r, z = P.pos.z + Math.cos(a) * c.r, by = P.pos.y + (c.b ?? 0.9), gy = ground.height(x, z, P.pos.y + (c.h ?? 1) + 1.5), y = Math.max(P.pos.y + (c.h ?? 1), (gy > -5 ? gy : 0) + 0.35);
    const put = () => { camera.position.set(x, y, z); camera.up.set(0, 1, 0); camera.fov = c.fov ?? 36; camera.aspect = w / h; camera.setViewOffset(1000 * w / h, 1000, (0.5 - (c.x ?? 0.5)) * 1000 * w / h, (0.5 - (c.y ?? 0.5)) * 1000, 1000 * w / h, 1000); camera.lookAt(P.pos.x, by, P.pos.z); if (c.e) camera.rotateZ(c.e * rad); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
    g.cam.update = put; g.cam.near = false; put(); const mp = g.pacer.mp; g.pacer.fix(0.02); for (let i = 0; i < (fresh ? 90 : 36); i++) { g.frame(1e-4); if (i % 15 === 0) await new Promise(r => setTimeout(r)); } // gölge haritaları ve ayrıntı uzaklıkları yerine otursun
    fresh = false; g.pacer.fix(mp); g.frame(1e-4); scene.traverse(o => { if (o.isSprite) o.visible = false; }); put(); // konuşma balonu fotoğrafa girmez
    return { back() { g.cam.update = upd; camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }, inside: ground.inside(x, y, z), free: ground.ray(x, y, z, (P.pos.x - x) / c.r, (by - y) / c.r, (P.pos.z - z) / c.r, c.r - 0.8, 0.1) };
  };
  const draw = () => { g.lampOn(world.env, P.pos, camera); g.avatar.lamps.update(world.env); g.renderer.render(scene, camera); g.lampOff(); };
  /** w x h resim, n kat örnekle (her örnek zaten 4 kenar örneği taşır): PNG (base64). */
  window.__bas = async (c, w, h, n) => { const s = await settle(c, w, h), cv = g.stage.photo(w, h, draw, camera, n), u = cv.toDataURL('image/png').split(',')[1]; cv.width = 0; s.back(); return { u, inside: s.inside, free: +s.free.toFixed(1), want: +(c.r - 0.8).toFixed(1) }; };
}
