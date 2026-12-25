import { createRefreshMeter, measureRefresh } from './refresh.js';
/**
 * Kare temposu. Karar BİR KEZ, yükleme çubuğunun ardında verilir: bu telefon bu sahneyi ne kadar sürede çiziyor (bench.js), ekran kaç kez tazeleniyor;
 * buna göre kare hızı ve netlik (plan). Sürerken yalnız netlik, gözle seçilmeyen basamaklarla oynar; kare hızı sürerken hiç artmaz, gerçekten gerekirse bir kez iner.
 * Birimler: süre ms, netlik milyon piksel (mp). Ekran kartının bir karesi k * (F + B * mp) sürer; k o anki kat sayıdır (yer, sıcaklık, gece).
 * P: ekranın tazeleme aralığı. step: bir resmin kaç tazeleme ekranda kalacağı. late: resim hazır olunca değil, sırası gelince gösterilir (stage.js, devir yolu).
 */
export const UPDATE = 1, DRAW = 2, SHOW = 4;
/** Oyunun ilerletildiği an: çizimin hemen önünde (en az gecikme) · bir tazeleme önce (ekran kartına yer açar) · önceki çizimin hemen ardında (işlemci ancak böyle yetişiyor). */
const WITH = 0, BEFORE = 1, AFTER = 2;
const STALL = 250, MAX_DT = 0.05, PART = 0.62; // PART: ilk dakikada sürenin bu kadarı doldurulur, kalanı ısınmaya ve ağır yerlere kalır
const HOT = 1.54, NIGHT = 1.4; // ısınan telefon hızının üçte birini yitirir; gece ışıkları kareyi ağırlaştırır
const GOV = 0.93; // ekran kartı saatini, sürenin %70-90'ı dolu geçecek kadar kısar: netlik ne olursa olsun bundan kısası istenemez
const SAFE = { F: 1.5, B: 16 }; // ölçü tutmadıysa varsayılan ekran kartı: 60 karede yarım milyon piksel

/** Ekranın kaç tazelemesinde bir çizileceği, hızlıdan yavaşa; hepsi eşit aralıklıdır (90 Hz'de 60 kare eşit bölünmez). mode: 'auto' | '30' | '60' | 'max'. */
export function stepsFor(hz, mode = 'auto') {
  if (mode === 'max') return [1]; if (mode === '60' || mode === '30') return [Math.max(1, Math.round(hz / +mode))];
  const out = []; for (let s = Math.max(1, Math.floor(hz / 60 + 0.3)); hz / s >= 19 || !out.length; s++) if (!out.length || s / out[out.length - 1] >= 1.2) out.push(s); return out;
}
/** Oyun ne zaman ilerletilsin? c: işlemcinin süreleri { oyun, cizim, sayfa }. was: şu anki yer (iki yer arasında gidip gelinmesin). */
export function place(step, P, c, was = WITH) {
  if (step === 1 || c.oyun + c.cizim < 0.3 * step * P * (was === WITH ? 1.1 : 1)) return WITH;
  return c.oyun + c.sayfa < 0.8 * P * (was === AFTER ? 0.9 : 1) ? BEFORE : AFTER;
}
/**
 * Ekran kartının bir kare için en çok ne kadar süresi var (çizimin sonundan bitişine)? lead: tazelemeden çizimin sonuna geçen süre, all: işlemcinin bütün işi.
 * Tek tazelemelik karede işlemci ile ekran kartı koşut çalışır, sıra kendini toplar. Devir yolunda resim step tazeleme bekler; o anda bitmemişse birleştirici ona ancak birkaç ms sonra gelir (tol).
 * Doğrudan yolda resim bitince ekrana gider: süre son tazelemenin ortasına kadardır, böylece hep aynı tazelemede görünür.
 * hold: resim bir tazeleme daha bekletilir; o zaman sınır yalnız ekran kartının kare başına bir resim bitirmesidir.
 */
export function room(step, P, late, lead, all, hold = 0) { return step === 1 ? Math.min(1.1 * P, 1.9 * P - lead) : Math.min(0.96 * step * P, (late ? (step + hold) * P + 1.5 + 0.12 * all : (step - 0.35) * P) - lead); }

