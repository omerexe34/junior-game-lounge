import { t } from '../i18n/index.js';
import { sigdir } from './oge.js';
import { h, replay, toggler } from './dom.js';
import { createTitle, createPause } from './menus.js';
import { createLanguages } from './settings.js';
import { createSettings } from './diger.js';
import { createArrange } from './duzen.js';
import { createQuick } from './quick.js';
import { createCoins } from './coins.js';
import { createStops } from './stops.js';
import { createCard } from './kart.js';
import { createHud } from './hud.js';
import { createVoiceUI } from './ses.js';
import { createRoomSize } from './odayeri.js';
import { createSky } from './gok.js';
import { createOnline } from './online.js';
import { createPerson } from './kisi.js';
import { createRacePick } from './yarissec.js';
import { createRaceSign } from './davet.js';
import { createBoards } from './liste.js';
import { createAccountPage } from './hesap.js';
import { createSavePick } from './kayitsec.js';
import { createGarage } from './garaj.js';
import { createMapScreen } from './mapscreen.js';
import { createTasks } from './tasks.js';
import { createPhoneView } from './telefon.js';
import { createGallery } from './telefon-galeri.js';
import { createTouch } from './touch.js';
import { createSeatView } from './oturma.js';

/**
 * Arayüzün tek giriş noktası.
 *   createUI({ root, store, bus, input, actions, missions, world }) -> { update, open, close, back, screen, native, bind, el }
 * - world / missions / net yükleme bitince de verilebilir: ui.bind({ world, missions, net }).
 * - Oyunda bir ekran açıkken `ui.screen` ekran adıdır, oynarken null.
 * - Bir ekran açıkken Esc / M arayüzündür (yakalama aşamasında durdurulur); oynarken arayüz tuş dinlemez.
 * - ui.back() (Android geri tuşu, Esc): önce ekranın içinde açılanı kapatır, sonra bir üst ekrana, en sonda oyuna döner.
 * - ui.native: Android köprüsü (core/native.js); main.js kurduktan sonra verir. Titreşim ve "Çık" bunu kullanır.
 * - İsteğe bağlı eylemler: actions.look('down' | 'move' | 'up', no, x, y), actions.zoom(d), actions.inset({left,right,top,bottom}) showroom'a aktarılır.
 */
