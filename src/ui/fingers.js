import { clamp } from '../core/math.js';
import { hitPad } from './padlayout.js';

/** "Hareket" düğmesinde kaydırma yönü. Dört yön, akılda kalacak dört hareket. */
export const SWIPES = { up: 'superman', left: 'tailwhip', right: 'barspin', down: 'tabletop' };

const DEAD = 0.13, CURVE = 1.35;      // çubuk: küçük ölü bölge, yumuşak başlangıç
const SWIPE = 22;                     // yön sayılan kaydırma (px)
const THINK = 90, TAP = 170;          // ms: yön beklenen süre; kısa dokunuşun hareketi tuttuğu süre
const LATE = 420, AGAIN = 450;        // ms: havada / yerde basılı kalan parmağın yeni görevini üstlenmesi
const ARROW_START = 0.3, ARROW_RAMP = 0.22; // ok: dokununca ince ayar, basılı tutunca tam kırma (sn)
const NEAR = 34;                      // okların çevresindeki görünmez pay

const soft = v => { const a = (Math.abs(v) - DEAD) / (1 - DEAD); return a <= 0 ? 0 : Math.sign(v) * Math.pow(Math.min(1, a), CURVE); };

/**
 * Parmakları kumandaya çevirir. DOM'a dokunmaz, saate bakmaz (t: ms, dışarıdan gelir). Her parmak bastığı şeye bağlı kalır: çubuk, ok,
 * düğme ya da kamera. Kip değişince (kalkış, iniş, kaza) parmağın görevi birden değişmez; kısa bir süre sonra yenisini üstlenir.
 *   T: yazılacak input.touch · look(dx, dy): kamera · press(id): bir düğmeye basıldı
 */
