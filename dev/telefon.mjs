/**
 * Sanal telefon: kare temposunu tarayıcısız ve gerçek saatsiz sınar (tests/tempo-telefon.test.mjs, dev/tempo-yarisi.mjs).
 * Ölçülen şey geri çağrıların değil RESİMLERİN ekrana çıkış anıdır; oyuncunun gördüğü odur. Hat gerçek telefondaki gibidir:
 *   ekran tazelemesi -> geri çağrı (rAF) -> sayfa işi ve devir -> [görev: oyunun karesi] -> ekran kartı (sırayla, bölünmez) -> birleştirici -> ekranın bir sonraki tazelemesi
 * Kaynağı Chromium'un davranışı: tuvale çizilen, bir sonraki devirde ekrana gider; ekran kartında en çok iki resim bekler; ana iş parçacığı
 * geç kalırsa geri çağrı kaçırılmaz, geç gelir ve kendi tazelemesinin zamanını taşır.
 */
import { rng } from '../src/core/math.js';
import { ridePixels } from '../src/core/quality.js';
import { createLoop, createPacer } from '../src/core/tempo.js';

/**
 * Ekran kartı: gündüz, orta yerde, en yüksek saatte bir karenin süresi = F + B * milyon piksel (ms), 4x kenar yumuşatmayla, telefon için sadeleştirilmiş gölgelendiricilerle.
 * Kaynak: çevrimdışı gölgelendirici derleyicisinin çevrim sayıları x çizilen piksel, verim 0,65. eski: bugünkü (masaüstü) gölgelendiricilerin katı. gece: gece / gündüz.
 * cpu: ana iş parçacığının kare başına süresi (ms, serin): bu oyunun masaüstünde ölçülen 1,3 ms'si (betik 1,07 + biçim, yerleşim, boyama, devir 0,2) x çekirdeğin yavaşlığı
 * (A53 12, A55 11, A73 ve A75 5,5-6,5, A76 4, A78 3, X2 2,3). Hepsi kestirimdir; işe yarayan yanı telefonların birbirine oranı ve yayılımıdır.
 */
export const PHONES = {
  'Mali-G52 MC1': { F: 0.8, B: 23, cpu: 14, gece: 1.56, eski: 1.9 }, // Exynos 850
  'Mali-G52 MC2': { F: 0.5, B: 12, cpu: 7, gece: 1.55, eski: 1.9 }, // Helio G80, G85, G88
  'Mali-G57 MC1': { F: 1.6, B: 16.4, cpu: 8.5, gece: 1.2, eski: 2.3 }, // Unisoc T606, T612
  'Mali-G57 MC2': { F: 0.5, B: 5.6, cpu: 5, gece: 1.2, eski: 2.3 }, // Dimensity 700, 6100+; Helio G99
  'Mali-G68 MC4': { F: 0.5, B: 3.1, cpu: 4, gece: 1.2, eski: 2.3 }, // Exynos 1280, Dimensity 1080
  'Adreno 610 (600)': { F: 0.8, B: 9.4, cpu: 8.5, gece: 1.37, eski: 1.65 }, // Snapdragon 460, 662
  'Adreno 610 (950)': { F: 0.5, B: 5.9, cpu: 7, gece: 1.37, eski: 1.65 }, // Snapdragon 680, 685
  'Adreno 618': { F: 0.5, B: 3.8, cpu: 5, gece: 1.38, eski: 1.65 }, // Snapdragon 720G, 732G
  'Adreno 730': { F: 0.4, B: 1.2, cpu: 3, gece: 1.38, eski: 1.65 },
  'PowerVR GE8320': { F: 1.5, B: 26, cpu: 15.5, gece: 1.5, eski: 1.9 }, // Helio P35, G35
};