/** Kare hızı ve netlik: en hızlıdan başlar, serinken de sıcak gecede de sığan ilk hız seçilir. cpu: { oyun, cizim, sayfa }, k: ekran kartının kat sayısı. */
export function plan({ F, B, cpu, P, steps, late = false, cap = 1.2, floor = 0.3, k = 1 }) {
  const all = cpu.oyun + cpu.cizim + cpu.sayfa;
  for (let i = 0; ; i++) {
    const step = steps[i], E = step * P, fill = (part, h) => {
      const c = { oyun: cpu.oyun * h, cizim: cpu.cizim * h, sayfa: cpu.sayfa * h }, lead = c.cizim + 0.5 + (place(step, P, c) === WITH ? c.oyun : 0); return (part * room(step, P, late, lead, all * h) / (k * h) - F) / B;
    };
    const mp = fill(PART, 1), slow = E > 30; // bundan yavaşı (20 kare) ancak bu hız ŞİMDİ bile sığmıyorsa
    if (i === steps.length - 1 || (slow ? all < 0.9 * E && fill(0.9, 1) >= floor : all < 0.58 * E && mp >= Math.min(cap, E < 21 ? 0.55 : 0.4) && fill(0.92, HOT) / NIGHT >= floor)) return { step, mp: Math.min(cap, Math.max(floor, mp)) };
  }
}

/**
 * cap() / floor(): çizilebilecek en çok ve en az milyon piksel. apply(mp, top): netlik değişti; top bu sahnede ayrılacak en büyük boy. detail(k): ayrıntı 2 tam, 1 az, 0 en az.
 * probe: ekran kartının ölçeri (bench.js). memo: önceki oturumdan kalanlar (bkz. S.memo). hz: ekranın tahmini hızı.
 */
