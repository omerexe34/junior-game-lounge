import { worn } from '../data/catalog.js';
import { wrap } from '../core/math.js';
import { coins, dist, mark, num, t, time as clock, tn } from '../i18n/index.js';
import { h, icon, quickTap, reduced, replay, writer, toggler, shower, styler } from './dom.js';
import { createMinimap } from './minimap.js';
import { createCalls } from './sozler.js';
import { createBalance } from './denge.js';
import { createTrack } from './hatserit.js';

const STILL = 1.5, WAIT = 1.2; // m/s, sn: bundan yavaş ve bu kadar uzun durana bilgi açılır, yola çıkınca hepsi çekilir
const LINK = 1100, POP = 900, NOTE = 3400, KEEP = 60000; // ms: zincirin sözü; puan son değiştikten, söz yazıldıktan sonra ne kadar durur; durunca okunan bildirim; sürerken gelen bildirim ne kadar süre durmayı bekler
const GAP = 1500; // ms: kapıdaki fark
const CRISP = 12; // sn: yeni filmin düğmesi bu kadar durur
const SLOW = 95; // ms: yazılar saniyede en çok on kez değişir; göz daha hızlısını okuyamaz, telefon da boşuna boyamaz
const DIGITS = Array.from({ length: 200 }, (_, i) => String(i)), ANGLES = Array.from({ length: 120 }, (_, i) => `rotate(${i * 3}deg)`), digits = v => DIGITS[v] || String(v);
const minutes = s => clock(s, 0), SHORT = 22; // harf: sürerken okunabilen en uzun bildirim
const KEYS = { pedal: ['W'], steer: ['A', 'D'], hop: [t('Space')], trick: [t('Space')], teker: ['Q'], stoppie: ['S', 'S'] }; // klavyede dersin resmi tuştur; hareket, zıplama tuşunu havada basılı tutmaktır

/**
 * Oyun sırasındaki göstergeler. Sürerken yalnız duraklat düğmesi, hedefin yönü ve uzaklığı, kısa süren puan ve çok seyrek tek bir söz vardır;
 * harita, para, hedefin adı ve iki kestirme oyuncu durunca açılır. Kazanılan şey sürerken yazılmaz: sonuç kartı ya da plaka söyler.
 * update() her karede çağrılır: değer değişmedikçe DOM'a dokunmaz, yerleşim okumaz, bellek harcamaz (bkz. dom.js writer/toggler/shower/styler).
 */