export function createFingers({ T, look = () => {}, press = () => {} }) {
  const fingers = [];
  /** Çizim için: çubuk tabanı ve topuzu, kaydırılan yön. */
  const view = { stick: false, bx: 0, by: 0, kx: 0, ky: 0, swipe: null };
  let L = null, basic = true, mode = 'ride', air = false, set = [], turn = 0, ramp = 0, tapUntil = 0, tapTrick = null, now = 0;

  const arrows = () => (mode === 'walk' ? null : L.arrows); // yürürken dört yön gerekir: oklar yerine çubuk
  const has = role => fingers.some(f => f.role === role);
  const find = id => fingers.find(f => f.id === id);
  const inZone = (x, y) => x >= L.zone.x0 && x <= L.zone.x1 && y >= L.zone.y0;

  /** Yeni dokunuşa görev verir. */
  function claim(f) {
    const p = hitPad(set, f.x, f.y, L.right), A = arrows(); f.pad = null; f.dir = null; f.live = true;
    if (p) { f.role = 'pad'; f.pad = p; press(p.id); return; }
    const a = A && hitPad(A, f.x, f.y, !L.right, NEAR);
    if (a) { f.role = 'arrow'; f.pad = a; return; }
    if (!A && inZone(f.x, f.y) && !has('stick')) { f.role = 'stick'; view.bx = f.x; view.by = f.y; return; }
    f.role = has('look') ? '' : 'look';
  }

  function down(id, x, y, t) {
    if (!L) return; up(id); now = t;
    const f = { id, role: '', pad: null, dir: null, live: true, x, y, sx: x, sy: y, t }; claim(f); fingers.push(f); sync();
  }
  function move(id, x, y) {
    const f = find(id); if (!f) return false;
    const dx = x - f.x, dy = y - f.y; f.x = x; f.y = y;
    if (f.role === 'look') { look(dx, dy); return false; }
    if (f.role === 'arrow') f.pad = L.arrows[x < L.mid ? 0 : 1];
    else if (f.role === 'pad') slide(f);
    sync(); return true;
  }
  function up(id) {
    const i = fingers.findIndex(f => f.id === id); if (i < 0) return false; const [f] = fingers.splice(i, 1);
    if (air && f.pad?.id === 'trick' && now - f.t < TAP) { tapUntil = f.t + TAP; tapTrick = f.dir ? SWIPES[f.dir] : 'oto'; } // kısa dokunuş da hareket başlatır
    sync(); return true;
  }
  function release() { fingers.length = 0; turn = ramp = tapUntil = 0; sync(); }

  function swipeOf(f) {
    const dx = f.x - f.sx, dy = f.y - f.sy; if (Math.hypot(dx, dy) < SWIPE * L.k) return null;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }
  function toTrick(f, dir) { f.pad = set[0]; f.live = true; f.dir = dir; f.t = now - THINK; }
  /** Düğmeye basan parmak kaydı: yön seçer ya da komşu düğmeye geçer. */
  function slide(f) {
    const dir = swipeOf(f);
    if (basic && air) {
      if (f.pad.id === 'trick') f.dir = dir || f.dir; else if (f.pad.id === 'jump' && dir) toTrick(f, dir);
      return;
    }
    const n = hitPad(set, f.x, f.y, L.right, 0); if (!n || n === f.pad || n.id === 'mount' || f.pad.id === 'mount') return;
    if (air && !set.includes(f.pad) && !dir) return; // havada düğmeler parmağın altında değişir: yerinde duran parmak hareket seçmiş sayılmaz
    f.pad = n; f.live = true; press(n.id);
  }

  /** m: 'ride' | 'walk' | 'crash'; a: havada; since: havalanma anı (o andan sonra basılan Zıpla, hareket demektir). Kip değiştiyse true. */
  function setMode(m, a, t, since = t) {
    if (!L || (m === mode && a === air)) return false;
    const was = mode; mode = m; air = a; now = t; set = L.sets[m === 'ride' && a ? 'air' : m]; view.swipe = null;
    const last = !a && m === 'ride' && fingers.find(f => f.pad?.id === 'trick' && t - f.t < THINK); tapUntil = last ? t + 50 : 0; tapTrick = last ? (last.dir ? SWIPES[last.dir] : 'oto') : null; // inerken basılan Hareket de sayılır (yardım yeniden zıplatır)
    for (const f of fingers) {
      const late = f.t > since; f.sx = f.x; f.sy = f.y; f.t = t; f.dir = null;
      if (f.role === 'pad') { if (a && basic && late && f.pad.id === 'jump') toTrick(f, null); else rebind(f, was); }
      else if (f.role === 'arrow' && !arrows()) { f.role = has('stick') ? '' : 'stick'; view.bx = f.x; view.by = f.y; }
      else if (f.role === 'stick' && arrows()) claim(f);
    }
    sync(); return true;
  }
  /** Kip değişirken basılı duran düğme parmağı. */
  function rebind(f, was) {
    if (air) return; // fren, pedal ve zıpla havada da aynı işi sürdürür
    if (mode === 'crash') { f.pad = set[0]; f.live = true; return; } // basılı tutan parmak kalkmayı hızlandırır
    const same = set.find(p => p.id === f.pad.id);
    if (same && was !== 'crash') { f.pad = same; return; }
    const p = !basic && hitPad(set, f.x, f.y, L.right, 0); // klasikte hareketi bırakmadan inen parmak pedalın üstündeyse pedala geçer
    if (p?.id === 'pedal') { f.pad = p; f.live = true; } else f.live = false;
  }

  /** Her kare: okların dönüşü ve basılı kalan parmakların yeni görevi. Bir şey değiştiyse true. */
  function tick(t, dt) {
    now = t; let changed = false;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i]; if (f.role !== 'pad' || !basic) continue;
      if (air && f.pad.id === 'jump' && t - f.t > LATE) { toTrick(f, null); changed = true; }
      else if (mode === 'ride' && !air && !f.live && t - f.t > AGAIN) { f.pad = set.find(p => p.id === 'jump'); f.live = true; changed = true; }
    }
    if (turn && ramp < 1) { ramp = Math.min(1, ramp + dt / ARROW_RAMP); T.steer = turn * ramp; }
    if (air) trick(); else if (T.trick && now >= tapUntil) T.trick = null; // THINK ve TAP süreleri işlesin
    if (changed) sync(); return changed;
  }

  function stick(f) {
    const R = L.reach, flat = basic && mode === 'ride' && !air; let dx = f.x - view.bx, dy = f.y - view.by;
    if (flat) { view.by = f.y; dy = 0; } // yerde yalnız sağ-sol: başparmağın dikey kayması sayılmaz, kalkışta dikey sıfırdan başlar
    const l = Math.hypot(dx, dy); if (l > R) { const k = R / l; view.bx += dx * (1 - k); view.by += dy * (1 - k); dx *= k; dy *= k; } // taban parmağı izler
    view.kx = dx; view.ky = dy; const sy = soft(dy / R);
    T.steer = soft(dx / R); T.pitch = air || mode === 'walk' ? sy : 0;
    if (mode === 'walk') return l > R * 0.92; // çubuk sonuna dayanınca koşar
    T.press = !basic && !air && mode === 'ride' && sy > 0.65; return false;
  }
  function trick() {
    let id = null; view.swipe = null;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i]; if (f.role !== 'pad' || !f.live || !set.includes(f.pad)) continue;
      if (f.pad.id !== 'trick') id = f.pad.id;
      else if (f.dir) { id = SWIPES[f.dir]; view.swipe = f.dir; } else if (now - f.t >= THINK) id = 'oto';
    }
    T.trick = id || (now < tapUntil ? tapTrick : null);
  }
  /** Parmakların tümünü T'ye yazar. */
  function sync() {
    let pedal = false, brake = false, jump = false, way = 0, tilt = 0, on = false, run = false;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i], id = f.pad?.id;
      if (f.role === 'stick') { on = true; run = stick(f); }
      // okta takla: havada parmağı aşağı/yukarı kaydır
      else if (f.role === 'arrow') { way += id === 'left' ? -1 : 1; if (air) tilt = soft(clamp((f.y - f.sy) / L.reach, -1, 1)); }
      else if (f.role === 'pad' && f.live) { if (id === 'pedal') pedal = true; else if (id === 'brake') brake = true; else if (id === 'jump') jump = true; }
    }
    if (!on) {
      if (way !== turn) { turn = way; ramp = way ? ARROW_START : 0; }
      T.steer = turn * ramp; T.pitch = tilt; T.press = false; view.kx = view.ky = 0;
    } else turn = ramp = 0;
    view.stick = on; T.pedal = pedal || run; T.brake = brake; T.jump = jump; if (air) trick(); else { T.trick = now < tapUntil ? tapTrick : null; view.swipe = null; }
  }

  return {
    view, down, move, up, release, setMode, tick,
    /** L: padLayout sonucu. Yerler değişince eski dokunuşlar geçersizdir. */
    layout(l, controls) { L = l; basic = controls !== 'klasik'; set = L.sets[mode === 'ride' && air ? 'air' : mode]; release(); },
    held(id) { for (let i = 0; i < fingers.length; i++) { const f = fingers[i]; if (f.pad?.id === id && f.live) return true; } return false; },
    get set() { return set; }, get arrows() { return L && arrows(); }, get count() { return fingers.length; }, get air() { return air; },
      get mode() { return mode; },
  };
}