export function createPacer({ now = () => performance.now(), cap = () => 1.2, floor = () => 0.3, late = false, mode = 'auto', memo = null, apply = () => {}, detail = () => {}, probe = null, hz = 60 } = {}) {
  const meter = createRefreshMeter(1000 / hz), cpu = { oyun: 4, cizim: 4, sayfa: 2 }, places = {}, tally = { time: 0, weak: 0, strong: 0 }, hzStep = new Map();
  let P = meter.period, step = 1, when = WITH, F = SAFE.F, B = SAFE.B, low = 0.3, det = 2; // ekran, hız, güç
  let mp = 0.5, top = 1.2, m = 0, safe = 9, on = 'ride', fixed = false, hold = 0, pend = false, flat = 0, from = 0, began = 0; // m: ekran kartının bir karesi (ms), yumuşatılmış. safe: en son bundan netinde ağır geldi. flat: saat yöneticisinin tuttuğu doluluk (öğrenilen). from, began: inişin başındaki mp ve m
  let heldAt = 0, last = 0, lastCb = 0, drift = 0, hush = 2200, updated = false, lead = 4, count = 0, seen = 0, downAt = 0, upAt = 0;
  let frames = 0, missed = 0, win = 0, stuck = 0, ride = 0, floorE = 0, failE = 0, why = '', drops = 0, moves = 0;
  const all = () => cpu.oyun + cpu.cizim + cpu.sayfa, cost = x => F + B * x, limit = () => Math.max(Math.max(GOV, flat) * step * P, room(step, P, late, lead, all(), hold)), steps = () => stepsFor(1000 / P, mode);
  const best = (list, k) => plan({ F, B, cpu, P, steps: list, late, cap: cap(), floor: low, k }), slower = (list, E) => { const l = list.filter(s => s * P > E * 0.9); return l.length ? l : list.slice(-1); };
  const set = (x, reason) => { x = Math.min(top, Math.max(low, x)); if (Math.abs(x / mp - 1) < 0.004) return; m *= cost(x) / cost(mp); mp = x; moves++; why = reason; apply(mp, top); };
  const S = {
    dt: 0, /** Çizilen iki kare arasındaki gerçek süre (sn). */ raw: 0, fps: 60, tally, get step() { return step; }, get mp() { return mp; }, get top() { return top; }, get every() { return step * P; }, get target() { return 1000 / (step * P); }, get detail() { return det; },
    /** Bu karenin resmi sonra mı gösterilecek? */ get queued() { return late && step > 1; }, /** Gösterirken sırada bırakılacak resim. İşlemci zor yetişiyorsa 0: ara tazelemede boş olmaz, zaten hep geç biten resmi birleştirici kendisi bekletir. */ get keep() { return hold && when !== AFTER ? 1 : 0; }, /** Çizimden hemen sonra bir sonraki kare ilerletilsin mi? */ get ahead() { return step > 1 && when === AFTER && !updated; },
    get state() { return { hz: Math.round(1000 / P), target: Math.round(1000 / (step * P)), step, late, hold, when, mp, top, sharp: Math.sqrt(Math.min(1, mp / cap())), F, B, k: m / cost(mp), gpu: m, cpu: all(), parts: { ...cpu }, load: m / limit(), detail: det, why, drops, moves }; },
    /** Bir dahaki açılışa kalanlar. E: yetişilemeyen kare süresi (0: yok), wait: o hız kaç açılış daha denenmeyecek, tries: kaç kez yetişilemedi, hold: resim bekletiliyordu. */
    get memo() { const w = memo?.wait || 0, n = memo?.tries || 0; return failE ? { E: failE, wait: Math.min(24, 3 * (n + 1)), tries: Math.min(8, n + 1), hold } : { E: w > 1 ? memo.E : 0, wait: Math.max(0, w - 1), tries: n, hold }; },

    /** İlk karar. b: { F, B, cpu } (bench.js). Ölçü saçmaysa güvenli varsayılan. */
    boot(b) {
      const ok = b && b.B > 0.02 && b.B < 200 && b.F >= 0 && b.F < 100; F = ok ? b.F : SAFE.F; B = ok ? b.B : SAFE.B; if (b?.cpu) for (const p in cpu) if (b.cpu[p] >= 0) cpu[p] = b.cpu[p];
      low = floor(); hold = memo?.hold ? 1 : 0; let q = best(steps(), 1); if (memo?.wait > 0 && memo.E * 1.1 > q.step * P && mode === 'auto') q = best(slower(steps(), memo.E * 1.2), 1); start(q, 'ilk'); mp = q.mp; m = cost(mp); drops = moves = 0; apply(mp, top); return q;
    },
    /** Araçlar ve resimler için: ölçü ve uyarlama yok, netlik hep x. */ fix(x) { fixed = true; low = 0.01; top = mp = x; apply(mp, top); },
    /** Ekranın her tazelemesi. t: rAF zamanı. waiting: önceki kare daha çizilmedi. Döner: şimdi yapılacaklar (UPDATE | DRAW | SHOW) ya da 0. SHOW: bekleyen en eski resim ekrana verilir. */
    tick(t, waiting = false) {
      const cb = t - lastCb; if (lastCb && cb < STALL) { meter.push(cb); if (Math.abs(meter.period / P - 1) > 0.02) retime(); } lastCb = t; if (waiting) return 0;
      const since = t - last; if (!last || since > STALL || since < 0) { last = t; drift = 0; S.raw = step * P / 1000; pend = S.keep > 0; if (updated) { updated = false; return DRAW | SHOW; } S.dt = Math.min(MAX_DT, S.raw); return UPDATE | DRAW | SHOW; } // uzun duraklama: tek olağan adım
      if (since < (step - 0.4) * P) { let k = 0; if (pend && since > 0.6 * P) { pend = false; k = SHOW; } return when === BEFORE && step > 1 && !updated && since > (step - 1.4) * P ? k | S.next() : k; }
      last = t; const n = Math.max(1, Math.round(since / P)), had = updated, show = !S.keep || pend ? SHOW : 0; updated = false; pend = S.keep > 0; S.raw = since / 1000; ride += since;
      if (hush > 0) hush -= since; else if (on === 'ride') { frames++; win += since; if (n > step) missed++; if (win > 1000) review(); }
      drift += since - (had ? step : n) * P; if (had) return DRAW | show; S.dt = pay(n * P); return UPDATE | DRAW | show;
    },
    /** Bir sonraki kare önceden ilerletilir: tam vaktinde çizilecek sayılır, sapma sonradan azar azar ödenir. */ next() { updated = true; S.dt = pay(step * P); return UPDATE; },
    /** İşlemcinin bir işi: 'oyun' | 'cizim' | 'sayfa' (ms). Tek tük uzun iş (çöp toplama) ortalamayı bozmasın diye kırpılır. */
    spent(part, ms) { if (on === 'ride' && hush <= 0) cpu[part] += (Math.min(ms, 3 * cpu[part] + 3) - cpu[part]) * 0.04; },
    /** Resim çizildi. tick: karenin rAF zamanı. */
    drawn(tick) {
      if (hush > 0 || on === 'still') return; lead += (Math.min(now() - tick, 3 * P) - lead) * 0.05; if (!probe || ++count % (step === 1 ? 4 : 2)) return; const at = on;
      probe.sample((hi, lo) => { if (hush > 0 || on !== at || !(hi >= 0)) return; seen++; m += (Math.min(Math.max(m, lo), hi) - m) * 0.3; steer(); }); // ölçü bir aralıktır (son "bitmedi", ilk "bitti"): içindeyken bir şey öğrenilmez
    },
    /** Beklenen takılma (ışınlanma, giyinme, ekran açma): bu süre (sn) ölçüye katılmaz. */ excuse(sec = 0.5) { hush = Math.max(hush, sec * 1000); },
    /** Çizilen yer: 'ride' sürüş ve başlık, 'room' dükkân (kendi netliğiyle), 'still' menü ve perde (ondan bir şey öğrenilmez). */
    scene(name) {
      if (name === on) return; const was = on === 'room', is = name === 'room'; on = name; if (was === is) return; places[was ? 'room' : 'ride'] = { mp, top, m, safe }; hush = Math.max(hush, 200);
      const q = places[is ? 'room' : 'ride'] || { mp: Math.min(cap(), mp * 1.3), top: fixed ? top : cap(), m: 0, safe: 9 }; ({ mp, top, m, safe } = q); if (!m) m = cost(mp) * 0.8; apply(mp, top);
    },
    /** "Oyna"ya basıldı: karar, başlıkta gerçek döngüyle ölçülenlerle bir kez gözden geçirilir. Yavaşa ancak kanıtla geçilir; bu oturumda yetişilemeyen hıza dönülmez. */
    settle() {
      if (fixed || seen < 30 || on === 'room') return false; const k = m / cost(mp), miss = missed / Math.max(1, frames), hard = stuck > 2000 || all() > 0.9 * step * P || miss > 0.2, L = steps(), q = best(floorE ? slower(L, floorE) : L, k); ride = stuck = seen = 0;
      if (q.step === step || (q.step > step && !hard)) return false; const down = q.step < step; start(q, down ? 'başlıkta hızlı çıktı' : 'başlıkta yavaş çıktı'); if (down) set(q.mp, why); else apply(mp, top); return true;
    },
    setMode(v) { if (v === mode) return; mode = v; floorE = 0; if (!fixed) S.reset(); }, /** Kalite ya da kare hızı ayarı değişti. */ reset() { if (fixed) return; low = floor(); const k = m / cost(mp) || 1, q = best(steps(), k); start(q, 'ayar'); mp = q.mp; m = k * cost(mp); apply(mp, top); S.excuse(1); },
    /** Yalnız ekranın boyu değişti (dönüş, bölünmüş ekran). */ refit() { if (fixed) return S.fix(cap()); low = floor(); top = Math.min(cap(), Math.max(top, low)); mp = Math.min(top, Math.max(low, mp)); apply(mp, top); S.excuse(1); },
    /** Ekranın hızını ölçer; ilk karardan (boot) hemen önce. */ async calibrate(raf) { const hz = await measureRefresh({ meter, raf }); P = meter.period; return hz; },
  };
  function start(q, reason) { step = q.step; when = place(step, P, cpu); lead = cpu.cizim + 0.5 + (when === WITH ? cpu.oyun : 0); from = 0; top = Math.min(cap(), q.mp * 1.25); why = reason; hush = Math.max(hush, 200); hzStep.set(Math.round(1000 / P), step); }
  /** Oyuna tam tazeleme katı verilir (küçük oynamalar hareketi titretmesin); aradaki fark azar azar ödenir, saat doğru kalır. */
  function pay(whole) { const lim = 0.04 * P + Math.max(0, Math.abs(drift) - 2 * P), p = Math.max(-lim, Math.min(lim, drift * 0.2)); drift -= p; return Math.min(MAX_DT, (whole + p) / 1000); }
  /** Ekranın hızı bulundu ya da değişti (pil koruma, 60 ile 90 arasında gidip gelen ekran): o ekranda bir kez seçilen hıza dönülür, ilk kez görülende yeniden seçilir. */
  function retime() { P = meter.period; const hz = Math.round(1000 / P), L = steps(); let s = hzStep.get(hz); if (!L.includes(s)) s = best(floorE ? slower(L, floorE) : L, Math.max(0.8, m / cost(mp)) || 1).step; hzStep.set(hz, s); step = s; when = place(step, P, cpu); frames = missed = win = 0; hush = Math.max(hush, 300); }
  /**
   * Netlik: ağır gelince hemen iner, yer açılınca ağır ağır çıkar; en son ağır gelen netliğe yaklaşınca daha da sabırlıdır.
   * Saat yöneticisi: ekran kartı işi azalınca saatini de kısar, ölçülen süre netlik düşse de aynı kalır. Bu iki yerde anlaşılır:
   *  - resim kendi sırasına yetişmiyor ama kart kare başına bir resim bitiriyorsa çare netlik değil, resmi bir tazeleme daha bekletmektir (hold);
   *  - iniş boşuna çıktıysa (yük azaldı, süre azalmadı) o süre bu kartın olağan süresidir (flat): netlik geri verilir, bir daha onun için inilmez.
   */
  function steer() {
    if (fixed) return; const t = now(), E = step * P; if (t - downAt < 130) return;
    if (step > 1 && late && !hold && m > room(step, P, late, lead, all())) { if (!heldAt) heldAt = t; else if (t - heldAt > 400) { hold = 1; pend = false; why = 'resim bekletiliyor'; } } else heldAt = 0;
    const load = m / limit();
    if (load > 1) {
      if (t - downAt > 3000) { from = mp; began = m; }
      else if (from && cost(mp) < 0.8 * cost(from) && t - downAt > 300 && m > began * (0.6 + 0.4 * cost(mp) / cost(from))) { flat = Math.min(1.02, m / E * 1.04); downAt = upAt = t; safe = from; from = 0; why = 'saat yöneticisi'; return; }
      if (from && cost(mp) < 0.8 * cost(from) && t - downAt < 300) return; // yeni netliğin ölçüsü beklenir
      downAt = upAt = t; safe = mp; set(Math.max(mp * 0.945, (0.95 * limit() * cost(mp) / m - F) / B), 'ağır yer'); }
    else if (load < 0.97 && t - upAt > (mp < safe * 0.9 ? 700 : mp < safe * 0.98 ? 2000 : 9000)) { upAt = t; if (mp > safe) safe = 9; set(mp * 1.03, 'yer açıldı'); }
  }
  /** Saniyede bir: işlemci yetişiyor mu, en bulanık resimde bile ekran kartı geç mi kalıyor? Yetişmiyorsa önce ayrıntı azalır, uzun sürerse kare hızı bir basamak iner. */
  function review() {
    const E = step * P, miss = missed / frames, busy = all() / E, over = mp <= low * 1.02 && m > 1.03 * limit(), tight = busy > 0.93 || over || miss > 0.25, s = win / 1000; when = place(step, P, cpu, when); S.fps = frames / s; frames = missed = win = 0; if (fixed) return;
    tally.time += s; if (E > 24 && mp < 0.45 || E > 40) tally.weak += s; else if (E < 21 && mp > 0.97 * cap() && m < 0.55 * limit() && busy < 0.4) tally.strong += s;
    stuck = tight ? stuck + s * 1000 : Math.max(0, stuck - 2000 * s); if (busy > 0.8 && det && stuck > 1500) { det--; detail(det); stuck = 500; return; }
    if (stuck < (ride < 60000 ? 15000 : 8000)) return; const L = steps(), next = L[L.indexOf(step) + 1]; if (!next) return;
    const real = busy > 0.93 || over; if (real) { floorE = next * P; failE = Math.max(failE, step * P); } const k = Math.max(1, m / cost(mp)), q = best([next], k); drops++; stuck = 0; start(q, busy > 0.93 ? 'işlemci yetişmiyor' : over ? 'ekran kartı yetişmiyor' : 'telefon kareleri seyreltti'); top = Math.max(mp, top); apply(mp, top);
  }
  return S;
}

