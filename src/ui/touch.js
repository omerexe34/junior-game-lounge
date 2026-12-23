import { h, toggler } from './dom.js';
import { padLayout } from './padlayout.js';
import { createFingers } from './fingers.js';
import { createPads } from './pads.js';
import { createHints } from './hints.js';

const LAYOUT_KEYS = new Set(['controls', 'steerBy', 'hand', 'padScale', 'padAlpha']);
const AIR_AFTER = 0.14; // sn: merdivende teker sekerken düğme bir Zıpla bir Hareket olmasın

/** Ayarlardaki kumanda tercihleri, padLayout'un beklediği biçimde. */
export const padOptions = s => ({ controls: s.controls, steerBy: s.steerBy, hand: s.hand, scale: s.padScale ?? 1 });

/**
 * Dokunmatik kumanda. Bütün ekranı kaplayan tek katman parmakları izler; hangisinin ne yaptığına ui/fingers.js karar verir ve
 * core/input.js'in okuduğu input.touch alanlarına yazar. Düğmelerin kendisi yalnız resimdir (ui/pads.js), yerleri ui/padlayout.js'ten gelir.
 * Parmak hareketinde yerleşim okunmaz: ölçüler yalnız ekran ya da ayar değişince alınır.
 */
export function createTouch(ctx) {
  const T = ctx.input?.touch || {}, pads = createPads(), hints = createHints(ctx), buzz = ctx.buzz;
  const safeBox = h('div.safebox'), layer = h('div.touchlayer'), el = h('div.touch-ui', null, safeBox, layer, pads.el, hints.el), lift = toggler(el, 'tipmid');
  const fingers = createFingers({
    T, look: (dx, dy) => ctx.input?.addLook?.(dx, dy),
    press(id) { buzz(id === 'pedal' ? 6 : 10); if (id === 'mount') ctx.input?.press?.('dismount'); },
  });
  let L = null, w = 0, hgt = 0, safe = '', last = 0, full = false, knock = 0;

  function readSafe() {
    const c = getComputedStyle(safeBox), n = v => parseFloat(v) || 0;
    return { t: n(c.paddingTop), r: n(c.paddingRight), b: n(c.paddingBottom), l: n(c.paddingLeft) };
  }
  function layout() {
    const s = ctx.store.data.settings, o = padOptions(s), a = readSafe(); w = innerWidth; hgt = innerHeight; safe = JSON.stringify(a);
    L = padLayout({ w, h: hgt, safe: a, ...o }); fingers.layout(L, o.controls); pads.place(L); hints.place(L, o);
    el.style.setProperty('--pa', s.padAlpha ?? 0.85);
    ctx.host.style.setProperty('--g0', L.gap[0] + 'px'); ctx.host.style.setProperty('--g1', L.gap[1] + 'px'); // istem düğmesi iki başparmağın arasına sığar
  }
  function release() { const had = T.jump; fingers.release(); if (had) T.jump = false; pads.paint(fingers); }

  // --- Dokunuşlar ---
  const after = was => { if (was && !T.jump) hints.hop(performance.now()); pads.paint(fingers); };
  layer.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault();
    try { layer.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalkmış */ }
    if (ctx.input) ctx.input.lastDevice = 'touch';
    fingers.down(e.pointerId, e.clientX, e.clientY, performance.now()); after(false);
  });
  layer.addEventListener('pointermove', e => { const was = T.jump; if (fingers.move(e.pointerId, e.clientX, e.clientY)) after(was); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) layer.addEventListener(ev, e => {
    const was = T.jump; if (fingers.up(e.pointerId)) after(was);
  });
  // Uzun basma, çift dokunuş, seçim ve kenardan kaydırma tarayıcıya geçmesin
  layer.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  // Ekranda hiç parmak kalmadıysa basılı bir şey de kalamaz (kaçan pointerup için)
  for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, e => { if (!e.touches.length && fingers.count) release(); }, { passive: true });
  for (const ev of ['blur', 'pagehide', 'orientationchange']) addEventListener(ev, release);
  document.addEventListener('visibilitychange', () => document.hidden && release());

  // --- Titreşim: düğme, dolan zıplama, iniş, düşüş ---
  ctx.bus.on('land', e => { if (e.quality !== 'crash' && e.airTime > 0.3) buzz(Math.round(8 + 22 * Math.min(1, (e.impact || 0) / 10))); });
  ctx.bus.on('stairs', e => { if (e.phase === 'floor') { buzz(Math.round(16 + 3 * e.v)); knock = performance.now() + 160; } });
  ctx.bus.on('crash', () => buzz(60));
  ctx.bus.on('setting', ({ key }) => { if (LAYOUT_KEYS.has(key)) layout(); });
  layout();

  return {
    el, release, hints,
    resize() { if (w !== innerWidth || hgt !== innerHeight || safe !== JSON.stringify(readSafe())) layout(); },
    /** Fare ve klavyeyle oynanıyor. */
    idle() { if (T.auto) { T.auto = false; release(); } },
    update(s) {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), was = T.jump; last = now; T.auto = ctx.store.data.settings.controls !== 'klasik';
      const air = s.mode === 'ride' && !!s.airborne && s.airTime > AIR_AFTER,
        changed = fingers.setMode(s.mode || 'ride', air, now, now - (s.airTime || 0) * 1000);
      if (changed) pads.show(air ? 'air' : fingers.mode);
      if (fingers.tick(now, dt) || changed || fingers.view.swipe) after(was);
      // Merdiven: motorun ayrı ayrı vurabildiği en sık aralıkta kısa vuruşlar; hız arttıkça sıklaşıp birleşir
      if (s.beat > 2 && now > knock) { knock = now + 1000 * Math.max(1, Math.ceil(s.beat / 9)) / s.beat; buzz(13); }
      const c = s.charge || 0; pads.charge(c); if (full !== c >= 0.98) { full = c >= 0.98; if (full) buzz(12); }
      lift(hints.update(s, T, dt));
    },
  };
}