export function createHud(ctx) {
  const { bus } = ctx, press = a => ctx.input?.press?.(a), tap = (sel, label, fn, name) => quickTap(ctx.btn(sel, label, fn, { 'aria-label': name, tabindex: -1 }));

  // --- Hep duran: duraklat, hedefin yönü ve uzaklığı (yarışta süre), isteyene hız ---
  const pause = tap('mini-btn', icon('pause'), () => press('pause'), t('Pause'));
  const oArrow = h('span.oarrow', null, icon('yon')), setTurn = styler(oArrow, 'transform', i => ANGLES[i]), oDist = h('b.odist'), setDist = writer(oDist, dist), oTime = h('b.otime'), setTime = writer(oTime, minutes);
  const oPlace = h('b.oplace'), oOf = h('small'), oWho = h('span.osira', null, oPlace, oOf), setPlaceN = writer(oPlace, digits), setOf = writer(oOf, v => '/' + digits(v)), showWho = shower(oWho), lamps = [0, 1, 2].map(() => h('i')), isik = h('div.isik', null, lamps), gapBox = h('div.ara', { hidden: true }), setGap = writer(gapBox), showGap = shower(gapBox); // yarışta sıra; başlangıç ışıkları; kapıda bir anlığına aradaki fark
  const high = h('div.oyuksek', null, oArrow, oWho), low = h('div.oalcak', null, oDist, oTime), chip = h('div.objective', { hidden: true }, high, low), track = createTrack(ctx), showChip = shower(chip), showHigh = shower(high), showLow = shower(low), showArrow = shower(oArrow), showDist = shower(oDist), showTime = shower(oTime);
  const kmhN = h('b'), setKmh = writer(kmhN, digits), kmh = h('div.kmh', { hidden: true }, kmhN, h('small', null, t('{n} km/h', { n: '' }).trim())), showKmh = shower(kmh);

  // --- Kısa süren: puan, tek söz, ilk kez girilen mahallenin adı, geri sayım ---
  const pts = h('b'), setPts = writer(pts, num), mul = h('span.cmul'), setMul = writer(mul, v => '×' + num(Math.round(v * 10) / 10)), showMul = shower(mul);
  const combo = h('div.combo', { hidden: true }, pts, mul), showCombo = shower(combo), word = h('div.word', { hidden: true, 'aria-live': 'polite' }), setWord = writer(word), showWord = shower(word), setLoud = toggler(word, 'iri');
  const run = h('b'), setRun = writer(run, v => '×' + num(v)), runName = h('span'), setRunName = writer(runName), halka = h('div.halka', { hidden: true }, runName, run), showRun = shower(halka); // merdivenden merdivene zincirin boyu: sözün altındaki koyu şerit, o inişte puan yazılmaz
  const place = h('div.place', { 'aria-live': 'polite' }), countN = h('b'), setCount = writer(countN), count = h('div.count', { hidden: true, 'aria-live': 'assertive' }, isik, countN), showCount = shower(count), setGo = toggler(count, 'basla');

  // --- Durunca açılanlar (.sees): harita, para ve seviye ya da deneme sürüşü, hedefin adı, iki kestirme ---
  const mini = createMinimap(ctx), miniBtn = tap('mini', mini.el, () => press('map'), t('Open the map'));
  const lvl = h('span'), setLevel = writer(lvl, n => t('Level {n}', { n })), moneyB = h('span.money'), setMoney = writer(moneyB, coins), delta = h('span.delta'), setDelta = writer(delta, v => '+' + coins(v));
  const left = h('b'), setLeft = writer(left, minutes), trial = h('div.trial', { hidden: true }, t('Test ride'), left, tap('tend', t('End|test ride'), () => ctx.act('endTry'), t('End the test ride')));
  const plate = h('div.plate', null, lvl, moneyB, delta), showPlate = shower(plate), showTrial = shower(trial);
  const line = h('b'), setLine = writer(line), more = h('span'), setMore = writer(more), showMore = shower(more), lineBox = h('div.line', { 'aria-live': 'polite', hidden: true }, line, more), showLine = shower(lineBox);
  const liftTo = h('small'), setLiftTo = writer(liftTo), lift = tap('short.cik', [icon('yon'), h('b', null, t('To the top')), liftTo], () => (ctx.has('lift') ? ctx.act('lift') : ctx.open('quick')), t('To the top')), showLift = shower(lift);
  const garage = tap('short.garaja', h('b', null, t('Garage')), () => (ctx.has('garage') ? ctx.act('garage') : ctx.open('garage')), t('Garage')), showGarage = shower(garage);
  const phone = tap('short.cep', [icon('telefon'), h('b', null, t('Phone'))], () => ctx.tel?.open(), t('Take out your phone')), showPhone = shower(phone);
  // Kaskın kamerası (game/kask-kayit.js): düğme yalnız kamera takılıyken durur, çekerken lamba yanar ve süre yazar
  const kask = ctx.kask, filmT = h('b'), setFilmT = writer(filmT, s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`), showFilmT = shower(filmT), film = tap('mini-btn.cek', [h('i'), filmT], () => kask.toggle(), t('Film the ride'), 'none'), showFilm = shower(film), setFilming = toggler(film, 'cekiyor'), moment = tap('short.an', h('b', null, t('Keep this moment')), () => kask.take(), t('Keep this moment')), showMoment = shower(moment);
  // Zil: yalnız gidonda zil takılıyken durur; çalınca öndekiler kenara çekilir (world/life-walkers.js bell)
  const ring = tap('mini-btn', icon('zil'), () => { press('bell'); ctx.buzz(12); }, t('Bell'), 'none'); ring.hidden = true; const showRing = shower(ring);
  // Göz düğmesi: takip kamerasıyla kaskın içi arasında tek dokunuşta gider gelir. Rakam şimdikini söyler: 1 kaskın içi, 3 arkadan
  const kisiN = h('b'), setKisi = writer(kisiN, digits), bakis = tap('mini-btn.bakis', [icon('goz'), kisiN], () => { press('view'); ctx.buzz(12); }, t('Switch between the helmet view and the view from behind'), 'none'), showBakis = shower(bakis);
  // Yeni film bir süre düğmesiyle durur: tam kalite yalnız oyun açıkken çizilebilir (game/film-hazir.js). Telefonla çekileninki telefon cebe girince görünür
  const crisp = tap('short.tam', h('b', null, t('Save in full quality')), () => { const id = crispId; crispT = 0; showCrisp(false); ctx.open('galeri', { id, keep: true }); }, t('Save in full quality')), showCrisp = shower(crisp); let crispId = 0, crispT = 0, crispTold = false;
  const fine = e => { if (e.what === 'rec') crispT = 0; if (e.what !== 'kept' || !e.best) return; crispId = e.id; crispT = CRISP; if (!crispTold) { crispTold = true; ctx.toast({ text: t('Save your film before you close the game'), sub: t('Full quality can only be made while the game stays open.') }); } }; bus.on('film', fine); bus.on('phone', fine);
  const FILM = { full: () => t('Your album is full. Delete something first.'), norec: () => t('This phone cannot film. Photos work.'), lost: () => t('That film could not be saved'), slow: () => t('Good moments are off, this phone gets slow') };
  bus.on('film', e => { if (e.what === 'rec' || e.what === 'cut') { ctx.sfx('rec'); ctx.buzz(24); } if (e.what === 'kept') { say(t('Film saved'), 4); pat(film, 1.25); } if (e.what === 'rec' && e.top) say(t('Room for {time}', { time: `${Math.floor(e.top / 60)}:${String(e.top % 60).padStart(2, '0')}` }), 5, 2600); const s = FILM[e.what]?.(); if (s) bus.emit('toast', { text: s, kind: e.what === 'slow' ? 'info' : 'bad' }); });
  // Kapının önünde yavaşlayınca yapılacak iş düğmenin kendisidir
  const pKey = h('kbd'), setKey = writer(pKey), pText = h('span'), setPrompt = writer(pText); let promptAct = 'interact';
  const prompt = quickTap(h('button.prompt', { type: 'button', tabindex: -1, hidden: true, onclick: () => press(promptAct) }, pKey, pText)), showPrompt = shower(prompt);
  const calls = createCalls(ctx), keys = h('div.tus', { hidden: true }); let keysFor = null;
  const denge = createBalance(ctx), el = h('div.hud', null, denge.el, h('div.cluster', null, chip, track.el, gapBox, place, h('div.kose1.sees', null, miniBtn, lineBox)), h('div.soz', null, h('div.sozust', null, word, combo), halka), h('div.corner', null, h('div.sees', null, plate, trial), ctx.voice?.btn, ring, film, calls.btn, bakis, pause, calls.row), count, keys,
    h('div.botmid', null, kmh, moment, crisp, prompt, h('div.kestirme.sees', null, lift, garage, phone))), setStill = toggler(el, 'still');

  // --- Olaylar ---
  let gapTo = 0, placed = 0, counting = 0, popTo = 0, runTo = 0, dirty = false, total = 0, mult = 1, wordTo = 0, wordRank = 0, wake = '', kept = null, noteTo = 0;
  const pat = (node, k) => { if (!reduced()) node.animate?.([{ transform: `scale(${k})` }, { transform: 'none' }], { duration: 150, easing: 'ease-out' }); };
  /** Tek kısa söz. Duran sözü ondan önemsizi silmez. */
  function say(s, rank = 1, ms = POP, loud = false) { const now = performance.now(); if (now < wordTo && rank < wordRank) return; wordRank = rank; wordTo = now + ms; setWord(s); setLoud(loud); showWord(true); }
  /** Sürerken bildirim çıkmaz: kısacık uyarı tek satırda geçer, uzunu durmayı bekler, ödül hiç yazılmaz. */
  function toast(e) {
    if (!e?.text) return; const now = performance.now(), moving = !was; if (!moving) { kept = e; noteTo = now + NOTE; return; }
    if (e.kind === 'good') return; if (e.text.length <= SHORT) say(e.text, 2); else kept = { ...e, at: now };
  }
  bus.on('toast', toast);
  bus.on('countdown', e => { showCount(e.n >= 0); setGo(!e.n); setCount(e.n ? digits(e.n) : t('Go!')); lamps.forEach((l, i) => { l.className = !e.n ? 'yesil' : i <= 3 - e.n ? 'kirmizi' : ''; }); pat(countN, e.n ? 1.35 : 1.6); counting = performance.now() + (e.n ? 1100 : 700); });
  /** Kapıda önündekine (yoksa arkandakine) fark: iki saniye bile durmaz. */
  bus.on('checkpoint', e => { const r = e.rival; if (!r) return; setGap((r.s < 0 ? '−' : '+') + num(Math.abs(r.s), 1) + '  ' + r.name); gapBox.classList.toggle('iyi', r.s < 0); showGap(true); gapTo = performance.now() + GAP; pat(gapBox, 1.12); });
  /** Kaç kol birden aşıldığı adıyla söylenir; oyuncunun ilk üçlüsü ekranda uzun durur. */
  const KOL = ['', mark('Single!'), mark('Double!'), mark('Triple!')];
  bus.on('transfer', e => { if (e.size) say(t(e.size > 2 && e.first ? mark('Your first triple!') : KOL[e.size]), 5 + e.size, e.size > 2 ? LINK * (e.first ? 2 : 1.3) : LINK, true); else if (!e.link) say(t('Transfer!'), 4); });
  bus.on('chain', e => { if (e.phase !== 'link') { if (e.fell && runTo) runTo = 1; return; } const name = e.best ? t('New best') : t('Stair to stair'); if (e.n < 2) return say(name, 5, LINK); runTo = performance.now() + LINK; setRun(e.n); setRunName(name); showRun(true); place.classList.remove('in'); popTo = popTo && 1; pat(halka, 1.35 + 0.05 * Math.min(7, e.n)); });
  bus.on('stairs', e => { if (e.phase === 'end' && e.n >= 10) say(tn('{n} step|{n} steps', e.n), 3); });
  bus.on('land', e => { if (e.seat) say(e.chain > 1 ? t('Stomped it ×{n}', { n: e.chain }) : t('Stomped it'), 3); else if (e.quality === 'perfect' && e.airTime > 0.7) say(t('Perfect landing'), 2); });
  bus.on('mission', e => { if (e.state === 'fail') say(t('Not this time'), 5); });
  bus.on('result', () => { money = null; }); // karttaki parayı plaka bir daha söylemez
  bus.on('combo', e => { if (e.state === 'add' && e.total) { total = e.total; mult = e.mult; dirty = true; } });
  bus.on('crash', e => { wake = ctx.store.data.settings.assist === 'kolay' ? '' : ctx.touch ? t('Tap to get up') : t('Space: get up'); if (wake) say(t(e.reason || ''), 6); }); // kolayda kendiliğinden kalkar: söylenecek bir şey yok

  // --- Her karede bakılanlar ---
  function paintChip(s) {
    let o = s.objective; const w = ctx.waypoint; if (w && (!o || o.kind === 'goal')) o = w; const time = o?.time ?? (was ? null : s.trial?.left) ?? null, here = !!o && o.x != null; showChip(here || time != null); if (!here && time == null) return;
    const sira = o?.place || 0; showWho(sira > 0); if (sira) { setPlaceN(sira); setOf(o.of); if (placed && sira !== placed) { oWho.classList.toggle('iyi', sira < placed); pat(oWho, 1.45); } } placed = sira; showTime(time != null); if (time != null) setTime(Math.max(0, s.trial && o?.time == null ? Math.ceil(time) : Math.floor(time))); showArrow(here); showHigh(here || sira > 0); if (!here) { showDist(false); return showLow(true); }
    const dx = o.x - s.player.x, dz = o.z - s.player.z, q = s.way, on = q && o.time == null && Math.hypot(q.tx - o.x, q.tz - o.z) < 4; // yol çiziliyse ok da onu gösterir, yoksa hedefi
    const d = Math.hypot(dx, dz), a = Math.round(-wrap((on ? Math.atan2(q.x - s.player.x, q.z - s.player.z) : Math.atan2(dx, dz)) - (s.camYaw ?? s.player.yaw)) * 57.2958 / 3);
    const gate = o.kind === 'race' && d < 40; showDist(!gate); showLow(!gate || time != null); // kapılar sık: aradaki metre durmadan değişen, işe yaramayan bir sayıdır
    setTurn((a + 120) % 120); if (!gate) setDist(d > 100 ? Math.round(d / 10) * 10 : d > 20 ? Math.round(d / 5) * 5 : Math.round(d)); if (o === w && d < 6) ctx.waypoint = null;
  }
  function paintPrompt(s, slow) {
    let word = slow && s.prompt ? s.prompt.text ?? s.prompt : null, key = 'E'; promptAct = 'interact'; if (!word && s.stuck && s.mode === 'ride') { word = t('Back on track'); key = 'R'; promptAct = 'respawn'; }
    showPrompt(!!word); if (word) { setPrompt(word); setKey(key); }
  }
  function paintLine(s, now) {
    const n = now < noteTo ? kept : null, said = n?.text || ctx.waypoint?.title || s.objective?.title || t(s.hint?.text || ''); // yalnız biri: bildirim, işaret, hedefin adı, ipucu
    showLine(!!said); if (said) { setLine(said); const b = n?.sub || ''; setMore(b); showMore(!!b); }
  }
  function paintPlate(s) {
    const tr = s.trial; showTrial(!!tr); showPlate(!tr); if (tr) setLeft(Math.max(0, Math.ceil(tr.left))); setLevel(s.level || 1);
    if (money !== s.money) { const d = s.money - money; money = Math.abs(d) < 3 || !Number.isFinite(d) ? s.money : money + d * 0.35; } setMoney(Math.round(money)); // para sayaç gibi akar; akış bitince yazı da durur. Sınırsız para (Infinity) akmaz, ∞ yazar
  }
  /** Oyuncu durdu: birikenler bir kez söylenir. */
  function settle(s, now) {
    if (money == null || money > s.money) money = s.money; const more = s.money - money; if (more > 0 && more < Infinity) { setDelta(Math.round(more)); replay(delta, 'go'); }
    if (kept && now - (kept.at || now) < KEEP) noteTo = now + NOTE; else kept = null;
  }
  /** Mahallenin adı kayıt boyunca bir kez, ilk girişte yazılır. Durunca açılan yazıların üstüne binmez. */
  function paintPlace(s) {
    if (was || !s.zone || s.zone === zone || s.lesson || s.objective?.time != null || popTo || runTo || wordTo) return; zone = s.zone; const D = ctx.store.data.done, k = 'yer_' + zone; if (D[k]) return; D[k] = 1; ctx.store.touch(); setPlace(t(zone)); replay(place, 'in');
  }
  function paintKeys(s) { const id = ctx.touch ? null : s.lesson || null; if (id === keysFor) return; keysFor = id; keys.hidden = !id; keys.replaceChildren(...(KEYS[id] || []).map(k => h('kbd', null, k))); keys.dataset.id = id || ''; }

  const setPlace = writer(place); let was = false, money = null, zone = null, rest = 0, last = 0, slowT = -1e9, mode = '', crashT = 0;
  return {
    el, toast, resize() { mini.resize(); },
    /** Finalin iri sözü çıktı: puan ve söz onun altında kalmaz. */
    hush() { runTo = runTo && 1; popTo = popTo && 1; wordTo = wordTo && 1; dirty = false; },
    update(s) {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), slow = now - slowT >= SLOW; last = now; if (mode !== s.mode) { mode = s.mode; el.dataset.mode = mode || ''; crashT = 0; }
      const ride = mode === 'ride', crawl = mode === 'walk' || ride && s.grounded && Math.abs(s.speed || 0) < STILL * 3.6; rest = crawl ? rest + dt : 0; if (counting && now > counting) { counting = 0; showCount(false); } if (gapTo && now > gapTo) { gapTo = 0; showGap(false); }
      const still = !counting && (mode === 'walk' || rest > WAIT); s.still = still && ride; ctx.hints?.update(s); denge.update(s, now);
      if (still !== was) { was = still; setStill(still); slowT = -1e9; if (still) settle(s, now); else noteTo = 0; }
      if (runTo) { dirty = false; if (now > runTo) { runTo = 0; showRun(false); } }
      if (dirty) { dirty = false; popTo = now + POP; place.classList.remove('in'); setPts(total); showMul(mult > 1); setMul(mult); showCombo(true); pat(combo, 1.14); } else if (popTo && now > popTo) { popTo = 0; showCombo(false); }
      if (wordTo && now > wordTo) { wordTo = 0; showWord(false); } if (wake && mode === 'crash' && (crashT += dt) > 1) { say(wake, 1, 4000); wake = ''; } else if (mode !== 'crash') { if (wordTo > now + LINK) wordTo = now; wake = ''; }
      if (slow || still) { paintChip(s); track.update(s); } if (still) mini.draw(s, now); if (!slow && now - slowT < SLOW) return; slowT = now;
      paintPrompt(s, crawl && !counting); if (still) { paintPlate(s); paintLine(s, now); showLift(ride && (!!s.lift || !ctx.has('lift'))); setLiftTo(t(s.lift?.name || '')); showGarage(ride && !s.objective?.place); /* yarışta saat durmaz: çizgide duraksayana garaj önerilmez */ showPhone(!!ctx.tel?.can() && s.objective?.time == null); } paintPlace(s); paintKeys(s);
      showBakis(s.mode !== 'walk'); setKisi(s.eye ? 1 : 3); showRing(ride && !!worn(ctx.store.data.loadout, 'bell').model); const on = !!kask?.on; showFilm(on || !!kask?.ready && ride); setFilming(on); showFilmT(on); if (on) setFilmT(Math.floor(kask.time)); showMoment(!!kask?.offer); if (crispT > 0) crispT -= SLOW / 1000; showCrisp(crispT > 0 && !kask?.offer && !on); const fast = ctx.store.data.settings.kmh === true && !still; showKmh(fast); if (fast) setKmh(Math.round(Math.abs(s.speed || 0)));
    },
  };
}
