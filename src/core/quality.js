import { MID_SCORE, gpuLevel, probeGpu } from './device.js';
/**
 * Görüntü kademesi ve kare temposu. Dünya ve model modülleri `quality` nesnesini okur; kareyi ne zaman çizeceğimize `pacer` karar verir.
 * quality = { level:'low'|'mid'|'high', shadows, shadowSize, dpr (üst sınır), px (hedef piksel sayısı), foliage 0..1, far }
 */
export const LEVELS = {
  low: { shadows: false, shadowSize: 1024, dpr: 2, px: 0.6e6, foliage: 0.35, far: 420 }, // 960x540 sınıfı
  mid: { shadows: true, shadowSize: 1024, dpr: 2, px: 1.2e6, foliage: 0.65, far: 700 }, // 1600x720 sınıfı
  high: { shadows: true, shadowSize: 2048, dpr: 2, px: 6e6, foliage: 1, far: 1100 },
};
const G = globalThis;
export const TOUCH = !!(G.matchMedia?.('(pointer: coarse)').matches || (G.navigator?.maxTouchPoints > 1 && G.innerWidth < 1100));

/** Kademeyi seçen saf kural. d: { touch, name (ekran kartı), score (benchmark), memory (GB), cores } */
export function chooseLevel({ touch = false, name = '', score = null, memory = 8, cores = 8 } = {}) {
  let l = gpuLevel(name) ?? (score == null ? (cores >= 6 && memory >= 4 ? 'mid' : 'low') : score >= MID_SCORE ? (touch ? 'mid' : 'high') : 'low');
  if (touch && l === 'high') l = 'mid'; if (touch && l === 'mid' && (memory <= 2 || cores < 4)) l = 'low'; return l; // telefon kendiliğinden 'high' açılmaz
}
/** Aynı aygıtta ölçü yinelenmesin diye saklanan anahtar. Sondaki + / -: oyun sırasında yükseltildi / düşürüldü. */
const KEY_VERSION = 'v2|', bareKey = k => String(k || '').replace(/[+-]$/, '');

/**
 * setting: 'auto' | 'low' | 'mid' | 'high'. memo: { level, key } önceki açılışın sonucu; save(level, key) yenisini saklar.
 */
export function pickQuality(setting, { memo = null, save = null, touch = TOUCH, probe = probeGpu } = {}) {
  if (LEVELS[setting]) return { level: setting, auto: false, ...LEVELS[setting] };
  const nav = G.navigator || {}; let known = null; // ad aynıysa ölçmeye gerek yok; tanınan kartta da ölçülmez
  const seen = probe({ needScore: n => { known = KEY_VERSION + n; return gpuLevel(n) === null && !(memo?.level && bareKey(memo.key) === known); } }), key = KEY_VERSION + seen.name;
  const level = memo?.level && LEVELS[memo.level] && bareKey(memo.key) === key ? memo.level : chooseLevel({ touch, name: seen.name, score: seen.score, memory: nav.deviceMemory || 8, cores: nav.hardwareConcurrency || 8 });
  if (memo?.level !== level || bareKey(memo?.key) !== key) save?.(level, key); return { level, auto: true, gpu: seen.name, score: seen.score, ...LEVELS[level] };
}
/** Hedef piksel sayısına oturan çözünürlük katsayısı: yazı ve uzak patika okunur kalır, 3x ekran boşuna doldurulmaz. */
export const fitDpr = (q, w = G.innerWidth || 1280, h = G.innerHeight || 720, device = G.devicePixelRatio || 1) => Math.max(0.5, Math.min(device, q.dpr, Math.sqrt((q.px || 6e6) / Math.max(1, w * h))));

// ---------------------------------------------------------------------------------------------------- kare temposu
const RATES = [48, 50, 60, 72, 75, 80, 90, 96, 100, 120, 144, 165, 180, 240];
/**
 * Ekranın tazeleme aralığını (ms) kare geri çağrılarından bulur. Yük altında aralıklar tazelemenin katları olur; bu yüzden bütün
 * aralıkları tam kat olarak açıklayan en yavaş bilinen hız aranır. Bilinenden yavaş bir hıza ancak tek tazelemelik aralıklar
 * çoğunluktaysa ve bir süre böyle kalırsa geçilir (ekran kartı yetişmiyor diye 120 Hz ekran 60 sanılmasın).
 */
