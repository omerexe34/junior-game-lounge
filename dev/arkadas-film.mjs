/**
 * Sesli film, birinci adım: ilk sürüş (dersler, düşüş) ve arkasından ışıklı yarış (geri sayım, son kapı, bitiş). Kareleri ve sesin gördüğü her şeyi (oyuncu, olaylar) yazar; sesi dev/arkadas-ses.mjs aynı kayıttan işler.
 *   D=<klasör> [KARE=12: saniyede kare, 0: yalnız kayıt] [BAS=0 SON=200: çekilecek aralık] [DIL=tr] node tools/play.mjs dev/arkadas-film.mjs --size 640x360 --touch --q mid --url x.html
 * Sürüş rastgelelik bakımından sabittir: aralıklar ayrı ayrı çekilip birleştirilebilir.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
export default async h => {
  const D = process.env.D, fps = +(process.env.KARE ?? 12), from = +(process.env.BAS || 0), to = +(process.env.SON || 200), dil = process.env.DIL || 'tr', ILK = +(process.env.ILK || 42); mkdirSync(D, { recursive: true });
  await h.page.addInitScript(() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }); await h.load(); await h.eval(l => { const g = __game; g.store.setting('lang', l); g.store.save(); }, dil); await h.start();
  await h.eval(() => {
    const g = __game, M = g.guide.marks, P = g.P, L = g.missions, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); g.drawOthers();
    const thin = (o, d) => { if (o === null || typeof o === 'boolean' || typeof o === 'string') return o; if (typeof o === 'number') return Number.isFinite(o) ? +o.toFixed(4) : 0; if (typeof o !== 'object' || d < 0) return undefined; if (Array.isArray(o)) return o.length > 12 ? undefined : o.map(q => thin(q, d - 1)); const r = {}; for (const k in o) { if (k[0] === '_' || k === 'rules' || k === 'matrix') continue; const v = thin(o[k], d - 1); if (v !== undefined) r[k] = v; } return r; };
    g.kayit = []; let ev = []; const emit = g.bus.emit; g.bus.emit = (n, e, ...x) => { ev.push([n, thin(e, 2)]); return emit.call(g.bus, n, e, ...x); };
    g.yaz = () => { g.kayit.push({ p: thin(P, 1), v: { wall: thin(g.view?.wall, 1), hour: 17 }, l: g.lessons.now, s: g.ui.screen || '', e: ev }); ev = []; };
    g.surucu = t => { let b = -1, bs = 1e9; for (let i = 0; i < M.live.length; i++) { const d = Math.hypot(M.x[i] - P.pos.x, M.z[i] - P.pos.z); if (M.live[i] && d > 4 + P.speed * 0.35 && d < 22 && M.s[i] < bs) { bs = M.s[i]; b = i; } } const H = L.hud(), q = b >= 0 ? [M.x[b], M.z[b]] : H?.x != null ? [H.x, H.z] : null, e = q ? wrap(Math.atan2(q[0] - P.pos.x, q[1] - P.pos.z) - P.yaw) : 0; const lazy = t < 9; /* yeni oyuncu: önce bekler, pedal dersini görür */
      return { pedal: !lazy && !P.airborne && P.speed < 14, steer: lazy || P.airborne ? 0 : Math.max(-1, Math.min(1, e * 2.5)) }; };
  });
  let t = 0, race = false, n = 0; const line = [];
  for (; t < to; t += 1 / 60) {
    if (!race && t >= ILK) { race = true; await h.eval(() => { const g = __game, L = g.missions, a = L.startPoint('tepedenLimana'); if (L.active) L.abort(); g.ph.place(a.x, a.y, a.z, a.yaw); g.bus.emit('respawn', { travel: true }); L.start('tepedenLimana'); g.cam.snap(g.P); }); }
    const film = fps && t >= from && Math.floor(t * fps) !== Math.floor((t - 1 / 60) * fps);
    const over = await h.eval(([t, film]) => { const g = __game; if (g.ui.screen && g.ui.screen !== 'kart') g.ui.close(); g.sim(1 / 60, g.surucu(t)); g.yaz(); if (film) { g.input.update = (u => (...x) => { g.input.update = u; return g.input.state; })(g.input.update); g.frame(1e-4); } return g.ui.screen === 'kart'; }, [t, film]);
    if (film) { await h.page.screenshot({ path: `${D}/k${String(Math.floor(t * fps)).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 88 }); n++; }
    if (over && !line.end) line.end = t; if (line.end && t > line.end + 3) break;
  }
  if (!from) { const k = await h.eval(() => JSON.stringify(__game.kayit)); writeFileSync(`${D}/kayit.json`, k); const K = JSON.parse(k), skip = new Set(['stairs', 'jump', 'takeoff', 'skid', 'money', 'ui', 'combo', 'trick', 'toast', 'bump', 'setting', 'edge', 'launch', 'table', 'caught']); let s = ''; K.forEach((q, i) => { for (const [a, e] of q.e) if (!skip.has(a)) s += `${(i / 60).toFixed(1)} ${a} ${a === 'land' ? [e.quality, e.airTime, e.drop, e.score] : a === 'crash' ? e.reason : e?.n ?? e?.i ?? e?.state ?? e?.phase ?? e?.name ?? e?.id ?? ''}\n`; }); h.log(s); }
  h.log('süre', t.toFixed(1), 'kare', n);
};
