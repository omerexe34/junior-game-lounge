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
  await page.evaluate(() => { window.__say = { jump: 0, trick: [] }; __game.missions.abort(); for (const k of ['pedal', 'steer', 'hop', 'trick', 'teker', 'stoppie']) __game.store.data.done['ders:' + k] = 1; /* Oyna hattı ve dersleri başlatır, ağır çekim ölçüleri bozar */ __game.bus.on('jump', e => e.auto || window.__say.jump++); __game.bus.on('trick', t => window.__say.trick.push(t.id)); });
  await run(300); const W = h.w, H = h.h, X = W * 0.17, Y = H * 0.72; let t;

  const RX = W * 0.62, RY = H * 0.5; // öbür yarının boş bir yeri
  const hops = async () => (await T()).n.jump, scr = () => page.evaluate(() => __game.ui.screen), near = (a, b, e = 0.06) => Math.abs(a - b) < e, seen = sel => page.evaluate(sel => { const e = document.querySelector(sel); return !!e && +getComputedStyle(e.closest('.sees') || e).opacity > 0.9 && !e.hidden; }, sel);
  const yaw = () => page.evaluate(() => __game.cam.yaw), turned = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), tip = () => page.evaluate(() => __game.camera.position.y - __game.P.pos.y);
  /** Durana kadar fren (tutmayı sürdürmek geri geri çıkarır), sonra bekler: gösterge ve kestirmeler açılır. */
  /** Frenle duran bisiklet yeni bir girdi bekler: parmak bir an ileri iter. */
  const wake = async () => { await down(7, X, Y); await move(7, X, Y - 30); await run(80); await up(7); };
  const stand = async () => { await down(1, X, Y); await move(1, X, Y + 60); for (let i = 0; i < 60 && Math.abs((await T()).v) > 0.2; i++) await run(50); await up(1); await run(1700); };

  // --- Yön ve fren: tek başparmak ---
  await spawn(); await run(1200); t = await T(); ok(!t.auto && Math.abs(t.v) < 0.5, 'dokunmadan gitmez', `hız ${t.v} m/s`); await down(1, X, Y); await run(300); t = await T(); ok(!t.pedal && Math.abs(t.v) < 0.5, 'dokunmak yetmez'); await move(1, X, Y - 30); await run(1500); t = await T(); ok(t.pedal && t.v > 2.5, 'çubuk ileri: pedal', `1,5 sn'de ${t.v} m/s`);
  await move(1, X, Y); await run(400); t = await T(); ok(!t.pedal && !t.brake && t.v > 1.5, 'ortaya dönünce süzülür', `hız ${t.v}`); await move(1, X, Y + 44); await run(1500); t = await T(); ok(t.brake && t.v < 0.6, 'geri çekince durur', `hız ${t.v}`); await up(1); await set({ pedal: 'oto' }); await spawn(); await wake(); await run(1500); t = await T(); ok(t.auto && t.v > 2.5, 'ayardan: kendi pedallar', `hız ${t.v} m/s, dokunuş yok`); ok(!(await page.locator('.touch-ui .pad.jump').innerText()).trim(), 'diskte yazı yok');
  await spawn(); await run(250); await down(1, X, Y); await run(60); ok(idle(await T()), 'çubuğa dokunmak tek başına yön vermez'); await move(1, X + 3, Y); ok(!(await T()).steer, 'ölü bölge (3 px)'); await move(1, X + 28, Y); const half = (await T()).steer; await move(1, X + 62, Y); const full = (await T()).steer;
  ok(half > 0.3 && half < 0.5 && full === 1, 'yumuşak eğri, 62 px tam kırma', `28 px: ${half}, 62 px: ${full}`);
  await move(1, X + 140, Y); await move(1, X + 140 - 62, Y); ok(near((await T()).steer, 0), 'taban parmağı izler', '140 px gidip 62 px dönünce orta'); await move(1, X + 140 - 124, Y); ok((await T()).steer === -1, 'hemen ters yöne kırar'); await up(1); await run(60); ok(idle(await T()), 'kalkınca düz');
  await down(1, X, Y); await run(60); await move(1, X, Y + 30); ok(!(await T()).brake, '30 px aşağı: fren yok'); await move(1, X, Y + 44); ok((await T()).brake, '44 px aşağı: fren'); await run(700); t = await T(); ok(t.brake, 'basılı parmakta fren sürer', `0,7 sn sonra hız ${t.v}`);
  await move(1, X + 40, Y + 44); t = await T(); ok(t.brake && t.steer > 0.4, 'frende yön verilir'); await move(1, X + 40, Y + 30); ok((await T()).brake, '30 px\'te hâlâ fren'); await move(1, X + 40, Y + 18); ok(!(await T()).brake, '18 px\'e çıkınca bırakır'); await up(1);

  // --- Zıpla: öbür yarının her yeri, basar basmaz ---
  const J = await at('jump'); for (const [x, y, name] of [[...J, 'diskin üstü'], [RX, RY, 'yarının ortası'], [W - 2, H - 2, 'ekran köşesi']]) { await spawn(); await wake(); for (let i = 0; i < 40 && (await T()).v < 2.2; i++) await run(100); /* dururken boşluğa dokunuş kalkınca zıplatır */ const n0 = await hops(); await down(2, x, y); await run(name === 'diskin üstü' ? 50 : 100); ok(await hops() === n0 + 1, 'basınca zıplar: ' + name); await up(2); await run(1100); ok(await hops() === n0 + 1 && idle(await T()), 'bir dokunuş bir zıplama'); }
  await spawn(); await run(600); let n0 = await hops(); await down(2, RX, 24); await run(80); ok(await hops() === n0, 'üst şerit zıplatmaz'); await up(2);
  await down(1, X, Y); await move(1, X + 62, Y); n0 = await hops(); await down(2, ...J); await run(60); t = await T(); ok(t.n.jump === n0 + 1 && t.steer === 1, 'yön verirken zıplar'); await run(240); t = await T(); ok(t.trick === 'oto' && !t.real, 'kısa zıplayışta basılı parmak boydur, hareket değil', `${t.trick} -> ${t.real}`); await up(2); await run(200); t = await T(); ok(!t.trick && t.steer === 1, 'bırakınca hareket biter, yön sürer'); await up(1); await spawn(); await run(900); n0 = await hops(); await down(2, ...J); await run(1600); t = await T(); ok(t.n.jump === n0 + 1, 'basılı parmak inişte yeniden zıplatmaz', `${t.n.jump - n0} zıplama, ${t.mode}`); await up(2); await run(500); ok(idle(await T()), 'hepsi kalkınca her şey sıfır');

  // --- Havada hareket ---
  await lift(); await run(260); await down(2, ...J); await run(200); t = await T(); ok(t.trick === 'oto' && t.real && t.real !== 'oto', 'havada basınca hareket', `${t.trick} -> ${t.real}`); ok(await seen('.ways.on'), 'parmağın çevresinde dört yön'); await up(2);
  for (const [dx, dy, id] of [[0, -40, 'superman'], [-40, 0, 'tailwhip'], [40, 0, 'barspin'], [0, 40, 'tabletop'], [-32, 32, 'whip:l'], [32, 32, 'whip:r']]) {
    await lift(); await run(230); await down(2, ...J); await move(2, J[0] + dx / 2, J[1] + dy / 2); await move(2, J[0] + dx, J[1] + dy); await run(140); t = await T(); ok(t.trick === id && t.real === id, 'kaydırma ' + id, `${t.trick} / fizikte ${t.real}`); await up(2); await run(60);
  }
  await lift(); await run(230); await down(2, ...J); await up(2); await run(60); t = await T(); ok(t.trick === 'oto', 'kısa dokunuş da hareket başlatır'); await run(300); ok(!(await T()).trick, 'kısa dokunuş kendiliğinden biter');

  // --- Düşünce, dururken ---
  for (const [x, name] of [[X, 'yön yarısı'], [RX, 'zıpla yarısı']]) { await spawn(); await run(500); await page.evaluate(() => __game.ph.crash('Sınama')); await run(420); const m0 = await page.evaluate(() => __game.P.mode); await down(3, x, Y); await run(80); await up(3); await run(220); t = await T(); ok(m0 === 'crash' && t.mode === 'ride', 'düşünce dokunuş kaldırır: ' + name, `${m0} -> ${t.mode}`); await run(200); } // kalkışta 0,15 sn'lik perde vardır
  await spawn(); await run(300); await stand(); t = await T(); ok(Math.abs(t.v) < 0.4 && await seen('.mini') && await seen('.plate'), 'fren durdurur, harita ve para açılır', `hız ${t.v}`);
  n0 = await hops(); let y0 = await yaw(); await down(2, RX, RY); await move(2, RX + 30, RY); await run(40); await move(2, RX + 80, RY); await run(200); await up(2); await run(80); ok(near(turned(y0, await yaw()), -80 * 0.0066, 0.04) && await hops() === n0, 'dururken sağ yarıda sürüklemek bakış çevirir, zıplatmaz');
  await down(2, RX, RY); await run(60); await up(2); await run(80); ok(await hops() === n0 + 1, 'dururken dokunmak zıplatır'); await run(1500); ok(!(await seen('.mini')), 'yola çıkınca harita çekilir');

  // --- Bakış: üst yarı, sürerken ve dururken; iki parmak, çift dokunuş, arkaya dönüş ---
  const street = () => page.evaluate(() => { const g = __game; g.ph.place(6, g.ground.height(6, 160, 60), 160, -Math.PI / 2, 5); g.cam.snap(g.P); }), rel = () => page.evaluate(() => { const a = __game.cam.yaw - __game.P.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); });
  await street(); await down(1, X, Y); await move(1, X, Y - 40); await run(300); n0 = await hops(); let r0 = await rel(); await down(2, W * 0.7, H * 0.2); await move(2, W * 0.7 - 20, H * 0.2); await run(20); let r1 = await rel(); ok(Math.abs(turned(r0, r1)) > 0.05, 'sürerken üst yarı: ilk karede döner', r1.toFixed(2)); for (let i = 2; i <= 10; i++) { await move(2, W * 0.7 - i * 20, H * 0.2); await run(16); } await run(150); t = await T(); r1 = await rel();
  ok(near(turned(r0, r1), 200 * 0.0066, 0.2) && t.pedal && await hops() === n0, 'öbür el pedalda, bakış parmak kadar döndü', `${turned(r0, r1).toFixed(2)} rad, hız ${t.v}, pedal ${t.pedal}, zıplama ${await hops() - n0}`); await run(1500); ok(Math.abs(turned(r1, await rel())) < 0.25, 'parmak basılıyken geri dönmez'); await up(2); await run(700); ok(Math.abs(turned(r1, await rel())) < 0.3, 'bırakınca biraz bekler'); await run(2200); ok(Math.abs(await rel()) < 0.35, 'sonra arkaya süzülür', (await rel()).toFixed(2)); await up(1);
  await street(); await down(1, X, Y); await move(1, X, Y - 40); await run(300); n0 = await hops(); r0 = await rel(); await down(2, RX, RY); for (let i = 1; i <= 8; i++) { await move(2, RX - i * 14, RY); await run(12); } await run(120); ok(await hops() === n0 && Math.abs(turned(r0, await rel())) > 0.5, 'zıpla yarısından sürüklemek zıplatmaz, bakar'); await up(2); await run(60); for (let i = 0; i < 2; i++) { await down(2, W * 0.7, H * 0.2); await run(50); await up(2); await run(70); } await run(700); ok(Math.abs(await rel()) < 0.3, 'çift dokunuş hemen arkaya alır', (await rel()).toFixed(2)); await up(1);
  await spawn(); await run(300); await stand(); const h0 = await tip(); await down(2, W * 0.6, H * 0.12); for (let i = 1; i <= 12; i++) { await move(2, W * 0.6, H * 0.12 + i * 20); await run(14); } await run(80); await up(2); const h1 = await tip(); ok(h1 > h0 + 1.5, 'aşağı sürükleyince tepeden bakar', `${h0.toFixed(1)} -> ${h1.toFixed(1)} m`); await run(2500); ok(near(await tip(), h1, 0.6), 'dururken orada kalır'); const z0 = await page.evaluate(() => __game.cam.zoom); await down(2, W * 0.45, 70); await down(3, W * 0.55, 70); for (let i = 1; i <= 10; i++) { await move(2, W * 0.45 + i * 3, 70); await move(3, W * 0.55 - i * 3, 70); await run(14); } await up(2); await up(3); await run(900); const z1 = await page.evaluate(() => [__game.cam.zoom, __game.store.data.settings.uzak]); ok(z1[0] > z0 * 1.4 && near(z1[0], z1[1], 0.01), 'iki parmak uzaklaştırır, ayarda kalır', z1.join()); await page.evaluate(() => { __game.cam.zoom = 1; __game.store.setting('uzak', 1); });

  // --- Tek teker: çubuk ileri, diske dokunuş ön tekeri kaldırır; ileri duran çubuk tutar, geri çeken indirir ---
  const teker = () => page.evaluate(() => { const w = __game.P.wheelie; return { on: w.on, a: +w.a.toFixed(2), m: +w.m.toFixed(1), v: +__game.P.speed.toFixed(1) }; }), TK = await at('teker'), flat = () => page.evaluate(() => { const g = __game; g.ph.place(6, g.ground.height(6, 160, 60), 160, -Math.PI / 2, 5); g.cam.snap(g.P); });
  const was = await page.evaluate(() => __game.store.data.settings.pedal); await set({ pedal: 'elle' }); await run(60);
  await flat(); await down(1, X, Y); await move(1, X, Y - 40); await run(200); await down(2, ...TK); await run(100); await up(2); await run(900); t = await teker(); ok(t.on && t.a > 0.6, 'diske dokununca ön teker kalkar, çubuk tutar', JSON.stringify(t));
  n0 = (await T()).n.jump; await down(2, ...J); await run(60); await up(2); ok((await T()).n.jump === n0 + 1 && !(await teker()).on, 'öbür parmak tek tekerden zıplatır'); await run(1200);
  await flat(); await down(2, ...TK); await run(1000); ok((await teker()).on, 'basılı tutulan disk'); await up(2); await run(620); ok((await teker()).on, 'uzun basılan disk bırakılınca ileri duran çubuk tutar'); await move(1, X, Y); await run(1100); ok(!(await teker()).on, 'ortaya gelen çubuk indirir'); await move(1, X, Y - 40); await run(120); await flat(); await down(2, ...TK); await run(80); await up(2); await run(500); await move(1, X, Y + 50); await page.evaluate(() => { const r = __game.renderer.render; __game.renderer.render = () => {}; for (let i = 0; i < 39; i++) __game.frame(1 / 60); __game.renderer.render = r; }); /* oyun saatiyle 0,65 sn */ t = await teker(); ok(!t.on, 'geri çekilen çubuk indirir', JSON.stringify(t)); await up(1); await set({ pedal: was }); await spawn(); await run(60);

  // --- Göstergeler, ekranlar, kesintiler ---
  await spawn(); await run(100); await down(1, X, Y); await move(1, X + 62, Y); const pb = await page.locator('[aria-label=Pause].mini-btn').boundingBox(); await down(4, pb.x + 20, pb.y + 20); await up(4); await run(60);
  ok(await scr() === 'pause' && idle(await T()), 'çubuk basılıyken Mola'); await page.evaluate(() => __game.ui.back()); await run(60); ok(idle(await T()), 'moladan dönünce eski parmak iş görmez'); await move(1, X, Y); ok(idle(await T()), 'eski parmak kıpırdasa da'); await up(1);
  await down(1, X, Y); await move(1, X - 62, Y); ok((await T()).steer === -1, 'yeni dokunuş hemen çalışır'); await up(1); await set({ pedal: 'elle' }); await spawn(); await run(300); await stand();
  const mb = await page.locator('.mini').boundingBox(); await down(4, mb.x + 50, mb.y + 50); await up(4); await run(60); ok(await scr() === 'map', 'haritaya dokununca büyük harita', await page.evaluate(() => `${__game.ui.screen} hız ${__game.P.speed.toFixed(2)} dur ${__game.hud.still} iş ${__game.hud.prompt?.text || '-'} ${document.elementFromPoint(70, 70)?.className}`)); await page.evaluate(() => __game.ui.close()); await run(60);
  ok(await seen('.prompt') && !(await seen('.short')), 'yarış tabelasının önünde kestirmelerin yerini tabelanın düğmesi alır');
  // Tabelalardan uzak, düz bir yer: başlangıcın çevresinde aranır
  for (let k = 0, uygun = false; k < 24 && !uygun; k++) {
    await page.evaluate(k => { const g = __game, s = g.world.spawn, a = k * 0.785, r = 10 + 4 * Math.floor(k / 8); g.ph.place(s.x + Math.sin(a) * r, s.y + 0.3, s.z + Math.cos(a) * r, s.yaw); g.cam.snap(g.P); }, k);
    await run(500); uygun = await page.evaluate(() => !__game.hud.prompt && Math.abs(__game.P.pos.y - __game.world.spawn.y) < 0.6);
  }
  await stand();
  const gb = await page.locator('.short', { hasText: 'Garage' }).boundingBox(); await down(4, gb.x + 30, gb.y + 24); await up(4); await run(60); ok(await scr() === 'garage', 'dururken Garaj düğmesi', String(await scr())); await page.evaluate(() => __game.ui.close()); await run(60);
  await spawn(); await run(60); await down(1, X, Y); await move(1, X + 40, Y); await down(2, ...J); await run(60); await cancel(); await run(400); ok(idle(await T()), 'pointercancel her şeyi bırakır');
  await down(1, X, Y); await move(1, X + 40, Y + 60); await page.evaluate(() => dispatchEvent(new Event('blur'))); ok(idle(await T()), 'uygulama değişince bırakır'); await up(1);
  await down(1, X, Y); await move(1, X + 40, Y); await page.setViewportSize({ width: H, height: W }); await run(120); ok(idle(await T()), 'ekran dönünce bırakır'); await page.setViewportSize({ width: W, height: H }); await run(120); await cancel();
  ok(String(await at('jump')) === String(J), 'geri dönünce disk yerinde', String(await at('jump')));
  await page.evaluate(() => JFHost.insets(0, 34, 12, 44)); await run(60); const J2 = await at('jump'); ok(J2[0] === J[0] - 34 && J2[1] === J[1] - 12, 'çentik payı diski içeri alır', `${J} -> ${J2}`); await page.evaluate(() => JFHost.insets(0, 0, 0, 0)); await run(60);


  // --- Karmaşa: rastgele yüzlerce dokunuş, sonunda hiçbir şey basılı kalmamalı ---
  await spawn(); await page.evaluate(() => { window.__acilan = []; new MutationObserver(() => __acilan.push(__game.ui.screen || '-')).observe(document.querySelector('.ui'), { attributes: true, attributeFilter: ['data-screen'] }); });
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const id = 1 + Math.floor(rnd() * 4), x = 2 + rnd() * (W - 4), y = H * 0.36 + rnd() * H * 0.62; if (!F.has(id)) { if (F.size < 4) await down(id, x, y); } else if (rnd() < 0.55) await move(id, x, y); else await up(id); if (i % 26 === 0) await run(60); if (i % 90 === 89) await cancel();
  }
  for (const id of [...F.keys()]) await up(id); await page.evaluate(() => { if (__game.ui.screen) __game.ui.close(); }); await run(500); ok(idle(await T()) && !(await page.evaluate(() => __game.input.view.held)), '260 rastgele dokunuştan sonra temiz', 'bu arada açılanlar: ' + (await page.evaluate(() => __acilan.join(' ')) || 'yok'));

  // --- Oklar, sol el, kurmalı zıplama, klasik ---
  await set({ steerBy: 'tus' }); await spawn(); await run(100); const Lp = await at('left'), Rp = await at('right'); await down(1, ...Lp); const s0 = (await T()).steer; await run(330); t = await T(); ok(s0 < 0 && s0 > -0.6 && t.steer === -1, 'sol ok: ince başlar, tam kırar', `${s0} -> ${t.steer}`);
  await move(1, ...Rp); await run(300); ok((await T()).steer === 1, 'soldan sağa kayınca döner'); await down(3, ...Lp); t = await T(); ok(t.brake && near(t.steer, 0, 1.01), 'iki ok birden: fren'); await up(3); n0 = await hops(); await down(2, ...J); await run(50); ok(await hops() === n0 + 1, 'ok basılıyken zıplar'); await up(2); await up(1); await run(500); ok(idle(await T()), 'oklar bırakılınca düz');
  await set({ steerBy: 'cubuk', hand: 'sol' }); await run(60); const JL = await at('jump'); ok(Math.abs(JL[0] - (W - J[0])) <= 1, 'sol el: disk solda', JL.join()); await spawn(); await run(600); await down(1, W - X, Y); await move(1, W - X + 62, Y); n0 = await hops(); await down(2, W * 0.35, RY); await run(50); t = await T(); ok(t.steer === 1 && t.n.jump === n0 + 1, 'sol el: sağda çubuk, solda zıplama'); await up(2); await up(1);
  await set({ hand: 'sag', assist: 'normal' }); await spawn(); await run(600); n0 = await hops(); await down(2, ...J); await run(250); t = await T(); ok(t.jump && t.n.jump === n0, 'normalde basınca kurar'); await up(2); await run(60); ok(await hops() === n0 + 1, 'bırakınca zıplar'); await run(900);
  await set({ assist: 'kolay', controls: 'klasik' }); await spawn(); await run(100); t = await T(); ok(!t.auto && t.v < 0.5, 'klasikte kendi pedallamaz', `hız ${t.v}`); const Pd = await at('pedal'); await down(1, X, Y); await move(1, X, Y + 62); await down(2, ...Pd); await run(500); t = await T(); ok(t.pedal && t.press && t.v > 1, 'pedal, çubuk aşağı: pompa', `hız ${t.v}`);
  const Jk = await at('jump'); await move(2, ...Jk); ok((await T()).jump && !(await T()).pedal, 'klasik: pedaldan Zıplaya kayma'); await up(2); await up(1); await lift(); await run(260); const Tw = await at('tailwhip'); await down(2, ...Tw); await run(100); t = await T(); ok(t.trick === 'tailwhip' && t.real === 'tailwhip', 'klasik: hareket düğmesi'); await up(2);
  await set({ controls: 'basit', padScale: 1.5 }); await run(400); await spawn(); await run(60); const big = await page.locator('.touch-ui .pad.jump').boundingBox(); await set({ padScale: 0.75 }); const small = await page.locator('.touch-ui .pad.jump').boundingBox(); ok(big.width > small.width * 1.25, 'boy ayarı anında', `${big.width} / ${small.width} px`); await set({ padScale: 1 });
  h.log(bad ? `${bad} SORUN` : 'hepsi tamam'); if (bad) throw new Error(bad + ' dokunuş denemesi tutmadı');
}
