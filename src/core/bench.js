/** Ekran kartının ölçülmesi: bir kez yükleme çubuğunun ardında (bench), sonra sürerken bekletmeden (createGpuProbe). Birimler: ms ve milyon piksel (mp). */

/**
 * Isınma: kod ilk karelerde yorumlayıcıda koşar, tarayıcı onu ancak yüzlerce çağrıdan sonra derler; o kareler iki üç kat uzundur. Başlığın ilk saniyeleri bunu titreyerek ödemesin,
 * ölçü de soğuk kodu telefonun hızı sanmasın: kareler perdenin ardında arka arkaya koşar, süre düşmez olunca ya da limit dolunca biter.
 *   step(): oyunu bir kare ilerletir. draw(): bir kare çizer (en küçük boyda). rest(): tarayıcıya nefes, ekran kartının sırası boşalır.
 */
export async function warmUp({ step, draw, rest, now = () => performance.now(), limit = 800 }) {
  const from = now(), BLOCK = 8; let n = 0, best = Infinity, flat = 0;
  while (now() - from < limit) { const t = now(); for (let i = 0; i < BLOCK; i++) { step(); draw(); } const ms = now() - t; n += BLOCK; await rest(); flat = ms > best * 0.93 ? flat + 1 : 0; best = Math.min(best, ms); if (flat > 2 && n >= 48) break; }
  return { n, ms: best / BLOCK, took: now() - from };
}

/**
 * Bu telefon bu sahnenin bir karesini ne kadar sürede çiziyor? İki netlikte ölçülür, doğru geçirilir: F + B * mp. Telefonda 0,3-0,9 sn sürer.
 *   draw(mp): oyunun bir karesini çizer. drain(): ekran kartı bitene dek bekler. step(): oyunu bir kare ilerletir.
 * Kareler arka arkaya gönderilir: kart uykudan uyanır, saatini yükseltir. Hep en hızlı ölçü alınır: araya giren başka bir iş süreyi yalnız uzatır.
 * Döner: { F, B, cpu: { oyun, cizim }, took }. Saçma ölçü (B <= 0) olduğu gibi döner; tempo.js güvenli varsayılana geçer.
 */
export function bench({ draw, drain, step = () => {}, high = 1, now = () => performance.now(), limit = 900 }) {
  const from = now(), low = high * 0.4, left = () => limit - (now() - from); let cizim = 1e9, oyun = 1e9;
  const run = (mp, n) => { drain(); const t = now(); let first = 0; for (let i = 0; i < n; i++) { const a = now(); draw(mp); const d = now() - a; cizim = Math.min(cizim, d); if (!i) first = d; } drain(); return (now() - t - first) / n; }; // kart ilk karenin işlemci payı bitmeden başlayamaz: o pay çıkarılır
  run(high, 1); let a = run(high, 3), b = run(low, 3); for (let i = 0; i < 3 && left() > limit * 0.35; i++) { a = Math.min(a, run(high, 3)); b = Math.min(b, run(low, 3)); }
  for (let i = 0; i < 24 && (i < 4 || left() > 0); i++) { const t = now(); step(); oyun = Math.min(oyun, now() - t); } // ilk adımlar daha derlenmemiş kodla koşar
  let B = (a - b) / (high - low), F = Math.max(0.3, a - B * high); if (a < 1.6 * cizim) { B = 0.6 * a / high; F = 0.4 * a; } // kart işlemciden hızlı: payı görünmez, ama bir karesi en çok a sürer
  return { F, B, cpu: { oyun: oyun * 1.25, cizim: cizim * 1.25 }, took: now() - from };
}

/**
 * Ekran kartı bir kareyi ne kadar sürede bitiriyor? Çizimin sonuna işaret konur, ara sıra yoklanır; done(ilk "bitti", son "bitmedi") ms.
 * Ana iş parçacığı doluyken yoklanamaz: tek sayı vermek o bekleyişi de ekran kartına yazar, resim boş yere bulanıklaşırdı.
 */
export function createGpuProbe(gl, now = () => performance.now(), later = setTimeout) {
  if (!gl?.fenceSync) return null; let s = null, t0 = 0, lo = 0, cb = null;
  const look = () => {
    if (!s) return; const ms = now() - t0; if (gl.isContextLost()) { s = null; return; } const done = gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED;
    if (!done && ms < 150) { lo = ms; return; } gl.deleteSync(s); s = null; cb(ms, lo); // 150 ms'de bitmediyse beklenmez: bilinen, en az bu kadar sürdüğüdür
  }, tick = () => { look(); if (s) later(tick, 2); };
  return { /** Döngünün başında da bakılır: zamanlayıcı gecikse de aralık daralır. */ look, sample(done) { if (s || gl.isContextLost()) return; s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return; gl.flush(); t0 = now(); lo = 0; cb = done; later(tick, 2); } };
}
