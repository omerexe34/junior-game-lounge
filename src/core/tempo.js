import { createRefreshMeter } from './quality.js';
/**
 * Kare temposu. Karar BİR KEZ, yükleme çubuğunun ardında verilir: bu telefon bu sahneyi ne kadar sürede çiziyor (measure), ekran kaç kez tazeleniyor;
 * buna göre kare hızı ve netlik (plan). Sürerken yalnız netlik, gözle seçilmeyen basamaklarla oynar; kare hızı hiç artmaz, gerçekten gerekirse bir kez iner.
 * Birimler: süre ms, netlik milyon piksel (mp). Ekran kartının bir karesi F + B * mp sürer; K o anki kat sayıdır (yer, sıcaklık, gece).
 */
export const UPDATE = 1, DRAW = 2;
/** Oyunun ilerletildiği an: çizimin hemen önünde (en az gecikme) · bir tazeleme önce (ekran kartına yer açar) · önceki çizimin hemen ardında (işlemci ancak böyle yetişiyor). */
const WITH = 0, BEFORE = 1, AFTER = 2;
const STALL = 250, MAX_DT = 0.05, HOT = 1.54, NIGHT = 1.4; // HOT: ısınan telefon hızının üçte birini yitirir

/** Ekranın kaç tazelemesinde bir çizileceği, hızlıdan yavaşa; hepsi eşit aralıklıdır. mode: 'auto' | '30' | '60' | 'max'. */
export function stepsFor(hz, mode = 'auto') {
  if (mode === 'max') return [1]; if (mode === '60' || mode === '30') return [Math.max(1, Math.round(hz / +mode))];
  const out = []; for (let s = Math.max(1, Math.floor(hz / 60 + 0.3)); hz / s >= 19; s++) if (!out.length || s / out[out.length - 1] >= 1.2) out.push(s); return out;
}
/** Kare step tazeleme sürüyorsa oyun ne zaman ilerletilsin? was: şu anki yer (iki yer arasında gidip gelinmesin). */
export function place(step, P, c, was = WITH) {
  if (step === 1) return WITH; const e = was === WITH ? 1.1 : 1; if (c.oyun + c.cizim < 0.3 * step * P * e) return WITH; return c.oyun + c.sayfa < 0.8 * P * (was === AFTER ? 0.9 : 1) ? BEFORE : AFTER;
}
/**
 * Ekran kartının bir kare için en çok ne kadar süresi var (çizimin sonundan bitişine)? lead: tazelemeden çizimin sonuna geçen süre, all: işlemcinin bütün işi.
 * tol: resim devir anında bitmemiş olabilir, birleştirici ona ancak birkaç ms sonra gelir; yavaş işlemcide daha da geç.
 */
export function room({ step, P, late, fine }, lead, all) {
  const tol = 1.5 + 0.12 * all; if (step === 1 && !fine) return Math.min(1.1 * P, 1.9 * P - lead); // işlemci ile ekran kartı koşut çalışır, sıra kendini toplar
  return (step > 1 && late ? step * P : P) + tol - lead; // devir yoksa resim bir sonraki tazelemede ekrana gider: süre step'ten bağımsız, tek tazelemedir
}
/** Kare hızı ve netlik: en hızlıdan başlar, serinken de sıcak gecede de sığan ilk hız seçilir. */
export function plan({ F, B, cpu, P, steps, late, fine, cap, floor, k = 1 }) {
  const all = cpu.oyun + cpu.cizim + cpu.sayfa, scaled = h => ({ oyun: cpu.oyun * h, cizim: cpu.cizim * h, sayfa: cpu.sayfa * h });
  for (let i = 0; ; i++) {
    const step = steps[i], E = step * P, at = { step, P, late, fine: fine && step === 1 };
    const fill = (part, h) => { const c = scaled(h), lead = c.cizim + 0.5 + (place(step, P, c) === WITH ? c.oyun + (at.fine ? c.sayfa : 0) : 0); return (part * room(at, lead, all * h) / (k * h) - F) / B; };
    const mp = fill(0.62, 1), fast = E < 21, last = E > 30; // last: bundan yavaşı ancak şimdi bile sığmıyorsa
    if (i === steps.length - 1 || (last ? all < 0.85 * E && fill(0.85, 1) >= floor : all < 0.58 * E && mp >= Math.min(cap, fast ? 0.55 : 0.4) && fill(0.92, HOT) / NIGHT >= floor)) return { step, mp: Math.min(cap, Math.max(floor, mp)), i };
  }
}