const WINDOW = 100; // saat yöneticisi yükü bu aralıkla ölçer (ms)
export const cool = () => 1;
/** Isınma: 3. dakikadan 8. dakikaya kadar yonga (işlemci de ekran kartı da) hızının %35'ini yitirir. */
export const heat35 = s => 1 / (1 - 0.35 * Math.min(1, Math.max(0, (s - 180) / 300)));
/** Akşam: oyunun saati 17:12'de başlar; gece dalları 10,9. dakikada açılır, 14,5. dakikada tam gecedir. */
export const dusk = s => Math.min(1, Math.max(0, (s - 654) / 216));

/**
 * hz: ekran (sayı ya da saniyeye göre işlev: 60 ile 90 arasında gidip gelen ekran). raf: geri çağrı hızı (Android Chrome 120 Hz ekranda 60 çağırır). cut: sayfanın arka planda kaldığı aralıklar [[sn, süre sn]]. gov: saat yöneticisinin tuttuğu doluluk (0: yok) - kart boş kalınca yavaşlar,
 * ölçülen süre bu yüzden yükten çok bu orana benzer; hiç boş kalmazsa saatini her pencerede üçte bir yükseltir (gerçek yöneticilerin çoğu bundan hızlıdır). slack: boş bir sayfanın karesi tazelemeye kaç ms kala hazır olur (telefondan telefona değişir, sayfadan görülemez); resim en çok bu kadar gecikebilir.
 * exec, extra: gerçek oyun bu saatle koşarken (dev/tempo-oyun.mjs) bir görevi çalıştıran ve görevin içinde o ana dek geçen süreyi söyleyen; modelde görevin süresini work() verir.
 */
