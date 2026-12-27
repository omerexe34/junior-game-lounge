import { byId } from '../data/catalog.js';
import { coins, num, pct, t, tn } from '../i18n/index.js';
import { packSave, readSave } from '../game/savecode.js';
import { ACTION, CAM_MODES } from '../game/camera.js';
import { TRICKS } from '../game/tricks.js';
import { h, icon, text } from './dom.js';
import { SWIPES } from './fingers.js';
import { RIDER } from './icons.js';
import { createUpdateRow } from './guncelleme.js';
import { createGamepadPage } from './kol.js';
import { sigdir } from './oge.js';
import { createPads } from './pads.js';
import { padLayout } from './padlayout.js';
import { createChoices, ON, winds } from './secim.js';
import { createBasics } from './settings.js';
import { padOptions } from './touch.js';

const KEYS = [
  [t('On the ground'), [['W ↑', t('Pedal')], ['S ↓', t('Brake')], ['A D ← →', t('Steer')], ['Space', s => (winds(s) ? t('Hold, let go to hop') : t('Hop, then hold in the air for a trick'))], ['Shift', t('Crouch, pump')],
    ['Q', t('Lift the front wheel')], ['S S', t('Pull back twice, ease off when the rear is up')], ['F', t('Get off, get on')], ['E', t('Go in, pick up')]]],
  [t('In the air'), [['W S', t('Front flip, backflip')], ['A D', t('Spin')], ...[['J', 'tailwhip'], ['K', 'barspin'], ['L', 'superman'], ['U', 'nohander'], ['I', 'cancan'], ['O', 'tabletop'], ['P', 'xup'], ['N', 'nofoot']].map(([k, id]) => [k, t(TRICKS[id].name)]), ['V', t('Whip, A or D picks the side')]]],
  [t('Getting around'), [['R', t('Get up, back on track')], ['T', t('Plant a flag')], ['G', t('Back to my flag')], ['C', t('Camera')], ['H', t('Film the ride')], ['M', t('Map')], ['Tab', t('Challenges')], ['B', t('Bell')], ['Esc', t('Pause')]]],
];
const PAGES = [['game', t('Game')], ['ctl', t('Controls')], ['pad', t('Gamepad')], ['cam', t('Camera')], ['sound', t('Sound')], ['flow', t('Graphics')], ['save', t('Save data')]];
const CONTROLS = [['basit', t('Simple')], ['klasik', t('Classic')]], KIND = { basit: t('Ride with one thumb, hop with the other'), klasik: t('Pedal, brake and hop have their own buttons') };
const PEDALS = [['elle', t('You')], ['oto', t('Automatic')]];
const CAMS = CAM_MODES.map((name, i) => [i, t(name)]), FPS = [['auto', t('Auto')], ['30', '30'], ['60', '60'], ['max', t('Highest')]];

/** Önizlemenin zemini: sağa inen merdiven, sürücü ortadaki basamakta. */
const STAIRS = '<svg viewBox="0 0 844 390" preserveAspectRatio="none" style="display:block;width:100%;height:100%"><path fill="currentColor" d="M0 150H130V185H250V220H370V262H520V300H640V335H760V365H844V390H0z"/></svg>';

