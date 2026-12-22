import { clamp } from './math.js';
const TRICK_KEYS = { KeyJ: 'tailwhip', KeyK: 'barspin', KeyL: 'superman', KeyU: 'nohander', KeyI: 'cancan', KeyO: 'tabletop', KeyP: 'xup', KeyN: 'nofoot' };
const ACTIONS = { KeyE: 'interact', KeyF: 'dismount', KeyR: 'respawn', KeyT: 'marker', KeyG: 'goto', KeyC: 'camera', KeyM: 'map', Tab: 'missions', Escape: 'pause', KeyB: 'bell' };
/** Klavye, fare, oyun kolu ve dokunmatiği tek duruma indirger. onAction(ad) anlık eylemleri alır. */
export function createInput(canvas, onAction) {
  const keys = new Set(), S = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false };
  const input = { state: S, enabled: true, touch: { steer: 0, pitch: 0, pedal: false, brake: false, jump: false, press: false, manual: false, trick: null }, lookX: 0, lookY: 0, sens: 1, invert: false, lastDevice: 'key' };
  input.press = a => onAction(a);
  input.addLook = (dx, dy) => { input.lookX += dx * input.sens; input.lookY += dy * input.sens * (input.invert ? -1 : 1); };
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '');
  addEventListener('keydown', e => {
    if (typing(e) && e.code !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (input.enabled && /Space|Arrow|Tab/.test(e.code)) e.preventDefault(); input.lastDevice = 'key'; if (e.repeat) return;
    keys.add(e.code); const a = ACTIONS[e.code]; if (a && (input.enabled || a === 'pause' || a === 'map' || a === 'missions')) onAction(a);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  const drop = () => { keys.clear(); Object.assign(input.touch, { steer: 0, pitch: 0, pedal: false, brake: false, jump: false, press: false, manual: false, trick: null }); };
  addEventListener('blur', drop); document.addEventListener('visibilitychange', () => document.hidden && drop());
  let drag = null;
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { drag = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch {} } });
  canvas.addEventListener('pointermove', e => { if (e.pointerId === drag) input.addLook(e.movementX, e.movementY); });
  const end = e => { if (e.pointerId === drag) drag = null; }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); input.zoom = clamp((input.zoom ?? 1) * Math.exp(e.deltaY * 0.001), 0.7, 1.8); }, { passive: false });
  let padPrev = []; const PAD = { 1: 'dismount', 3: 'interact', 8: 'map', 9: 'pause', 10: 'camera', 12: 'marker', 13: 'goto', 14: 'respawn', 15: 'missions' };
  // Menüde oyun kolu: yön tuşları ve çubuk ok tuşu, A seç, B geri. Arayüzün klavye düzeni aynen kullanılır.
  const MENU = { 1: 'Escape', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' }; let stickT = 0;
  const tap = code => { for (const t of ['keydown', 'keyup']) (document.activeElement || document.body || window).dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true, cancelable: true })); input.lastDevice = 'pad'; }, pick = () => { const e = document.activeElement; if (e && /BUTTON|INPUT/.test(e.tagName)) e.click(); else tap('Enter'); };
  const dz = v => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);

  input.update = (dt, airborne) => {
    const k = c => keys.has(c), T = input.touch, on = input.enabled;
    let steer = (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0) - T.steer, y = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0), pedal = y > 0 || T.pedal, brake = y < 0 || T.brake ? 1 : 0, pitch = -y + T.pitch, moveY = y - T.pitch, jump = k('Space') || T.jump, press = k('ShiftLeft') || k('ShiftRight') || T.press, manual = k('KeyQ') || T.manual, trick = T.trick;
    for (const c in TRICK_KEYS) if (k(c)) trick = TRICK_KEYS[c];
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g?.connected) : null;
    if (gp) {
      const b = i => gp.buttons[i]?.pressed, ax = dz(gp.axes[0] || 0), ay = dz(gp.axes[1] || 0); steer -= ax; pitch += ay; moveY -= ay; pedal ||= gp.buttons[7]?.value > 0.2; brake = Math.max(brake, gp.buttons[6]?.value || 0); jump ||= b(0); manual ||= b(4) && !airborne; press ||= b(5) && !airborne;
      if (airborne) { if (b(2)) trick = b(5) ? 'nohander' : 'tailwhip'; if (b(1)) trick = b(5) ? 'cancan' : 'barspin'; if (b(3)) trick = b(5) ? 'tabletop' : 'superman'; }
      input.addLook(dz(gp.axes[2] || 0) * dt * 900, dz(gp.axes[3] || 0) * dt * 600);
      gp.buttons.forEach((q, i) => { if (q.pressed && !padPrev[i]) { input.lastDevice = 'pad'; if (!on) { if (i === 0) pick(); else if (MENU[i]) tap(MENU[i]); } else if (PAD[i] && !(airborne && (i === 1 || i === 3))) onAction(PAD[i]); } padPrev[i] = q.pressed; });
      if (!on) { stickT -= dt; if (Math.abs(ax) + Math.abs(ay) < 0.4) stickT = 0; else if (stickT <= 0) { stickT = 0.28; tap(Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'ArrowRight' : 'ArrowLeft') : ay > 0 ? 'ArrowDown' : 'ArrowUp'); } }
    }
    if (!on) { S.steer = S.pitch = S.moveY = S.brake = 0; S.pedal = S.jump = S.press = S.manual = S.run = false; S.trick = null; input.lookX = input.lookY = 0; return S; }
    S.steer = clamp(steer, -1, 1); S.pitch = clamp(pitch, -1, 1); S.moveY = clamp(moveY, -1, 1); S.pedal = !!pedal; S.brake = clamp(brake, 0, 1); S.jump = !!jump; S.press = !!press; S.manual = !!manual; S.trick = trick; S.run = !!(press || T.pedal); return S;
  };
  return input;
}
