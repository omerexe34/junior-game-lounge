import { createRefreshMeter, measureRefresh } from './refresh.js';
/**
 * Kare temposu. Karar BİR KEZ, yükleme çubuğunun ardında verilir: bu telefon bu sahneyi ne kadar sürede çiziyor (bench.js), ekran kaç kez tazeleniyor;
 * buna göre kare hızı ve netlik (plan). Sürerken yalnız netlik, gözle seçilmeyen basamaklarla oynar; kare hızı sürerken hiç artmaz, gerçekten gerekirse bir kez iner.
 * Birimler: süre ms, netlik milyon piksel (mp). Ekran kartının bir karesi k * (F + B * mp) sürer; k o anki kat sayıdır (yer, sıcaklık, gece).
 * P: ekranın tazeleme aralığı. step: bir resmin kaç tazeleme ekranda kalacağı. late: resim hazır olunca değil, bir sonraki karenin başında gösterilebilir (stage.js, devir yolu).
 * spare: her tazelemede çizerken bir resim yedekte tutulur. Karelerin yüzde biri ortalamanın iki katı sürer; yavaş işlemcide o kare tazelemesini kaçırırdı, yedekteki resim onu örter (bedeli bir tazelemelik gecikme).
 */
export const UPDATE = 1, DRAW = 2;
const STALL = 250, MAX_DT = 0.05, PART = 0.62; // PART: ilk dakikada sürenin bu kadarı doldurulur, kalanı ısınmaya ve ağır yerlere kalır
const HOT = 1.54, NIGHT = 1.4, WORST = HOT * NIGHT * 1.35; // ısınan telefon hızının üçte birini yitirir; gece ışıkları kareyi ağırlaştırır. WORST: ikisi birden, en ağır yerde
const GOV = 0.87; // ekran kartı saatini, sürenin %70-90'ı dolu geçecek kadar kısar: netlik ne olursa olsun bundan kısası istenemez
const SAFE = { F: 1.5, B: 16 }; // ölçü tutmadıysa varsayılan ekran kartı: 60 karede yarım milyon piksel

/** Ekranın kaç tazelemesinde bir çizileceği, hızlıdan yavaşa; hepsi eşit aralıklıdır (90 Hz'de 60 kare eşit bölünmez). mode: 'auto' | '30' | '60' | 'max'. */
export function stepsFor(hz, mode = 'auto') {
  if (mode === 'max') { const n = Math.max(1, Math.floor(hz / 58)); return Array.from({ length: n }, (_, i) => i + 1); } // en yüksek: önce ekranın kendi hızı, yetişmezse yarısı (144 -> 72); 60'ın altına inmez
  if (mode === '60' || mode === '30') return [Math.max(1, Math.round(hz / +mode))];
  const out = []; for (let s = Math.max(1, Math.floor(hz / 60 + 0.3)); hz / s >= 19 || !out.length; s++) if (!out.length || s / out[out.length - 1] >= 1.2) out.push(s); return out;
}
/**
 * Oyun bir sonraki kareye önceki çizimin hemen ardında mı ilerletilsin? Yoksa çizimin hemen önünde ilerler (en az gecikme). c: işlemcinin süreleri { oyun, cizim, sayfa }. was: şu anki karar (gidip gelinmesin).
 * Birden çok tazelemelik karede ekran kartı sürenin %85'ini zaten doldurur (saat yöneticisi): oyunun payı kalana sığmaz. Ardında ilerleyince arayüzün işi de aradaki tazelemeye düşer, resmin yola çıkışını geciktirmez.
 */
export const early = (step, P, c, was = false) => step > 1 && c.oyun + c.cizim > 0.15 * step * P * (was ? 1 : 1.15);
/**
 * Ekran kartının bir kare için en çok ne kadar süresi var (çizimin sonundan bitişine)? lead: tazelemeden çizimin sonuna geçen süre, all: işlemcinin bütün işi.
 * Tek tazelemelik karede işlemci ile ekran kartı koşut çalışır, sıra kendini toplar. Devir yolunda resim bir sonraki karenin başında verilir; o anda bitmemişse birleştirici ona ancak birkaç ms sonra gelir.
 * Doğrudan yolda resim bitince ekrana gider: süre son tazelemenin ortasına kadardır, böylece hep aynı tazelemede görünür.
 * Resmi daha uzun bekletmek çare değildir (denendi): birleştirici de ekran kartının sırasına girer, bekletilen resim bir sonraki karenin bitmesini bekler ve onun oynamasını taşır.
 */
