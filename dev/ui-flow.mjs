// Arayüz akışı gerçek dokunuşlarla, sahte Android kabuğu içinde: geri tuşu, mola, "Yukarı çık" listesi, sonuç kartı, klavyeyle gezinme, dükkânda
// deneme ve satın alma, "Çık", titreşim, kalite değişince yeniden başlatma. node tools/play.mjs dev/ui-flow.mjs --size 844x390 --touch --q low [--url derlenmiş.html]
export default async function (h) {
  const { page } = h; let bad = 0;
  const ok = (c, name, info = '') => { if (!c) bad++; h.log(c ? 'tamam' : 'HATA ', name, info); };
  await page.addInitScript(() => {
    window.__kabuk = { buzz: 0, exit: 0, playing: [] };
    window.JFNative = { // çentik payı gerçek kabuktaki gibi açılışta, arayüz kurulmadan önce gelir
      buzz: () => { __kabuk.buzz++; }, exit: () => { __kabuk.exit++; }, version: () => '9.9.9', insets: () => '0,34,12,44',
      playing: on => __kabuk.playing.push(on), fps() {}, ready() {}, otherMusic: () => false,
    };
  });
  /** ms boyunca gerçek saatle oynatır; sahne çizilmez. */
  const run = (ms = 120) => page.evaluate(async ms => {
    const g = __game, r = g.renderer.render; g.renderer.render = () => {}; const t0 = performance.now(); let last = t0;
    while (performance.now() - t0 < ms) { await new Promise(q => setTimeout(q, 8)); const n = performance.now(); g.frame(Math.min(0.05, (n - last) / 1000)); last = n; } g.renderer.render = r;
  }, ms);
  const scr = () => h.eval(() => __game.ui.screen), back = async () => { const r = await h.eval(() => JFHost.back()); await run(60); return r; };
  const find = (sel, text) => page.locator('.ui ' + sel, text ? { hasText: text } : undefined).filter({ visible: true }).first();
  const tap = async (sel, text, ms = 140) => { await find(sel, text).tap({ timeout: 8000 }); await run(ms); };
  const at = async (want, name) => { const s = await scr(); ok(s === want, name, s === want ? '' : `beklenen ${want}, açık olan ${s}`); };
  const state = () => h.eval(() => {
    const { P, missions: m, actions: a, store: s } = __game; return { x: P.pos.x, y: P.pos.y, z: P.pos.z, v: P.speed, mode: P.mode, run: m.active?.id || null, trial: a.trial?.id || null, bike: s.data.loadout.bike, money: s.data.money, mark: a.marker && { ...a.marker } };
  });
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  await h.load(); await h.eval(() => __game.manual(true)); await run(300);
  // --- Başlık ---
  await at('title', 'oyun başlıkta açılır'); ok(await back() === false && await scr() === 'title', 'başlıkta geri tuşu kabuğa kalır'); await tap('.exit'); ok(await h.eval(() => __kabuk.exit) === 1, '"Çık" uygulamayı kapatır');
  await tap('.arrow', 'Garaj'); await at('garage', 'başlıktan garaj'); await back(); await at('title', 'geri: başlık'); await tap('.arrow', 'Ayarlar'); await tap('.tab', 'Kayıt');
  ok(await find('.pane', '9.9.9').count() === 1, 'sürüm kabuktan okunur'); await back(); await at('title', 'geri: başlık');
  ok((await find('.arrow', 'Oyna').innerText()).includes('Tepeden Limana'), 'Oyna\'nın altında ilk hattın adı'); await tap('.arrow', 'Oyna'); await at(null, 'Oyna'); ok((await state()).run === 'tepedenLimana', 'Oyna ilk hattı başlatır'); ok(await h.eval(() => __kabuk.playing.at(-1)) === true, 'kabuk sürüşü öğrenir');
  const under = await h.eval(() => ['.pad.jump', '.pad.brake', '.stick', '.tip', '.mini', '.plate', '.cbtns', '.objective'].flatMap(q => [...document.querySelectorAll('.layer ' + q)].map(e => {
    const c = e.getBoundingClientRect(); return c.width && (c.left < 44 || c.right > innerWidth - 34 || c.bottom > innerHeight - 12) ? `${q} ${[c.left, c.right, c.bottom].map(Math.round)}` : '';
  })).filter(Boolean));
  ok(!under.length, 'çentikli telefonda kumanda ve göstergeler güvenli alanda açılır', under.join(' | '));

  const hop = async () => { const b = await page.locator('.touch-ui .pad.jump').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await run(60); return h.eval(() => __kabuk.buzz); };
  await run(200); const z1 = await hop(); await h.eval(() => __game.store.setting('buzz', false)); await run(900); const z2 = await h.eval(() => __kabuk.buzz), z3 = await hop(); ok(z1 > 0 && z3 === z2, 'titreşim kabuktan gelir, ayardan kapanır', `${z1} kez`); await run(900);

  // --- Geri tuşu her ekranda bir adım ---
  ok(await back() && await scr() === 'pause', 'sürerken geri: mola'); await back(); await at(null, 'molada geri: sürüş'); await back();
  for (const [sel, row, name] of [['.arrow', 'Yukarı çık', 'quick'], ['.arrow', 'Garaj', 'garage'], ['.nokta', 'Harita', 'map'], ['.nokta', 'Görevler', 'missions'], ['.nokta', 'Ayarlar', 'settings']]) {
    await tap(sel, row); const s = await scr(); await back(); ok(s === name && await scr() === 'pause', `mola > ${row} > geri`, s);
  }
  await tap('.nokta', 'Ayarlar'); await tap('.tab', 'Kayıt'); await tap('.btn', 'Sıfırla'); ok(await find('.btn', 'Evet, sil').count() === 1, 'sıfırlama önce sorar'); await back();
  ok(await scr() === 'settings' && !(await find('.btn', 'Evet, sil').count()), 'geri: önce onay kapanır'); await back(); await at('pause', 'sonra mola');
  await tap('.nokta', 'Görevler'); await tap('.btn', 'Haritada'); ok(await scr() === 'map' && await find('.mapcard').count() === 1, 'görevden haritaya, kart açık'); await back(); ok(await scr() === 'map' && !(await find('.mapcard').count()), 'geri: önce kart');
  await back(); await at('missions', 'sonra görevler'); await back(); await back(); await at(null, 'sonra mola ve sürüş');

  // --- Mola ve "Yukarı çık" listesi ---
  const places = await h.eval(() => { const w = __game.world, s = id => { const q = w.shuttleStops.find(p => p.id === id); return { x: q.x, z: q.z }; }; return { zirve: s('zirve'), park: s('park'), liman: s('liman') }; });
  const pause = async () => { if (await scr()) await h.eval(() => __game.ui.close()); await back(); }, list = async () => { await pause(); await tap('.mola .arrow', 'Yukarı çık'); };
  const roll = id => h.eval(id => __game.missions.rollPoint(id), id), ground = () => h.eval(() => { const q = __game.world.spawn; __game.missions.abort(); __game.finale.clear(); __game.bus.emit('respawn', { travel: true }); __game.ph.place(q.x, q.y, q.z, q.yaw, 0); });
  await pause(); ok(await find('.nokta', 'Bırak').count() === 1, 'görevdeyken molada bırakma düğmesi'); await tap('.nokta', 'Bırak'); let s = await state(); ok(!s.run && await scr() === null, 'görev bırakıldı');
  await ground(); await run(300); await pause(); ok(!(await find('.nokta', 'Bırak').count()), 'görevsizken bırakma düğmesi yok'); await tap('.nokta', 'İşaret'); const home = await state(); ok(!!home.mark && await scr() === null, 'işaret kondu');
  await list(); await at('quick', 'mola > Yukarı çık'); const names = await h.eval(() => [...document.querySelectorAll('.hat')].map(c => c.innerText.replace(/\s+/g, ' '))); ok(names.length === 7 && await h.eval(() => document.querySelector('.hat').classList.contains('ilk')), 'yedi hat, başta önerilen', names.join(' | '));
  for (const [n, id] of [[1, await h.eval(() => __game.missions.nextLine().id)], [3, null]]) {
    if (await scr() !== 'quick') await list(); await find(`.hat:nth-child(${n})`).tap(); await run(420); s = await state(); const to = await roll(s.run), d = near(s, to); ok(s.run && (!id || s.run === id) && d < 9 && s.v > 3 && !(await scr()), `${n}. hat: tepesinde yuvarlanarak başlar`, `${s.run}, ${d.toFixed(1)} m, ${s.v.toFixed(1)} m/s`);
  }
  await list(); const tr = await h.eval(() => { const b = [...document.querySelectorAll('.yer')].find(e => __game.world.transfers.some(t => t.name === e.querySelector('b').textContent)); b.dataset.gecis = 1; return b.querySelector('b').textContent; }); await tap('[data-gecis]', '', 1000); s = await state();
  const to = await h.eval(id => { const t = __game.world.transfers.find(q => id.endsWith(q.id)); return t && { ...t.from, name: t.name }; }, s.run || ''), gap = to ? near(s, to) : 1e9; ok(gap > 2 && gap < 24 && s.mode === 'ride' && to.name === tr, 'transfer: kalkışın gerisinde', to && `${to.name}, ${gap.toFixed(1)} m geride`); ok(s.mark && near(s.mark, home.mark) < 0.1, 'işaret eski yerinde'); await h.eval(() => __game.actions.abortMission());
  for (const [id, name] of [['zirve', 'Zirve'], ['park', 'Park'], ['liman', 'Liman']]) { await list(); await tap('.yer', name, 900); s = await state(); ok(near(s, places[id]) < 8 && !(await scr()), id + ' durağında', near(s, places[id]).toFixed(1) + ' m'); }
  await list(); await tap('.yer', 'İşaretin', 900); s = await state(); ok(near(s, home.mark) < 8, 'İşaretin: geri dönüldü');
  await h.eval(() => { const q = __game.world.spawn; __game.ph.place(q.x, q.y, q.z, q.yaw, 6); }); await run(200); const fast = (await state()).v; await pause(); await tap('.nokta', 'Yürü', 1800); s = await state();
  ok(fast > 4 && s.mode === 'walk', 'hareket hâlindeyken "Yürü": durur, sonra iner', `${fast.toFixed(1)} m/s idi`); await pause(); await tap('.nokta', 'Bin', 250); ok((await state()).mode === 'ride', 'yeniden binildi');

  // --- Sonuç kartı: gerçek hattın son kapıları geçilir, rampadan denize ---
  const finish = async () => {
    await h.eval(() => { const g = __game, P = g.P; g.actions.lift('tepedenLimana'); }); await run(420);
    await h.eval(() => { const g = __game, { P, missions: m } = g, G = g.world.races.find(r => r.id === 'tepedenLimana').points, R = m.active.run; for (let i = 0; i < 30 && R.phase === 'fly'; i++) g.frame(1 / 30); for (const q of G.slice(0, -2)) for (const d of [-0.3, 0.3]) { P.pos.set(q.x + Math.sin(q.yaw) * d, q.y + 0.05, q.z + Math.cos(q.yaw) * d); R.update(1 / 60, P, 0); } const q = G.at(-2); g.bus.emit('respawn', {}); g.ph.place(q.x, q.y, q.z, q.yaw, 7); });
    for (let i = 0; i < 40 && await scr() !== 'kart'; i++) await run(200);
  };
  const kart = () => h.eval(() => { const q = s => document.querySelector('.kart ' + s), g = __game; return { sea: g.finale.phase, name: q('h2').textContent, seal: q('.kmadalya').className, sum: q('.ktoplam').textContent, gift: !q('.khediye').hidden && q('.khediye').innerText.replace(/\s+/g, ' '), up: q('.kyukari').innerText.replace(/\s+/g, ' '), money: g.store.data.money }; });
  const m0 = (await state()).money; await finish(); await at('kart', 'hat bitince sonuç kartı'); await run(2600); let k = await kart(); ok(k.sea === 'sea' && k.name === 'Tepeden Limana' && /gold|silver|bronze/.test(k.seal) && k.sum.replace(/\D/g, '') > 1500 && k.money > m0 + 1500 && k.gift, 'kart: madalya, para, hediye', JSON.stringify(k));
  await tap('.kart .btn', 'Garaj', 300); const shop = await scr(); await back(); ok(/shop|garage/.test(shop) && await scr() === 'kart', 'kart > Garaj > geri: kart', shop); await tap('.kyukari', '', 500); s = await state(); ok(s.run && s.run !== 'tepedenLimana' && !(await scr()) && near(s, await roll(s.run)) < 9, 'Yukarı çık: sıradaki hat', s.run);
  await finish(); await at('kart', 'ikinci iniş'); await run(700); await tap('.kart .btn', 'Bir daha', 500); s = await state(); ok(s.run === 'tepedenLimana' && near(s, await roll(s.run)) < 9, 'Bir daha: aynı hattın başı'); await finish(); await run(700); await back(); await run(700); s = await state(); ok(!(await scr()) && !s.run && s.y > 1 && s.mode === 'ride' && near(s, { x: -7, z: 172 }) < 6, 'geri: kart kapanır, rıhtımda serbest', `${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)}`);

  // --- Klavye: odak ve oklar ---
  const key = async (k, ms = 120) => { await page.keyboard.press(k); await run(ms); }, focus = () => h.eval(() => document.activeElement?.innerText?.trim().split('\n')[0] || '');
  await key('Escape'); await at('pause', 'Esc: mola'); ok(await focus() === 'Devam', 'molada odak Devam\'da', await focus()); await key('ArrowDown'); ok(await focus() === 'Yukarı çık', 'aşağı ok'); await key('Enter'); await at('quick', 'Enter: liste'); ok(await h.eval(() => document.activeElement.classList.contains('ilk')), 'listede odak önerilen hatta'); await key('ArrowRight'); const f1 = await focus(); await key('ArrowDown'); ok(f1 && await focus() !== f1, 'listede oklar gezer', `${f1} > ${await focus()}`); await key('Escape'); await key('Escape'); await at(null, 'Esc Esc: sürüş');
  await finish(); await run(700); ok((await focus()).includes('Yukarı çık'), 'kartta odak Yukarı çık\'ta', await focus()); await key('ArrowLeft'); ok(await focus() === 'Garaj', 'sol ok: Garaj', await focus()); await key('ArrowRight'); await key('Enter', 500); s = await state(); ok(!!s.run && !(await scr()), 'Enter: yukarı', s.run); await h.eval(() => __game.actions.abortMission()); await ground();

  // --- Oyun kolu: 0 seç, 1 geri, 9 mola, sol çubuk gezdirir ---
  await h.eval(() => { window.__kol = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [__kol]; dispatchEvent(new Event('gamepadconnected')); }); await run(120);
  const pad = async (i, ms = 300) => { for (const on of [true, false]) { await h.eval(([i, on]) => { __kol.buttons[i].pressed = on; }, [i, on]); await run(on ? 80 : ms); } }, tilt = async (x, y) => { await h.eval(([x, y]) => { __kol.axes[0] = x; __kol.axes[1] = y; }, [x, y]); await run(80); await h.eval(() => { __kol.axes[0] = __kol.axes[1] = 0; }); await run(80); };
  await pad(9); await at('pause', 'kol: mola'); await tilt(0, 1); ok(await focus() === 'Yukarı çık', 'kol: çubuk aşağı'); await pad(0); await at('quick', 'kol: liste'); await pad(1); await at('pause', 'kol: geri'); await pad(1); await at(null, 'kol: sürüş');
  await finish(); await run(700); await tilt(-1, 0); await tilt(1, 0); ok((await focus()).includes('Yukarı çık'), 'kol: kartta gezinme', await focus()); await pad(0, 600); s = await state(); ok(!!s.run && !(await scr()), 'kol: kartın büyük düğmesi', s.run); await finish(); await run(700); await pad(0, 600); s = await state(); ok(!!s.run && !(await scr()), 'kol: gezinmeden basınca da yukarı', s.run);
  await h.eval(() => { navigator.getGamepads = () => []; __game.actions.abortMission(); }); await run(80); if (await scr()) await h.eval(() => __game.ui.close()); await ground();

  // --- Dükkân: dene, bitir, satın al ---
  await h.eval(() => { const D = __game.store.data; D.money = 90000; D.level = 9; }); await list(); await tap('.yer', 'Dükkân', 300); await at('shop', 'listeden dükkân'); await tap('.gtab[data-g=bisiklet]'); const own = (await state()).bike;
  await find('.card:not(.locked)').first().tap(); const pick = await h.eval(() => { const c = [...document.querySelectorAll('.shop:not([hidden]) .card')].find(q => q.querySelector('.price:not(.poor)')); c.scrollIntoView({ inline: 'center' }); c.dataset.dene = 1; return c._id; });
  await tap('[data-dene]'); await tap('.try', 'Dene', 500); s = await state(); ok(s.trial === pick && s.bike === own && !(await scr()), 'Dene: hemen sürüş', `${pick}, para ${s.money}`); ok(await find('.trial').count() === 1, 'kalan süre görünür', await find('.trial b').innerText());
  await tap('.tend'); ok(!(await state()).trial && !(await find('.trial').count()), 'Bitir: deneme kapandı');
  await list(); await tap('.yer', 'Dükkân', 300); await tap('.gtab[data-g=bisiklet]'); await h.eval(id => { const c = [...document.querySelectorAll('.shop:not([hidden]) .card')].find(q => q._id === id); c.scrollIntoView({ inline: 'center' }); c.dataset.al = 1; }, pick); await tap('[data-al]'); await tap('.buy .big', 'Satın al', 200);
  s = await state(); ok(s.bike === pick && s.money < 90000, 'satın alındı ve takıldı', `90000 -> ${s.money}`); ok(await find('.buy .big', 'Bindiğin bu').count() === 1, 'düğme "Bindiğin bu" oldu'); await back(); await at(null, 'dükkândan geri: sürüş');

  // --- Başlıktaki garajdan deneme: oyun da başlar ---
  await pause(); await tap('.nokta', 'Ana ekran', 300); await at('title', 'ana ekran'); ok((await find('.arrow', 'Oyna').innerText()).includes('Kaldığın yerden'), 'Oyna: kaldığın yerden'); await tap('.arrow', 'Garaj', 300); await tap('.gtab[data-g=bisiklet]'); await h.eval(() => document.querySelector('.shop:not([hidden]) .addall').scrollIntoView({ inline: 'center' })); await tap('.addall');
  await h.eval(() => { const c = [...document.querySelectorAll('.shop:not([hidden]) .card')].find(q => q.querySelector('.price, .lock')); c.scrollIntoView({ inline: 'center' }); c.dataset.dene2 = 1; }); await tap('[data-dene2]'); await tap('.try', 'Dene', 500); s = await state();
  ok(!!s.trial && !(await scr()) && !(await h.eval(() => __game.demo)), 'başlıktan deneme oyunu başlatır', s.trial); await h.eval(() => __game.actions.endTry());

  // --- Kalite: kaydet ve yeniden başlat ---
  await pause(); await tap('.nokta', 'Ayarlar'); await tap('.tab', 'Görüntü'); ok(!(await find('.restart').count()), 'kalite aynıyken uyarı yok'); await tap('.seg', 'Orta'); ok(await find('.restart').count() === 1, 'kalite değişince yeniden başlatma önerilir'); await page.screenshot({ path: '.preview/ui-flow-kalite.png' });
  await h.eval(() => { window.__eski = 1; }); await find('.restart .btn').tap(); await page.waitForFunction('!window.__eski && window.__game', null, { timeout: 90000 }); ok(await h.eval(() => __game.store.data.settings.quality === 'mid' && __game.store.data.money > 0), 'yeniden açıldı, ayar ve para duruyor');
  h.log(bad ? `${bad} SORUN` : 'hepsi tamam'); if (bad) throw new Error(bad + ' akış denemesi tutmadı');
}
