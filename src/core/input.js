import { clamp } from './math.js';
import { createDouble } from './double.js';

const TRICK_KEYS = Object.entries({ KeyJ: 'tailwhip', KeyK: 'barspin', KeyL: 'superman', KeyU: 'nohander', KeyI: 'cancan', KeyO: 'tabletop', KeyP: 'xup',
  KeyN: 'nofoot' });
const ACTIONS = { KeyE: 'interact', KeyF: 'dismount', KeyR: 'respawn', KeyT: 'marker', KeyG: 'goto', KeyC: 'camera', KeyM: 'map', Tab: 'missions',
  Escape: 'pause', KeyB: 'bell', KeyP: 'phone', KeyH: 'film' }; // P havada x-up, dururken telefon
const IN_MENU = new Set(['pause', 'map', 'missions']); // ekran açıkken de geçerli eylemler
const PAD = { 1: 'dismount', 3: 'interact', 8: 'map', 9: 'pause', 10: 'camera', 11: 'phone', 12: 'marker', 13: 'goto', 14: 'respawn', 15: 'missions' };
// Menüde oyun kolu: yön tuşları ve çubuk ok tuşu, A seç, B geri. Arayüzün klavye düzeni aynen kullanılır.
const MENU = { 1: 'Escape', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
const IDLE = { steer: 0, pitch: 0, back: 0, pedal: false, brake: false, jump: false, press: false, manual: false, trick: null };
const dead = v => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);

/**
 * Klavye, fare, oyun kolu ve dokunmatiği tek duruma indirger. onAction(ad) anlık eylemleri alır.
 * input.touch alanlarını dokunmatik arayüz yazar. `touch.auto` bir parmak değil kiptir (bisiklet kendi pedallar): bırakınca silinmez.
 * trying: oyun kolu sayfası açık, düğmeler denenir ve menüde gezdirmez.
 * trick 'oto' olabilir: hangi hareket olacağını game/assist.js seçer.
 */