export function createPhone({
  gpu = 'Mali-G57 MC2', hz = 60, raf = hz, old = false, heat = cool, night = () => 0, gov = 0.8, slack = 5, places = 1, noise = 1, spikes = true, seed = 7, comp = 1.2, screenMp = 2.6, cut = [], exec = f => f(), extra = () => 0,
} = {}) {
  const spec = typeof gpu === 'string' ? PHONES[gpu] : gpu, R = rng(seed), rate = (v, s) => 1000 / (typeof v === 'function' ? v(s) : v), k = old ? spec.eski : 1, cpu = { oyun: spec.cpu * 0.4, cizim: spec.cpu * 0.4, sayfa: spec.cpu * 0.2 }, viz = 1 + 0.25 * spec.cpu; let Pp = rate(hz, 0), Pr = rate(raf, 0), latch = 0;
  const lay = () => { latch = Math.ceil((0.4 + viz + comp + slack) / Pp - 1e-9) * Pp - (0.4 + viz + comp + slack); }; lay();
  const bell = () => (R() + R() + R() + R() - 2) * 0.87; // yaklaşık normal, sapma 1
  let clock = 0, order = 0, free = 0, freq = 0.4, busy = 0, winAt = 0, dirty = null, shown = null, touched = false, lastT = -1e9, cost = 1, detail = 2, share = 1;
  const timers = [], posts = [], subs = [], flight = [], pres = [], log = [], iz = [];

  // Yer: 12-40 saniyede bir başka bir semt, aralarında bakış yönünün yaptığı küçük dalga
  let place = 1, from = 1, to = 1, at = 0, span = 1; const wave = R() * 6;
  const where = s => {
    if (s > at + span) { from = to; to = 1 + places * (R() - 0.4) * 0.65; at = s + 12 + R() * 28; span = 0.4 + R() * 1.2; } // from -> to, `at` anında başlar
    place = s < at ? from : from + (to - from) * Math.min(1, (s - at) / span); return place * (1 + places * 0.1 * Math.sin(s * 1.9 + wave) * Math.sin(s * 0.47));
  };
  let spikeAt = 4000 + R() * 5000, bigAt = 15000 + R() * 15000;

  /** Ekran kartının sırası: until anına kadar gönderilmiş işler başlatılır. */
  function serve(until) {
    for (;;) {
      let i = -1; for (let j = 0; j < subs.length; j++) if (subs[j].t <= until && (i < 0 || subs[j].t < subs[i].t || subs[j].t === subs[i].t && subs[j].n < subs[i].n)) i = j;
      if (i < 0) break; const q = subs[i]; subs.splice(i, 1); const start = Math.max(q.t, free); if (q.pic) q.pic.f = freq;
      if (gov) while (winAt + WINDOW < start) { const use = Math.min(1, busy / WINDOW), want = Math.min(1, Math.max(0.35, use > 0.97 ? freq * 1.4 : freq * use / gov)); freq += (want - freq) * (want > freq ? 0.8 : 0.3); busy = Math.max(0, busy - WINDOW); winAt += WINDOW; } else freq = 1;
      const ms = q.pic ? q.ms / freq : q.ms; free = start + ms; busy += ms; q.done(free);
    }
  }
  const submit = (t, ms, done) => { subs.push({ t, ms, done, n: order++ }); };
  /** Resim birleştirildi: mandala yetiştiği ilk tazelemede görünür, bir tazelemede en çok bir resim. */
  const present = pic => e => { pic.comp = e; lastT = Math.max(lastT + Pp, Math.ceil((e + latch) / Pp - 1e-6) * Pp); pres.push({ id: pic.id, t: lastT, sim: pic.sim, mp: pic.mp, every: pic.every }); };

  const now = () => clock + extra();
  const env = {
    now, hz, spec, get detail() { return detail; }, set detail(v) { detail = v; }, screenMp,
    /** Ayrıntı düşünce işlemcinin işi ne kadar azalır (basamak başına). Bugün neredeyse hiç: %2. */ relief: 0.02,
    post(f) { posts.push({ t: now(), f }); }, after(ms, f) { timers.push({ t: now() + Math.max(1, ms), f }); }, /** İşlemci ms kadar çalıştı; sayfa değişti. */ spend(ms) { clock += ms; }, touch() { touched = true; },
    /** Ana iş parçacığında iş: 'oyun' | 'cizim' | 'sayfa'. scene: yükün katı (dükkân, menü). */
    work(part, scene = 1) {
      let ms = cpu[part] * scene * heat(clock / 1000) * (1 - env.relief * (2 - detail)) * Math.max(0.6, 1 + bell() * 0.12 * noise); if (noise && R() < 0.03) ms *= 1.3 + R() * 0.9; // gerçek oyunda karelerin %5'i ortancanın 1,25, %1'i 1,8 katını aşar
      if (part === 'oyun' && spikes) { if (clock > spikeAt) { ms += 6 + R() * 8; spikeAt = clock + 6000 + R() * 8000; } if (clock > bigAt) { ms += 25 + R() * 25; bigAt = clock + 25000 + R() * 25000; } }
      clock += ms; if (part === 'oyun') touched = true; return ms;
    },
    /** Bir resim çizer (komutlar gönderilir, beklenmez). direct: ekrandaki tuvale; ilk devirde kendiliğinden ekrana gider. */
    draw(mp, o = {}) { env.work('cizim', o.scene ?? 1); return env.send(mp, o); },
    /** Aynısı, işlemcinin payı olmadan: komutlar ekran kartına yollandı. own: sahne değil, kendi süresi olan bir iş (açılıştaki ısıtma, tam saatte ms). */
    send(mp, { direct = true, scene = 1, sim = 0, every = 1, own = 0 } = {}) {
      const at = now(), s = at / 1000, n = 1 + (spec.gece - 1) * night(s) * (old ? 1.15 : 1);
      const ms = own || (spec.F * k + spec.B * k * mp) * share * scene * n * heat(s) * where(s) * Math.max(0.7, 1 + bell() * 0.05 * noise), pic = { id: order, mp, sim, every, end: Infinity };
      iz.push(pic); pic.at = at; submit(at + 1 + R(), ms, e => { pic.end = e; pic.ms = ms; }); subs[subs.length - 1].pic = pic; flight.push(pic); if (direct) dirty = pic; log.push(ms); cost = ms; return pic;
    },
    /** Hazır resim ekrandaki tuvale verilir (devir yolu). */
    show(pic) { shown = pic; },
    /** İşaret geçildi mi? Sonuç ekran kartı işini bitirdikten bir iki ms sonra görülür. */
    done(pic) { const t = now(); serve(t); return pic.end + 1.2 <= t; },
    drain() { serve(Infinity); const t = now(); clock += Math.max(t, free) + 0.4 - t; },
    get cost() { return cost; }, get freq() { return freq; },
  };

  /** seconds saniye oynatır. tick(t): sayfanın geri çağrısı. go: her görevden sonra bir soluk verir (gerçek sayfada sözler ve işçi iletileri orada işlenir). */
  env.run = (seconds, tick) => { for (const _ of env.go(seconds, tick)); };
  env.go = function* (seconds, tick) {
    const end = clock + seconds * 1000; let next = Math.ceil(clock / Pr + 1e-9) * Pr, asked = -1; // asked: gönderilmiş, henüz işlenmemiş geri çağrının tazelemesi
    while (clock < end) {
      const sn = clock / 1000, gone = cut.find(c => sn >= c[0] && sn < c[0] + c[1]); if (gone) { serve(Infinity); clock = (gone[0] + gone[1]) * 1000; next = Math.ceil(clock / Pr) * Pr; asked = -1; flight.length = 0; }
      if (asked < 0) { const p = rate(hz, sn), q = rate(raf, sn); if (p !== Pp || q !== Pr) { Pp = p; Pr = q; lay(); next = Math.ceil(clock / Pr + 1e-9) * Pr; } }
      if (asked < 0) { serve(next); while (flight.length && flight[0].end <= next) flight.shift(); if (flight.length > 2) { next += Pr; if (next > clock + 1000) clock = next; continue; } asked = next; }
      const p = posts[0]; let ti = -1; for (let i = 0; i < timers.length; i++) if (ti < 0 || timers[i].t < timers[ti].t) ti = i; const tt = ti < 0 ? Infinity : timers[ti].t;
      if (p && p.t <= Math.max(asked, clock) && (p.t <= asked)) { posts.shift(); clock = Math.max(clock, p.t); exec(p.f); yield; continue; }
      if (tt < asked) { const t = timers.splice(ti, 1)[0]; clock = Math.max(clock, t.t); exec(t.f); yield; clock += 0.02; continue; }
      const T = asked; clock = Math.max(clock, T) + 0.15; exec(() => tick(T)); yield;
      if (touched) { env.work('sayfa'); touched = false; } else clock += 0.25; // biçim, yerleşim, boyama
      const pic = shown || dirty; shown = dirty = null; if (pic) pic.show = T; if (pic) submit(clock + viz * (1 + bell() * 0.12), comp, present(pic));
      asked = -1; next = (Math.floor(clock / Pr + 1e-9) + 1) * Pr;
    }
    serve(Infinity);
  };
  env.pres = pres; env.iz = iz; return env;
}