export function room(step, P, late, lead, all, spare = false) { return step === 1 ? Math.min(1.1 * P, (spare ? 2.7 : 1.9) * P - lead) : Math.min(0.96 * step * P, (late ? step * P + 1.5 + 0.12 * all : (step - 0.35) * P) - lead); }

/** Kare hızı ve netlik: en hızlıdan başlar, serinken de sıcak gecede de sığan ilk hız seçilir. cpu: { oyun, cizim, sayfa }, k: ekran kartının kat sayısı. want: aranan netlik [60 karede, yavaşında], heat: sıcak gecede de sığması gereken en az, full: işlemcinin tazelemede doldurabileceği pay. */
const SPARE = 0.45, keeps = (late, step, P, all) => late && step === 1 && all > SPARE * P; // işlemci tazelemenin bu kadarından çoğunu dolduruyorsa yedek resim tutulur
export function plan({ F, B, cpu, P, steps, late = false, cap = 1.2, floor = 0.3, k = 1, want = [0.55, 0.4], heat = floor, full = 0.58 }) {
  const all = cpu.oyun + cpu.cizim + cpu.sayfa;
  for (let i = 0; ; i++) {
    const step = steps[i], E = step * P, spare = keeps(late, step, P, all), fill = (part, h) => {
      const c = { oyun: cpu.oyun * h, cizim: cpu.cizim * h, sayfa: cpu.sayfa * h }, lead = c.cizim + 0.5 + (early(step, P, c) ? 0 : c.oyun); return (part * room(step, P, late, lead, all * h, spare) / (k * h) - F) / B;
    };
    const mp = fill(PART, 1), slow = E > 30; // bundan yavaşı (20 kare) ancak bu hız ŞİMDİ bile sığmıyorsa
    if (i === steps.length - 1 || (slow ? all < 0.9 * E && fill(0.9, 1) >= floor : all < (spare && P > 14 ? Math.max(0.66, full) : full) * E && mp >= Math.min(cap, want[E < 21 ? 0 : 1]) && fill(0.92, HOT) / NIGHT >= heat)) return { step, spare, mp: Math.min(cap, Math.max(floor, mp)) };
  }
}

/**
 * cap() / floor(): sürerken çizilebilecek en çok ve en az milyon piksel; own(): sakin yerlerde (başlık, dükkân, oyundaki telefonun kamerası) en çok. apply(mp, top): netlik değişti; top bu sahnede ayrılacak en büyük boy. detail(k): ayrıntı 2 tam, 1 az, 0 en az.
 * probe: ekran kartının ölçeri (bench.js). memo: önceki oturumdan kalanlar (bkz. S.memo). hz: ekranın tahmini hızı.
 */
