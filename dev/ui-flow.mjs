// Arayüz akışı gerçek dokunuşlarla, sahte Android kabuğu içinde: geri tuşu, mola, harita, görevler, "Yukarı çık", servis, sonuç fişi, klavye ve kolla gezinme,
// garajda deneme ve satın alma, "Çık", titreşim, kalite değişince yeniden başlatma. node tools/play.mjs dev/ui-flow.mjs --size 844x390 --touch --q low [--url derlenmiş.html]
import sozluk from '../src/i18n/tr.js';
const tr = s => sozluk[s] || s; // dünyanın adları İngilizcedir, ekranda Türkçesi yazar
export default async function (h) {
  const { page } = h; let bad = 0;
  const ok = (c, name, info = '') => { if (!c) bad++; h.log(c ? 'tamam' : 'HATA ', name, info); };
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['tr'] }); // betik Türkçe sözlerle arar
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
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches), scr = () => h.eval(() => __game.ui.screen), back = async () => { const r = await h.eval(() => JFHost.back()); await run(60); return r; };
  const find = (sel, text) => page.locator('.ui ' + sel, text ? { hasText: text } : undefined).filter({ visible: true }).first(), press = e => (touch ? e.tap({ timeout: 8000 }) : e.click({ timeout: 8000 }));
  const tap = async (sel, text, ms = 140) => { await press(find(sel, text)); await run(ms); }, has = async (sel, text) => (await find(sel, text).count()) === 1;
  const at = async (want, name) => { const s = await scr(); ok(s === want, name, s === want ? '' : `beklenen ${want}, açık olan ${s}`); };
  const state = () => h.eval(() => {
    const { P, missions: m, actions: a, store: s } = __game; return { x: P.pos.x, y: P.pos.y, z: P.pos.z, v: P.speed, mode: P.mode, run: m.active?.id || null, trial: a.trial?.id || null, bike: s.data.loadout.bike, money: s.data.money, mark: a.marker && { ...a.marker } };
  });
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  /** Haritada bir yere dokunur: açılışta ortada oyuncu vardır, ölçek mapscreen.js open ile aynıdır. */
  const point = async (x = 0, z = 0) => { const q = await h.eval(([x, z]) => { const c = document.querySelector('.harita canvas').getBoundingClientRect(), s = Math.max(1.35, Math.min(2.6, c.width / 500)); return [c.x + c.width / 2 + x * s, c.y + c.height / 2 + z * s]; }, [x, z]); await (touch ? page.touchscreen.tap(...q) : page.mouse.click(...q)); await run(500); };

  await h.load(); await h.eval(() => __game.manual(true)); await run(300);
  // --- Başlık ---
  await at('title', 'oyun başlıkta açılır'); ok(await back() === false && await scr() === 'title', 'başlıkta geri tuşu kabuğa kalır'); await tap('.kose .simge:last-child'); ok(await h.eval(() => __kabuk.exit) === 1, '"Çık" uygulamayı kapatır');
  await tap('.levha', 'Garaj'); await at('garage', 'başlıktan garaj'); await back(); await at('title', 'geri: başlık'); await tap('.kose .simge:nth-last-child(2)'); await at('settings', 'başlıktan ayarlar'); await tap('.btn', 'Diğer'); await tap('.gad', 'Kayıt');
  ok(await has('.diger', '9.9.9'), 'sürüm kabuktan okunur'); await back(); await at('settings', 'geri: ayarlar'); await back(); await at('title', 'geri: başlık');
  ok((await find('.ok', 'Sür').innerText()).includes('Tepeden Limana'), 'Oyna\'nın altında ilk hattın adı'); await tap('.ok', 'Sür'); await at(null, 'Oyna'); ok((await state()).run === 'tepedenLimana', 'Oyna ilk hattı başlatır'); ok(await h.eval(() => __kabuk.playing.at(-1)) === true, 'kabuk sürüşü öğrenir');
  await h.eval(() => { for (const k of ['steer', 'hop', 'trick', 'teker']) __game.store.data.done['ders:' + k] = 1; }); // derslerin ağır çekimi süreleri uzatır
  const under = await h.eval(() => ['.pad.jump', '.pad.brake', '.stick', '.mini', '.plate', '.mini-btn', '.short', '.objective'].flatMap(q => [...document.querySelectorAll('.layer ' + q)].map(e => {
    const c = e.getBoundingClientRect(); return c.width && (c.left < 44 || c.right > innerWidth - 34 || c.bottom > innerHeight - 12) ? `${q} ${[c.left, c.right, c.bottom].map(Math.round)}` : '';
  })).filter(Boolean));
  ok(!under.length, 'çentikli telefonda kumanda ve göstergeler güvenli alanda açılır', under.join(' | '));

  if (touch) {
    const count = () => h.eval(() => __kabuk.buzz), hop = async () => { const n = await count(), b = await page.locator('.touch-ui .pad.jump').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); for (let i = 0; i < 12 && await count() === n; i++) await run(100); return count(); }; // erken basılan zıplama dudakta yapılır (assist.js early)
    await run(200); const z1 = await hop(); await h.eval(() => __game.store.setting('buzz', false)); await run(900); const z2 = await h.eval(() => __kabuk.buzz), z3 = await hop(); ok(z1 > 0 && z3 === z2, 'titreşim kabuktan gelir, ayardan kapanır', `${z1} kez`); await run(900);
  }

  // --- Geri tuşu her ekranda bir adım ---
  ok(await back() && await scr() === 'pause', 'sürerken geri: mola'); await back(); await at(null, 'molada geri: sürüş'); await back();
  for (const [sel, row, name] of [['.levha', 'Yukarı çık', 'quick'], ['.levha', 'Garaj', 'garage'], ['.kesik', 'Harita', 'map'], ['.levha', 'Görevler', 'missions'], ['.mola .kose .simge:last-child', '', 'settings']]) {
    await tap(sel, row); const s = await scr(); await back(); ok(s === name && await scr() === 'pause', `mola > ${row} > geri`, s);
  }
  await tap('.mola .kose .simge:last-child'); await tap('.btn', 'Diğer'); await tap('.gad', 'Kayıt'); await tap('.sat .btn', 'Sil'); ok(await has('.sat', 'Emin misin?'), 'kaydı silmeden önce sorar'); await back();
  ok(await scr() === 'more' && !(await has('.sat', 'Emin misin?')), 'geri: önce onay kapanır'); await back(); await at('settings', 'sonra ayarlar'); await back(); await at('pause', 'sonra mola'); await back();

  // --- Mola ve "Yukarı çık" ---
  const pause = async () => { if (await scr()) await h.eval(() => __game.ui.close()); await back(); }, list = async () => { await pause(); await tap('.mola .levha', 'Yukarı çık'); };
  const roll = id => h.eval(id => __game.missions.rollPoint(id), id), ground = () => h.eval(() => { const q = __game.world.spawn; __game.missions.abort(); __game.finale.clear(); __game.bus.emit('respawn', { travel: true }); __game.ph.place(q.x, q.y, q.z, q.yaw, 0); });
  await pause(); ok(await has('.sadece .btn', 'Bırak'), 'görevdeyken molada bırakma düğmesi'); await tap('.sadece .btn', 'Bırak'); let s = await state(); ok(!s.run && await scr() === null, 'görev bırakıldı');
  await ground(); await run(300); await pause(); ok(!(await has('.sadece .btn', 'Bırak')) && await has('.sadece .btn', 'Yürü'), 'görevsizken bırakma düğmesi yok');
  ok(await h.eval(() => [...document.querySelectorAll('.mola button:not(.simge)')].filter(b => b.offsetWidth).length) <= 8, 'molada en çok sekiz düğme, köşedeki iki simge dışında');
  await list(); await at('quick', 'mola > Yukarı çık'); const names = await h.eval(() => [...document.querySelectorAll('.hbuyuk h3, .hkart b')].map(c => c.textContent)), next = await h.eval(() => __game.missions.nextLine()); ok(names.length === await h.eval(() => __game.missions.lines.length), 'bütün hatlar listede', names.join(' | '));
  for (const [sel, id] of [['.hbuyuk .btn', next.id], ['.hkart:nth-child(2)', null]]) {
    if (await scr() !== 'quick') await list(); await tap(sel, '', 420); s = await state(); const d = near(s, await roll(s.run)); ok(s.run && (!id || s.run === id) && d < 9 && s.v > 3 && !(await scr()), `${id ? 'büyük' : 'küçük'} fotoğraf: hattın tepesinde yuvarlanarak başlar`, `${s.run}, ${d.toFixed(1)} m, ${s.v.toFixed(1)} m/s`);
  }

  // --- Harita: işaret koy, geri dön, kaldır ---
  await ground(); await run(300); await pause(); await tap('.kesik'); await at('map', 'moladan harita'); await point(); ok(await has('.mkart', 'Buradasın'), 'haritada kendine dokununca kart'); await back(); ok(await scr() === 'map' && !(await has('.mkart')), 'geri: önce kart'); await point();
  await tap('.mkart .btn', 'İşaret koy'); ok(await has('.mkart', 'İşaretin'), 'işaret kondu'); const home = await state(); ok(!!home.mark, 'işaretin yeri belli'); await back(); await back();
  await tap('.kesik'); const stop = await h.eval(() => { const g = __game, P = g.P.pos, q = g.world.shuttleStops.map(s => ({ id: s.id, name: s.name, x: s.x, z: s.z, dx: s.x - P.x, dz: s.z - P.z })).sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz)); return q.find(s => Math.hypot(s.dx, s.dz) > 20); });
  if (Math.abs(stop.dx) < 120 && Math.abs(stop.dz) < 60) { await point(stop.dx, stop.dz); ok(await has('.mkart', tr(stop.name)) && await find('.mkart .btn.yellow').count() === 1, 'haritada durağa dokununca kart ve tek sarı düğme', stop.name); await tap('.mkart .btn', 'Git', 900); s = await state(); ok(near(s, stop) < 8 && !(await scr()), 'haritadan durağa gidildi', near(s, stop).toFixed(1) + ' m'); }

  // --- Görevler: transfer kalkışın gerisinden başlar; işaret yerinde kalır ---
  await pause(); await tap('.levha', 'Görevler'); const tabs = await h.eval(() => [...document.querySelectorAll('.gorev .gad b')].map(q => q.textContent).filter(q => q !== 'Transferler')); for (const t of [...tabs, 'Transferler']) { await tap('.gad', t); ok(await find('.gorev .btn.yellow').count() <= 1, `görevler, ${t}: en çok bir sarı düğme`); }
  const secili = await find('.gyan h3').innerText(); await tap('.gorev .btn.yellow', 'Git', 1000); s = await state(); const to = await h.eval(id => { const t = __game.world.transfers.find(q => id.endsWith(q.id)); return t && { ...t.from, name: t.name }; }, s.run || ''), gap = to ? near(s, to) : 1e9;
  ok(gap > 2 && gap < 24 && s.mode === 'ride' && tr(to.name) === secili, 'transfer: kalkışın gerisinde', to && `${to.name}, ${gap.toFixed(1)} m geride`); ok(s.mark && near(s.mark, home.mark) < 0.1, 'işaret eski yerinde'); await h.eval(() => __game.actions.abortMission());
  await run(200); await pause(); await tap('.sadece .btn', 'İşarete dön', 900); s = await state(); ok(near(s, home.mark) < 8 && !(await scr()), 'moladan işarete dönüldü'); await pause(); await tap('.kesik'); await point(home.mark.x - s.x, home.mark.z - s.z); await tap('.mkart .btn', 'Kaldır'); ok(!(await state()).mark, 'işaret kaldırıldı'); await back();

  // --- Servis: durağın önündeki düğme, sonra duraklar ---
  /** Kapının önüne on iki metre geriden gelir (ışınlanan, tam indiği yerdeki kapının düğmesini bir süre görmez) ve düğme çıkana dek durur. */
  const door = async (id, text) => {
    const at = back => h.eval(([id, back]) => { const g = __game, w = g.world, q = id === 'shop' ? w.places.shop : w.shuttleStops.find(s => s.id === id), yaw = q.yaw || 0, x = q.x - Math.sin(yaw) * back, z = q.z - Math.cos(yaw) * back; g.ph.place(x, g.ground.height(x, z, (q.y ?? g.ground.height(q.x, q.z)) + 2), z, yaw, 0); }, [id, back]);
    await h.eval(() => __game.missions.abort()); await at(12); await run(30); for (let i = 0; i < 20 && !(await has('.prompt', text)); i++) { await at(0); await run(120); } await tap('.prompt', text, 300);
  };
  for (const [id, name] of [['zirve', tr('Cresta Peak')], ['park', tr('The Quarry')], ['liman', tr('The Harbour')]]) {
    if (await scr()) await h.eval(() => __game.ui.close());
    await door('meydan', 'Servise bin'); await at('stops', 'durakta servis');
    await tap('.durak', name, 900); s = await state(); const p = await h.eval(id => { const q = __game.world.shuttleStops.find(p => p.id === id); return { x: q.x, z: q.z }; }, id); ok(near(s, p) < 8 && !(await scr()), id + ' durağında', near(s, p).toFixed(1) + ' m');
  }
  await h.eval(() => { const q = __game.world.spawn; __game.ph.place(q.x, q.y, q.z, q.yaw, 6); }); await run(200); const fast = (await state()).v; await pause(); await tap('.sadece .btn', 'Yürü', 1800); s = await state();
  ok(fast > 4 && s.mode === 'walk', 'hareket hâlindeyken "Yürü": durur, sonra iner', `${fast.toFixed(1)} m/s idi`); await pause(); await tap('.sadece .btn', 'Bin', 250); ok((await state()).mode === 'ride', 'yeniden binildi');

  // --- Sonuç fişi: gerçek hattın son kapıları geçilir, rampadan denize ---
  const finish = async () => {
    await h.eval(() => { const g = __game, P = g.P; g.actions.lift('tepedenLimana'); }); await run(420);
    await h.eval(() => { const g = __game, { P, missions: m } = g, G = g.world.races.find(r => r.id === 'tepedenLimana').points, R = m.active.run; for (let i = 0; i < 30 && R.phase === 'fly'; i++) g.frame(1 / 30); for (const q of G.slice(0, -2)) for (const d of [-0.3, 0.3]) { P.pos.set(q.x + Math.sin(q.yaw) * d, q.y + 0.05, q.z + Math.cos(q.yaw) * d); R.update(1 / 60, P, 0); } const q = G.at(-2); g.bus.emit('respawn', {}); g.ph.place(q.x, q.y, q.z, q.yaw, 7); });
    for (let i = 0; i < 40 && await scr() !== 'kart'; i++) await run(200);
  };
  const kart = () => h.eval(() => { const q = s => document.querySelector('.kart ' + s), g = __game; return { sea: g.finale.phase, name: q('h2').textContent, seal: q('.damga').className, sum: q('.ktoplam b').textContent, gift: !q('.khediye').hidden && q('.khediye').innerText.replace(/\s+/g, ' '), up: q('.mkart h3').textContent, money: g.store.data.money }; });
  const m0 = (await state()).money; await finish(); await at('kart', 'hat bitince sonuç fişi'); await run(2600); let k = await kart(); ok(k.sea === 'sea' && k.name === 'Tepeden Limana' && /gold|silver|bronze/.test(k.seal) && k.sum.replace(/\D/g, '') > 1500 && k.money > m0 + 1500 && k.gift, 'fiş: madalya, para, hediye', JSON.stringify(k));
  await tap('.kart .btn', 'Garaj', 300); await at('garage', 'fiş > Garaj'); await back(); await at('kart', 'geri: fiş'); await tap('.kart .btn', 'Yukarı çık', 500); s = await state(); ok(s.run && s.run !== 'tepedenLimana' && !(await scr()) && near(s, await roll(s.run)) < 9, 'Yukarı çık: sıradaki hat', s.run);
  await finish(); await at('kart', 'ikinci iniş'); await run(700); await tap('.kart .btn', 'Bir daha', 500); s = await state(); ok(s.run === 'tepedenLimana' && near(s, await roll(s.run)) < 9, 'Bir daha: aynı hattın başı'); await finish(); await run(700); await back(); await run(700); s = await state(); ok(!(await scr()) && !s.run && s.y > 1 && s.mode === 'ride' && near(s, { x: -7, z: 172 }) < 6, 'geri: fiş kapanır, rıhtımda serbest', `${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)}`);

  // --- Klavye: odak ve oklar ---
  const key = async (k, ms = 120) => { await page.keyboard.press(k); await run(ms); }, focus = () => h.eval(() => { const e = document.activeElement; return (e?.innerText || e?.getAttribute('aria-label') || '').trim().split('\n')[0]; });
  await key('Escape'); await at('pause', 'Esc: mola'); ok(await focus() === 'Devam', 'molada odak Devam\'da', await focus()); for (let i = 0; i < 4 && await focus() !== 'Yukarı çık'; i++) await key('ArrowUp'); ok(await focus() === 'Yukarı çık', 'yukarı ok', await focus()); await key('Enter'); await at('quick', 'Enter: hatlar'); ok(await h.eval(() => document.activeElement.matches('.hbuyuk .btn')), 'odak sıradaki hattın düğmesinde'); await key('ArrowRight'); const f1 = await focus(); await key('ArrowRight'); ok(f1 && f1 !== 'Yukarı çık' && await focus() !== f1, 'fotoğraflarda oklar gezer', `${f1} > ${await focus()}`); await key('Escape'); await key('Escape'); await at(null, 'Esc Esc: sürüş');
  await finish(); await run(700); ok(await focus() === 'Yukarı çık', 'fişte odak Yukarı çık\'ta', await focus()); await key('ArrowUp'); const f2 = await focus(); ok(/Bir daha|Garaj|Serbest/.test(f2), 'yukarı ok: küçük düğmeler', f2); await key('ArrowDown'); await key('Enter', 500); s = await state(); ok(!!s.run && !(await scr()), 'Enter: yukarı', s.run); await h.eval(() => __game.actions.abortMission()); await ground();

  // --- Oyun kolu: 0 seç, 1 geri, 9 mola, sol çubuk gezdirir ---
  await h.eval(() => { window.__kol = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [__kol]; dispatchEvent(new Event('gamepadconnected')); }); await run(120);
  const pad = async (i, ms = 300) => { for (const on of [true, false]) { await h.eval(([i, on]) => { __kol.buttons[i].pressed = on; }, [i, on]); await run(on ? 80 : ms); } }, tilt = async (x, y) => { await h.eval(([x, y]) => { __kol.axes[0] = x; __kol.axes[1] = y; }, [x, y]); await run(80); await h.eval(() => { __kol.axes[0] = __kol.axes[1] = 0; }); await run(80); };
  await pad(9); await at('pause', 'kol: mola'); for (let i = 0; i < 4 && await focus() !== 'Yukarı çık'; i++) await tilt(0, -1); ok(await focus() === 'Yukarı çık', 'kol: çubuk yukarı', await focus()); await pad(0); await at('quick', 'kol: hatlar'); await pad(1); await at('pause', 'kol: geri'); await pad(1); await at(null, 'kol: sürüş');
  await finish(); await run(700); await tilt(0, -1); await tilt(0, 1); ok(await focus() === 'Yukarı çık', 'kol: fişte gezinme', await focus()); await pad(0, 600); s = await state(); ok(!!s.run && !(await scr()), 'kol: fişin büyük düğmesi', s.run); await finish(); await run(700); await pad(0, 600); s = await state(); ok(!!s.run && !(await scr()), 'kol: gezinmeden basınca da yukarı', s.run);
  await h.eval(() => { navigator.getGamepads = () => []; __game.actions.abortMission(); }); await run(80); if (await scr()) await h.eval(() => __game.ui.close()); await ground();

  // --- Garaj: sokaktaki kapıdan gir, dene, bitir, satın al ---
  await h.eval(() => { const D = __game.store.data; D.settings.bol = 'kapali'; D.money = 90000; D.level = 9; }); await run(120); await door('shop', 'Dükkâna gir'); await at('garage', 'dükkânın kapısından pano'); ok(await has('.garaj .geri', 'Dükkân'), 'tabelada Dükkân yazar');
  await tap('.rad', 'Bisiklet'); const own = (await state()).bike, pick = await h.eval(() => { const c = [...document.querySelectorAll('.urun:not(.kilit)')].find(q => q.querySelector('.fiyat')); c.scrollIntoView({ block: 'center' }); c.dataset.dene = 1; return c._id; });
  await tap('[data-dene]'); await tap('.kunye .btn', 'Dene', 500); s = await state(); ok(s.trial === pick && s.bike === own && !(await scr()), 'Dene: hemen sürüş', `${pick}, para ${s.money}`); ok(await has('.otime') && !(await has('.trial')), 'sürerken kalan süre üstteki tabelada', await find('.otime').innerText());
  for (let i = 0; i < 40 && !(await h.eval(() => document.querySelector('.hud').classList.contains('still'))); i++) { await h.eval(() => { const g = __game, q = g.world.spawn; g.ph.place(q.x, q.y, q.z, q.yaw, 0); }); await run(120); }
  ok(await has('.trial'), 'durunca deneme plakası ve Bitir', await find('.trial b').innerText());
  await tap('.tend'); ok(!(await state()).trial && !(await has('.trial')), 'Bitir: deneme kapandı');
  await pause(); await tap('.mola .levha', 'Garaj', 300); await tap('.rad', 'Bisiklet'); await h.eval(id => { const c = [...document.querySelectorAll('.urun')].find(q => q._id === id); c.scrollIntoView({ block: 'center' }); c.dataset.al = 1; }, pick); await tap('[data-al]'); await tap('.kunye .btn.yellow', 'Al, ', 200);
  s = await state(); ok(s.bike === pick && s.money < 90000, 'satın alındı ve takıldı', `90000 -> ${s.money}`); ok(await has('.urun[aria-selected=true] .takili', 'Bindiğin') && !(await find('.kunye .btn').count()), 'ipte "Bindiğin" yazar, künyede düğme kalmaz'); await back(); await at('pause', 'garajdan geri: mola');

  // --- Başlıktaki garajdan deneme: oyun da başlar ---
  await tap('.mola .kose .simge', null, 300); await at('title', 'ana ekran'); ok((await find('.ok', 'Sür').innerText()).includes('Kaldığın yerden'), 'Oyna: kaldığın yerden'); await tap('.title .levha', 'Garaj', 300); await tap('.rad', 'Bisiklet');
  await h.eval(() => { const c = [...document.querySelectorAll('.urun')].find(q => q.querySelector('.fiyat')); c.scrollIntoView({ block: 'center' }); c.dataset.dene2 = 1; }); await tap('[data-dene2]'); await tap('.kunye .btn', 'Dene', 500); s = await state();
  ok(!!s.trial && !(await scr()) && !(await h.eval(() => __game.demo)), 'başlıktan deneme oyunu başlatır', s.trial); await h.eval(() => __game.actions.endTry());

  // --- Kalite: seç ve yeniden başlat ---
  await pause(); await tap('.mola .kose .simge:last-child'); ok(!(await has('.btn', 'Yeniden başlat')), 'kalite aynıyken yeniden başlatma yok'); await tap('.seg', 'Orta'); ok(await has('.btn.yellow', 'Yeniden başlat'), 'kalite değişince yeniden başlatma önerilir');
  await h.eval(() => { window.__eski = 1; }); await press(find('.btn', 'Yeniden başlat')); await page.waitForFunction('!window.__eski && window.__game', null, { timeout: 90000 }); ok(await h.eval(() => __game.store.data.settings.quality === 'mid' && __game.store.data.money > 0), 'yeniden açıldı, ayar ve para duruyor');
  h.log(bad ? `${bad} SORUN` : 'hepsi tamam'); if (bad) throw new Error(bad + ' akış denemesi tutmadı');
}
