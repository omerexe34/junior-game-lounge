// Dokunmatik kumandanın gerçek dokunuşlarla denemesi (CDP Input.dispatchTouchEvent, birden çok parmak).
// node tools/play.mjs dev/ui-touch.mjs --size 844x390 --touch --q low [--url derlenmiş.html]
export default async function (h) {
  const { page } = h, cdp = await page.context().newCDPSession(page), F = new Map(); let bad = 0;
  const ok = (c, name, info = '') => { if (!c) bad++; h.log(c ? 'tamam' : 'HATA ', name, info); };
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, [x, y]]) => ({ id, x, y })) });
  const down = async (id, x, y) => { F.set(id, [x, y]); await send('touchStart', [...F]); };
  const move = async (id, x, y) => { F.set(id, [x, y]); await send('touchMove', [...F]); };
  const up = async id => { const p = F.get(id); F.delete(id); await send('touchEnd', [[id, p]]); };
  const cancel = async () => { F.clear(); await send('touchCancel', []); };
  /** ms boyunca gerçek saatle oynatır (sahne çizilmez); jump/trick olaylarını sayar. */
  const run = ms => page.evaluate(async ms => {
    const g = __game, r = g.renderer.render; g.renderer.render = () => {}; const t0 = performance.now(); let last = t0;
    while (performance.now() - t0 < ms) { await new Promise(q => setTimeout(q, 6)); const n = performance.now(); g.frame(Math.min(0.05, (n - last) / 1000)); last = n; } g.renderer.render = r;
  }, ms);
  const T = () => page.evaluate(() => { const { steer, pitch, pedal, brake, jump, trick, auto, press } = __game.input.touch, P = __game.P; return { steer: +(steer || 0).toFixed(2), pitch: +(pitch || 0).toFixed(2), pedal: !!pedal, brake: !!brake, jump: !!jump, press: !!press, trick: trick || null, auto: !!auto, v: +P.speed.toFixed(1), mode: P.mode, air: P.airborne, real: P.trick?.id || P.trick || null, n: window.__say }; });
  const idle = t => !t.steer && !t.pitch && !t.pedal && !t.brake && !t.jump && !t.trick && !t.press;
  const at = async id => { const b = await page.locator('.touch-ui .pad.' + id).boundingBox(); return b && [b.x + b.width / 2, b.y + b.height / 2]; };
  const set = o => page.evaluate(o => { for (const k in o) __game.store.setting(k, o[k]); }, o);
  const spawn = () => page.evaluate(() => { const g = __game, s = g.world.spawn; if (g.P.mode === 'crash') g.bus.emit('respawn', {}); g.ph.place(s.x, s.y, s.z, s.yaw); g.cam.snap(g.P); });
  /** Havaya at: hareket denemesi için bol süre. */
  const lift = () => page.evaluate(() => { const g = __game, P = g.P, s = g.world.spawn; if (P.mode === 'crash') g.bus.emit('respawn', {}); g.ph.place(s.x, s.y, s.z, s.yaw, 5); P.vel.y = 13; P.pos.y += 0.4; P.airborne = true; P.grounded = false; });

  await h.start(); await page.waitForTimeout(600); // oyun tam ekrana geçti: pencere boyu değişebilsin diye çık, bir daha geçmesin
  await page.evaluate(async () => { document.documentElement.requestFullscreen = async () => {}; if (document.fullscreenElement) await document.exitFullscreen(); }); await page.waitForTimeout(400); await page.evaluate(() => __game.ui.close());
  await page.evaluate(() => { window.__say = { jump: 0, trick: [] }; __game.missions.abort(); for (const k of ['steer', 'hop', 'trick']) __game.store.data.done['ders:' + k] = 1; /* Oyna hattı ve dersleri başlatır, ağır çekim ölçüleri bozar */ __game.bus.on('jump', () => window.__say.jump++); __game.bus.on('trick', t => window.__say.trick.push(t.id)); });
  await run(300); const W = h.w, H = h.h, X = W * 0.17, Y = H * 0.72; let t;

  // --- Basit düzen ---
  await spawn(); await run(1500); t = await T(); ok(t.auto && t.v > 2.5, 'kendi pedallar', `hız ${t.v} m/s, dokunuş yok`);
  await spawn(); await run(250); await down(1, X, Y); await run(60); ok(idle(await T()), 'çubuğa dokunmak tek başına yön vermez'); await move(1, X + 5, Y); ok(!(await T()).steer, 'ölü bölge (5 px)'); await move(1, X + 22, Y); const half = (await T()).steer; await move(1, X + 46, Y); const full = (await T()).steer;
  ok(half > 0.2 && half < 0.6 && full === 1, 'yumuşak eğri, 46 px tam kırma', `22 px: ${half}, 46 px: ${full}`);
  await move(1, X + 120, Y); await move(1, X + 120 - 45, Y); ok(Math.abs((await T()).steer) < 0.05, 'taban parmağı izler', '120 px gidip 45 px dönünce orta'); await move(1, X + 120 - 90, Y); ok((await T()).steer === -1, 'hemen ters yöne kırar');
  const J = await at('jump'), B = await at('brake'); await down(2, ...J); await run(120); t = await T(); ok(t.jump && t.steer === -1, 'çubuk basılıyken Zıpla', JSON.stringify(t)); await down(3, ...B); t = await T(); ok(t.jump && t.brake && t.steer === -1, 'üç parmak: yön + zıpla + fren');
  await up(3); const n0 = (await T()).n.jump; await up(2); await run(80); t = await T(); ok(!t.jump && !t.brake && t.n.jump === n0 + 1 && t.steer === -1, 'bırakınca zıplar, yön sürer', JSON.stringify(t)); await up(1); await run(500); ok(idle(await T()), 'hepsi kalkınca her şey sıfır');
  await spawn(); await run(100); await down(2, ...J); await move(2, (J[0] + B[0]) / 2, (J[1] + B[1]) / 2); await move(2, ...B); t = await T(); ok(t.brake && !t.jump, 'Zıpla üstünden Frene kayma'); await up(2);
  await down(2, J[0] - 60, J[1] - 8); ok((await T()).jump, 'düğmenin 10 px dışı da basar'); await up(2); await down(2, W - 2, H - 2); ok((await T()).jump, 'ekran köşesi Zıpla sayılır'); await up(2);

  // --- Havada hareket ---
  await lift(); await run(260); ok(!!(await at('trick')) && !(await at('jump')), 'havada düğme Hareket olur'); const K = await at('trick'); await down(2, ...K); await run(200); t = await T(); ok(t.trick === 'oto' && t.real && t.real !== 'oto', 'basılı tutunca yardım hareket seçer', `${t.trick} -> ${t.real}`); await up(2); await run(200); ok(!(await T()).trick, 'bırakınca hareket biter');
  for (const [dx, dy, id] of [[0, -40, 'superman'], [-40, 0, 'tailwhip'], [40, 0, 'barspin'], [0, 40, 'tabletop']]) {
    await lift(); await run(230); await down(2, ...K); await move(2, K[0] + dx / 2, K[1] + dy / 2); await move(2, K[0] + dx, K[1] + dy); await run(140); t = await T(); ok(t.trick === id && t.real === id, 'kaydırma ' + id, `${t.trick} / fizikte ${t.real}`); await up(2); await run(60);
  }
  await lift(); await run(230); await down(2, ...K); await up(2); await run(60); t = await T(); ok(t.trick === 'oto', 'kısa dokunuş da hareket başlatır'); await run(300); ok(!(await T()).trick, 'kısa dokunuş kendiliğinden biter');
  await spawn(); await run(100); await down(2, ...J); await run(100); await lift(); await run(160); await page.evaluate(() => { const g = __game; g.P.vel.y = -3; }); await up(2); await run(700); ok(idle(await T()), 'kalkışta ve inişte takılı kalan yok');

  // --- Göstergeler, ekranlar, kesintiler ---
  await spawn(); await run(100); await down(1, X, Y); await move(1, X + 46, Y); const pb = await page.locator('.mini-btn[aria-label=Mola]').boundingBox(); await down(4, pb.x + 20, pb.y + 20); await up(4); await run(60);
  ok(await page.evaluate(() => __game.ui.screen) === 'pause' && idle(await T()), 'çubuk basılıyken Mola'); await page.evaluate(() => __game.ui.back()); await run(60); ok(idle(await T()), 'moladan dönünce eski parmak iş görmez'); await move(1, X, Y); ok(idle(await T()), 'eski parmak kıpırdasa da'); await up(1);
  await down(1, X, Y); await move(1, X - 46, Y); ok((await T()).steer === -1, 'yeni dokunuş hemen çalışır'); const mb = await page.locator('.mini').boundingBox(); await down(4, mb.x + 50, mb.y + 50); await up(4); await run(60); ok(await page.evaluate(() => __game.ui.screen) === 'map', 'haritaya dokununca büyük harita'); await up(1); await page.evaluate(() => __game.ui.close());
  const qb = await page.locator('.mini-btn.quick').boundingBox(); await down(4, qb.x + 20, qb.y + 20); await up(4); await run(60); ok(await page.evaluate(() => __game.ui.screen) === 'quick', 'Hızlı git düğmesi'); await page.evaluate(() => __game.ui.close());
  await run(60); await down(1, X, Y); await move(1, X + 40, Y); await down(2, ...J); await run(60); await cancel(); ok(idle(await T()), 'pointercancel her şeyi bırakır');
  await down(1, X, Y); await move(1, X + 40, Y); await down(2, ...B); await page.evaluate(() => dispatchEvent(new Event('blur'))); ok(idle(await T()), 'uygulama değişince bırakır'); await up(1); await up(2);
  await down(1, X, Y); await move(1, X + 40, Y); await page.setViewportSize({ width: H, height: W }); await run(120); ok(idle(await T()), 'ekran dönünce bırakır'); await page.setViewportSize({ width: W, height: H }); await run(120); await cancel();
  await spawn(); await run(120); ok(String(await at('jump')) === String(J), 'geri dönünce düğmeler yerinde', String(await at('jump')));
  await page.evaluate(() => JFHost.insets(0, 34, 12, 44)); await run(60); const J2 = await at('jump'); ok(J2[0] === J[0] - 34 && J2[1] === J[1] - 12, 'çentik payı düğmeleri içeri alır', `${J} -> ${J2}`); await page.evaluate(() => JFHost.insets(0, 0, 0, 0)); await run(60);

  // --- Karmaşa: rastgele yüzlerce dokunuş, sonunda hiçbir şey basılı kalmamalı ---
  await spawn(); await page.evaluate(() => { window.__acilan = []; new MutationObserver(() => __acilan.push(__game.ui.screen || '-')).observe(document.querySelector('.ui'), { attributes: true, attributeFilter: ['data-screen'] }); });
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const id = 1 + Math.floor(rnd() * 4), x = 2 + rnd() * (W - 4), y = H * 0.36 + rnd() * H * 0.62; if (!F.has(id)) { if (F.size < 4) await down(id, x, y); } else if (rnd() < 0.55) await move(id, x, y); else await up(id); if (i % 26 === 0) await run(60); if (i % 90 === 89) await cancel();
  }
  for (const id of [...F.keys()]) await up(id); await page.evaluate(() => { if (__game.ui.screen) __game.ui.close(); }); await run(300); ok(idle(await T()), '260 rastgele dokunuştan sonra temiz', 'bu arada açılanlar: ' + (await page.evaluate(() => __acilan.join(' ')) || 'yok'));

  // --- Ok düğmeleri, sol el, klasik ---
  await set({ steerBy: 'tus' }); await spawn(); await run(100); const Lp = await at('left'), Rp = await at('right'); await down(1, ...Lp); const s0 = (await T()).steer; await run(330); t = await T(); ok(s0 < 0 && s0 > -0.6 && t.steer === -1, 'sol ok: ince başlar, tam kırar', `${s0} -> ${t.steer}`);
  await move(1, ...Rp); await run(300); ok((await T()).steer === 1, 'soldan sağa kayınca döner'); await down(2, ...(await at('jump'))); ok((await T()).jump && (await T()).steer === 1, 'ok basılıyken Zıpla'); await up(2); await up(1); await run(400); ok(idle(await T()), 'oklar bırakılınca düz');
  await set({ steerBy: 'cubuk', hand: 'sol' }); await run(60); const JL = await at('jump'); ok(Math.abs(JL[0] - (W - J[0])) <= 1, 'sol el: Zıpla solda', JL.join()); await spawn(); await down(1, W - X, Y); await move(1, W - X + 46, Y); await down(2, ...JL); t = await T(); ok(t.steer === 1 && t.jump, 'sol el: sağda çubuk, solda Zıpla'); await up(1); await up(2); await run(400);
  await set({ hand: 'sag', controls: 'klasik' }); await spawn(); await run(100); t = await T(); ok(!t.auto && t.v < 0.5, 'klasikte kendi pedallamaz', `hız ${t.v}`); const Pd = await at('pedal'); await down(1, X, Y); await move(1, X, Y + 46); await down(2, ...Pd); await run(500); t = await T(); ok(t.pedal && t.press && t.v > 1, 'klasik: pedal + çömelme', JSON.stringify(t));
  const Jk = await at('jump'); await move(2, ...Jk); ok((await T()).jump && !(await T()).pedal, 'klasik: pedaldan Zıplaya kayma'); await up(2); await up(1); await lift(); await run(260); const Tw = await at('tailwhip'); await down(2, ...Tw); await run(100); t = await T(); ok(t.trick === 'tailwhip' && t.real === 'tailwhip', 'klasik: havada dört hareket'); await up(2);
  await set({ controls: 'basit', padScale: 1.5 }); await run(400); await spawn(); await run(60); const big = await page.locator('.touch-ui .pad.jump').boundingBox(); await set({ padScale: 0.75 }); const small = await page.locator('.touch-ui .pad.jump').boundingBox(); ok(big.width > small.width * 1.25, 'boy ayarı anında', `${big.width.toFixed(0)} px / ${small.width.toFixed(0)} px`); await set({ padScale: 1 });
  h.log(bad ? `${bad} SORUN` : 'hepsi tamam'); if (bad) throw new Error(bad + ' dokunuş denemesi tutmadı');
}