export function createPacer({ now = () => performance.now(), cap = () => 1.2, own = cap, floor = () => 0.3, late = false, mode = 'auto', memo = null, apply = () => {}, detail = () => {}, probe = null, hz = 60, want = () => undefined } = {}) {
  const meter = createRefreshMeter(1000 / hz), cpu = { oyun: 4, cizim: 4, sayfa: 2 }, places = {}, tally = { time: 0, weak: 0, strong: 0 }, hzStep = new Map();
  let P = meter.period, step = 1, ahead = false, spare = false, F = SAFE.F, B = SAFE.B, low = 0.3, det = 2; // ekran, hız, güç
  let mp = 0.5, top = 1.2, m = 0, safe = 9, on = 'ride', place = 'ride', fixed = false; // m: ekran kartının bir karesi (ms), yumuşatılmış. safe: en son bundan netinde ağır geldi
  let last = 0, lastCb = 0, drift = 0, hush = 2200, updated = false, lead = 4, count = 0, seen = 0, downAt = 0, upAt = 0;
  let guest = null; // film çekilirken: çekimden önceki karar (step, det, floorE, failE, cpu)
  let frames = 0, missed = 0, slip = 0, win = 0, stuck = 0, ride = 0, floorE = 0, failE = 0, why = '', drops = 0, moves = 0;
  /** Bulunulan yerin sınırı. */ const most = () => (place === 'ride' ? cap() : Math.max(cap(), own()));
  const live = () => on === 'ride' || on === 'title' || on === 'lens';
  const all = () => cpu.oyun + cpu.cizim + cpu.sayfa, cost = x => F + B * x, limit = () => Math.max(GOV * step * P, room(step, P, late, lead, all(), spare)), steps = () => stepsFor(1000 / P, mode);
  const best = (list, k) => plan({ F, B, cpu, P, steps: list, late, cap: cap(), floor: low, k, want: want(), heat: Math.min(low, 0.3), full: mode === 'max' ? 0.8 : 0.58 }), slower = (list, E) => { const l = list.filter(s => s * P > E * 0.9); return l.length ? l : list.slice(-1); };
  const set = (x, reason) => { x = Math.min(top, Math.max(low, x)); if (Math.abs(x / mp - 1) < 0.004) return; m *= cost(x) / cost(mp); mp = x; moves++; why = reason; apply(mp, top); };
  const S = {
    dt: 0, /** Çizilen iki kare arasındaki gerçek süre (sn). */ raw: 0, fps: 60, tally, get step() { return step; }, get mp() { return mp; }, get top() { return top; }, get every() { return step * P; }, get target() { return 1000 / (step * P); }, get detail() { return det; },
    /** Resim bir sonraki karenin başında mı gösterilecek? Öyleyse çizim, sayfa o resmi alıp yola çıkardıktan sonraki göreve kalır. */ get queued() { return late && (step > 1 || spare); }, /** Çizimden hemen sonra bir sonraki kare ilerletilsin mi? */ get ahead() { return ahead && !updated; },
    get state() { return { hz: Math.round(1000 / P), target: Math.round(1000 / (step * P)), step, late, ahead, spare, mp, top, sharp: Math.sqrt(Math.min(1, mp / cap())), F, B, k: m / cost(mp), gpu: m, cpu: all(), parts: { ...cpu }, load: m / limit(), detail: det, why, drops, moves }; },
    /** Bir dahaki açılışa kalanlar. E: yetişilemeyen kare süresi (0: yok), wait: o hız kaç açılış daha denenmeyecek, tries: kaç kez yetişilemedi. cpu: sürerken işlemcinin bir karesi, B: ölçülen ekran kartı (bkz. boot). */
    get memo() { const { failE: E, cpu: C } = guest || { failE, cpu }, w = memo?.wait || 0, n = memo?.tries || 0, know = { cpu: ride > 20000 ? { ...C } : memo?.cpu, B: B === SAFE.B ? memo?.B : B }; return { ...know, ...(E ? { E, wait: Math.min(24, 3 * (n + 1)), tries: Math.min(8, n + 1) } : { E: w > 1 ? memo.E : 0, wait: Math.max(0, w - 1), tries: n }) }; },

    /** İlk karar. b: { F, B, cpu } (bench.js). Ölçü saçmaysa güvenli varsayılan. Açılışın ölçüsü telefonu ancak yavaş sanabilir (araya giren iş, derlenmemiş kod): önceki oturumda sürerken görülenden çok kötüsüne inanılmaz. */
    boot(b) {
      const ok = b && b.B > 0.02 && b.B < 200 && b.F >= 0 && b.F < 100; F = ok ? b.F : SAFE.F; B = ok ? b.B : SAFE.B; if (b?.cpu) for (const p in cpu) if (b.cpu[p] >= 0) cpu[p] = b.cpu[p];
      if (memo?.B > 0) B = Math.min(B, 1.6 * memo.B); if (memo?.cpu) for (const p in cpu) if (memo.cpu[p] > 0) cpu[p] = Math.min(cpu[p], 1.15 * memo.cpu[p]);
      low = floor(); let q = best(steps(), 1); if (memo?.wait > 0 && memo.E * 1.1 > q.step * P && mode === 'auto') q = best(slower(steps(), memo.E * 1.2), 1); start(q, 'ilk'); mp = q.mp; m = cost(mp); drops = moves = 0; apply(mp, top); return q;
    },
    /** Araçlar ve resimler için: ölçü ve uyarlama yok, netlik hep x. */ fix(x) { fixed = true; low = 0.01; top = mp = x; m = cost(x); apply(mp, top); },
    /** Ekranın her tazelemesi. t: rAF zamanı. waiting: önceki kare daha çizilmedi. Döner: şimdi yapılacaklar (UPDATE | DRAW) ya da 0. */
    tick(t, waiting = false) {
      const cb = t - lastCb; if (lastCb && cb < STALL) { meter.push(cb); if (Math.abs(meter.period / P - 1) > 0.02) retime(); } lastCb = t; if (waiting) return 0;
      const since = t - last; if (!last || since > STALL || since < 0) { last = t; drift = 0; S.raw = step * P / 1000; if (updated) { updated = false; return DRAW; } S.dt = Math.min(MAX_DT, S.raw); return UPDATE | DRAW; } // uzun duraklama: tek olağan adım
      if (since < (step - 0.4) * P) return 0;
      last = t; const n = Math.max(1, Math.round(since / P)), had = updated; updated = false; S.raw = since / 1000; ride += since;
      if (hush > 0) hush -= since; else if (live()) { frames++; win += since; if (n > step) missed++; if (win > 1000) review(); }
      drift += since - (had ? step : n) * P; if (had) return DRAW; S.dt = pay(n * P); return UPDATE | DRAW;
    },
    /** Bir sonraki kare önceden ilerletilir: tam vaktinde çizilecek sayılır, sapma sonradan azar azar ödenir. */ next() { updated = true; S.dt = pay(step * P); return UPDATE; },
    /** İşlemcinin bir işi: 'oyun' | 'cizim' | 'sayfa' (ms). Tek tük uzun iş (çöp toplama) ortalamayı bozmasın diye kırpılır. */
    spent(part, ms) { if (live() && hush <= 0) cpu[part] += (Math.min(ms, 3 * cpu[part] + 3) - cpu[part]) * 0.04; },
    /** Resim çizildi. tick: karenin rAF zamanı. */
    drawn(tick) {
      if (hush > 0 || on === 'still') return; lead += (Math.min(now() - tick, 3 * P) - lead) * 0.05; if (!probe || ++count % (step === 1 ? 4 : 2)) return; const at = on;
      probe.sample((hi, lo) => { if (hush > 0 || on !== at || !(hi >= 0)) return; seen++; m += (Math.min(Math.max(m, lo), hi) - m) * 0.3; steer(); }); // ölçü bir aralıktır (son "bitmedi", ilk "bitti"): içindeyken bir şey öğrenilmez
    },
    /** Beklenen takılma (ışınlanma, giyinme, ekran açma): bu süre (sn) ölçüye katılmaz. */ excuse(sec = 0.5) { hush = Math.max(hush, sec * 1000); },
    /**
     * Çizilen yer: 'ride' sürüş, 'title' başlık, 'lens' oyundaki telefonun kamerası, 'room' dükkân, 'still' menü ve perde (ondan bir şey öğrenilmez). Her yerin kendi netliği vardır; sürüşünkine olduğu gibi dönülür.
     * Başlık ve kamera aynı dünyayı çizer: ölçülen kat sayı birinden ötekine taşınır. Yer varsa (ölçülen kart yetiyorsa) ekranın kendi piksellerine çıkarlar, yoksa sürüşün tuvalinde kalırlar: boşuna yeniden ayrılmaz.
     */
    scene(name) {
      if (name === on) return; on = name; if (name === 'still' || name === place) return; const was = place, k = m / cost(mp) || 1; places[was] = { mp, top, m, safe }; place = name; hush = Math.max(hush, 200);
      const { ride } = places, light = name === 'room' ? 0.8 : Math.max(1, k); let q = name === 'ride' ? ride : name === 'room' && places.room; // light: dükkânın karesi dünyanınkinden hafiftir
      if (!q) { const c = most(), x = fixed ? ride.mp : Math.min(c, Math.max(ride.mp, (0.8 * limit() / light - F) / B)), grow = !fixed && (name === 'room' || x > 1.15 * ride.top); q = { mp: grow ? x : Math.min(x, ride.top), top: !grow ? ride.top : name === 'room' ? c : Math.min(c, x * 1.1), m: 0, safe: 9 }; }
      ({ mp, top, m, safe } = q); if (was !== 'room' && name !== 'room') m = k * cost(mp); else if (!m) m = cost(mp) * 0.8; apply(mp, top);
    },
    /** mp milyon piksellik fotoğraf kaç kat örnekle çizilsin? Kart onu üçte bir saniyede bitirebilmeli: sahne o sırada durur. */ grain(x) { return Math.max(1, Math.min(4, Math.floor(330 / (4 * F + B * x)))); },
    /** "Oyna"ya basıldı: karar, başlıkta gerçek döngüyle ölçülenlerle bir kez gözden geçirilir. Yavaşa ancak kanıtla geçilir; bu oturumda yetişilemeyen hıza dönülmez. */
    /**
     * Film çekiliyor (telefon ya da kask kamerası): kodlayıcı geçici bir yüktür. Çekerken hız ve ayrıntı yine inebilir, ama telefon için bir şey öğrenilmez; film bitince önceki karara dönülür.
     */
    film(on) {
      if (on === !!guest || fixed) return; if (on) { guest = { step, det, floorE, failE, cpu: { ...cpu } }; return; }
      const g = guest; guest = null; floorE = g.floorE; failE = g.failE; stuck = 0; if (det !== g.det) detail(det = g.det); if (step !== g.step && steps().includes(g.step)) { Object.assign(cpu, g.cpu); const q = best([g.step], m / cost(mp) || 1), hizli = q.step < step; start(q, 'film bitti'); if (hizli) set(q.mp, why); else apply(mp, top); }
    },
    settle() {
      if (fixed || seen < 30 || on === 'room') return false; const k = m / cost(mp), miss = missed / Math.max(1, frames), hard = stuck > 2000 || all() > 0.9 * step * P || miss > 0.2, L = steps(), q = best(floorE ? slower(L, floorE) : L, k); ride = stuck = seen = 0;
      if (q.step === step || (q.step > step && !hard)) return false; const down = q.step < step; start(q, down ? 'başlıkta hızlı çıktı' : 'başlıkta yavaş çıktı'); if (down) set(q.mp, why); else apply(mp, top); return true;
    },
    setMode(v) { if (v === mode) return; mode = v; floorE = 0; if (!fixed) S.reset(); }, /** Kalite ya da kare hızı ayarı değişti. */ reset() { if (fixed) return; low = floor(); const k = m / cost(mp) || 1, q = best(steps(), k); for (const n in places) delete places[n]; place = 'ride'; if (on !== 'still') on = 'ride'; start(q, 'ayar'); mp = q.mp; m = k * cost(mp); apply(mp, top); S.excuse(1); },
    /** Yalnız ekranın boyu değişti (dönüş, bölünmüş ekran). */ refit() { if (fixed) return S.fix(cap()); low = floor(); for (const n in places) if (n === 'ride') places.ride.top = Math.min(cap(), places.ride.top); else delete places[n]; top = Math.min(most(), Math.max(top, low)); mp = Math.min(top, Math.max(low, mp)); apply(mp, top); S.excuse(1); },
    /** Ekranın hızını ölçer; ilk karardan (boot) hemen önce. */ async calibrate(raf) { const hz = await measureRefresh({ meter, raf }); P = meter.period; return hz; },
  };
  function start(q, reason) { step = q.step; spare = q.spare; ahead = early(step, P, cpu); lead = cpu.cizim + 0.5 + (ahead ? 0 : cpu.oyun); if (place === 'ride') top = Math.min(cap(), q.mp * 1.25); why = reason; hush = Math.max(hush, 200); hzStep.set(Math.round(1000 / P), step); }
  /** Oyuna tam tazeleme katı verilir (küçük oynamalar hareketi titretmesin); aradaki fark azar azar ödenir, saat doğru kalır. */
  function pay(whole) { const lim = 0.04 * P + Math.max(0, Math.abs(drift) - 2 * P), p = Math.max(-lim, Math.min(lim, drift * 0.2)); drift -= p; return Math.min(MAX_DT, (whole + p) / 1000); }
  /** Ekranın hızı bulundu ya da değişti (pil koruma, 60 ile 90 arasında gidip gelen ekran): o ekranda bir kez seçilen hıza dönülür, ilk kez görülende yeniden seçilir. */
  function retime() { P = meter.period; const hz = Math.round(1000 / P), L = steps(); let s = hzStep.get(hz); if (!L.includes(s)) s = best(floorE ? slower(L, floorE) : L, Math.max(0.8, m / cost(mp)) || 1).step; hzStep.set(hz, s); step = s; spare = keeps(late, step, P, all()); ahead = early(step, P, cpu); frames = missed = win = 0; hush = Math.max(hush, 300); }
  /**
   * Netlik: ağır gelince hemen iner, yer açılınca ağır ağır çıkar; en son ağır gelen netliğe yaklaşınca daha da sabırlıdır.
   * Saat yöneticisi: ekran kartı işi azalınca saatini de kısar, ölçülen süre netlik düşse de aynı kalır. En ağır koşulda bile sığacak bir netlikte ölçü uzunsa sebep odur, netlik boşuna indirilmez.
   * Ölçü karenin kendi süresini aşıyorsa başka: kart gerçekten yetişemiyor demektir, inilebildiği kadar inilir.
   */
  const overrun = () => m > Math.max(step * P, limit());
  function steer() {
    if (fixed) return; const t = now(), load = m / limit(); if (t - downAt < 130) return;
    if (load > 1) { const least = overrun() ? low : Math.max(low, (limit() / WORST - F) / B); if (mp <= least) return; downAt = upAt = t; safe = mp; set(Math.max(least, mp * 0.945, (0.95 * limit() * cost(mp) / m - F) / B), 'ağır yer'); }
    else if (on === 'room' && load < 0.9 && mp < safe * 0.95 && t - upAt > 350) { upAt = t; set(mp * 1.12, 'oda netleşiyor'); } // duran odada bakılan şey modeldir: birkaç saniyede ekranın kendi piksellerine çıkar
    else if (load < 0.97 && t - upAt > (mp < safe * 0.9 ? 700 : mp < safe * 0.98 ? 2000 : 9000)) { upAt = t; if (mp > safe) safe = 9; set(mp * 1.03, 'yer açıldı'); }
  }
  /**
   * Saniyede bir: işlemci yetişiyor mu, en bulanık resimde bile ekran kartı geç mi kalıyor? Yetişmiyorsa önce ayrıntı azalır, uzun sürerse kare hızı bir basamak iner.
   * Ölçülen süre tek başına kanıt değildir (saat yöneticisi kartı sürenin %93'ünde tutabilir): kart gerçekten yetişemiyorsa kuyruk dolar, geri çağrılar kaçar (miss).
   */
  function review() {
    const E = step * P, miss = missed / frames, busy = all() / E, over = mp <= low * 1.02 && overrun() && miss > 0.03, tight = busy > 0.93 || over || miss > 0.25, s = win / 1000; ahead = early(step, P, cpu, ahead); S.fps = frames / s; frames = missed = win = 0; if (fixed) return;
    slip += (miss - slip) * 0.12; if (!spare && slip > 0.012 && busy > 0.3 && keeps(late, step, P, P)) { spare = true; why = 'uzun kareler'; } // açılışta hızlı görünen işlemci sürerken tazeleme kaçırıyorsa yedek resim o zaman tutulur; sürüş boyunca bırakılmaz
    if (!guest) tally.time += s; if (guest) { /* film telefonu olduğundan yavaş gösterir */ } else if (E > 24 && mp < 0.45 || E > 40) tally.weak += s; else if (E < 21 && mp > 0.97 * cap() && m < 0.55 * limit() && busy < 0.4) tally.strong += s;
    stuck = tight ? stuck + s * 1000 : Math.max(0, stuck - 2000 * s); if (busy > 0.8 && det && stuck > 1500) { det--; detail(det); stuck = 500; return; }
    if (stuck < (ride < 60000 ? 15000 : 8000)) return; const L = steps(), next = L[L.indexOf(step) + 1]; if (!next) return;
    const real = busy > 0.93 || over; if (real) { floorE = next * P; failE = Math.max(failE, step * P); } const k = Math.max(1, m / cost(mp)), q = best([next], k); drops++; stuck = 0; start(q, busy > 0.93 ? 'işlemci yetişmiyor' : over ? 'ekran kartı yetişmiyor' : 'telefon kareleri seyreltti'); top = Math.max(mp, top); apply(mp, top);
  }
  return S;
}

