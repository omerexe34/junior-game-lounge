import { h } from './dom.js';
import { padLayout, readOwn } from './padlayout.js';
import { createFingers } from './fingers.js';
import { createPads } from './pads.js';
import { createHints } from './hints.js';
import { createHaptics } from './haptics.js';
import { createTilt } from './tilt.js';

const LAYOUT_KEYS = new Set(['controls', 'steerBy', 'hand', 'padScale', 'padAlpha', 'assist', 'pedal', 'own', 'steerPower']);
const TIP = [0.62, 0.3], SOON = 0.25, HEAVY = 3.4; // tek tekerin öğüdü bölgenin (yarı genişliğinin) bu payında yanar, buna inince söner; sn: elin geç kalışı kadar ileri bakar; m/s: pedalsız tekerin ağırlaştığı hız
const AIR_AFTER = 0.1; // sn: basılı parmak bundan sonra harekete geçer; daha kısası kaldırım ve basamak sekmesidir (fizik de o ana kadar zıplatır)

/** Ayarlardaki kumanda tercihleri, padLayout'un beklediği biçimde. */
export const padOptions = s => ({ controls: s.controls, steerBy: s.steerBy, hand: s.hand, pedal: s.pedal, scale: s.padScale ?? 1, strength: s.steerPower ?? 1, own: readOwn(s.own) });
let box = null;
/** Çentiğin ve yuvarlak köşelerin payı (px). host: arayüzün kökü. */
export function readSafe(host) {
  if (!box?.isConnected) host.append(box = h('div.safebox')); const c = getComputedStyle(box), n = v => parseFloat(v) || 0; return { t: n(c.paddingTop), r: n(c.paddingRight), b: n(c.paddingBottom), l: n(c.paddingLeft) };
}

/**
 * Dokunmatik kumanda. Bütün ekranı kaplayan tek katman parmakları izler; hangisinin ne yaptığına ui/fingers.js karar verir ve
 * core/input.js'in okuduğu input.touch alanlarına yazar. Diskler ve halkalar yalnız resimdir (ui/pads.js), yerleri ui/padlayout.js'ten gelir.
 * Parmak hareketinde yerleşim okunmaz: ölçüler yalnız ekran ya da ayar değişince alınır.
 */
