// Arayüzdeki fotoğrafları oyunun içinde çeker (assets/foto/*.webp): hattı robot iner, seçilen yerde fotoğrafçı durur ve basar. Dünya ya da sürücü değişince yeniden çalıştır:
//   node tools/play.mjs dev/ui-foto.mjs --size 960x540 --q high        (ortam: NE=kimlik,kimlik yalnız onları çeker · KB=80 hepsinin toplam sınırı)
// Kare büyük çekilir (.preview/foto), sonra küçültülüp webp olarak yazılır. NE=yok: çekmeden yalnız yeniden sıkıştırır.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const RAW = '.preview/foto/', OUT = 'assets/foto/', LIMIT = +(process.env.KB || 80) * 1000, SIZE = [384, 216];
/** Binicinin yanındaki fotoğrafçı: f ileri, r sola, h yerden yükseklik (m), fov. */
const ON = { f: 7, r: 2.4, h: 1, fov: 36 }, ON2 = { f: 9, r: -3, h: 1.6, fov: 34 }, SOL = { f: 1.5, r: 7.5, h: 1.2, fov: 34 }, SAG = { f: 1.5, r: -7.5, h: 1.2, fov: 34 };
/** hat: inilen hat, at: binicinin fotoğrafta olacağı yer (x, z). */
const SHOTS = {
  tepedenLimana: { hat: 'tepedenLimana', at: [28, 106.5], cam: ON2 }, batiHatti: { hat: 'batiHatti', at: [-92, 37], cam: ON }, gecitler: { hat: 'gecitler', at: [-43, 14], cam: ON2 },
  dag_slalom: { hat: 'dag_slalom', at: [273, -57], cam: ON2 }, dag_sarikiz: { hat: 'dag_sarikiz', at: [0, -303], cam: SOL }, dag_cam: { hat: 'dag_cam', at: [-153, -435], cam: SOL },
  dag_kaz: { hat: 'dag_kaz', at: [61, -278], cam: SAG }, simit: { hat: 'dag_cam', at: [-120, -368], cam: ON }, m_dag_kaz: { hat: 'dag_kaz', at: [66.5, -461.5], cam: SOL },
  // yer: binicinin yeri [x, z, yön, hız]; tur: çevresindeki fotoğrafçı [açı, uzaklık, yükseklik]
  m_cinaralti: { yer: [-14, 18, 1.57, 6], tur: [225, 14, 2.4] }, m_saatli: { yer: [20, 99, 3.14, 6], tur: [270, 19, 3] }, m_kordon: { yer: [-6, 168, 1.57, 6], tur: [90, 16, 2.4] },
  // el: kare çekilene dek robotun elinde tuttuğu (tek teker yolu: disk ve pedal)
  mil_liman: { yer: [38, 165.3, 1.57, 7], t: 2.2, tur: [20, 6.6, 0.9], el: { manual: true, pedal: true } }, mil_tepe: { yer: [161, -189, -1.8, 7], t: 2.2, tur: [215, 6.4, 1.1], el: { manual: true, pedal: true } },
  m_bacanak: { yer: [-108, -66, 0, 6], tur: [180, 14, 3] }, m_dag_ocak: { yer: [244, -50, 0, 6], tur: [180, 15, 2.6] }, m_dag_pump: { yer: [176, -34, 1.57, 6], tur: [225, 14, 2.6] },
};
const only = process.env.NE?.split(',');