/**
 * Oyuncunun gördüğü. Aralıklar o andaki hedef kare süresine bölünür.
 * late: 1,2 süreden uzun aralık payı. over: 1,5 süreden uzunların payı. uneven: içinde en az iki düzensiz aralık olan saniye sayısı. mp: ortalama çizilen milyon piksel.
 * jump: çeyrek saniyedeki en büyük netlik (kenar boyu) değişimi. rates: kare hızı değişimleri (sn).
 */
export function look(phone, { from = 0, to = Infinity } = {}) {
  const { pres } = phone, iv = []; let late = 0, over = 0, mp = 0, jump = 0; const rates = [], bySec = new Map();
  for (let i = 1; i < pres.length; i++) {
    const a = pres[i - 1], b = pres[i], s = b.t / 1000; if (s < from || s > to) continue; const E = b.every, d = (b.t - a.t) / E; iv.push(d); if (d > 1.2) late++; if (d > 1.5 + 1e-6) over++; mp += b.mp;
    if (a.every !== b.every) rates.push(+s.toFixed(1)); const key = Math.floor(s), w = bySec.get(key) || bySec.set(key, [0, 0]).get(key); w[0]++; if (Math.abs(d - 1) > 0.2) w[1]++;
    let j = i; while (j > 0 && b.t - pres[j - 1].t < 250) j--; jump = Math.max(jump, Math.abs(1 - Math.sqrt(b.mp / pres[j].mp)));
  }
  let uneven = 0; for (const [, w] of bySec) if (w[1] >= 2) uneven++; const n = Math.max(1, iv.length), last = pres[pres.length - 1];
  return { n: iv.length, late: late / n, over: over / n, uneven, seconds: bySec.size, mp: mp / n, jump, rates, fps: last ? Math.round(1000 / last.every) : 0 };
}