/** Oyunun döngüsü: geri çağrıda ne yapılacağına tempo karar verir. stage.show(keep): sırada keep'ten çok resim varsa en eskisini ekrana verir. draw(): çizdiyse true. post: hemen sonraki göreve. */
export function createLoop({ pacer, stage, update, draw, post, now = () => performance.now() }) {
  let due = 0, tick = 0, touched = false, count = 0;
  const run = k => {
    let a = now(); if (k & UPDATE) { update(pacer.dt); const b = now(); pacer.spent('oyun', b - a); a = b; touched = true; }
    if (k & DRAW) { if (draw()) { pacer.spent('cizim', now() - a); pacer.drawn(tick); } else stage.show(0); if (pacer.ahead) { due = pacer.next(); post(later); } }
  };
  const later = () => { const k = due; due = 0; if (k) run(k); };
  /** Tarayıcının işi (biçim, yerleşim, boyama) geri çağrı bitince başlar, sonraki görevden önce biter. */
  const page = () => { if (!touched) return; touched = false; if (++count % 4) return; const a = now(); post(() => pacer.spent('sayfa', now() - a)); };
  return t => {
    const k = pacer.tick(t, !!due); if (k & SHOW) stage.show(pacer.keep); if (!(k & DRAW)) { if (k & UPDATE) run(k); return void page(); }
    tick = t; if (pacer.queued) { page(); due = k; post(later); } else { run(k); stage.show(0); page(); }
  };
}
