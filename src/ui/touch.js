import { clamp } from '../core/math.js';
import { h, icon, text, cls, quickTap } from './dom.js';

const AIR = [['tailwhip', 'Tailwhip'], ['barspin', 'Barspin'], ['superman', 'Superman'], ['tabletop', 'Tabletop']];
const REACH = 52, DEAD = 0.14;

/**
 * Dokunmatik kontroller. input.touch alanlarına yazar (core/input.js ile aynı işaretler):
 *   steer + sağ, pitch + parmak aşağı (geri çekme), pedal, brake, jump, press (yerde aşağı çekince pompa), trick.
 * Her parmak bastığı şeye bağlı kalır: kumanda, düğme ya da kamera. Havalanınca sağ düğmeler harekete döner.
 */
export function createTouch(ctx) {
  const T = ctx.input?.touch || {}, press = a => ctx.input?.press?.(a);
  const knob = h('i'), stick = h('div.stick', null, knob), stickZone = h('div.stickzone', null, stick), lookZone = h('div.lookzone');
  const pad = (c, ic, label) => { const t = h('span', null, label), b = h('div.pad.' + c, { role: 'button', 'aria-label': label }, icon(ic), t); b._label = t; return b; };
  const pedal = pad('pedal', 'up', 'Pedal'), brake = pad('brake', 'stop', 'Fren'), jump = pad('jump', 'jump', 'Zıpla'), fill = h('u'); jump.prepend(fill);
  const tricks = AIR.map(([id, n], i) => { const b = pad('trick.t' + i, id, n); b._trick = id; return b; });
  const pads = h('div.pads', null, pedal, brake, jump, tricks);
  const small = (ic, label, act) => quickTap(ctx.btn('mini-btn', icon(ic), () => press(act), { 'aria-label': label, tabindex: -1 }));
  const walkBtn = small('walk', 'Bisikletten in ya da bin', 'dismount'), up = small('respawn', 'Kalk, geri dön', 'respawn');
  const bar = h('div.minibar', null, up, walkBtn, small('map', 'Harita', 'map'), small('pause', 'Mola', 'pause'));
  const goBtn = small('goto', 'İşarete dön', 'goto'), marks = h('div.markbar', null, small('flag', 'Buraya işaret koy', 'marker'), goBtn);
  const el = h('div.touch-ui', null, lookZone, stickZone, pads, bar, marks);
  let stickId = null, bx = 0, by = 0, air = false, mode = ''; const held = new Map(); // parmak -> düğme

  function moveStick(x, y) {
    let dx = x - bx, dy = y - by; const l = Math.hypot(dx, dy); if (l > REACH) { bx += dx * (1 - REACH / l); by += dy * (1 - REACH / l); dx *= REACH / l; dy *= REACH / l; place(); }
    knob.style.transform = `translate(${dx}px,${dy}px)`; const f = v => (Math.abs(v) < DEAD ? 0 : clamp((Math.abs(v) - DEAD) / (0.95 - DEAD), 0, 1) * Math.sign(v));
    const sx = f(dx / REACH), sy = f(dy / REACH); T.steer = Math.sign(sx) * Math.pow(Math.abs(sx), 1.25); T.pitch = air || mode === 'walk' ? sy : 0; T.press = !air && mode === 'ride' && sy > 0.65;
  }
  function place() { const r = stickZone.getBoundingClientRect(); stick.style.left = bx - r.left + 'px'; stick.style.top = by - r.top + 'px'; }
  function dropStick() { stickId = null; T.steer = T.pitch = 0; T.press = false; knob.style.transform = ''; stick.style.left = stick.style.top = ''; cls(stick, 'on', false); }
  stickZone.addEventListener('pointerdown', e => { e.preventDefault(); if (stickId !== null) return; stickId = e.pointerId; stickZone.setPointerCapture(e.pointerId); bx = e.clientX; by = e.clientY; place(); cls(stick, 'on', true); moveStick(bx, by); });
  stickZone.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e.clientX, e.clientY); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stickZone.addEventListener(ev, e => { if (e.pointerId === stickId) dropStick(); });

  let lookId = null, lx = 0, ly = 0;
  lookZone.addEventListener('pointerdown', e => { e.preventDefault(); if (lookId !== null) return; lookId = e.pointerId; lookZone.setPointerCapture(e.pointerId); lx = e.clientX; ly = e.clientY; });
  lookZone.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; ctx.input?.addLook?.(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZone.addEventListener(ev, e => { if (e.pointerId === lookId) lookId = null; });

  function sync() {
    let p = false, b = false, j = false, t = null; for (const k of held.values()) { if (k === pedal) p = true; else if (k === brake) b = true; else if (k === jump) j = true; else if (k._trick) t = k._trick; }
    T.pedal = p; T.brake = b; T.jump = j; T.trick = air ? t : null; const on = new Set(held.values()); for (const k of [pedal, brake, jump, ...tricks]) cls(k, 'on', on.has(k));
  }
  const shown = () => (air ? tricks : mode === 'walk' ? [pedal, jump] : mode === 'crash' ? [jump] : [pedal, brake, jump]);
  /** Parmağın altındaki ya da çok yakınındaki düğme: hedefler görünenden 10 px büyüktür. */
  function hit(x, y) { let best = null, bd = 12; for (const k of shown()) { const r = k.getBoundingClientRect(), d = Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2) - r.width / 2; if (d < bd) { bd = d; best = k; } } return best; }
  pads.addEventListener('pointerdown', e => { e.preventDefault(); const k = hit(e.clientX, e.clientY); if (!k) return; pads.setPointerCapture(e.pointerId); held.set(e.pointerId, k); sync(); if (navigator.vibrate && k !== pedal) navigator.vibrate(8); });
  pads.addEventListener('pointermove', e => { // parmağı kaldırmadan fren ile pedal arasında kay
    const k = held.get(e.pointerId); if (!k) return; pos.set(e.pointerId, [e.clientX, e.clientY]); if (k === jump || k._trick) return; const n = hit(e.clientX, e.clientY); if (n && n !== jump && n !== k && !n._trick) { held.set(e.pointerId, n); sync(); }
  });
  const pos = new Map();
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pads.addEventListener(ev, e => { pos.delete(e.pointerId); if (held.delete(e.pointerId)) sync(); });

  function release() { held.clear(); pos.clear(); dropStick(); lookId = null; sync(); }
  return {
    el, release, resize() { if (stickId !== null) dropStick(); },
    update(s) {
      const a = s.mode === 'ride' && (s.airborne ?? !s.grounded) && s.airTime > 0.12;
      if (a !== air || mode !== s.mode) {
        air = a; mode = s.mode; cls(el, 'air', air); cls(el, 'walk', mode === 'walk'); cls(el, 'crash', mode === 'crash'); text(pedal._label, mode === 'walk' ? 'Koş' : 'Pedal'); text(jump._label, mode === 'crash' ? 'Kalk' : 'Zıpla');
        // Yere inince hareketi tutan parmak pedalın üstündeyse pedala geçer; yoksa bırakılmış sayılır.
        for (const [id, k] of held) if (!air && k._trick) { const p = pos.get(id), r = pedal.getBoundingClientRect(); if (mode === 'ride' && p && Math.hypot(p[0] - r.x - r.width / 2, p[1] - r.y - r.height / 2) < r.width * 0.65) held.set(id, pedal); else held.delete(id); }
        if (stickId === null) T.pitch = 0; if (air) T.press = false; sync();
      }
      const c = Math.round((s.charge || 0) * 25) * 4; if (fill._v !== c) { fill._v = c; fill.style.height = c + '%'; }
      cls(up, 'call', mode === 'crash'); cls(walkBtn, 'off', s.canDismount === false); cls(goBtn, 'gone', !s.marker);
    },
  };
}