export function createPacer({
  now = () => performance.now(), cap = () => 1.2, floor = () => 0.3, late = false, fine = false, mode = 'auto', memo = null, apply = () => {}, detail = () => {}, probe = null,
} = {}) {
  const meter = createRefreshMeter(), cpu = { oyun: 4, cizim: 4, sayfa: 2 };
  let P = meter.period, step = 1, when = WITH, mp = 0.5, F = 1, B = 8, top = 1.2, low = 0.3, det = 2;
  let last = 0, lastCb = 0, drift = 0, hush = 600, updated = false, m = 0, count = 0, downAt = 0, upAt = 0, lead = 4, safe = 9;
  let frames = 0, missed = 0, win = 0, why = '', drops = 0, moves = 0, stuck = 0, ride = 0;
  const all = () => cpu.oyun + cpu.cizim + cpu.sayfa, cost = x => F + B * x, limit = () => Math.max(2, room({ step, P, late, fine: fine && step === 1 }, lead, all()));
  const set = (x, reason) => { x = Math.min(top, Math.max(low, x)); if (Math.abs(x / mp - 1) < 0.004) return false; m *= cost(x) / cost(mp); mp = x; moves++; why = reason; apply(mp); return true; };
  const S = {
    dt: 0, raw: 0, fps: 60, get step() { return step; }, get mp() { return mp; }, get every() { return step * P; }, get queued() { return step > 1 || fine; }, /** Çizimden hemen sonra bir sonraki kare ilerletilsin mi? */ get ahead() { return step > 1 && when === AFTER && !updated; },
    get state() { return { hz: Math.round(1000 / P), target: Math.round(1000 / (step * P)), step, when, mp, F, B, gpu: m, cpu: { ...cpu }, load: m / limit(), k: m / cost(mp), detail: det, why, drops, moves }; },
    boot(b) {
      F = b.F; B = b.B; Object.assign(cpu, b.cpu); low = floor(); const q = plan({ F, B, cpu, P, steps: stepsFor(1000 / P, mode), late, fine, cap: cap(), floor: low, k: memo?.k || 1 });
      step = q.step; when = place(step, P, cpu); top = Math.min(cap(), q.mp * 1.25); mp = q.mp; m = cost(mp); lead = cpu.cizim + 0.5 + (when === WITH ? cpu.oyun : 0); why = 'ilk'; apply(mp); return q;
    },
    tick(t) {
      const cb = t - lastCb; if (lastCb && cb < STALL) meter.push(cb); lastCb = t; if (Math.abs(meter.period / P - 1) > 0.02) P = meter.period;
      const since = t - last; if (!last || since > STALL || since < 0) { last = t; drift = 0; S.raw = step * P / 1000; if (updated) { updated = false; return DRAW; } S.dt = Math.min(MAX_DT, S.raw); return UPDATE | DRAW; }
      if (since < (step - 0.4) * P) { if (when !== BEFORE || updated || since < (step - 1.4) * P) return 0; return S.next(); }
      last = t; const n = Math.max(1, Math.round(since / P)), had = updated; updated = false; S.raw = since / 1000; ride += since; if (hush > 0) hush -= since; else { frames++; win += since; if (n > step) missed++; if (win > 1000) review(); }
      if (had) { drift += since - step * P; return DRAW; } drift += since - n * P; S.dt = pay(n * P); return UPDATE | DRAW;
    },
    /** Bir sonraki kare için ilerletme payı alınır: o kare tam vaktinde çizilecek sayılır, sapma sonradan azar azar ödenir. */
    next() { updated = true; S.dt = pay(step * P); return UPDATE; },
    spent(part, ms) { if (hush > 0) return; cpu[part] += (ms - cpu[part]) * 0.04; },
    drawn(tick) {
      if (!probe || hush > 0) return; lead += (now() - tick - lead) * 0.05; if (++count % (step === 1 ? 4 : 2)) return;
      probe.sample((hi, lo) => { if (hush > 0 || !(hi < 400)) return; m += (Math.min(Math.max(m, lo), hi) - m) * 0.3; steer(); });
    },
    excuse(sec = 0.5) { hush = Math.max(hush, sec * 1000); },
    calibrate(raf, count = 12) { return new Promise(done => { let k = 0, was = 0; raf(function f(t) { if (was) meter.push(t - was); was = t; if (++k > count) { P = meter.period; done(1000 / P); } else raf(f); }); }); },
  };
  function pay(whole) { const lim = 0.04 * P + Math.max(0, Math.abs(drift) - 2 * P), p = Math.max(-lim, Math.min(lim, drift * 0.2)); drift -= p; return Math.min(MAX_DT, (whole + p) / 1000); }
  function steer() {
    const load = m / limit(), t = now();
    if (load > 1 && t - downAt > 130) { if (t - downAt > 3000) safe = mp; downAt = upAt = t; set(Math.max(mp * 0.945, (0.95 * limit() * cost(mp) / m - F) / B), 'yük'); safe = Math.min(safe, mp); }
    else if (load < 0.95 && t - upAt > (mp < safe * 0.98 || load < 0.7 ? 700 : 3500)) { upAt = t; set(mp * 1.03, 'yer var'); }
  }
  /** Saniyede bir: işlemci yetişiyor mu, en bulanık resimde bile ekran kartı geç mi kalıyor? */
  function review() {
    const E = step * P, miss = missed / frames, busy = all() / E, tight = busy > 0.93 || (mp <= low * 1.02 && m > 1.03 * limit()) || miss > 0.25; when = place(step, P, cpu, when);
    stuck = tight ? stuck + win : Math.max(0, stuck - 2 * win); S.fps = 1000 * frames / win; frames = missed = win = 0;
    if (tight && det && busy > 0.8 && stuck > 1500) { det--; detail(det); stuck = 500; return; }
    if (stuck < (ride < 60000 ? 15000 : 8000)) return; const L = stepsFor(1000 / P, mode), i = L.indexOf(step); if (i < 0 || i >= L.length - 1) return;
    const E2 = L[i + 1] / step; step = L[i + 1]; drops++; stuck = 0; hush = 200; when = place(step, P, cpu); why = busy > 0.93 ? 'işlemci yetişmiyor' : 'ekran kartı yetişmiyor'; void E2;
  }
  return S;
}

/** Oyunun döngüsü: geri çağrıda ne yapılacağına tempo karar verir. stage.show(): hazır resmi ekrana verir (devir yolunda). post: hemen sonraki göreve. */
export function createLoop({ pacer, stage, update, draw, post, now = () => performance.now() }) {
  let due = 0, tick = 0;
  const run = k => { let a = now(); if (k & UPDATE) { update(pacer.dt); const b = now(); pacer.spent('oyun', b - a); a = b; } if (k & DRAW) { draw(); pacer.spent('cizim', now() - a); pacer.drawn(tick); if (pacer.ahead) { due = pacer.next(); post(later); } } };
  const later = () => { const k = due; due = 0; if (k) run(k); };
  return t => {
    const k = pacer.tick(t); if (!k) return; tick = t; if (!(k & DRAW)) return run(k); stage.show(); if (!pacer.queued) { run(k); stage.show(); return; } due = k; post(later);
  };
}