export function createRefreshMeter(guess = 1000 / 60) {
  const N = 48, ring = new Float64Array(N), tmp = new Float64Array(N); let n = 0, m = 0, fresh = 0, cand = 0, hold = 0, ones = 0;
  const fits = p => {
    const tol = Math.min(0.22, Math.max(0.12, 0.8 / p)); let f = 0; ones = 0;
    for (let i = 0; i < m; i++) { const k = ring[i] / p, r = Math.round(k); if (r && Math.abs(k - r) < tol) { f++; if (r === 1) ones++; } } ones /= m; return f / m;
  };
  const M = {
    period: guess, known: false,
    push(d) {
      if (!(d > 2.5 && d < 100)) return; ring[n++ % N] = d; if (++fresh < (M.known ? 12 : 8)) return; fresh = 0; m = Math.min(n, N);
      for (let i = 0; i < m; i++) { const v = ring[i]; let j = i - 1; while (j >= 0 && tmp[j] > v) { tmp[j + 1] = tmp[j]; j--; } tmp[j + 1] = v; }
      // alt yüzdelik en kısa aralıkların kümesini bulur; titreme kümenin ortalamasında söner
      const low = tmp[Math.floor(m * 0.14)]; let sum = 0, near = 0; for (let i = 0; i < m; i++) if (tmp[i] > low * 0.7 && tmp[i] < low * 1.45) { sum += tmp[i]; near++; }
      const q = sum / near; let p = 0; for (let i = 0; i < RATES.length && !p; i++) { const c = 1000 / RATES[i], k = q / c; if (k > 0.95 && Math.abs(k / Math.round(k) - 1) < 0.035 && fits(c) > 0.9 && ones > 0.3) p = c; } // k: ortalama tam kat olmalı (90 Hz'de hep iki tazeleme süren kare 48 Hz ekran değildir)
      if (!p && q < 1000 / 46 && fits(q) > 0.9 && !(M.known && fits(M.period) > 0.9)) p = q;
      // tek tazelemelik aralık hiç yok (her kare iki tazeleme sürüyor) ve bilinen hız da açıklamıyor: katları tutan en yavaş hız
      if (!p && fits(M.period) < 0.5) for (let i = 0; i < RATES.length && !p; i++) { const k = q * RATES[i] / 1000; if (k > 1.5 && Math.abs(k / Math.round(k) - 1) < 0.015 && fits(1000 / RATES[i]) > 0.9) p = 1000 / RATES[i]; }
      if (!p) return; // ölçü gürültülü ya da ekran hiç yetişilemiyor: bilinen değer kalsın
      if (Math.abs(p / M.period - 1) < 0.02) { M.known = true; hold = 0; return; }
      if (Math.abs(p / cand - 1) < 0.02) hold++; else { cand = p; hold = 1; }
      const twice = p / M.period, even = twice > 1.5 && Math.abs(twice - Math.round(twice)) < 0.03; // tam katı: ekran yavaşlamamış, kareler yetişmiyor olabilir; uzun beklenir
      if (!M.known || hold >= (p < M.period ? 2 : even ? 40 : 6)) { M.period = p; M.known = true; hold = 0; }
    },
  };
  return M;
}

/**
 * Çizim vitesleri: ekranın kaç tazelemesinde bir çizileceği, hızlıdan yavaşa. Hepsi eşit aralıklıdır (90 Hz'de 60 kare
 * eşit bölünmez; 90, 45, 30 vardır). mode: 'auto' | '30' | '60' | 'max'.
 */
export function gearsFor(hz, mode = 'auto') {
  if (mode === 'max') return [1]; if (mode === '60' || mode === '30') return [Math.max(1, Math.round(hz / +mode))];
  const out = [Math.max(1, Math.floor(hz / 60 + 0.3))]; for (let s = out[0] + 1; hz / s >= 28; s++) if (s / out[out.length - 1] >= 1.25) out.push(s);
  return out.length > 1 || hz < 45 ? out : [out[0], out[0] + 1];
}
const SCALE = [1, 0.85, 0.72, 0.6], WINDOW = 750, MAX_DT = 0.05, STALL = 250;

/**
 * Kare temposu + uyarlanır yük. begin(t): rAF zamanı (ms); bu karede çizilecekse oyuna verilecek süre (sn), atlanacaksa 0.
 *   resize(dpr): çözünürlük değişti. detail(k): ayrıntı 2 tam, 1 az, 0 en az (yaya, parçacık, uzak süs).
 *   gpu: isteğe bağlı ölçer { sample(cb) } -> cb(ms): karenin ekran kartında bitiş süresi (createGpuProbe).
 * Durum üç basamaktır: gear (vites, kaç tazelemede bir), res (SCALE sırası), det (ayrıntı). İşlemci yetişemiyorsa çözünürlük boşuna
 * düşürülmez, ayrıntı azalır; en düşük yükte de tutmuyorsa eşit 30'a kilitlenir. Yukarı ancak uzun sakinlikten sonra çıkılır.
 */
