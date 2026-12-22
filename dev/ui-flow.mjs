// Arayüz akışı gerçek dokunuşlarla, sahte Android kabuğu içinde: geri tuşu, Hızlı git kartları, dükkânda deneme ve satın alma,
// "Çık", titreşim, kalite değişince yeniden başlatma. node tools/play.mjs dev/ui-flow.mjs --size 844x390 --touch --q low [--url derlenmiş.html]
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
  await tap('.arrow', 'Oyna'); await at(null, 'Oyna'); ok(await h.eval(() => __kabuk.playing.at(-1)) === true, 'kabuk sürüşü öğrenir');
  const under = await h.eval(() => ['.pad.jump', '.pad.brake', '.stick', '.tip', '.mini', '.plate', '.cbtns', '.objective'].flatMap(q => [...document.querySelectorAll('.layer ' + q)].map(e => {
    const c = e.getBoundingClientRect(); return c.width && (c.left < 44 || c.right > innerWidth - 34 || c.bottom > innerHeight - 12) ? `${q} ${[c.left, c.right, c.bottom].map(Math.round)}` : '';
  })).filter(Boolean));
  ok(!under.length, 'çentikli telefonda kumanda ve göstergeler güvenli alanda açılır', under.join(' | '));

  const hop = async () => { const b = await page.locator('.touch-ui .pad.jump').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await run(60); return h.eval(() => __kabuk.buzz); };
  await run(200); const z1 = await hop(); await h.eval(() => __game.store.setting('buzz', false)); await run(900); const z2 = await h.eval(() => __kabuk.buzz), z3 = await hop(); ok(z1 > 0 && z3 === z2, 'titreşim kabuktan gelir, ayardan kapanır', `${z1} kez`); await run(900);

  // --- Geri tuşu her ekranda bir adım ---
  ok(await back() && await scr() === 'pause', 'sürerken geri: mola'); await back(); await at(null, 'molada geri: sürüş'); await back();
  for (const [row, name] of [['Hızlı git', 'quick'], ['Harita', 'map'], ['Görevler', 'missions'], ['Garaj', 'garage'], ['Kontroller', 'settings'], ['Ayarlar', 'settings']]) {
    await tap('.row', row); const s = await scr(); await back(); ok(s === name && await scr() === 'pause', `mola > ${row} > geri`, s);
  }
  await tap('.row', 'Ayarlar'); await tap('.tab', 'Kayıt'); await tap('.btn', 'Sıfırla'); ok(await find('.btn', 'Evet, sil').count() === 1, 'sıfırlama önce sorar'); await back();
  ok(await scr() === 'settings' && !(await find('.btn', 'Evet, sil').count()), 'geri: önce onay kapanır'); await back(); await at('pause', 'sonra mola');
  await tap('.row', 'Görevler'); await tap('.btn', 'Haritada'); ok(await scr() === 'map' && await find('.mapcard').count() === 1, 'görevden haritaya, kart açık'); await back(); ok(await scr() === 'map' && !(await find('.mapcard').count()), 'geri: önce kart');
  await back(); await at('missions', 'sonra görevler'); await back(); await back(); await at(null, 'sonra mola ve sürüş');

  // --- Hızlı git ---
  const places = await h.eval(() => { const w = __game.world, s = id => { const q = w.shuttleStops.find(p => p.id === id); return { x: q.x, z: q.z }; }; return { zirve: s('zirve'), park: s('park'), liman: s('liman') }; });
  const quick = async () => { if (await scr()) await h.eval(() => __game.ui.close()); await tap('.mini-btn.quick'); };
  await quick(); await at('quick', 'Hızlı git düğmesi'); const names = await h.eval(() => [...document.querySelectorAll('.qcard')].map(c => c.innerText.replace(/\s+/g, ' '))); ok(names.length >= 6 && names.length <= 8, 'kart sayısı', names.join(' | '));
  await tap('.qact', 'İşaret koy'); const home = await state(); ok(!!home.mark && await scr() === null, 'işaret kondu');
  await quick(); await tap('.q-stairs', '', 900); let s = await state(), to = await h.eval(id => { const r = __game.world.races.find(q => q.id === id || id.endsWith(q.id)); return r && r.points[0]; }, s.run || ''); ok(!!to && near(s, to) < 30 && !(await scr()), 'Merdiven: yarışın başında', s.run);
  await quick(); ok(await find('.qact', 'Görevi bırak').count() === 1, 'görevdeyken bırakma düğmesi'); await tap('.qact', 'Görevi bırak'); ok(!(await state()).run, 'görev bırakıldı');
  await quick(); await tap('.q-transfer', '', 1000); s = await state(); to = await h.eval(id => { const t = __game.world.transfers.find(q => id.endsWith(q.id)); return t && { ...t.from, name: t.name }; }, s.run || ''); const d = to ? near(s, to) : 1e9;
  ok(d > 2 && d < 24 && s.mode === 'ride', 'Transfer: kalkışın gerisinde', to && `${to.name}, ${d.toFixed(1)} m geride`); ok(s.mark && near(s.mark, home.mark) < 0.1, 'işaret eski yerinde'); await h.eval(() => __game.actions.abortMission());
  for (const id of ['zirve', 'park', 'liman']) { await quick(); await tap(`.qcard:nth-child(${3 + ['zirve', 'park', 'liman'].indexOf(id)})`, '', 900); s = await state(); ok(near(s, places[id]) < 8 && !(await scr()), id + ' durağında', near(s, places[id]).toFixed(1) + ' m'); }
  await quick(); await tap('.q-mark', '', 900); s = await state(); ok(near(s, home.mark) < 8, 'İşaretin: geri dönüldü');
  await quick(); const cam0 = await h.eval(() => __game.cam.mode); await tap('.qact', 'Kamera'); ok(await h.eval(() => __game.cam.mode) !== cam0, 'kamera değişti'); await h.eval(() => __game.store.setting('cam', 0));
  await h.eval(() => { const q = __game.world.spawn; __game.ph.place(q.x, q.y, q.z, q.yaw, 6); }); await run(200); await quick(); const fast = (await state()).v; await tap('.qact', 'Bisikletten in', 1800); s = await state();
  ok(fast > 4 && s.mode === 'walk', 'hareket hâlindeyken "in": durur, sonra iner', `${fast.toFixed(1)} m/s idi`); await quick(); await tap('.qact', 'Bisiklete bin', 250); ok((await state()).mode === 'ride', 'yeniden binildi');

  // --- Dükkân: dene, bitir, satın al ---
  await h.eval(() => { const D = __game.store.data; D.money = 90000; D.level = 9; }); await quick(); await tap('.q-shop', '', 300); await at('shop', 'Dükkân kartı'); await tap('.gtab[data-g=bisiklet]'); const own = (await state()).bike;
  await find('.card:not(.locked)').first().tap(); const pick = await h.eval(() => { const c = [...document.querySelectorAll('.shop:not([hidden]) .card')].find(q => q.querySelector('.price:not(.poor)')); c.scrollIntoView({ inline: 'center' }); c.dataset.dene = 1; return c._id; });
  await tap('[data-dene]'); await tap('.try', 'Dene', 500); s = await state(); ok(s.trial === pick && s.bike === own && !(await scr()), 'Dene: hemen sürüş', `${pick}, para ${s.money}`); ok(await find('.trial').count() === 1, 'kalan süre görünür', await find('.trial b').innerText());
  await tap('.tend'); ok(!(await state()).trial && !(await find('.trial').count()), 'Bitir: deneme kapandı');
  await quick(); await tap('.q-shop', '', 300); await tap('.gtab[data-g=bisiklet]'); await h.eval(id => { const c = [...document.querySelectorAll('.shop:not([hidden]) .card')].find(q => q._id === id); c.scrollIntoView({ inline: 'center' }); c.dataset.al = 1; }, pick); await tap('[data-al]'); await tap('.buy .big', 'Satın al', 200);
  s = await state(); ok(s.bike === pick && s.money < 90000, 'satın alındı ve takıldı', `90000 -> ${s.money}`); ok(await find('.buy .big', 'Bindiğin bu').count() === 1, 'düğme "Bindiğin bu" oldu'); await back(); await at(null, 'dükkândan geri: sürüş');

  // --- Başlıktaki garajdan deneme: oyun da başlar ---
  await back(); await tap('.row', 'Ana ekran', 300); await at('title', 'ana ekran'); await tap('.arrow', 'Garaj', 300); await tap('.gtab[data-g=bisiklet]'); await h.eval(() => document.querySelector('.shop:not([hidden]) .addall').scrollIntoView({ inline: 'center' })); await tap('.addall');
  await h.eval(() => { const c = [...document.querySelectorAll('.shop:not([hidden]) .card')].find(q => q.querySelector('.price, .lock')); c.scrollIntoView({ inline: 'center' }); c.dataset.dene2 = 1; }); await tap('[data-dene2]'); await tap('.try', 'Dene', 500); s = await state();
  ok(!!s.trial && !(await scr()) && !(await h.eval(() => __game.demo)), 'başlıktan deneme oyunu başlatır', s.trial); await h.eval(() => __game.actions.endTry());

  // --- Kalite: kaydet ve yeniden başlat ---
  await back(); await tap('.row', 'Ayarlar'); await tap('.tab', 'Görüntü'); ok(!(await find('.restart').count()), 'kalite aynıyken uyarı yok'); await tap('.seg', 'Orta'); ok(await find('.restart').count() === 1, 'kalite değişince yeniden başlatma önerilir'); await page.screenshot({ path: '.preview/ui-flow-kalite.png' });
  await h.eval(() => { window.__eski = 1; }); await find('.restart .btn').tap(); await page.waitForFunction('!window.__eski && window.__game', null, { timeout: 90000 }); ok(await h.eval(() => __game.store.data.settings.quality === 'mid' && __game.store.data.money > 0), 'yeniden açıldı, ayar ve para duruyor');
  h.log(bad ? `${bad} SORUN` : 'hepsi tamam'); if (bad) throw new Error(bad + ' akış denemesi tutmadı');
}
