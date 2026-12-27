// Hata avcısı: gerçek oyunda rastgele oynar. Görünen düğmelere dokunur, geri basar, sürer, ışınlanır, görev açar, telefonu çevirir, uygulamadan çıkıp döner.
// TOHUM=3 SURE=70 node tools/play.mjs dev/maymun.mjs --size 844x390 --touch --q low --url x.html   Aynı tohum aynı sırayı oynar. Bozulan şeyi, ona götüren son adımlarla yazar.
const env = process.env, SEED = +(env.TOHUM || 1), LIMIT = +(env.SURE || 70) * 1000;
const rng = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Sayfada: oyunun o anki hâli sağlam mı? Kusurların listesi döner. */
const check = () => {
  const g = __game, P = g.P, bad = [], num = (n, v) => { if (!Number.isFinite(v)) bad.push(n + ' sayı değil: ' + v); }; for (const k of ['x', 'y', 'z']) { num('konum.' + k, P.pos[k]); num('hız.' + k, P.vel[k]); num('kamera.' + k, g.camera.position[k]); }
  if (Math.hypot(P.vel.x, P.vel.y, P.vel.z) > 60) bad.push('hız ' + Math.hypot(P.vel.x, P.vel.y, P.vel.z).toFixed(0)); const y = g.ground.height(P.pos.x, P.pos.z, P.pos.y + 1); if (P.mode !== 'crash' && P.pos.y < y - 1.2) bad.push(`yerin ${(y - P.pos.y).toFixed(1)} m altında`); if (P.pos.y < -8) bad.push('denizin dibinde ' + P.pos.y.toFixed(1));
  const D = g.store.data; if (!Number.isInteger(D.money) || D.money < 0) bad.push('para ' + D.money); try { JSON.stringify(D); } catch (e) { bad.push('kayıt yazılamıyor ' + e.message); }
  const seen = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && +c.opacity > 0.05; }, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent; if (/undefined|\bNaN\b|\[object|\bnull\b|Infinity/.test(t) && n.parentElement && !/SCRIPT|STYLE/.test(n.parentElement.tagName) && seen(n.parentElement)) bad.push('yazı: ' + t.trim().slice(0, 60)); }
  if (!g.ui.screen && !g.demo && document.querySelectorAll('[role=dialog]').length && [...document.querySelectorAll('[role=dialog]')].some(seen)) bad.push('kapalı ekran hâlâ görünüyor'); return bad;
};
/** Sayfada: parmakla basılabilen düğmeler (ortasında gerçekten kendisi var). */
const buttons = () => [...document.querySelectorAll('button,a[href],input,select,[role=button],[role=tab],[role=radio],[role=switch]')].filter(e => !e.disabled).map(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = r.width > 2 && r.height > 2 && x > 0 && y > 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y); return t && (t === e || e.contains(t) || t.contains(e)) ? { x, y, w: r.width, h: r.height, n: (e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 36) } : null; }).filter(Boolean);