const CALM = new Set(['title', 'pause', 'online', 'account']); // iki kayıttan hangisi kalsın sorusu yalnız bu ekranların üstünde sorulur
export function createUI(opts) {
  const { root, bus, input } = opts;
  const hudEl = h('div.layer'), screens = h('div.layer.screens'), host = h('div.ui', null, hudEl, screens), api = { native: null, till: null };
  root.append(host);
  if (input && !input.touch) input.touch = {};

  const stack = []; let heard = null; // sesi basarken çıkan düğme
  const sfx = name => bus.emit('ui', { name });
  const act = (name, ...a) => { const f = opts.actions?.[name]; return f ? f(...a) : undefined; };

  const ctx = {
    get store() { return opts.store; }, get world() { return opts.world; }, get missions() { return opts.missions; }, /** Birlikte sürüş (net/index.js); açılışta bir an yoktur. */ get net() { return opts.net || null; }, /** Odadaki yarış, arkadaşının yanı (game/birlikte.js). */ get together() { return opts.together || null; },
    get native() { return api.native; }, /** Kasa: mağazadan Coin (game/till.js). */ get till() { return api.till; }, /** Oyundaki telefon (game/telefon.js) ve dosyaların paylaşıldığı yer (core/native.js files). */ get tel() { return opts.tel; }, /** Oturma ve izleme (game/oturma.js). */ get seat() { return opts.seat; }, /** Kask kamerasının kaydı (game/kask-kayit.js). */ get kask() { return opts.kask; }, get files() { return api.native?.files; }, get marker() { return opts.actions?.marker || null; }, get trial() { return opts.actions?.trial || null; },
    bus, input, act, sfx, has: n => !!opts.actions?.[n], hud: null, waypoint: null, touch: opts.touch ?? matchMedia('(pointer: coarse)').matches,
    host, open, back, leave, /** Başlıktan açılan ekranlardayız: süren bir sürüş yok. */ get home() { return stack[0] === 'title'; },
    /** Bütün ekranları kapatıp sürüşe geç; başlıktan gelindiyse oyunu başlatır. fn önce çalışır. */
    ride(fn) { const fresh = stack[0] === 'title'; leave(() => { fn?.(); act(fresh && opts.actions?.play ? 'play' : 'resume'); }); },
    /** Titreşim (ms). Ayardan kapanır; fare ve klavyede çalışmaz. */
    buzz(ms) {
      if (!ctx.touch || opts.store?.data.settings.buzz === false) return;
      // ilk dokunuştan önce tarayıcı izin vermez
      if (api.native?.buzz) api.native.buzz(ms); else if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms);
    },
    /** Tıklama sesi çıkaran düğme. Parmakla basılanın sesi basınca çıkmıştır (aşağıda "Basma"). */
    btn(sel, label, fn, props = {}) {
      return h('button.' + sel, { type: 'button', ...props, onclick: e => { if (heard !== e.currentTarget) sfx(props['data-sfx'] || 'click'); heard = null; fn(e); } }, ...[].concat(label));
    },
    /** Beyaz sayfa: üst şeritte geri ve ekranın adı, yanında extra, altında gövde. */
    page(name, title, body, extra) {
      return h('section.screen.sayfa.' + name, { role: 'dialog', 'aria-label': title }, h('header.ust', null, ctx.btn('geri', h('span', null, title), () => back(), { 'aria-label': t('Back'), 'data-sfx': 'close' }), extra), body);
    },
  };

  ctx.voice = createVoiceUI(ctx); // konuşma: düğmesi göstergelerde, satırı oda sayfasında
  const hud = createHud(ctx), touch = createTouch(ctx); ctx.hints = touch.hints; ctx.toast = o => (top() ? tell : hud.toast)(o);
  /** Ekran açıkken göstergeler gizlidir: bildirim o zaman ekranın üstünde, altta ortada çıkar. */
  const note = h('div.note', { 'aria-live': 'polite' }); let noteT = 0;
  function tell({ text, sub, kind = 'info' }) {
    clearTimeout(noteT); note.replaceChildren(h('div.toast.' + kind, null, h('b', null, text), sub && h('span', null, sub))); noteT = setTimeout(() => note.replaceChildren(), Math.max(3200, (text.length + (sub?.length || 0)) * 55)); // uzun söz okunana dek durur
  }
  const S = {
    title: createTitle(ctx), pause: createPause(ctx), quick: createQuick(ctx), coins: createCoins(ctx), stops: createStops(ctx), settings: createSettings(ctx), lang: createLanguages(ctx), arrange: createArrange(ctx),
    garage: createGarage(ctx), map: createMapScreen(ctx), missions: createTasks(ctx), kart: createCard(ctx), online: createOnline(ctx), sky: createSky(ctx), roomsize: createRoomSize(ctx), person: createPerson(ctx), racepick: createRacePick(ctx), board: createBoards(ctx), account: createAccountPage(ctx), saves: createSavePick(ctx), galeri: createGallery(ctx),
  }, lens = createPhoneView(ctx), bench = createSeatView(ctx), filming = toggler(host, 'telefonda');
  hudEl.append(touch.el, hud.el, bench.el, lens.el); // göstergeler dokunma katmanının üstünde: üzerlerindeki düğmeler basılabilir
  touch.resize(); // çentik payı ancak sayfaya eklenince okunur; uygulamada pay arayüzden önce gelir, ardından 'resize' gelmez
  const setOpen = toggler(host, 'open'), setTouch = toggler(host, 'touch');
  for (const k in S) { S[k].el.hidden = true; screens.append(S[k].el); }
  /** Finalin iri yazısı: göstergelerin üstünde, kart açılana dek. */
  const big = h('div.haykir', { 'aria-live': 'polite' }); host.insertBefore(big, screens);
  const ask = createRaceSign(ctx); screens.append(ask.el, ctx.voice.ask, note); // yarış sorusu ekranların da üstündedir

  const top = () => stack[stack.length - 1] || null;
  function paint() {
    const now = top(); host.dataset.screen = now || ''; setOpen(!!now); if (now) big.textContent = ''; hudEl.inert = !!now;
    for (const k in S) S[k].el.hidden = k !== now;
    fitTitle(); if (now) touch.release(); else { touch.level(); note.replaceChildren(); }
  }
  const fitTitle = () => { const span = S[top()]?.el.querySelector('.geri span'); if (span) sigdir(span); }; // uzun dilde ekranın adı sütunundan taşmasın
  function hide(name) { S[name].close?.(); }
  /** Ekran aç. Başka bir ekran açıksa üstüne gelir, Esc ile ona dönülür. */
  function open(name, arg) {
    if (name === 'shop' || name === 'garage') { arg = arg || name; name = 'garage'; } // dükkân da garajdır: aynı pano
    if (!S[name]) return; const cur = top();
    if (cur === name) { S[name].open?.(arg); return; }
    if (cur) hide(cur);
    if (name === 'title') stack.length = 0; else if (stack.includes(name)) stack.length = stack.indexOf(name);
    stack.push(name); paint(); S[name].open?.(arg); focusFirst(name); sfx('open');
  }
  /** Klavyeyle gelindiyse ilk düğmeye, fareyle gelindiyse yalnız ekrana odaklan (çerçeve gözükmesin). */
  let byKey = false;
  const primary = name => S[name].el.querySelector('[data-focus]') || S[name].el.querySelector('.body button, .fill button, .cards button, button');
  function focusFirst(name) { const el = S[name].el; el.tabIndex = -1; (byKey ? primary(name) : el)?.focus({ preventScroll: true }); }
  addEventListener('pointerdown', () => { byKey = false; }, true);
  /** Bir üst ekrana; en alttaki ekrandan çıkınca oyuna döner. */
  function back() {
    const cur = top(); if (!cur || cur === 'title') return; if (stack.length === 1) return leave();
    hide(stack.pop()); paint(); S[top()].open?.(); focusFirst(top()); sfx('close');
  }
  /** Geri tuşu: ekranın içinde açılan kart ya da onay varsa önce o kapanır. */
  function backKey() { const cur = top(); if (cur && S[cur].esc?.()) sfx('close'); else back(); }
  /** Oyuna dön: ekranı kapat ve oyuna haber ver. fn verilirse devam yerine o çalışır (ör. göreve başla). */
  function leave(fn) { close(); fn ? fn() : act('resume'); }
  function close() { const cur = top(); if (!cur) return; hide(cur); stack.length = 0; paint(); document.activeElement?.blur?.(); sfx('close'); }

  // --- Klavye: yalnız ekran açıkken ---
  const writes = el => !!el?.matches?.('textarea,input:not([type=range])'), FOCUS = 'button:not(:disabled),input,textarea,[tabindex="0"]';
  const visible = el => el.offsetParent !== null || el.getClientRects().length > 0;
  function moveFocus(dx, dy) {
    const list = [...S[top()].el.querySelectorAll(FOCUS)].filter(visible), a = document.activeElement;
    if (!list.includes(a)) { primary(top())?.focus(); return; }
    const r = a.getBoundingClientRect(), ax = r.x + r.width / 2, ay = r.y + r.height / 2; let best = null, bd = 1e9;
    for (const el of list) {
      if (el === a) continue; const q = el.getBoundingClientRect(), x = q.x + q.width / 2 - ax, y = q.y + q.height / 2 - ay, along = x * dx + y * dy;
      if (along < 6) continue; const d = along + 2.5 * Math.abs(x * dy + y * dx); if (d < bd) { bd = d; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  addEventListener('keydown', e => {
    byKey = true;
    const now = top(); if (!now) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.code === 'Escape') { stop(); if (!e.repeat) backKey(); return; }
    if (writes(e.target) && e.code !== 'Tab') return; // yazı kutusunun kendi tuşları
    if (e.code === 'KeyM' && now === 'map') { stop(); if (!e.repeat) back(); return; }
    if ((e.code === 'Enter' || e.code === 'Space') && document.activeElement === S[now].el) { stop(); if (!e.repeat) primary(now)?.click(); return; }
    const slider = e.target?.type === 'range', d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (d && !(slider && d[0])) { stop(); if (!S[now].arrow?.(d[0], d[1], e)) moveFocus(d[0], d[1]); return; }
    if (e.code === 'Tab') { // odak ekranın içinde kalsın
      const list = [...S[now].el.querySelectorAll(FOCUS)].filter(visible), i = list.indexOf(document.activeElement);
      stop(); list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]?.focus();
    }
  }, true);

  // --- Basma: parmağın değdiği karede düğme mürekkebe döner ve sesi çıkar, iş parmak kalkınca olur. Kayan listede parmak durmadıkça beklenir: kaydıran basmış sayılmaz ---
  let held = null, heldT = 0; const drop = () => { clearTimeout(heldT); held?.classList.remove('bas'); held = null; };
  host.addEventListener('pointerdown', e => {
    drop(); heard = null; const b = e.target.closest?.('button'); if (!b) return; held = b;
    if (b.closest('.scroll')) heldT = setTimeout(() => b.classList.add('bas'), 60); else { b.classList.add('bas'); heard = b; sfx(b.dataset.sfx || 'click'); }
  }, true);
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, drop, true);

  // --- Dokunmatik tarayıcının kendi hareketlerini kapat ---
  for (const ev of ['gesturestart', 'gesturechange', 'contextmenu']) host.addEventListener(ev, e => { if (!writes(e.target)) e.preventDefault(); }); // yazı kutusunda basılı tutunca Yapıştır çıkmalı
  host.addEventListener('touchmove', e => { if (e.cancelable && !e.target.closest?.('.scroll,input[type=range]')) e.preventDefault(); }, { passive: false });
  host.addEventListener('dblclick', e => e.preventDefault());

  /** Bisikletten in: kendi pedallayan bisiklet hep yürür; önce fren yapar, yavaşlayınca iner. Zıplamak vazgeçirir. */
  let stopUntil = 0; ctx.getOff = () => { stopUntil = performance.now() + 5000; };
  function slowDown(s) {
    const T = input?.touch, riding = s.mode === 'ride'; if (!stopUntil || !T) return;
    if (riding && !s.canDismount && !T.jump && performance.now() < stopUntil) { T.brake = true; return; }
    stopUntil = 0; T.brake = false; if (riding && s.canDismount) input.press?.('dismount');
  }

  const coarse = matchMedia('(hover: none) and (pointer: coarse)');
  let forced = null; addEventListener('touchstart', () => { forced = true; if (input) input.lastDevice = 'touch'; }, { passive: true });
  function resize() { for (const k in S) if (k === top()) S[k].resize?.(); fitTitle(); hud.resize(); touch.resize(); lens.resize(); bench.resize(); }
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => { resize(); setTimeout(resize, 350); }); // yan yatıştan öbür yana: ölçü aynı kalır, çentik payı geç gelir
  Object.defineProperty(api, 'screen', { get: top }); paint();

  return Object.assign(api, {
    el: host, open, close, tell, back: backKey, ride: ctx.ride,
    /** Showroom sonradan kurulduysa odak ve boşluk bilgisini yeniden yollar. */
    showroomReady() { if (top() === 'garage') S.garage.sync(); },
    /** Oda kuruluyor: ne kadarı bitti (0..1). */
    showroomWait(k) { S.garage.wait(k); },
    bind(o) { Object.assign(opts, o); },
    /** Bir anlık büyük söz (final). */
    shout(text) { hud.hush(); big.textContent = text; replay(big, 'in'); ctx.buzz(60); },
    /** Her kare. `s` sözleşmedeki hud nesnesidir. */
    update(s) {
      ctx.hud = s; ctx.touch = forced ?? s?.touch ?? opts.touch ?? coarse.matches; setTouch(ctx.touch);
      const now = top(); if (now) { S[now].update?.(s); if (CALM.has(now)) { if (S.account.due) open('account'); else if (S.saves.due) open('saves'); } return; } if (!s) return;
      const up = !!opts.tel?.up, sat = bench.on; filming(up || sat); lens.update(); bench.update(sat); if (up || sat) return touch.idle(); // elinde telefon varken ya da otururken göstergeler ve sürüş düğmeleri çekilir
      hud.update(s); if (ctx.touch) touch.update(s); else touch.idle(); slowDown(s);
    },
  });
}