/** Oyunun döngüsü: geri çağrıda ne yapılacağına tempo karar verir. stage.show(): bekleyen resmi ekrana verir. draw(): çizdiyse true. post: hemen sonraki göreve. */
export function createLoop({ pacer, stage, update, draw, post, now = () => performance.now() }) {
  let due = 0, tick = 0, touched = false, count = 0;
  const run = k => {
    let a = now(); if (k & UPDATE) { update(pacer.dt); const b = now(); pacer.spent('oyun', b - a); a = b; touched = true; }
    if (k & DRAW) { if (draw()) { pacer.spent('cizim', now() - a); pacer.drawn(tick); } if (pacer.ahead) { due = pacer.next(); post(later); } }
  };
  const later = () => { const k = due; due = 0; if (k) run(k); };
  /** Tarayıcının işi (biçim, yerleşim, boyama) geri çağrı bitince başlar, sonraki görevden önce biter. */
  const page = () => { if (!touched) return; touched = false; if (++count % 4) return; const a = now(); post(() => pacer.spent('sayfa', now() - a)); };
  return t => {
    const k = pacer.tick(t, !!due); if (!k) return void page();
    tick = t; if (pacer.queued) { stage.show(); page(); due = k; post(later); } else { run(k); stage.show(); page(); }
  };
}