export default async function (h) {
  const { page } = h, R = rng(SEED * 7919), pick = a => a[Math.floor(R() * a.length)], log = [], faults = new Map(), seen = {}, wait = ms => page.waitForTimeout(ms); let size = [h.w, h.h];
  const fault = m => { if (faults.has(m)) return faults.set(m, faults.get(m) + 1); faults.set(m, 1); h.log('KUSUR', m, '\n   ', log.slice(-9).join(' | ')); }; page.on('pageerror', e => fault('hata: ' + e.message.slice(0, 160) + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ').slice(0, 200)));
  await h.start(); const t0 = Date.now(), base = await h.eval(() => ({ dom: document.querySelectorAll('*').length, prog: __game.renderer.info.programs.length, tex: __game.renderer.info.memory.textures, geo: __game.renderer.info.memory.geometries }));
  const frames = n => h.eval(n => { const g = __game; for (let i = 0; i < n; i++) g.frame(1 / 60); }, n), tap = async (x, y) => { await page.touchscreen.tap(x, y); await frames(2); };
  /** Tam ekrana geçmiş pencere boyutlanamaz: ölçü öykünmesi değiştirilir, telefonun dönmesi gibi. */
  const cdp = await page.context().newCDPSession(page), dpr = await h.eval(() => devicePixelRatio), fit = ([width, height]) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: true, screenWidth: width, screenHeight: height });
  const acts = [
    [5, async () => { const o = { steer: +(R() * 2 - 1).toFixed(2), pedal: R() < 0.7, brake: R() < 0.2 ? 1 : 0, jump: R() < 0.25, pitch: +(R() * 2 - 1).toFixed(1), trick: R() < 0.2 ? pick(['oto', 'tailwhip', 'barspin', 'superman', 'nofoot']) : null }, s = +(0.5 + R() * 4).toFixed(1); log.push(`sür ${s}sn`); await h.sim(s, o); await frames(1); }],
    [9, async () => { const b = await h.eval(buttons); if (!b.length) return log.push('düğme yok'); const q = pick(b); log.push(`bas "${q.n}"`); await tap(q.x, q.y); if (R() < 0.5) await wait(120); await frames(3); }],
    [2, async () => { log.push('geri'); await page.keyboard.press('Escape'); await frames(2); }],
    [1, async () => { const k = pick(['m', 'Tab', 'c', 'r', 'v', 't', 'g', 'e', 'Enter', 'j']); log.push('tuş ' + k); await page.keyboard.press(k); await frames(2); }],
    [2, async () => { const n = await h.eval(k => { const g = __game, L = g.missions.list; if (g.demo) return 'başlıkta'; window.__son = L[Math.floor(k * L.length)].id; const m = L[Math.floor(k * L.length)]; g.actions.startMission(m.id); return m.id; }, R()); log.push('görev ' + n); await wait(60); await frames(8); }],
    [2, async () => { const n = await h.eval(([a, b]) => { const g = __game; if (g.demo) return 'başlıkta'; const W = g.world, L = [...W.transfers.map(t => t.from), ...W.deliveries, ...W.shuttleStops, ...W.simit], q = L[Math.floor(a * L.length)]; if (g.P.mode === 'crash') g.bus.emit('respawn', {}); g.ph.place(q.x, q.y + 0.3, q.z, (q.yaw ?? b * 6.28) + (b - 0.5), b * 9); g.cam.snap(g.P); return q.name || q.id || `${q.x.toFixed(0)},${q.z.toFixed(0)}`; }, [R(), R()]); log.push('ışınlan ' + n); await frames(2); }],
    [1, async () => { size = R() < 0.35 ? [h.h, h.w] : R() < 0.5 ? [h.w, h.h] : [Math.round(h.w * (0.55 + R() * 0.45)), Math.round(h.h * (0.8 + R() * 0.2))]; log.push('ekran ' + size.join('x')); await fit(size); await wait(150); await frames(2); }],
    [1, async () => { log.push('uygulamadan çık, dön'); await h.eval(() => { const set = v => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: v ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }; set(true); window.dispatchEvent(new Event('blur')); set(false); window.dispatchEvent(new Event('focus')); }); await frames(2); }],
    [1, async () => { log.push('para'); await h.eval(k => { const g = __game; g.store.earn?.(Math.round(k * 9000), 0); }, R()); await frames(1); }],
  ], total = acts.reduce((s, a) => s + a[0], 0); let steps = 0;
  /** Dil değişince ve kayıt geri yüklenince oyun sayfayı bilerek yeniler: yeni sayfa beklenir, oyuna oradan devam edilir. */
  const again = async () => { log.push('sayfa yenilendi'); await page.waitForFunction('!!window.__game', null, { timeout: 120000 }); const load = h.load; h.load = () => {}; await h.start(); h.load = load; };
  while (Date.now() - t0 < LIMIT) {
    let k = R() * total, i = 0; while ((k -= acts[i][0]) > 0) i++; try { await acts[i][1](); await h.eval(() => __game.P.mode); } catch (e) { if (/context was destroyed|__game is not defined|reading 'P'/.test(e.message)) { await again(); steps++; continue; } fault('adım: ' + e.message.split('\n').slice(0, 5).map(q => q.trim().replace(/file:\S+\/|\(|\)/g, '')).join(' < ').slice(0, 420) + ' [' + await h.eval(() => window.__son).catch(() => '') + ']'); if (/closed|crash/i.test(e.message)) break; } steps++;
    const scr = await h.eval(() => __game.ui.screen || (__game.demo ? 'başlık' : 'sürüş')); seen[scr] = (seen[scr] || 0) + 1; for (const m of await h.eval(check)) fault(m);
  }
  if (size[0] !== h.w) { await fit([h.w, h.h]); await wait(100); } const end = await h.eval(() => ({ dom: document.querySelectorAll('*').length, prog: __game.renderer.info.programs.length, tex: __game.renderer.info.memory.textures, geo: __game.renderer.info.memory.geometries, stats: __game.store.data.stats }));
  h.log(`tohum ${SEED}: ${steps} adım, ${faults.size} ayrı kusur; ekranlar ${JSON.stringify(seen)}`); h.log(`öğe ${base.dom} → ${end.dom}, program ${base.prog} → ${end.prog}, doku ${base.tex} → ${end.tex}, ağ ${base.geo} → ${end.geo}`); if (env.RESIM) await page.screenshot({ path: env.RESIM });
}