export function createPacer({
  quality, resize = () => {}, detail = () => {}, now = () => performance.now(), gpu = null, base = () => fitDpr(quality), floor = null, mode = 'auto',
}) {
  const meter = createRefreshMeter(), tally = { time: 0, weak: 0, strong: 0 };
  let full = 1, low = 1; // tam çözünürlük ve inilecek taban: kısa kenar 360 pikselden aşağı düşmez
  const measure = () => { full = base(); low = floor ?? Math.min(full, 360 / Math.max(1, Math.min(G.innerWidth || 1280, G.innerHeight || 720))); };
  measure();
  let hz = 60, gears = gearsFor(hz, mode), gear = 0, res = 0, det = 2, step = gears[0];
  let lastCb = 0, last = 0, drift = 0, t0 = 0, hush = 2500, fresh = false; // hush: değerlendirme dışı süre (ms)
  let frames = 0, span = 0, late = 0, cpu = 0, cpuLate = 0; // o anki ölçü penceresi
  let bad = 0, calm = 0, wait = 1, trial = null, check = null, fillHelps = true, fillAge = 0, latency = 0, seen = 0, tick = 0, quietAge = 1e9, cpuShare = 0, luxe = 0; // luxe: 90 kareden kaç kez geri dönüldü
  const T = () => meter.period, E = () => step * meter.period, dprAt = r => Math.max(low, full * SCALE[r]);
  const finer = r => r < SCALE.length - 1 && dprAt(r + 1) < dprAt(r) * 0.98; // tabana varıldıysa alt basamak yoktur
  const wipe = () => { frames = span = late = cpu = cpuLate = 0; }, calmDown = () => { trial = check = null; bad = calm = 0; wait = 1; };
  const onGpu = ms => { if (ms >= 0 && ms < 400) { latency = seen ? latency + (ms - latency) * 0.3 : ms; seen++; } };

  const S = {
    fps: 60, dpr: full, raw: 0, tally,
    get detail() { return det; }, get target() { return 1000 / E(); },
    /** Tanı için: ekran hızı, hedef kare hızı ve basamaklar. */
    get state() { return { hz: Math.round(1000 / T()), target: Math.round(1000 / E()), step, gear, res, detail: det, dpr: S.dpr, sharp: S.dpr / full, fillHelps, gpu: seen ? Math.round(latency * 10) / 10 : null }; },
    begin(t) {
      const cb = t - lastCb; if (lastCb && cb < STALL) meter.push(cb); lastCb = t;
      if (Math.abs(1000 / T() / hz - 1) > 0.02) { replan(); bad = 0; wipe(); } // ekran hızı bulundu ya da değişti (pil koruma, oyun kipi)
      const since = t - last, P = T();
      if (!last || since > STALL || since < 0) { last = t; drift = 0; S.raw = P * step / 1000; t0 = now(); wipe(); fresh = false; return Math.min(MAX_DT, S.raw); } // uzun duraklama: tek olağan adım
      if (since < (step - 0.4) * P) return 0; last = t; t0 = now();
      // oyuna tam tazeleme katı verilir (küçük oynamalar hareketi titretmesin); aradaki fark azar azar ödenir, saat doğru kalır
      const n = Math.max(1, Math.round(since / P)), snap = n * P; drift += since - snap;
      const lim = 0.04 * P + Math.max(0, Math.abs(drift) - 2 * P), pay = Math.max(-lim, Math.min(lim, drift * 0.2 + Math.sign(drift) * (lim - 0.04 * P))); drift -= pay; S.raw = since / 1000;
      hush -= since; fresh = hush <= 0 && n > step; if (hush <= 0) { frames++; span += since; if (fresh) late++; }
      return Math.min(MAX_DT, (snap + pay) / 1000);
    },
    end() {
      const own = now() - t0; if (hush > 0 || !frames) return; cpu += own; if (fresh && own > 0.7 * E()) cpuLate++;
      if (gpu && ++tick % 11 === 0) gpu.sample(onGpu); if (span >= WINDOW && frames >= 10) review();
    },
    /** Beklenen takılma (ışınlanma, ekran açma, harita): bu süre (sn) değerlendirmeye katılmaz. */
    excuse(sec = 0.5) { hush = Math.max(hush, sec * 1000); wipe(); },
    /** Oyuncu hareketli görüntüye bakmıyor (perde, menü, duruş): bekleyen netlik artışı şimdi göze çarpmadan yapılır. */
    quiet() { quietAge = 0; },
    setMode(m) { if (m === mode) return; mode = m; gear = 0; replan(); calmDown(); S.excuse(0.6); },
    /** Kademe değişti: baştan başla. */
    reset() { measure(); res = gear = 0; det = 2; calmDown(); fillHelps = true; replan(); S.dpr = full; detail(det); resize(S.dpr); S.excuse(1); },
    /** Yalnız ekran boyu değişti (dönüş): basamak korunur. */
    refit() { measure(); S.dpr = dprAt(res); S.excuse(1); return S.dpr; },
    /** Açılışta boş karelerle ekran hızını ölçer; sayfa gizliyse beklemez. */
    calibrate(raf = G.requestAnimationFrame, frames = 12) {
      return new Promise(done => {
        let k = 0, was = 0, over = false, timer = 0; const end = () => { if (!over) { over = true; clearTimeout(timer); replan(); done(1000 / T()); } }; timer = setTimeout(end, 420);
        raf(function f(t) { if (over) return; if (was) meter.push(t - was); was = t; if (++k > frames) end(); else raf(f); });
      });
    },
  };

  /** Ekran hızı ya da kip değişti: viteslerin karşılığı yeniden bulunur, kare hızı elden geldiğince aynı kalır. */
  function replan() {
    const was = hz / step; hz = 1000 / T(); gears = gearsFor(hz, mode); let g = 0;
    if (gear) while (g < gears.length - 1 && hz / gears[g] > was * 1.15) g++; gear = g; step = gears[gear];
  }
  function put(s) {
    const d = det, r = S.dpr; ({ gear, res, det } = s); step = gears[gear]; S.dpr = dprAt(res); seen = 0;
    if (det !== d) detail(det); if (S.dpr !== r) resize(S.dpr); S.excuse(S.dpr !== r ? 0.45 : 0.15);
  }

  /** Bir basamak hafif durum; kind: 'cpu' (kendi kodumuz yetişmiyor) | 'gpu'. Azaltacak bir şey kalmadıysa null. */
  function lighter(s, kind) {
    const next = s.gear < gears.length - 1, fill = kind === 'gpu' && fillHelps && finer(s.res);
    if (next && hz / gears[s.gear] > 75) return fill && !s.res ? { ...s, res: 1 } : { gear: s.gear + 1, res: 0, det: s.det }; // 90 Hz lüks: onun uğruna görüntü feda edilmez
    if (fill && s.res <= 2 - s.det) return { ...s, res: s.res + 1 };
    if (s.det) return { ...s, det: s.det - 1 };
    if (fill) return { ...s, res: s.res + 1 };
    if (next) return { gear: s.gear + 1, res: Math.min(s.res, 2), det: Math.max(s.det, 1) };
    return kind === 'cpu' && finer(s.res) ? { ...s, res: s.res + 1 } : null;
  }
  function lighten(kind, mean, far) {
    const from = { gear, res, det }; let s = lighter(from, kind); if (!s) return false;
    if (far && s.gear === gear) s = lighter(s, kind) || s; // çok uzaksa basamaklar ikişer inilir
    check = s.res > res && s.gear === gear ? { res, mean } : null; if (s.gear > gear && hz / gears[gear] > 75) luxe++; put(s); return true;
  }

  /** Bir basamak iyi durum: önce netlik ve ayrıntı, en son kare hızı. Ekran kartı ölçülebiliyorsa yer olduğundan emin olunur. */
  function richer() {
    const load = seen > 2 ? latency / E() : null, lux = gear && hz / gears[gear - 1] > 75, patient = calm > (lux ? 3e5 : 90000) * wait; // düşük yükte kart yavaşlar, ölçü yanıltır: çok sakinse yine dene (90 kare için seyrek)
    const room = k => patient || load === null || load * k < 0.72, work = r => (dprAt(r) / dprAt(res)) ** 2 * 0.8 + 0.2;
    if (gear && calm > 24000 * wait) {
      const ratio = gears[gear] / gears[gear - 1], fancy = lux; let r = fancy ? 1 : SCALE.length - 1; while (r > 0 && !finer(r - 1)) r--;
      if ((res <= 1 || load !== null) && (!fancy || (det === 2 && calm > 24000 * wait * (1 + 2 * luxe))) && room(work(r) * ratio) && cpuShare * ratio < 0.6) return { gear: gear - 1, res: r, det: fancy ? 2 : 0 };
    }
    if (calm < 11000 * wait) return null;
    if (res && res >= 2 - det && room(work(res - 1))) return { gear, res: res - 1, det };
    if (det < 2 && cpuShare < 0.6 && room(1.25)) return { gear, res, det: det + 1 };
    return res && room(work(res - 1)) ? { gear, res: res - 1, det } : null;
  }
  function enrich() {
    const s = richer(); if (!s || (dprAt(s.res) !== S.dpr && quietAge > 1500 && calm < 60000 * wait)) return; // netlik sıçraması için sakin an beklenir
    const back = { gear, res, det }; put(s); trial = { back, age: 0 }; calm = 0;
  }

  /** Pencere doldu: kaçan kare oranına (k) göre karar. */
  function review() {
    const k = late / frames, mean = span / frames, slow = cpu / frames / E(), kind = slow > 0.75 || (late > 2 && cpuLate > late * 0.5) ? 'cpu' : 'gpu', was = span;
    cpuShare = cpuShare ? cpuShare * 0.6 + slow * 0.4 : slow; S.fps = 1000 / mean; wipe(); quietAge += was; fillAge += was; if (fillAge > 90000) fillHelps = true;
    tally.time += was / 1000; if (S.target < 42 || res > 1 || (res && !det)) tally.weak += was / 1000;
    else if (!res && det === 2 && k < 0.03 && cpuShare < 0.4 && seen > 2 && latency < E() * 0.5) tally.strong += was / 1000;

    // tek tük kaçırma olağandır; ama her pencerede yineleniyorsa (saniyede 1-2 titreme) o da birikir
    if (k <= 0.015) { bad = 0; calm += was; } else if (k <= 0.055) { bad += 0.2; calm = Math.max(0, calm - was); } else { bad += k > 0.12 ? 1 : 0.5; calm = 0; }
    if (trial) { // iyileştirme tutmadı: geri al, bir dahaki denemeyi geciktir
      trial.age += was; if (bad >= 0.5 && trial.age < 9000) { const b = trial.back; trial = null; bad = 0; wait = Math.min(24, wait * 2.2); put(b); return; }
      if (trial.age > 20000) { trial = null; wait = Math.max(1, wait * 0.8); }
    }
    if (check) { // çözünürlük düşürmek işe yaradı mı? Darboğaz komut sayısıysa hayır: netliği geri ver, ayrıntıdan kıs
      const c = check; check = null; if (k > 0.055 && mean > c.mean * 0.95) { fillHelps = false; fillAge = 0; bad = 1; put({ gear, res: c.res, det }); return; }
    }
    if (bad >= 1.95 || (bad && k > 0.5)) { if (lighten(kind, mean, mean > 1.5 * E())) bad = 0; } else if (calm > 9000) enrich();
  }
  return S;
}