/** Önizlemede gösterilen işler: [ad, yazı, kip, basılı düğmeler, parmak]. L: padLayout sonucu. half: anlatılan yarı ('yon' çubuğunki, 'is' öbürü). */
function demos(s, L) {
  const tus = s.steerBy === 'tus', egim = s.steerBy === 'egim', at = { stick: !tus, bx: L.stick.x, by: L.stick.y, kx: 0, ky: 0 }, j = L.sets.air.find(p => p.id === 'jump');
  const turn = [t('Turn'), tus ? t('Press an arrow to turn that way') : egim ? t('Turn the phone like a handlebar') : s.hand === 'sol' ? t('Touch the right half, slide sideways') : t('Touch the left half, slide sideways'), 'ride', tus ? ['right'] : [], { ...at, kx: egim ? 0 : L.reach * 0.6, half: tus || egim ? '' : 'yon' }];
  if (s.controls === 'klasik') return [turn, [t('Look around'), t('Slide a finger on the upper half, two fingers set the distance'), 'ride', [], {}], [t('On the ground'), t('Pedal, brake and hop have their own buttons'), 'ride', ['pedal'], {}], [t('In the air'), t('Press a trick, let go before you land'), 'air', ['superman'], {}]];
  const go = [t('Pedal'), tus ? t('Hold the button above the arrows') : t('Push the same finger up'), 'ride', tus ? ['pedal'] : [], { ...at, ky: -L.reach * 0.7, go: true, half: tus ? '' : 'yon' }];
  return [...(s.pedal === 'oto' ? [] : [go]), turn, [t('Brake'), tus ? t('Hold the button with the hand') : t('Hold the button with the hand or pull the same finger down'), 'ride', ['brake'], tus ? {} : { ...at, ky: L.reach * 0.75, slow: true }],
    [t('Look around'), t('Slide a finger on the upper half, two fingers set the distance'), 'ride', [], {}],
    [t('Hop'), winds(s) ? t('Hold the other half, let go to hop') : t('Tap the other half'), 'ride', ['jump'], { half: 'is' }], [t('Wheelie'), t('Lift with the button of the raised bike, then keep pedalling'), 'ride', ['teker'], { ...at, ky: -L.reach * 0.7, go: !tus }], ...(tus ? [] : [[t('Stoppie'), t('Pull back twice, ease off when the rear is up'), 'ride', [], { ...at, ky: L.reach * 0.75, slow: true, half: 'yon' }]]), [t('Trick'), t('Hold or swipe in the air'), 'air', ['jump'], { half: 'is', ways: true, wx: j.x, wy: j.y, swipe: 'up' }]];
}

