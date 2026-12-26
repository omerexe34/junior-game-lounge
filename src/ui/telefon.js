import { num, t } from '../i18n/index.js';
import { h, icon, mover, quickTap, replay, shower, styler, toggler, writer } from './dom.js';

/**
 * Oyundaki telefonun camı: resmin üstünde yalnız bir kameranın işaretleri. Durumun hepsi game/telefon.js'tedir (ctx.tel).
 * Ortadaki 16:9 çerçeve dosyaya giren yerdir; düğmeler iki yandaki koyu şeritlerdedir. Bir parmak bakar, iki parmak yaklaştırır, dokunulan sürücü izlenir.
 * update() her karede çağrılır: değişmeyen değer DOM'a yazılmaz.
 */
const LENS = [[3, '3'], [1, '1'], [0.5, '.5']], RING = 2 * Math.PI * 30, TAP = 10, QUICK = 280; // px, ms: bundan az kayan ve bundan kısa süren dokunuş dokunmadır

export function createPhoneView(ctx) {
  const tel = () => ctx.tel, tap = (sel, label, fn, name, sfx) => quickTap(ctx.btn(sel, label, fn, { 'aria-label': name, tabindex: -1, 'data-sfx': sfx }));
  // --- Çerçeve ve hedef ---
  const corner = c => h('i.vkose.' + c), rec = h('div.vkayit', { hidden: true }, h('i'), h('b')), recT = rec.lastChild, setT = writer(recT, s => `0:${String(s).padStart(2, '0')}`), showRec = shower(rec);
  const marks = ['n0', 'n1', 'n2', 'n3'].map(c => h('i.vnis.' + c)), move = marks.map(mover), who = h('span'), tag = h('b.vad', null, who), setTag = writer(who), moveTag = mover(tag), aim = h('div.vhedef', { hidden: true }, marks, tag), showAim = shower(aim), setSure = toggler(aim, 'izler');
  // --- Sol şerit: kapat, ön kamera ---
  const away = tap('vdug', icon('kapat'), () => tel().close(), t('Put the phone away')), flip = tap('vdug', icon('cevir'), () => tel().turn(), t('Turn the camera round')), showFlip = shower(flip);
  // --- Sağ şerit: fotoğraf ya da video, deklanşör, son çekim ---
  const modes = ['video', 'photo'].map(k => tap('vkip', k === 'photo' ? t('Photo') : t('Video'), () => { tel().kind = k; })), setOn = modes.map(b => toggler(b, 'on')), modeBox = h('div.vkipler', null, modes), showModes = shower(modeBox), showVideo = shower(modes[0]);
  const ring = h('span.vhalka', { svg: `<svg viewBox="0 0 68 68" aria-hidden="true"><circle cx="34" cy="34" r="30"/><circle class="dolu" cx="34" cy="34" r="30" stroke-dasharray="${RING}" stroke-dashoffset="${RING}" transform="rotate(-90 34 34)"/></svg>` }), setRing = styler(ring.querySelector('.dolu'), 'strokeDashoffset', v => (RING * (1 - v / 100)).toFixed(1));
  const shoot = tap('vcek', [ring, h('i')], () => tel().shutter(), t('Shoot'), 'none'), setKind = toggler(shoot, 'video'), setRun = toggler(shoot, 'suruyor'), pic = h('img', { alt: '', draggable: 'false' }), album = tap('vson', pic, () => ctx.open('galeri'), t('My shots')), showAlbum = shower(album);
  const lens = LENS.map(([z]) => tap('vmercek', h('b'), () => tel().eye.pick(z), t('Zoom {n}', { n: num(z, 1) }))), lensOn = lens.map(b => toggler(b, 'on')), lensText = lens.map((b, i) => writer(b.firstChild, v => (v ? (v / 10).toFixed(v % 10 ? 1 : 0).replace(/^0/, '') + 'x' : LENS[i][1]))), lensBox = h('div.vmercekler', null, lens), showLens = shower(lensBox);
  // --- Alttaki tek düğme: izle ya da "benim için sür" ---
  const said = h('span'), setSaid = writer(said), way = h('span', null, icon('yon')), setWay = styler(way, 'transform', d => `rotate(${d * 90}deg)`), showWay = shower(way), main = tap('vizle', [way, said], () => act(), null), setHot = toggler(main, 'on'), showMain = shower(main); let does = '';
  const hint = h('div.vsoz', { 'aria-live': 'polite', hidden: true }), setHint = writer(hint), showHint = shower(hint), blink = h('div.vsimsek'), glass = h('div.vdokun');
  const el = h('div.vizor', { hidden: true }, glass, h('div.vkare', null, ['a', 'b', 'c', 'd'].map(corner), rec, aim, hint, main, lensBox), h('div.vserit.sol', null, away, flip), h('div.vserit.sag', null, modeBox, shoot, album), blink), show = shower(el), setIn = toggler(el, 'acik'), setCut = toggler(el, 'kayitta');
  function act() { const T = tel(); if (does === 'follow') T.drop(); else if (does === 'nearby') T.follow('rider', T.near.ref); else T.ride(); }

  // --- Parmaklar ---
  const down = new Map(); let far = 0, at = 0, moved = 0, two = false;
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  glass.addEventListener('pointerdown', e => { if (e.button) return; try { glass.setPointerCapture(e.pointerId); } catch { /* bitmiş dokunuş */ } if (!down.size) { at = performance.now(); moved = 0; two = false; } down.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (down.size === 2) { two = true; far = spread(); } });
  glass.addEventListener('pointermove', e => {
    const p = down.get(e.pointerId), T = tel(); if (!p || !T?.lens) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (down.size === 2) { const d = spread(); if (far > 20 && d > 20) T.eye.pinch(d / far); far = d; return; }
    if (two || moved < TAP) return; if (T.following && moved > 46) T.drop(); if (!T.following) T.eye.drag(dx / innerHeight, dy / innerHeight);
  });
  const lift = e => { if (!down.delete(e.pointerId) || down.size) return; if (e.type === 'pointerup' && !two && moved < TAP && performance.now() - at < QUICK && tel()?.lens) { if (tel().tap(e.clientX, e.clientY)) ctx.buzz(12); } }; glass.addEventListener('pointerup', lift); glass.addEventListener('pointercancel', lift);
  glass.addEventListener('wheel', e => tel()?.eye.pinch(Math.exp(-e.deltaY * 0.0012)), { passive: true });
  addEventListener('keydown', e => { const T = tel(); if (!T?.lens || ctx.host.dataset.screen || e.repeat) return; const k = { Digit1: () => T.eye.pick(0.5), Digit2: () => T.eye.pick(1), Digit3: () => T.eye.pick(3), Enter: () => T.shutter(), KeyV: () => { T.kind = T.kind === 'video' ? 'photo' : 'video'; }, KeyQ: () => act(), KeyX: () => T.turn() }[e.code]; if (k) { e.preventDefault(); k(); } });

  let wait = false, hintTo = 0, url = '', lastId = 0; const tell = (s, ms = 2600) => { setHint(s); showHint(true); hintTo = performance.now() + ms; };
  const SAY = { full: () => t('Your album is full. Delete something first.'), norec: () => t('This phone cannot film. Photos work.'), nojump: () => t('No jump near here'), kept: () => null };
  ctx.bus.on('phone', e => { if (e.what === 'follow' && hintTo) hintTo = 1; // öğüdü tutmuş
    if (e.what === 'photo') { replay(blink, 'go'); ctx.sfx('shutter'); ctx.buzz(18); } else if (e.what === 'rec' || e.what === 'cut') { ctx.sfx('rec'); ctx.buzz(24); } else if (e.what === 'lens') { const D = ctx.store.data.done; if (!D.tel_ipucu && tel().nearby) { D.tel_ipucu = 1; ctx.store.touch(); tell(ctx.touch ? t('Tap a rider and the phone follows') : t('Click a rider and the phone follows'), 4200); } }
    const s = SAY[e.what]?.(); if (s) tell(s, 3200);
  });

  const m = { on: false, side: 0, x: 0.5, y: 0.5, s: 0.5 };
  return {
    el,
    update() {
      const T = tel(), up = !!T?.lens; show(!!T?.up); setIn(up); if (!up) { if (T?.up !== true) down.clear(); return; } const on = T.rec.on, sec = T.rec.time, self = T.eye.self; setCut(on);
      showRec(on); if (on) { setT(Math.floor(sec)); setRing(Math.round(sec / T.longest * 100)); } else setRing(0); setKind(T.kind === 'video'); setRun(on); setOn[0](T.kind === 'video'); setOn[1](T.kind === 'photo'); showModes(!on && T.canVideo); showVideo(T.canVideo); showFlip(!on);
      showLens(!self); const z = T.eye.zoom, near = T.eye.want < 0.8 ? 2 : T.eye.want > 2.2 ? 0 : 1; for (let i = 0; i < 3; i++) { lensOn[i](i === near); lensText[i](i === near ? Math.round(z * 10) : 0); }
      if (T.last?.id !== lastId) { lastId = T.last?.id; if (url) URL.revokeObjectURL(url); url = T.last ? URL.createObjectURL(T.last.thumb) : ''; if (url) pic.src = url; showAlbum(!!url); if (T.shots) replay(album, 'yeni'); } showAlbum(!!url && !on);
      // Hedefin köşeleri ve adı
      if (self && hintTo) hintTo = 1; const o = T.following ? T.target : T.nearby ? T.near : null, seen = !!o && !self && (!T.following || T.seen) && T.mark(o, m).on; showAim(seen); setSure(T.following);
      if (seen) { const r = Math.max(17, m.s * 0.68), rx = r * 0.8, x = m.x - T.rect.x, y = m.y - T.rect.y; move[0](x - rx, y - r); move[1](x + rx, y - r); move[2](x + rx, y + r); move[3](x - rx, y + r); setTag(o.kind === 'rider' ? o.name : ''); moveTag(x, y - r); }
      does = T.following ? 'follow' : T.nearby ? 'nearby' : 'ride'; showMain(!self && !(on && does === 'ride')); setHot(does === 'follow'); setSaid(does === 'ride' ? t('Ride for me') : does === 'follow' ? (o.name ? t('Following {name}', { name: o.name }) : t('Following')) : t('Follow {name}', { name: o.name })); const lost = does === 'nearby' && !seen; showWay(lost); if (lost) setWay(m.side);
      if (T.waiting !== wait) { wait = T.waiting; if (wait) tell(t('{name} is getting ready', { name: T.target.name }), 6e4); else hintTo = 1; } if (hintTo && performance.now() > hintTo) { hintTo = 0; showHint(false); }
    },
    resize() { down.clear(); },
  };
}