/**
 * Bugünkü tempoyu ve döngüyü (src/core/tempo.js) sanal telefonda sürer. late: devir yolu (stage.js). boot: ölçü (yoksa kartın kendi değerleri, işaret payı eklenmiş).
 * cap: sürerken en çok milyon piksel (verilmezse oyundaki gibi ölçüden çıkar), hall: dükkânda en çok.
 * scene(s): o saniyede oynatılan { name: 'ride' | 'room' | 'still', load }. settleAt: "Oyna"ya basılan saniye. events: { saniye: (pacer, telefon) => ... }.
 */
export function drive(o, seconds, { late = true, cap = 0, hall = 2.6, floor = 0.3, mode = 'auto', memo = null, boot = null, scene = null, settleAt = 0, events = {} } = {}) {
  const phone = createPhone(o), first = v => (typeof v === 'function' ? v(0) : v), P = 1000 / (first(o.raf) || first(o.hz) || 60), k = o.old ? phone.spec.eski : 1, c = phone.spec.cpu; let mp = 0.5, sim = 0, pic = null, hold = null, load = 1, settled = !settleAt, next = null; const steps = [], seen = boot || { F: phone.spec.F * k + 1.5, B: phone.spec.B * k, cpu: { oyun: c * 0.4, cizim: c * 0.4, sayfa: c * 0.2 } }, most = cap || ridePixels(1.2e6, seen, memo) / 1e6;
  const probe = { sample(cb) { if (hold) return; const p = hold = pic, t0 = phone.now(); let lo = 0; const go = () => { const ms = phone.now() - t0; if (phone.done(p) || ms > 150) { hold = null; cb(ms, lo); } else { lo = ms; phone.after(2, go); } }; phone.after(2, go); } };
  const pacer = createPacer({ now: phone.now, hz: 1000 / P, late, mode, memo, cap: () => most, hall: () => Math.max(most, hall), floor: () => floor, apply: v => { mp = v; }, detail: d => { phone.detail = d; }, probe });
  { let t = 0; pacer.calibrate(f => f(t += P)); } pacer.boot(seen);
  const stage = { show() { if (next) phone.show(next); next = null; } };
  const loop = createLoop({ pacer, stage, now: phone.now, post: phone.post,
    update(dt) { sim += dt; steps.push(dt); const s = phone.now() / 1000; if (!settled && s > settleAt) { settled = true; pacer.settle(); } if (scene) { const q = scene(s); load = q.load ?? 1; pacer.scene(q.name); } for (const at in events) if (s > +at) { events[at](pacer, phone); delete events[at]; } phone.work('oyun', load); },
    draw() { pic = phone.draw(mp, { direct: !late, sim, scene: load, every: pacer.every }); if (late) next = pic; return true; } });
  phone.run(seconds, loop); return { phone, pacer, steps, sim };
}