/**
 * Oyun sırasında toplanan kanıta göre açılış kademesi: { level, mark } ya da null. Düşürülen aygıt bir daha yükseltilmez (iki kademe arasında gidip gelmesin).
 * tally: pacer.tally (sn).
 */
export function judge(level, tally, key = '') {
  const w = tally.weak / Math.max(1, tally.time), s = tally.strong / Math.max(1, tally.time);
  if (level === 'mid' && tally.time > 60 && w > 0.5) return { level: 'low', key: bareKey(key) + '-' };
  if (level === 'low' && tally.time > 120 && s > 0.85 && !/-$/.test(key)) return { level: 'mid', key: bareKey(key) + '+' };
  return null;
}

/** Karenin ekran kartında ne kadar sürdüğünü bekletmeden ölçer: çizimin sonuna işaret koyar, ara sıra bakar. */
export function createGpuProbe(gl, now = () => performance.now()) {
  if (!gl?.fenceSync) return null; let busy = false;
  return {
    sample(done) {
      if (busy || gl.isContextLost()) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return; gl.flush(); busy = true; const t = now();
      const look = () => { const ms = now() - t, over = ms > 80 || gl.isContextLost(); if (over || gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) { busy = false; gl.deleteSync(s); done(ms); } else setTimeout(look, 2); }; setTimeout(look, 2);
    },
  };
}