export default async h => {
  mkdirSync(RAW, { recursive: true }); mkdirSync(OUT, { recursive: true });
  if (only?.[0] !== 'yok') {
    await h.start(); await h.page.addStyleTag({ content: '.ui{display:none!important}' });
    await h.eval(() => {
      const g = __game, D = g.store.data; for (const k of ['steer', 'hop', 'trick', 'teker', 'stoppie']) D.done['ders:' + k] = 1;
      /** Robot hedef oka döner; at'e varınca ya da süre dolunca durur. */
      window.__in = (at, sec, el = null) => {
        const real = g.input.update, draw = g.renderer.render, P = g.P; g.renderer.render = () => {}; let t = 0, hit = false;
        g.input.update = () => { const w = g.hud.way || g.hud.objective, a = w?.x == null ? 0 : Math.atan2(w.x - P.pos.x, w.z - P.pos.z) - P.yaw; return Object.assign(g.input.state, { steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2.2)), pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, auto: !el }, el, el && { steer: 0 }); };
        for (; t < sec && !hit; t += 1 / 60) { g.frame(1 / 60); hit = !!at && Math.hypot(P.pos.x - at[0], P.pos.z - at[1]) < 1.2; if (g.finale.phase || g.ui.screen) break; }
        g.renderer.render = draw; g.input.update = real; return { t: +t.toFixed(1), hit, x: +P.pos.x.toFixed(1), z: +P.pos.z.toFixed(1), y: +P.pos.y.toFixed(1) };
      };
      window.__bas = (c, tur) => {
        const P = g.P, k = g.camera, s = Math.sin(P.yaw), q = Math.cos(P.yaw), at = (f, r) => [P.pos.x + s * f + q * r, P.pos.z + q * f - s * r], upd = g.cam.update, near = g.cam.near; g.cam.update = () => {}; g.cam.near = false;
        const a = tur && tur[0] * Math.PI / 180, [x, z] = tur ? [P.pos.x + Math.sin(a) * tur[1], P.pos.z + Math.cos(a) * tur[1]] : at(c.f, c.r), gy = g.ground.height(x, z, P.pos.y + (tur ? 14 : 3)), y = tur ? Math.max(gy > -5 ? gy : 0, P.pos.y - 2) + tur[2] : (gy > -5 ? gy : P.pos.y) + c.h;
        k.position.set(x, y, z); k.fov = tur ? 44 : c.fov; k.updateProjectionMatrix(); k.lookAt(P.pos.x, P.pos.y + (tur ? 1.6 : 0.9), P.pos.z); k.updateMatrixWorld(); g.frame(1e-4); g.frame(1e-4);
        const u = g.renderer.domElement.toDataURL('image/png'); g.cam.update = upd; g.cam.near = near; return u;
      };
    });
    for (const [id, s] of Object.entries(SHOTS)) {
      if (only && !only.includes(id)) continue; let r;
      await h.eval(([hat, yer]) => { const g = __game; for (let i = 0; i < 4 && g.ui.screen; i++) g.ui.close(); if (hat) g.actions.lift(hat); else { if (g.missions.active) g.actions.abortMission(); g.ph.place(yer[0], g.ground.height(yer[0], yer[1], yer[4] ?? 200), yer[1], yer[2], yer[3]); g.cam.snap(g.P); } }, [s.hat, s.yer]);
      if (s.hat) { await h.page.waitForTimeout(700); r = await h.eval(([at, t]) => __in(at, t), [s.at, s.t || 130]); } else r = await h.eval(([t, el]) => __in(null, t, el), [s.t || 0.4, s.el]);
      const u = await h.eval(([c, tur]) => __bas(c, tur), [s.cam, s.tur]); writeFileSync(`${RAW}${id}.png`, Buffer.from(u.split(',')[1], 'base64')); h.log(id, JSON.stringify(r));
    }
  }
  // Küçültme ve sıkıştırma tarayıcıda: hepsi aynı nitelikte, toplam sınırı geçmeyen en yükseğinde
  const all = readdirSync(RAW).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4)).filter(id => SHOTS[id]), src = Object.fromEntries(all.map(id => [id, readFileSync(`${RAW}${id}.png`).toString('base64')]));
  await h.page.goto('about:blank'); const pack = q => h.page.evaluate(async ([src, [w, k], q]) => {
    const out = {}; for (const id in src) { const i = new Image(); i.src = 'data:image/png;base64,' + src[id]; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = k; const g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, k); out[id] = c.toDataURL('image/webp', q).split(',')[1]; } return out;
  }, [src, SIZE, q]), size = o => Object.values(o).reduce((n, s) => n + Buffer.byteLength(s, 'base64'), 0);
  let lo = 0.1, hi = 0.8; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (size(await pack(m)) <= LIMIT) lo = m; else hi = m; } const best = await pack(lo);
  for (const id in best) writeFileSync(`${OUT}${id}.webp`, Buffer.from(best[id], 'base64')); h.log(`nitelik ${lo.toFixed(2)}, ${all.length} fotoğraf, ${(size(best) / 1000).toFixed(1)} KB:`, all.map(id => `${id} ${(Buffer.byteLength(best[id], 'base64') / 1000).toFixed(1)}`).join(', '));
};