export function createInput(canvas, onAction) {
  const keys = new Set();
  const S = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, hold: false, press: false, manual: false, trick: null, run: false, auto: false, nose: 0 }; // nose: çifte çekiş tutuluyor, çubuk ne kadar geride (0..1; 0: yok)
  const twice = createDouble(); let deep = 0; // deep: tuşun yumuşatılmış derinliği
  const input = { state: S, enabled: true, touch: { ...IDLE, auto: false }, lookX: 0, lookY: 0, sens: 1, invert: false, lastDevice: 'key' };
  input.press = a => onAction(a);
  input.addLook = (dx, dy) => { input.lookX += dx * input.sens; input.lookY += dy * input.sens * (input.invert ? -1 : 1); };

  // --- Klavye ---
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '');
  addEventListener('keydown', e => {
    if (typing(e) && e.code !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (input.enabled && /Space|Arrow|Tab/.test(e.code)) e.preventDefault();
    input.lastDevice = 'key'; if (e.repeat) return;
    keys.add(e.code); const a = ACTIONS[e.code]; if (a && (input.enabled || IN_MENU.has(a))) onAction(a);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  /** Odak gidince basılı kalan hiçbir şey olmasın: tuş bırakma olayı bize gelmez. */
  const drop = () => { keys.clear(); Object.assign(input.touch, IDLE); };
  for (const ev of ['blur', 'pagehide']) addEventListener(ev, drop);
  document.addEventListener('visibilitychange', () => document.hidden && drop());

  // --- Fare: sürükleyince bakış, teker yakınlaştırır ---
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return; drag = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* işaretçi çoktan bitmiş */ }
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerId === drag) input.addLook(e.movementX, e.movementY); });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (e.pointerId === drag) drag = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); input.zoom = clamp((input.zoom ?? 1) * Math.exp(e.deltaY * 0.001), 0.7, 1.8);
  }, { passive: false });

  // --- Oyun kolu ---
  // getGamepads her çağrıda yeni dizi üretir: kol takılana dek saniyede bir bakılır.
  let padSeen = false, padT = 0, stickT = 0; const padPrev = [], rested = [];
  addEventListener('gamepadconnected', () => { padSeen = true; });
  function gamepad(dt) {
    if (!navigator.getGamepads || (!padSeen && (padT -= dt) > 0)) return null;
    padT = 1; const list = navigator.getGamepads();
    for (let i = 0; i < list.length; i++) if (list[i]?.connected) { padSeen = true; return list[i]; }
    padSeen = false; padPrev.length = rested.length = 0; return null;
  }
  /** Çubuk ekseni. Ortada hiç görülmeyen eksen sayılmaz: kendini kol diye tanıtan aygıtlar sürekli uç değer yollayabilir. */
  const stick = (gp, i) => { const v = gp.axes[i] || 0; if (Math.abs(v) < 0.3) rested[i] = true; return rested[i] ? dead(v) : 0; };
  function tap(code) {
    const to = document.activeElement || document.body || window;
    for (const t of ['keydown', 'keyup']) to.dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true, cancelable: true }));
    input.lastDevice = 'pad';
  }
  function pick() { const e = document.activeElement; if (e && /BUTTON|INPUT/.test(e.tagName)) e.click(); else tap('Enter'); }
  function padEdges(gp, airborne) {
    for (let i = 0; i < gp.buttons.length; i++) {
      const on = gp.buttons[i].pressed;
      if (on && !padPrev[i] && !input.trying) {
        input.lastDevice = 'pad';
        if (!input.enabled) { if (i === 0) pick(); else if (MENU[i]) tap(MENU[i]); }
        else if (PAD[i] && !(airborne && (i === 1 || i === 3))) onAction(PAD[i]);
      }
      padPrev[i] = on;
    }
  }
  function menuStick(ax, ay, dt) {
    stickT -= dt; if (Math.abs(ax) + Math.abs(ay) < 0.4) { stickT = 0; return; }
    if (stickT > 0) return; stickT = 0.28;
    tap(Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'ArrowRight' : 'ArrowLeft') : ay > 0 ? 'ArrowDown' : 'ArrowUp');
  }

  /** Her kare. Aynı nesneyi doldurup döner. */
  input.update = (dt, airborne) => {
    const T = input.touch, on = input.enabled, x = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
    const y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    let steer = x - T.steer, pitch = -y + T.pitch, moveY = y - T.pitch, pedal = y > 0 || T.pedal, brake = y < 0 ? 1 : T.brake ? T.squeeze || 1 : 0;
    let pulled = Math.max(y < 0 ? 1 : 0, T.back || 0);
    let jump = keys.has('Space') || T.jump, press = keys.has('ShiftLeft') || keys.has('ShiftRight') || T.press, manual = keys.has('KeyQ') || T.manual,
      trick = T.trick;
    for (let i = 0; i < TRICK_KEYS.length; i++) if (keys.has(TRICK_KEYS[i][0])) trick = TRICK_KEYS[i][1];
    const gp = gamepad(dt);
    if (gp) {
      const B = gp.buttons, down = i => !!B[i]?.pressed, ax = stick(gp, 0), ay = stick(gp, 1), alt = down(5);
      steer -= ax; pulled = Math.max(pulled, ay); pitch += ay; moveY -= ay; pedal ||= B[7]?.value > 0.2; brake = Math.max(brake, B[6]?.value || 0);
      jump ||= down(0); manual ||= down(4); press ||= alt && !airborne;
      if (airborne) {
        if (down(2)) trick = alt ? 'nohander' : 'tailwhip';
        if (down(1)) trick = alt ? 'cancan' : 'barspin';
        if (down(3)) trick = alt ? 'tabletop' : 'superman';
      }
      input.addLook(stick(gp, 2) * dt * 900, stick(gp, 3) * dt * 600);
      padEdges(gp, airborne); if (!on && !input.trying) menuStick(ax, ay, dt);
    }
    if (!on) {
      S.steer = S.pitch = S.moveY = S.brake = 0; S.pedal = S.jump = S.hold = S.press = S.manual = S.run = S.auto = false; S.trick = null; S.nose = 0; twice.clear();
      input.lookX = input.lookY = 0; return S;
    }
    S.steer = clamp(steer, -1, 1); S.pitch = clamp(pitch, -1, 1); S.moveY = clamp(moveY, -1, 1);
    S.pedal = !!pedal; S.brake = clamp(brake, 0, 1); S.jump = !!jump; S.hold = !!(jump || T.hold); S.press = !!press; S.manual = !!manual; S.trick = trick;
    // Tuş ya basılıdır ya değil: derinliği basış süresi verir, dokunuşlarla ayarlanır
    if (pedal) twice.clear(); const held = twice.step(dt, pulled, !airborne); deep = y < 0 && pulled === 1 ? Math.min(1, Math.max(deep, 0.3) + dt * 2.2) : Math.max(0, deep - dt * 3.5); S.nose = !held ? 0 : Math.max(0.001, y || deep > 0.01 && !T.back ? deep : pulled);
    S.run = !!(press || T.pedal); S.auto = !!T.auto && input.lastDevice !== 'pad'; // oyun kolunun kendi pedalı var
    return S;
  };
  return input;
}