export function createTouch(ctx) {
  const T = ctx.input?.touch || {}, pads = createPads(), hints = createHints(ctx), haptics = createHaptics({ bus: ctx.bus, buzz: ctx.buzz });
  const tilt = ctx.tilt = createTilt(), layer = h('div.touchlayer'), el = h('div.touch-ui', null, layer, pads.el, hints.el);
  const fingers = createFingers({
    T, look: ctx.input?.view,
    press(id) { haptics.feel(8, 1); if (id === 'mount') ctx.input?.press?.('dismount'); },
  });
  let L = null, w = 0, hgt = 0, safe = '', last = 0, full = false, braked = false, awake = false, tip = 0;

  /** Arka tekerin üstünde çubuğun öğüdü: ön teker iniyorsa ileri (-1), sürücü geriye kaçıyorsa geri (1). Usta düzeyi kendisi bilir. */
  function poise(s) {
    const W = s.wheelie?.W; if (!W?.on || W.mid || s.airborne || s.lesson || ctx.store.data.settings.assist === 'pro') return 0;
    const q = (W.e + Math.min(W.v, 0.4) * SOON) / W.half; if (!W.held && Math.abs(W.v) > 0.05 && W.e < 0 || q < -TIP[tip < 0 ? 1 : 0] && W.v < 0.4 || !fingers.view.go && (s.speed || 0) / 3.6 < HEAVY) return -1; return q > TIP[tip > 0 ? 1 : 0] ? 1 : 0;
  }
  let asked = false;
  function layout() {
    const s = ctx.store.data.settings, o = padOptions(s); if (o.steerBy === 'egim' && !tilt.seen) { o.steerBy = 'cubuk'; if (!asked) { asked = true; tilt.probe(layout); } } // algılayıcı susarsa bisiklet yönsüz kalmaz
    const a = readSafe(ctx.host); w = innerWidth; hgt = innerHeight; safe = JSON.stringify(a);
    L = padLayout({ w, h: hgt, safe: a, ...o }); fingers.layout(L, o.controls, o.controls === 'klasik' || s.assist !== 'kolay'); pads.place(L); hints.place(L); tilt.use(L.tilt);
    el.style.setProperty('--pa', s.padAlpha ?? 0.85); gap();
    // Köşedeki harita, altındaki disklere binmez (sol el düzeninde fren onun altındadır): sığmazsa küçülür
    const under = L.sets.ride.concat(L.arrows || [L.stick]).filter(p => p.x - p.r < w * 0.35); ctx.host.style.setProperty('--harita', Math.max(84, Math.min(...under.map(p => p.y - p.r)) - a.t - 18) + 'px');
  }
  /** Alttaki yazı ve düğmeler iki başparmağın arasına sığar; yayanken sağda bir düğme daha vardır. */
  function gap() { const [a, b] = fingers.mode === 'walk' ? L.gapWalk : L.gap; ctx.host.style.setProperty('--g0', a + 'px'); ctx.host.style.setProperty('--g1', b + 'px'); const em = parseFloat(getComputedStyle(document.documentElement).fontSize), n = (b - a) / em; ctx.host.classList.toggle('sikisik', n < 14.5); ctx.host.classList.toggle('coksikisik', n < 11.5); }
  function release() { fingers.release(); tilt.level(); pads.paint(fingers); }

  // --- Dokunuşlar ---
  layer.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault();
    try { layer.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalkmış */ }
    if (ctx.input) ctx.input.lastDevice = 'touch';
    fingers.down(e.pointerId, e.clientX, e.clientY, performance.now()); pads.paint(fingers);
  });
  layer.addEventListener('pointermove', e => { if (fingers.move(e.pointerId, e.clientX, e.clientY)) pads.paint(fingers); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) layer.addEventListener(ev, e => { if (fingers.up(e.pointerId, ev === 'pointerup')) pads.paint(fingers); });
  if (tilt.asks) layer.addEventListener('pointerup', () => { if (!tilt.seen && ctx.store.data.settings.steerBy === 'egim') tilt.ask(); }); // izin penceresi parmak değerken değil kalkarken açılabilir
  // Uzun basma, çift dokunuş, seçim ve kenardan kaydırma tarayıcıya geçmesin
  layer.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  // Ekranda hiç parmak kalmadıysa basılı bir şey de kalamaz (kaçan pointerup için)
  for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, e => { if (!e.touches.length && fingers.count) release(); }, { passive: true });
  for (const ev of ['blur', 'pagehide', 'orientationchange']) addEventListener(ev, release);
  document.addEventListener('visibilitychange', () => document.hidden && release());

  ctx.bus.on('land', e => { if (e.tricks?.some(t => /flip/.test(t.id))) fingers.level(); });
  ctx.bus.on('setting', ({ key }) => { if (LAYOUT_KEYS.has(key)) layout(); });
  layout();

  return {
    el, release, hints, /** Sürüş başlıyor ya da sürüyor. */ level: tilt.level,
    resize() { if (w !== innerWidth || hgt !== innerHeight || safe !== JSON.stringify(readSafe(ctx.host))) layout(); },
    /** Fare ve klavyeyle oynanıyor. */
    idle() { if (awake) { awake = T.auto = false; release(); } haptics.clear(); },
    update(s) {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; awake = true; const set = ctx.store.data.settings; T.auto = set.pedal === 'oto' && set.controls !== 'klasik'; fingers.still = !!s.still;
      const air = s.mode === 'ride' && !!s.airborne && s.airTime > AIR_AFTER, was = fingers.mode, changed = fingers.setMode(s.mode || 'ride', air, now, now - (s.airTime || 0) * 1000);
      if (changed) { pads.show(air ? 'air' : fingers.mode); if (was !== fingers.mode) gap(); }
      if (L.tilt && s.still) tilt.level(); // dururken telefonu yeniden kavrayan oyuncunun düzü yeni tutuşudur
      if (L.tilt) fingers.tilt = tilt.value(dt, L.strength);
      if (fingers.tick(now, dt) || changed) pads.paint(fingers);
      const slow = fingers.view.slow; if (slow !== braked) { braked = slow; if (slow) haptics.feel(14, 3); }
      const to = poise(s); if (to !== tip) pads.poise(tip = to);
      const c = s.charge || 0; pads.charge(c); if (full !== c >= 0.98) { full = c >= 0.98; if (full) haptics.feel(12, 2); }
      haptics.update(s.beat || 0, (s.speed || 0) / 3.6, now);
    },
  };
}