/** Ayarlar: solda sayfaların adları (görevlerdeki gibi), sağda satırlar. Oyun kolunun sayfası yalnız bir kol görülünce durur. Kontrollerin üstünde gerçek düzenin küçüğü durur, her işi sırayla gösterir. */
export function createSettings(ctx) {
  const C = createChoices(ctx), { all, row } = C, basics = createBasics(ctx, C);

  // --- Kontroller ---
  const pads = createPads(), half = h('i.phalf'), doll = h('span.prider', { svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${RIDER}"/></svg>` }), scene = h('div.pscreen', null, half, doll, pads.el), phone = h('div.phone', { 'aria-hidden': 'true' }, h('i.sahne', { svg: STAIRS }), scene);
  const when = h('b'), legend = h('p'), preview = h('div.onizle', null, phone, when, legend, ctx.btn('btn', t('Move the buttons'), () => ctx.open('arrange'))); let L = null, turn = 0, timer = 0, leaning = 0;
  function drawPads() {
    const box = phone.clientWidth; if (!box) return; const s = all(), w = Math.max(innerWidth, innerHeight), hgt = Math.min(innerWidth, innerHeight), k = box / w;
    phone.style.height = Math.round(hgt * k) + 'px'; scene.style.cssText = `width:${w}px;height:${hgt}px;transform:scale(${k});--pa:${s.padAlpha}`; L = padLayout({ w, h: hgt, ...padOptions(s) }); pads.place(L); view(turn);
  }
  function view(i) {
    if (!L) return; const D = demos(all(), L), [name, say, mode, on, finger] = D[turn = i % D.length]; pads.show(mode); text(when, name); text(legend, say); half.hidden = !finger.half; half.style.left = (finger.half === 'yon') === L.right ? '0' : '50%';
    pads.paint({ view: { stick: false, slow: false, ways: false, swipe: null, ...finger }, set: L.sets[mode], arrows: L.arrows, held: id => on.includes(id) });
  }
  const moves = row(t('Swipe in the air'), h('div.yonler', null, Object.entries(SWIPES).map(([d, id]) => h('div', null, h('span', null, { up: t('Up|swipe'), left: t('Left|swipe'), right: t('Right|swipe'), down: t('Down|swipe'), downleft: t('Down left|swipe'), downright: t('Down right|swipe') }[d]), icon(id), h('b', null, t(TRICKS[id.split(':')[0]].name))))));
  moves.classList.add('genis'); const kind = h('span'), mode = C.on(() => { text(kind, KIND[all().controls]); moves.hidden = feet.hidden = all().controls === 'klasik'; }), feet = C.choice('pedal', t('Pedalling'), PEDALS, { after: drawPads });
  const seg = (pic, name) => [icon(pic), h('span', null, name)], steer = C.choice('steerBy', t('Steering'), [['cubuk', seg('cubuk', t('Stick'))], ['tus', seg('oklar', t('Arrows'))], ['egim', seg('egim', t('Tilt'))]], { after: () => { if (all().steerBy === 'egim') ctx.tilt?.ask(); drawPads(); view(demos(all(), L).findIndex(d => d[0] === t('Turn'))); } }); steer.classList.add('resimli', 'genis');
  const tiltSeg = steer.querySelector('.seg:last-child'); C.on(() => { const T = ctx.tilt; tiltSeg.hidden = !T || !T.seen && !T.asks; if (T && !T.seen) T.probe(() => { tiltSeg.hidden = false; }); }); // algılayıcısı olmayan telefonda seçenek hiç görünmez
  const touchPane = h('div.kontrol', null, preview, h('div.scroll', null,
    steer, C.choice('hand', t('Hop button'), [['sol', t('Left|side')], ['sag', t('Right|side')]], { after: () => drawPads() }), C.slider('steerPower', t('Steering strength'), [0.6, 1.5, 0.05], pct), feet, C.choice('controls', t('Layout'), CONTROLS, { note: kind, after: () => { mode(); drawPads(); } }),
    C.slider('padScale', t('Button size'), [0.75, 1.5, 0.05], pct), C.slider('padAlpha', t('Visibility'), [0.25, 1, 0.05], pct), moves,
    row(t('Lessons'), ctx.btn('btn', t('Show again'), () => { ctx.hints?.reset(); ctx.toast({ text: t('Lessons start again while you ride') }); }))));
  ctx.bus.on('setting', ({ key }) => { if (!el.hidden && page === 'ctl' && (key === 'padScale' || key === 'padAlpha')) drawPads(); });
  function keyText(v) { const dd = h('dd', null, typeof v === 'string' ? v : ''); if (typeof v !== 'string') C.on(() => text(dd, v(all()))); return dd; }
  const keyPane = h('div.tuslar.scroll', null, KEYS.map(([name, list]) => h('div', null, h('h3', null, name), h('dl', null, list.map(([k, v]) => h('div', null, h('dt', null, k.split(' ').map(x => h('kbd', null, x === 'Space' ? t('Space') : x))), keyText(v)))))));

  // --- Akıcılık: "kasıyor" diyen oyuncu nedenini burada görür ---
  const speed = h('b'), detail = h('span'), flow = row(t('Last ride'), speed, detail);
  C.on(() => {
    const f = ctx.act('flow'), r = f?.ride; flow.hidden = !f; if (!f) return; text(speed, r ? t('{n} frames a second', { n: Math.round(r.fps) }) : t('Ride a little, then look here'));
    text(detail, r ? t('Longest hitch {s} s. Sharpness {p}. Detail: {d}.', { s: num(r.worst, 2), p: pct(f.sharp), d: [t('low|detail'), t('medium|detail'), t('full|detail')][f.detail] }) + (f.gpu ? ' ' + f.gpu.replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 60) : '') : '');
  });
  const boxNote = h('span'), copy = ctx.btn('btn', t('Copy'), () => { const ok = ctx.native?.copy?.(ctx.act('report') || ''); ctx.toast(ok ? { text: t('Stutter log copied'), sub: t('Paste it into a message') } : { text: t('Could not copy'), kind: 'bad' }); });
  const box = C.on(() => {
    const f = ctx.act('flow'), app = ctx.native?.present, off = all().olcum === false; copy.hidden = !app || off;
    text(boxNote, off ? t('Nothing is recorded') : app ? t('Frame times, phone model, where you rode. It stays on your phone; copy and send it if you like') : f?.sent || f?.box ? t('Frame times, phone model, where you rode. Kept where only you can open it') : t('Cannot be kept on this page'));
  });
  const share = C.choice('olcum', t('Stutter log'), ON, { note: boxNote, after: box }); share.append(copy);

  // --- Kayıt: başka telefona bir yazı olarak taşınır ---
  const moving = h('div.sat'), wiping = h('div.sat'), area = h('textarea.kod', { rows: 3, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', 'aria-label': t('Save code') }); let step = '', sure = false;
  const put = (el, name, note, ...ctl) => { el.classList.toggle('genis', ctl.length > 1); el.replaceChildren(h('div.sad', null, h('b', null, name), h('span', null, note)), ...ctl.slice(0, -1), h('div.ikili', null, ctl[ctl.length - 1])); };
  function move(to = '', got = null) {
    step = to; const no = (label = t('Cancel')) => ctx.btn('btn', label, () => move());
    if (to === 'kopya') { area.value = packSave(ctx.store.data); area.readOnly = true; put(moving, t('This code is your save'), t('Hold it, select all, copy. Then send it to yourself'), area, [no(t('Done'))]); area.focus(); area.select(); }
    else if (to === 'yapistir') {
      area.value = ''; area.readOnly = false; put(moving, t('Paste the code here'), t('Hold the box, then choose Paste'), area, [ctx.btn('btn.yellow', t('Continue'), () => { const s = readSave(area.value); if (s) move('emin', s); else ctx.toast({ text: t('The code is broken or cut short'), sub: t('Copy it again, then paste'), kind: 'bad' }); }), no()]);
      if (!ctx.touch) area.focus(); // telefonda klavye açılıp kutuyu örtmesin
    } else if (to === 'emin') put(moving, t('Load this save?'), tn('{money}, level {level}, {n} bike. It replaces the save on this phone|{money}, level {level}, {n} bikes. It replaces the save on this phone', got.owned.filter(id => byId[id].slot === 'bike').length, { money: coins(got.money), level: got.level }), [ctx.btn('btn.red', t('Load'), () => { ctx.store.adopt(got); move(); ctx.toast({ text: t('Save loaded') }); }), no()]);
    else put(moving, t('Move to another phone'), t('Copy it, send it to yourself, paste it here on the other phone'), [ctx.btn('btn', t('Copy'), copySave), ctx.btn('btn', t('Paste'), pasteSave)]);
  }
  /** Uygulamada kod panodan doğrudan okunur. Panoda kod yoksa ve tarayıcıda kutu açılır: oyuncu kendi yapıştırır. */
  function pasteSave() { const s = readSave(ctx.native?.paste?.() || ''); if (s) move('emin', s); else move('yapistir'); }
  async function copySave() {
    const code = packSave(ctx.store.data); let ok = true; if (!ctx.native?.copy?.(code)) try { await navigator.clipboard.writeText(code); } catch { move('kopya'); try { ok = document.execCommand('copy'); } catch { ok = false; } } // pano kapalıysa kod ekranda durur, elle kopyalanır
    if (ok) ctx.toast({ text: t('Save copied'), sub: t('Now send it to yourself') });
  }
  function wipe(on = false) {
    sure = on; if (on) { put(wiping, t('Are you sure?'), t('Your coins, bikes and records will be gone'), [ctx.btn('btn.red', t('Delete'), () => { ctx.store.reset(); wipe(); ctx.toast({ text: t('Save deleted') }); }), ctx.btn('btn', t('Cancel'), () => wipe())]); wiping.querySelector('.btn:last-child').focus(); }
    else put(wiping, t('Delete my save'), t('You start over, your settings stay'), [ctx.btn('btn', t('Delete'), () => wipe(true))]);
  }
  const fresh = createUpdateRow(ctx), version = h('b'), purse = h('span'), told = C.on(() => text(purse, ctx.store.rich ? t('Everything in the shop is open') : t('You earn it by riding')));
  const money = C.choice('bol', t('Unlimited money'), [['acik', t('On|setting')], ['kapali', t('Off|setting')]], { note: purse, at: () => (ctx.store.rich ? 'acik' : 'kapali'), after: told });

  const mount = h('span', null, t('Needs a camera on a full face helmet')); // Aksiyon görünümü takılı kamera ister
  const panes = {
    ctl: h('div'), cam: h('div.scroll', null, C.choice('cam', t('Camera'), CAMS, { note: mount, can: v => v !== ACTION || !!ctx.kask?.camera }), C.slider('bas', t('Head movement'), [0, 100, 10], v => t('{p} in the helmet camera. Turn it down if you get dizzy', { p: pct(v / 100) })), C.slider('sens', t('Look speed'), [0.2, 3, 0.1], v => num(v, 1) + '×'), C.choice('invert', t('Looking up and down'), [[false, t('Normal|look')], [true, t('Inverted|look')]]), C.choice('kmh', t('Speedometer'), ON, { at: s => !!s.kmh }),
      ctx.kask?.rec.type && [C.choice('kayit', t('Helmet camera films'), [['gor', t('What I see')], ['kask', t('Its own view')]]), C.choice('kayitsayi', t('Speed and height on the film'), ON, { at: s => !!s.kayitsayi }), ctx.kask.moments && C.choice('anlar', t('Catch good moments'), [['acik', t('On|setting')], ['kapali', t('Off|setting')]], { note: h('span', null, t('A button keeps the last seconds after a good trick')) })]),
    game: h('div.scroll', null, basics.game), sound: h('div.scroll', null, basics.sound),
    flow: h('div.scroll', null, basics.graphics, C.choice('fps', t('Frame rate'), FPS, { note: h('span', null, t('30 keeps the phone cooler')) }), flow, share),
    pad: h('div'), save: h('div.scroll', null, !ctx.store.persistent && row(t('This browser does not keep your save'), null, h('span', null, t('It is gone when the tab closes, copy it before you leave'))), !ctx.store.magaza && money, moving, wiping, row(t('Version'), h('div.ikili.surumu', null, version, fresh.btn), fresh.note)),
  };
  const kol = createGamepadPage(ctx); panes.pad.append(kol.el); let page = 'game', kolla = !ctx.touch; const names = PAGES.map(([id, name]) => ctx.btn('gad', h('b', null, name), () => show(id), { role: 'tab' }));
  const pads1 = () => { kolla ||= [...navigator.getGamepads?.() || []].some(Boolean); names[2].hidden = !kolla && page !== 'pad'; }; addEventListener('gamepadconnected', pads1);
  function show(id) {
    page = id; PAGES.forEach(([k], i) => { panes[k].hidden = k !== id; names[i].setAttribute('aria-selected', k === id); }); pads1(); sigdir(...names.map(b => b.firstChild));
    clearInterval(timer); clearInterval(leaning); if (id === 'pad') kol.open(); else kol.close(); if (id !== 'ctl' || !ctx.touch) return; turn = 0; drawPads(); timer = setInterval(() => view(turn + 1), 2200);
    leaning = setInterval(() => { doll.style.transform = all().steerBy === 'egim' ? `rotate(${Math.round((ctx.tilt?.value(0.033, all().steerPower) || 0) * 28)}deg)` : ''; }, 33); // eğerek yönlenme burada hemen görülür
  }
  const el = ctx.page('diger', t('Settings'), h('div.ggovde', null, h('div.gsol.scroll', { role: 'tablist' }, names), h('div.gliste', null, Object.values(panes))));
  C.on(() => { mount.hidden = !!ctx.kask?.camera; });
  return {
    el, resize() { if (page === 'ctl' && ctx.touch) drawPads(); },
    /** id: açılacak bölüm (PAGES). */
    open(id) { panes.ctl.replaceChildren(ctx.touch ? touchPane : keyPane); C.sync(); wipe(); move(); text(version, String(ctx.native?.version || t('in development'))); fresh.draw(); show(panes[id] ? id : page); },
    close() { clearInterval(timer); clearInterval(leaning); kol.close(); },
    esc() { if (!sure && !step) return false; wipe(); move(); return true; },
  };
}
