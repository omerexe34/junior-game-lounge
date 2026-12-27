import { rng } from '../core/math.js';
import { DSP } from './dsp.js';
/**
 * Ses bankası: her ad bir ya da birkaç hazır örnek üretir. `make(r, varyant)` -> Float32Array (32 kHz).
 * Tek vuruşlar tepe 0.9'a, döngüler sabit RMS'e getirilir; oyundaki düzeyler çalan modüldedir.
 * makeBank kendine yeter (bkz. dsp.js): oyunda bir işçide, testlerde burada çalışır.
 */
export function makeBank(D, rng) {
  const { SR, white, pink, filter, decay, shape, add, modes, glide, gain, drive, norm, level, loop, edges, pluck, peak, rms } = D, TAU = Math.PI * 2;
  const S = s => Math.round(s * SR), buf = s => new Float32Array(S(s));
  /** Kısa süzülmüş gürültü vuruşu. */
  const puff = (r, dur, f, q, tau, a = 0.001, type = 'bp', f1 = f) => decay(filter(white(S(dur), r), type, f, q, f1), a, tau);
  const low = (n, f0, f1, tau, a = 0.002) => decay(glide(S(n), k => f1 + (f0 - f1) * Math.exp(-k * 9)), a, tau);
  /** Titreşen, kipleri hafif oynayan metal çınlaması. */
  const metal = (r, d, f, g, tau, at = 0) => modes(d, [1, 1.51, 2.27, 2.94, 3.86, 5.21].map((m, i) => [f * m * (0.97 + r() * 0.06), (0.5 + r() * 0.5) / (1 + i * 0.5), tau / (1 + i * 0.6)]), g, at);

  /** Taneli yuvarlanma: v0 hızında, 'gap' metrede bir vuruş; hem ön hem arka teker. Baş ve son birbirine sarar. */
  function grains(r, dur, v0, gap, jit, hit, bed, bedG, wild = 0.8) {
    const n = Math.round(dur * v0 / gap), d = buf(dur), b = loop(bed(S(dur + 0.25)), 0.25), kit = Array.from({ length: 7 }, (_, i) => hit(i));
    for (const [ph, g] of [[0, 1], [0.37, 0.75]]) for (let i = 0; i < n; i++) add(d, kit[Math.floor(r() * 7)], g * (1 - wild + r() * r() * wild * 1.9), ((i + ph + (r() - 0.5) * jit) / n * dur + dur) % dur, true);
    return level(add(d, b, bedG * (peak(d) || 1) / (peak(b) || 1)), 0.17);
  }
  /** Yoğun çıtırtı (toprak, çakıl): saniyede 'rate' minik tane. */
  function crackle(r, dur, rate, f0, f1, tau) {
    const d = buf(dur), n = Math.round(rate * dur);
    for (let i = 0; i < n; i++) { const f = f0 * Math.pow(f1 / f0, r()), g = Math.pow(r(), 3), o = Math.floor(r() * d.length), w = TAU * f / SR, k = Math.exp(-1 / (tau * (0.5 + r()) * SR)); let e = g, p = r() * 6; for (let j = 0; j < 260 && e > 0.002; j++) { d[(o + j) % d.length] += Math.sin(p) * e * Math.min(1, j / 3); p += w; e *= k; } }
    return d;
  }
  // Gövdeler 450 Hz'in üstünde: zemin telefonda da ayırt edilsin. Parke tok ve gürültülü, taş döşeme kuru tık, ahşap kof, çini cam gibi, saç tınlar.
  const cobbleHit = r => i => { const d = buf(0.06); modes(d, [[120 + i * 9, 0.6, 0.011], [540 + i * 38, 0.5, 0.007]], 1); return add(d, puff(r, 0.04, 690 + i * 70, 1.3, 0.0075), 2.2); };
  const stoneHit = r => i => { const d = buf(0.06); modes(d, [[105 + i * 6, 0.6, 0.014], [1180 + i * 70, 0.35, 0.005]], 1); add(d, puff(r, 0.03, 1350 + i * 110, 1.1, 0.005), 1.7); return add(d, puff(r, 0.01, 3200, 0.8, 0.0014), 0.5); };
  const woodHit = r => i => { const d = buf(0.14); modes(d, [[92 + i * 5, 0.5, 0.035], [236 + i * 11, 0.6, 0.026], [505 + i * 19, 0.9, 0.02], [742 + i * 26, 0.65, 0.014], [1130 + i * 30, 0.25, 0.008]], 1, 0, 0.0015); return add(d, puff(r, 0.02, 1500, 0.9, 0.003), 0.3); };
  const tileHit = r => i => { const d = buf(0.06); modes(d, [[1240 + i * 90, 0.7, 0.008], [2480 + i * 140, 0.6, 0.006], [3750 + i * 150, 0.35, 0.004], [170, 0.35, 0.01]], 1); return add(d, puff(r, 0.02, 3000, 1, 0.003), 0.7); };
  const metalHit = r => i => { const d = buf(0.2); modes(d, [[210 + i * 14, 0.4, 0.05], [620 + i * 31, 0.7, 0.05], [1330 + i * 47, 0.6, 0.036], [2710 + i * 63, 0.4, 0.024], [4300 + i * 80, 0.2, 0.012]], 1); return d; };
  const pinkBed = (r, f, q = 0.6) => n => filter(pink(n, r), 'lp', f, q);

  /**
   * Küçük hoparlörde de seçilen vuruş. Telefon 450 Hz altını çalamaz: ağırlık 500-1500 Hz'lik gövdede (süzülmüş gürültü + aynı perdede kısa kip), vuruşu ayıran keskinlik
   * 2-5 kHz'lik kısa çıtlamadadır; pes yalnız kulaklık içindir. f: gövde (Hz), tau: gövdenin sönümü (sn), click/bass: çıtlama ve pes payı,
   * hot: tepeyi yumuşakça bastırır; varyantlar aynı güçte duyulur.
   */
  function knock(r, dur, f, tau, { click = 0.8, cf = 3300, ct = 0.0018, bass = 0.4, bf = 95, bt = 0.016, hot = 2.2 } = {}) {
    const d = buf(dur); add(d, puff(r, dur, f * 1.18, 2.4, tau, 0.0006, 'bp', f * 0.9), 2.6); add(d, puff(r, dur, f * 1.85, 2, tau * 0.62, 0.0004), 1.5); modes(d, [[f, 0.42, tau * 1.15], [f * 1.74, 0.24, tau * 0.7], [f * 2.9, 0.12, tau * 0.4]], 1);
    if (click) add(d, puff(r, 0.012, cf, 0.6, ct, 0.0002), click * 2.2); if (bass) add(d, low(dur, bf * 1.8, bf, bt), bass); return drive(norm(d, 1), hot);
  }
  /**
   * Lastiğin taşa ya da yere basışı: çıtlaması olmayan, 150-450 Hz'lik kısa "thup". Kulaklıkta ağırlığı bu verir; bastırma (hot) üst seslerini doğurur, küçük hoparlör de onları çalar.
   * f: perde, tau: sönüm (sn), air: lastiğin ezilirken üflediği gürültünün payı.
   */
  function tyre(r, dur, f, tau, { air = 1, bass = 0.45, hot = 2 } = {}) {
    const d = buf(dur); add(d, puff(r, dur, f * 1.6, 0.9, tau * 0.85, 0.0016, 'bp', f * 1.15), 2.3); add(d, puff(r, dur, f * 3.1, 0.9, tau * 0.45, 0.001), 0.85 * air); modes(d, [[f, 0.55, tau], [f * 1.63, 0.5, tau * 0.78], [f * 2.36, 0.32, tau * 0.55]], 1, 0, 0.0015);
    if (bass) add(d, low(dur, f * 0.62, f * 0.31, tau * 1.1), bass); return drive(norm(d, 1), hot);
  }
  /** Süpüren hışırtı: süzgeç f0'dan fm'ye çıkar, f1'e iner; tepe noktası m (sn). */
  function sweep(r, dur, m, f0, fm, f1, q) {
    const w = white(S(dur), r), a = filter(w.slice(), 'bp', f0, q, f0 * Math.pow(fm / f0, dur / m)), k = Math.pow(f1 / fm, 1 / (1 - m / dur)), b = filter(w, 'bp', fm / Math.pow(k, m / dur), q, fm / Math.pow(k, m / dur) * k), o = S(m), x = S(0.02);
    for (let i = 0; i < a.length; i++) { const g = Math.min(1, Math.max(0, (i - o + x) / (2 * x))); a[i] = a[i] * (1 - g) + b[i] * g; } return shape(a, [[0, 0], [m * 0.55, 0.35], [m, 1], [m + (dur - m) * 0.45, 0.3], [dur, 0]]);
  }
  /** Titreyen zarf: hz0'dan hz1'e yavaşlayan vuruşlar (kumaş çırpınması, tutup bırakan lastik). */
  const flutter = (d, hz0, hz1, deep, pow = 2) => { let p = 0; for (let i = 0; i < d.length; i++) { p += (hz0 + (hz1 - hz0) * i / d.length) / SR; d[i] *= 1 - deep + deep * Math.pow(Math.abs(Math.sin(p * Math.PI)), pow); } return d; };
  const foot = (r, i, f, q, g, tau) => { const d = buf(0.16); add(d, low(0.1, 120, 70 + i * 5, 0.018), 0.55); add(d, puff(r, 0.12, f * (0.9 + i * 0.07), q, tau, 0.002), g); add(d, puff(r, 0.05, f * 1.8, q, tau * 0.5), g * 0.4, 0.045); return d; };

  /** Ünlü benzeri ses: testere + iki biçimlendirici. Kalabalık uğultusu ve martı için. */
  function voice(dur, pitch, forms, r, breath = 0.1) {
    const n = S(dur), s = glide(n, pitch, 'saw'), nz = white(n, r), out = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = s[i] * (1 - breath) + nz[i] * breath;
    for (const [f, q, g, f1] of forms) add(out, filter(s.slice(), 'bp', f, q, f1 || f), g); return out;
  }
  /** Uzaktan duyulan sokak konuşması: kelimeler seçilmez, yalnız hece ritmi kalır. */
  function babble(r, dur, voices) {
    const d = buf(dur); const V = [[700, 1200], [480, 1700], [320, 2100], [560, 950], [390, 820]];
    for (let v = 0; v < voices; v++) {
      const f0 = r() < 0.5 ? r.range(105, 150) : r.range(185, 250), g = r.range(0.4, 1); let t = r() * 1.5;
      while (t < dur) { const words = r.int(3, 9), up = r() < 0.3; for (let w = 0; w < words; w++) { const l = r.range(0.09, 0.19), [a, b] = r.pick(V), p = f0 * (1 + (up ? 0.12 : -0.1) * w / words) * r.range(0.93, 1.08); add(d, shape(voice(l, [p, p * r.range(0.93, 1.05)], [[a, 5, 1], [b, 7, 0.5]], r, 0.15), [[0, 0], [l * 0.25, 1], [l * 0.6, 0.8], [l, 0]]), g, t % dur, true); t += l * r.range(0.9, 1.3); } t += r.range(0.5, 2.4); }
    }
    return filter(filter(d, 'lp', 1500, 0.6), 'hp', 180, 0.7);
  }
  /** Sözsüz bağırış. p: perdenin üç durağı (Hz), ünlü A'dan B'ye kayar ([biçimlendirici Hz, güç] x 3); titreyen perde ve nefes sesi insana benzetir. */
  const E = [[560, 0.8], [1840, 2.6], [2480, 1.9]], I = [[340, 0], [2250, 0], [3000, 0]], O = [[600, 0.9], [1020, 1.3], [2410, 0.9]], U = [[430, 0.9], [900, 1.2], [2240, 0.7]], AA = [[780, 0.9], [1250, 1.6], [2500, 1.4]];
  function cry(r, l, [p0, p1, p2], A, B, size = 1, breath = 0.12) {
    const w = r.range(4.6, 6.4) * l * TAU, o = r() * 6, p = q => (q < 0.3 ? p0 + (p1 - p0) * q / 0.3 : p1 + (p2 - p1) * (q - 0.3) / 0.7) * (1 + 0.013 * Math.sin(o + q * w) + (r() - 0.5) * 0.03);
    return shape(voice(l, p, A.map(([f, g], i) => [f * size, [3.5, 6, 7][i], g, B[i][0] * size]), r, breath), [[0, 0], [0.04, 1], [l * 0.6, 0.8], [l, 0]]);
  }
  /** Kâğıt gibi kısa el çırpma. */
  const clap = r => { const d = buf(0.12); for (const t of [0, 0.007, 0.013]) add(d, puff(r, 0.03, r.range(950, 1500), 1.3, 0.004), r.range(0.5, 0.9), t); return add(d, puff(r, 0.09, r.range(1000, 1700), 1, 0.018), 1, 0.017); };

  const CIN = 880, bellHit = (f, tau) => { const d = buf(tau * 4); modes(d, [[f, 1, tau], [f * 1.005, 0.6, tau * 0.9], [f * 2.41, 0.6, tau * 0.55], [f * 3.9, 0.35, tau * 0.3], [f * 5.7, 0.18, tau * 0.16]], 1); return d; };

  /** ad: [varyant sayısı, üretici, eş güç]. Eş güç verilirse varyantlar 450 Hz üstündeki RMS'e göre kısılır: ritim kuran vuruşların vurgusu varyanttan değil çalandan gelir. */
  const HITS = {
    // --- bisiklet
    // Buradaki seslerin çoğunun gerçek kaydı vardır (ornek.js) ve oyunda o çalar; aşağıdaki tarifler paketsiz kalan telefonun yedeğidir, varyant sayısı paketinkiyle aynıdır.
    // Basamak: her vuruş lastiğin "thup"u + taşın tıkırtısıdır. tac ön tekerin sert, tok yumuşak basışı; toc arka tekerin ağır karşılığı; ta aradaki basamaklar; sert kadronun takırtısı ya da uzun süspansiyonun tok pofu
    tac: [8, (r, i) => { const q = i * 5 % 6; return add(knock(r, 0.1, 700 + q * 31, 0.0105, { click: 0.95, cf: 2800 + i * 190, bass: 0.2, bf: 92 }), tyre(r, 0.1, 208 + q * 12, 0.018), 0.95, 0.0012); }, 0.132],
    tok: [6, (r, i) => { const q = i * 5 % 6; return add(knock(r, 0.09, 590 + q * 27, 0.009, { click: 0.22, cf: 2100 + i * 120, bass: 0 }), tyre(r, 0.09, 226 + q * 14, 0.016), 1.5, 0.001); }, 0.115],
    toc: [8, (r, i) => { const q = i * 5 % 6; return add(knock(r, 0.12, 500 + q * 19, 0.0135, { click: 0.36, cf: 2200 + i * 110, bass: 0.2, bf: 78 }), tyre(r, 0.12, 164 + q * 9, 0.024, { bass: 0.6 }), 1.25, 0.001); }, 0.125],
    ta: [8, (r, i) => { const q = i * 5 % 6; return add(knock(r, 0.05, 820 + q * 46, 0.0055, { click: 0.45, cf: 3000 + i * 160, bass: 0 }), tyre(r, 0.05, 262 + q * 17, 0.0095, { bass: 0 }), 0.9, 0.0006); }, 0.13],
    takir: [6, (r, i) => { const d = buf(0.07); for (let k = 0, t = 0; k < 3 + i % 2; k++) { metal(r, d, 2150 + r() * 1300, 0.9 - k * 0.2, 0.0045 + r() * 0.003, t); t += 0.008 + r() * 0.009; } return add(d, puff(r, 0.02, 1500, 1.2, 0.004), 0.5); }, 0.112],
    // Öteki basamaklar, ön ve arka teker: tuğla kuru ve kumlu, ahşap kof, saç ızgara kısık çınlar
    tugon: [6, (r, i) => add(knock(r, 0.12, 860 + i * 33, 0.008, { click: 0.9, cf: 2500 + i * 120, bass: 0.15 }), tyre(r, 0.12, 216 + i * 9, 0.013), 0.8, 0.001), 0.13], tugar: [6, (r, i) => add(knock(r, 0.14, 610 + i * 24, 0.011, { click: 0.5, cf: 2100, bass: 0.2 }), tyre(r, 0.14, 172 + i * 8, 0.02), 1.1, 0.001), 0.125],
    ahson: [6, (r, i) => add(woodHit(r)(i), tyre(r, 0.13, 210 + i * 9, 0.016), 0.6), 0.125], ahsar: [6, (r, i) => { const d = tyre(r, 0.2, 158 + i * 7, 0.024); modes(d, [[205 + i * 8, 0.7, 0.04], [440 + i * 15, 0.8, 0.028], [655 + i * 20, 0.5, 0.018]], 1, 0, 0.0015); return d; }, 0.115],
    izgon: [6, (r, i) => add(metalHit(r)(i), knock(r, 0.12, 640 + i * 25, 0.01, { click: 0.6 }), 0.9), 0.11], izgar: [6, (r, i) => { const d = tyre(r, 0.24, 170 + i * 8, 0.022); return add(d, metalHit(r)(i), 0.45); }, 0.11],
    pof: [3, (r, i) => { const d = buf(0.12); add(d, puff(r, 0.12, 560 + i * 35, 1.1, 0.02, 0.0025, 'bp', 430), 2.2); add(d, puff(r, 0.1, 1100, 0.8, 0.011, 0.003), 0.7); add(d, puff(r, 0.12, 300 + i * 18, 1, 0.023, 0.0025), 2); return add(d, low(0.12, 120, 62, 0.028, 0.003), 0.38); }],
    chain: [6, (r, i) => { const d = buf(0.22), n = 5 + i; for (let k = 0; k < n; k++) metal(r, d, 1900 + r() * 1500, 0.2 + r() * 0.6, 0.012 + r() * 0.012, r() * 0.11); add(d, puff(r, 0.04, 900, 1.4, 0.006), 0.5); return d; }],
    // Kalkış: ezilen lastik yayılıp yerden kopar (kof bir "pop", ötmez), çatal açılırken tıslar
    hop: [4, (r, i) => { const d = tyre(r, 0.26, 236 + i * 21, 0.02, { bass: 0.35 }); add(d, puff(r, 0.05, 980 + i * 110, 1.1, 0.0075, 0.0005), 1.3); add(d, puff(r, 0.012, 2900, 0.7, 0.0016, 0.0002), 0.7); return add(d, sweep(r, 0.24, 0.055, 1000, 2700, 1700, 0.8), 0.34, 0.012); }],
    // İniş: 10 ms çıtlama + 600-900 Hz tok gövde + kulaklık için pes
    land: [4, (r, i) => { const d = knock(r, 0.4, 640 + i * 38, 0.027, { click: 1.15, cf: 2700 + i * 200, ct: 0.0032, bass: 0.85, bf: 50 + i * 2, bt: 0.07, hot: 1.4 }); modes(d, [[612 + i * 17, 0.5, 0.042], [765 + i * 21, 0.45, 0.034], [905 + i * 24, 0.35, 0.026]], 1, 0.001); add(d, puff(r, 0.2, 1500 + i * 120, 0.7, 0.022, 0.002), 0.75, 0.004); add(d, tyre(r, 0.3, 196 + i * 13, 0.036, { bass: 0 }), 0.8, 0.002); return drive(d, 1.5); }],
    // İki lastiğin birden ezildiği dolgun gövde: iniş büyüdükçe o büyür. Ciğerden kaçan kısa soluk
    gum: [4, (r, i) => { const d = tyre(r, 0.44, 198 + i * 13, 0.055, { bass: 0.3, hot: 4.2 }); add(d, puff(r, 0.36, 760 + i * 52, 0.7, 0.05, 0.003, 'bp', 430), 1.9); return add(d, low(0.42, 98, 46, 0.085, 0.004), 0.3); }],
    hih: [3, (r, i) => { const l = 0.3, d = voice(l, q => 128 + i * 9 - 34 * q, [[640 + i * 40, 2.4, 1, 520], [1280 + i * 70, 3, 0.75, 1080], [2550, 3, 0.35]], r, 0.72); return shape(d, [[0, 0], [0.014, 1], [0.075, 0.62], [0.17, 0.2], [l, 0]]); }],
    soft: [4, (r, i) => add(knock(r, 0.16, 590 + (i * 3 % 4) * 47, 0.015, { click: 0.34, cf: 2300 + i * 160, bass: 0.3, bf: 66, bt: 0.026 }), tyre(r, 0.16, 176 + (i * 3 % 4) * 15, 0.026), 1.1, 0.001)],
    bottom: [3, (r, i) => { const d = buf(0.5); add(d, low(0.3, 88, 40, 0.08), 1); metal(r, d, 176 + i * 13, 0.75, 0.05, 0.012); metal(r, d, 432 + i * 21, 0.45, 0.035, 0.014); add(d, puff(r, 0.05, 900, 1, 0.008), 0.7, 0.012); return drive(d, 1.8); }],
    gec: [3, (r, i) => sweep(r, 0.3, 0.075, 900, 1750 + i * 170, 620, 1.2)], // yanından geçilen direk, duvar ucu, insan: yaklaşırken tizleşir, geçince pesleşir
    // Hareketler: gidonun kısa savruluşu, kadronun uzun ve titrek dönüşü, havada çırpınan forma, taklanın ağır dönüşü; tutuş 'clack'
    savur: [3, (r, i) => sweep(r, 0.24, 0.1, 700, 2500 + i * 260, 1100, 1.5)], firil: [2, (r, i) => flutter(sweep(r, 0.5, 0.2, 480, 1500 + i * 200, 620, 1.3), 13, 19, 0.6)], bez: [3, (r, i) => flutter(sweep(r, 0.36, 0.07, 700, 1300 + i * 150, 800, 0.7), 27, 17, 0.9, 3)], devir: [2, (r, i) => sweep(r, 0.62, 0.26, 330, 980 + i * 120, 420, 1.1)],
    surt: [3, (r, i) => { const l = 0.3, d = flutter(puff(r, l, 1450 + i * 120, 1.6, 0.16, 0.012, 'bp', 820), 88 - i * 6, 46, 0.85), s = filter(glide(S(l), q => 640 + i * 40 - 230 * q, 'saw'), 'bp', 1150, 2.4); return shape(add(d, flutter(decay(s, 0.02, 0.1), 60, 34, 0.5), 0.3), [[0, 1], [0.2, 0.8], [l, 0]]); }],
    psss: [3, (r, i) => shape(filter(white(S(0.26), r), 'bp', 3300 + i * 350, 0.8, 1500), [[0, 0], [0.03, 1], [0.1, 0.45], [0.26, 0]])],
    clang: [6, (r, i) => { const d = buf(0.9); metal(r, d, 330 + i * 88, 0.8, 0.13 + r() * 0.1); metal(r, d, 1240 + i * 140, 0.35, 0.06, 0.003); add(d, puff(r, 0.04, 2400, 0.8, 0.005), 0.8); add(d, low(0.1, 150, 80, 0.02), 0.5); return drive(d, 1.3); }],
    body: [4, (r, i) => { const d = buf(0.4); add(d, low(0.36, 100 - i * 5, 48, 0.06, 0.004), 1.3); add(d, puff(r, 0.2, 230 + i * 25, 0.7, 0.035, 0.004), 1); add(d, puff(r, 0.2, 610 + i * 50, 0.8, 0.045, 0.003), 1); add(d, puff(r, 0.3, 1900, 0.5, 0.06, 0.02), 0.24, 0.02); return drive(d, 1.4); }],
    helmet: [3, (r, i) => { const d = buf(0.55), t = [0, 0.05 + r() * 0.03]; for (const q of t) { modes(d, [[540 + i * 60, 0.9, 0.014], [1180 + i * 90, 0.6, 0.01], [2350, 0.25, 0.006]], q ? 0.5 : 1, q); } const s = filter(white(S(0.45), r), 'bp', 2100 + i * 250, 1.8, 1150); for (let k = 0; k < s.length; k++) s[k] *= 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(k / SR * (74 + i * 9) * (1 - k / s.length * 0.6))), 3); return add(d, shape(s, [[0, 0], [0.04, 1], [0.2, 0.5], [0.45, 0]]), 1.5, 0.07); }],
    bump: [3, (r, i) => { const d = buf(0.3); add(d, low(0.2, 170, 75, 0.032), 1); add(d, puff(r, 0.08, 520 + i * 80, 0.9, 0.012), 1); add(d, puff(r, 0.12, 900 + i * 90, 0.8, 0.026), 1.1); metal(r, d, 760 + i * 90, 0.3, 0.03, 0.002); return d; }],
    splash: [1, r => { const d = buf(1.7); add(d, low(0.35, 95, 45, 0.08), 0.8); add(d, shape(filter(white(S(1.6), r), 'bp', 1500, 0.5, 600), [[0, 0], [0.04, 1], [0.25, 0.55], [0.8, 0.2], [1.6, 0]]), 1.6); for (let k = 0; k < 26; k++) { const f = r.range(500, 1500); add(d, decay(glide(S(0.07), [f, f * 1.9]), 0.004, 0.014), r.range(0.05, 0.22), 0.25 + r() * r() * 1.2); } return d; }],
    bell: [1, r => { const d = buf(1.5); for (const [t, g] of [[0, 1], [0.055, 0.6], [0.11, 0.8], [0.165, 0.45], [0.36, 0.9], [0.415, 0.5], [0.47, 0.65]]) add(d, bellHit(2140, 0.2), g * (0.9 + r() * 0.2), t); return add(d, puff(r, 0.02, 4200, 1, 0.003), 0.6); }],
    /** Lastik ördek: iki kısa vak; sıkışan havanın diken dalgası iki ağız boşluğundan geçer. */
    vak: [1, r => { const d = buf(0.5); for (const [t, g, f0] of [[0, 1, 285], [0.19, 0.85, 262]]) { const n = S(0.15), q = new Float32Array(n); let ph = 0; for (let k = 0; k < n; k++) { const u = k / n; ph += (f0 * (1.12 - 0.34 * u)) / SR; q[k] = (2 * (ph % 1) - 1 + (r() - 0.5) * 0.25) * Math.min(1, u * 14) * (1 - u) ** 0.7; } const a = filter(q.slice(), 'bp', 1150, 3.2, 860), b = filter(q, 'bp', 2450, 4, 2100); add(d, a, 1.5 * g, t); add(d, b, 0.8 * g, t); } return drive(d, 1.6); }],
    clack: [2, (r, i) => { const d = buf(0.2); for (const [t, g] of [[0, 1], [0.06, 0.6]]) { modes(d, [[700 + i * 90, 0.6, 0.012], [1480 + i * 70, 0.5, 0.009], [2900, 0.25, 0.006]], g, t); add(d, puff(r, 0.03, 1800, 1, 0.005), g * 0.5, t); } return d; }],
    vites: [3, (r, i) => { const d = buf(0.2); modes(d, [[430 + i * 35, 0.9, 0.016], [1040 + i * 60, 0.4, 0.008]], 1); add(d, puff(r, 0.03, 760, 1, 0.006), 0.7); for (let k = 0; k < 3; k++) metal(r, d, 1500 + r() * 500, 0.22 - k * 0.05, 0.009, 0.045 + k * 0.024 + r() * 0.006); return d; }], // vites: kumandanın tok tıkı, zincirin dişliye tırmanışı
    // --- adımlar
    stepHard: [4, (r, i) => foot(r, i, 900, 0.8, 0.9, 0.011)], stepSoft: [4, (r, i) => foot(r, i, 520, 0.6, 1.1, 0.022)], stepLoose: [4, (r, i) => add(foot(r, i, 1500, 0.6, 0.9, 0.024), crackle(r, 0.12, 700, 1500, 5000, 0.002), 0.5)],
    stepWood: [4, (r, i) => { const d = foot(r, i, 700, 0.8, 0.5, 0.009); modes(d, [[118 + i * 8, 0.8, 0.035], [236 + i * 12, 0.5, 0.022], [460, 0.25, 0.012]], 1); return d; }],
    // --- ara yüz
    tik: [2, (r, i) => { const d = buf(0.09); modes(d, [[2050 + i * 130, 0.8, 0.011], [3380 + i * 90, 0.45, 0.008], [820, 0.5, 0.007]], 1); return add(d, puff(r, 0.01, 5000, 0.8, 0.0015), 0.35); }],
    ac: [1, r => { const d = buf(0.3); add(d, shape(filter(white(S(0.2), r), 'bp', 700, 0.8, 2300), [[0, 0], [0.09, 1], [0.2, 0]]), 0.55); modes(d, [[930, 0.5, 0.03], [1390, 0.45, 0.028], [2350, 0.2, 0.016]], 1, 0.1); return d; }],
    kapat: [1, r => { const d = buf(0.26); add(d, shape(filter(white(S(0.16), r), 'bp', 1900, 0.8, 600), [[0, 0], [0.05, 1], [0.16, 0]]), 0.5); modes(d, [[620, 0.6, 0.02], [930, 0.4, 0.018]], 1, 0.09); return d; }],
    kasa: [1, r => { const d = buf(1.1); for (let k = 0; k < 5; k++) metal(r, d, 900 + k * 60, 0.16, 0.012, k * 0.021); add(d, puff(r, 0.05, 500, 0.8, 0.01), 0.7, 0.11); for (const t of [0.13, 0.19]) add(d, bellHit(2637, 0.21), 0.6, t); for (let k = 0; k < 6; k++) metal(r, d, 3000 + r() * 1200, 0.12, 0.025, 0.24 + r() * 0.24); return d; }],
    para: [4, (r, i) => { const d = buf(0.5), f = 2960 * [1, 1.06, 1.12, 0.94][i]; modes(d, [[f, 0.8, 0.07], [f * 1.48, 0.5, 0.055], [f * 2.3, 0.3, 0.03]], 1); modes(d, [[f * 1.33, 0.9, 0.11], [f * 1.98, 0.5, 0.07], [f * 2.9, 0.2, 0.03]], 1, 0.065); return d; }],
    citir: [2, (r, i) => { const d = buf(0.3); add(d, crackle(r, 0.2, 260, 1400, 5200, 0.003), 1); for (let k = 0; k < 6; k++) add(d, puff(r, 0.03, 1200 + r() * 1800, 1, 0.004), 0.9, k * 0.021 + r() * 0.012); return shape(d, [[0, 1], [0.14, 0.7], [0.3, 0]]); }],
    zil: [1, () => bellHit(1318, 0.24)],
    cin: [1, r => { const d = buf(0.8), f = CIN; modes(d, [[f, 1, 0.16], [f * 1.003, 0.5, 0.13], [f * 2, 0.2, 0.08], [f * 3.93, 0.3, 0.035], [f * 6.8, 0.1, 0.012]], 1); return add(d, puff(r, 0.01, 3500, 0.7, 0.0015), 0.35); }], // kombo notası: cam gibi kısa çınlama, perdesi çalınca verilir
    // --- insanlar: küçük bir topluluğun alkışı, sevinç bağırışı, tek kişinin "hey"i, ıslık
    alkis: [2, (r, i) => { const l = 1.7, d = buf(l); for (let k = 0; k < 5; k++) { const hz = r.range(3.9, 5.6), g = r.range(0.45, 1); for (let t = r() * 0.3; t < l - 0.13; t += (0.93 + r() * 0.14) / hz) add(d, clap(r), g * r.range(0.7, 1), t); } return shape(d, [[0, 1], [1 - i * 0.15, 0.8], [l, 0]]); }],
    vuu: [3, (r, i) => { const l = 1.25, d = buf(l + 0.25); for (let k = 0; k < 5; k++) { const p = [128, 235, 158, 330, 205][k] * r.range(0.93, 1.08), size = [1, 1.16, 1.02, 1.3, 1.12][k], [A, B] = [[U, O], [AA, E], [O, AA]][(i + k) % 3]; add(d, cry(r, l * r.range(0.75, 1), [p * 1.15, p * r.range(1.75, 2), p * 1.4], A, B, size), r.range(0.6, 1), r() * 0.2); } return d; }],
    hey: [4, (r, i) => { const p = [150, 262, 385, 180][i]; return cry(r, 0.42, [p * 1.2, p * 1.75, p * 1.3], i === 2 ? AA : E, I, [1, 1.16, 1.3, 1.04][i], 0.15); }],
    islik: [2, (r, i) => { const d = buf(0.8), f = 2050 + i * 260; for (const [t, l, a, m, b] of [[0, 0.2, 0.72, 1, 1.18], [0.25, 0.46, 0.95, 1.3, 0.7]]) { const n = glide(S(l), q => f * (q < 0.4 ? a + (m - a) * q / 0.4 : m + (b - m) * (q - 0.4) / 0.6) * (1 + 0.006 * Math.sin(q * l * 170))); add(n, filter(white(n.length, r), 'bp', f, 3), 0.25); add(d, shape(n, [[0, 0], [0.025, 1], [l * 0.7, 0.85], [l, 0]]), 1, t); } return d; }],
    /** Havalanan sürü: her kuş kendi temposunda kanat vurur, uzaklaştıkça seyrelir ve pesleşir. */
    suru: [2, (r, i) => { const l = 1.25, d = buf(l); for (let k = 0; k < 7; k++) { const hz = r.range(9.5, 13), f = r.range(950, 1700), g = r.range(0.5, 1); for (let t = r() * r() * 0.35, n = 0; t < l - 0.06; t += (1 + n * 0.012) / hz, n++) add(d, puff(r, 0.05, f * (1 - 0.25 * t), 0.8, n < 4 ? 0.007 : 0.012, 0.003), g * (n < 4 ? 1 : 0.8), t); } return shape(d, [[0, 0.7], [0.08, 1], [0.5, 0.75], [l, 0]]); }],
    tahta: [2, (r, i) => { const d = buf(0.14); modes(d, [[780 + i * 180, 1, 0.022], [1690 + i * 300, 0.35, 0.012]], 1); return d; }],
    // --- ortam ayrıntıları
    marti: [4, (r, i) => { // iki üç kısa, inişli çığlık
      const d = buf(1.9), n = 2 + i % 3, base = 900 + i * 70; let t = 0; for (let k = 0; k < n; k++) { const l = 0.26 + r() * 0.12 + (k ? 0 : 0.12), p = q => base * (0.82 + 0.5 * Math.sin(Math.min(1, q * 1.7) * 1.9) - q * 0.28) * (1 + 0.018 * Math.sin(q * l * 190)); add(d, shape(voice(l, p, [[1900, 3, 1], [3100, 4, 0.7], [1050, 3, 0.5]], r, 0.12), [[0, 0], [0.03, 1], [l * 0.6, 0.75], [l, 0]]), 1 - k * 0.12, t); t += l + 0.05 + r() * 0.05; }
      return filter(d, 'hp', 700); }],
    kopek: [3, (r, i) => { const d = buf(0.9); for (const t of i === 1 ? [0] : [0, 0.3 + r() * 0.06]) { const l = 0.16, b = 300 + i * 40; add(d, shape(voice(l, q => b * (1 + 0.55 * Math.sin(q * Math.PI)), [[620, 2.5, 1], [1150, 3, 0.8], [2400, 3, 0.25]], r, 0.35), [[0, 0], [0.015, 1], [0.08, 0.7], [l, 0]]), 1, t); } return filter(d, 'lp', 1700, 0.6); }],
    horoz: [1, r => { const d = buf(1.9), nota = [[0, 0.14, 520, 640], [0.17, 0.16, 640, 780], [0.36, 0.3, 830, 980], [0.68, 0.95, 960, 560]]; for (const [t, l, a, b] of nota) add(d, shape(voice(l, q => (a + (b - a) * q * q) * (1 + 0.012 * Math.sin(q * l * 170)), [[1000, 2, 1], [2100, 3, 0.7], [3200, 4, 0.25]], r, 0.16), [[0, 0], [0.03, 1], [l * 0.7, 0.8], [l, 0]]), 1, t); return filter(d, 'lp', 2600, 0.6); }],
    serce: [4, (r, i) => { const d = buf(0.7), n = 2 + i; for (let k = 0; k < n; k++) { const f = 3600 + r() * 1500; add(d, shape(glide(S(0.07), q => f * (1 + 0.35 * Math.sin(q * 3.1 + i))), [[0, 0], [0.012, 1], [0.04, 0.6], [0.07, 0]]), 0.5 + r() * 0.5, k * (0.085 + r() * 0.03)); } return d; }],
    kasik: [3, (r, i) => { const d = buf(0.9), n = 4 + i; for (let k = 0; k < n; k++) modes(d, [[3350 + r() * 240, 0.6, 0.05], [5480 + r() * 300, 0.4, 0.03], [7900, 0.15, 0.015]], 0.5 + r() * 0.5, k * 0.1 + r() * 0.02); return d; }],
    tavla: [2, r => { const d = buf(0.9); for (let k = 0; k < 7; k++) { const t = 0.5 * (1 - Math.pow(0.72, k)) + r() * 0.01; modes(d, [[1250 + r() * 500, 0.8, 0.008], [2700 + r() * 500, 0.4, 0.005], [310, 0.5, 0.014]], 1 - k * 0.12, t); } return add(d, modes(buf(0.1), [[240, 1, 0.02], [820, 0.5, 0.01]]), 1, 0.72); }],
    damla: [4, (r, i) => { const d = buf(0.16), f = 620 + i * 170 + r() * 90; add(d, shape(glide(S(0.07), q => f * (1 + 0.9 * q * q)), [[0, 0], [0.004, 1], [0.03, 0.4], [0.07, 0]]), 1); return add(d, puff(r, 0.02, 3400, 0.8, 0.003), 0.25); }], // saçaktan düşen damla
    miyav: [2, (r, i) => { const l = 0.62 + i * 0.12, d = voice(l, q => (430 + i * 60) * (1 + 0.42 * Math.sin(Math.min(1, q * 1.25) * Math.PI)), [[900, 3.5, 1, 1500], [2300, 4, 0.7, 1500], [3400, 5, 0.25]], r, 0.07); return shape(d, [[0, 0], [0.07, 0.8], [l * 0.45, 1], [l, 0]]); }],
    korna: [2, (r, i) => { const l = 0.42, d = buf(l); for (const f of i ? [392, 494] : [415, 523]) { const s = glide(S(l), [f, f * 0.995], 'saw'); add(d, filter(s, 'bp', 1300, 0.8), 0.6); add(d, glide(S(l), [f, f]), 0.25); } return shape(drive(d, 1.6), [[0, 0], [0.015, 1], [0.34, 0.95], [l, 0]]); }],
    // --- çalgılar
    kick: [1, r => { const d = buf(0.36); add(d, low(0.36, 118, 47, 0.085, 0.0015), 1); return drive(add(d, puff(r, 0.012, 1800, 0.7, 0.002), 0.18), 1.4); }],
    rim: [1, r => { const d = buf(0.12); modes(d, [[1720, 0.7, 0.009], [820, 0.9, 0.014], [420, 0.5, 0.012]], 1); return add(d, puff(r, 0.02, 3200, 0.8, 0.003), 0.35); }],
    snare: [2, (r, i) => { const d = buf(0.3); modes(d, [[186 + i * 8, 1, 0.045], [331, 0.5, 0.03]], 1); return add(d, puff(r, 0.26, 2600, 0.5, 0.05, 0.001), 1.1); }],
    hat: [3, (r, i) => { const d = puff(r, 0.09, 7600 + i * 500, 0.8, 0.014, 0.001, 'hp'); return d; }],
    hatO: [1, r => puff(r, 0.42, 7200, 0.8, 0.1, 0.001, 'hp')],
    shaker: [3, (r, i) => shape(filter(white(S(0.1), r), 'bp', 5200 + i * 500, 1.1), [[0, 0], [0.035, 1], [0.06, 0.3], [0.1, 0]])],
    dum: [2, (r, i) => { const d = buf(0.5); add(d, low(0.5, 116, 82 + i * 3, 0.13, 0.002), 1); modes(d, [[164, 0.35, 0.05]], 1); return add(d, puff(r, 0.04, 420, 0.8, 0.008), 0.35); }],
    tek: [3, (r, i) => { const d = buf(0.16); modes(d, [[690 + i * 40, 0.7, 0.016], [1180 + i * 60, 0.8, 0.02], [2130, 0.5, 0.013], [3300, 0.25, 0.008]], 1); return add(d, puff(r, 0.03, 2800, 0.8, 0.004), 0.4); }],
  };
  /** On iki telli gitarın telleri: [ad, frekans]; kalın tellerin yanında sekizlisi durur. Ara perdeler en yakın örnekten playbackRate ile gelir. */
  const SAZ = [['saz0', 110], ['saz1', 146.83], ['saz2', 196], ['saz3', 261.63], ['saz4', 349.23], ['saz5', 466.16]];
  const SAZ_ROOTS = SAZ.map(s => s[1]);
  SAZ.forEach(([n, f], i) => { HITS[n] = [2, (r, v) => pluck(f, 1.9 - i * 0.12, r, { bright: 0.5 + v * 0.14, sus: 1.4 - i * 0.12, courses: i < 3 ? [[1, 1], [2.0015, 0.4]] : [[1, 1], [1.0015, 0.6]] })]; });

  /** Sürekli sesler. Hız varyantlı olanlar "ad.a" (yavaş, 4 m/s) ve "ad.b" (hızlı, 11 m/s). */
  const LOOPS = {
    smooth: r => level(loop(add(filter(pink(S(2.6), r), 'bp', 620, 0.35), filter(white(S(2.6), r), 'bp', 2200, 0.5), 0.12), 0.3), 0.17),
    'cobble.a': r => grains(r, 2, 4, 0.105, 0.5, cobbleHit(r), pinkBed(r, 700), 0.2, 0.9), 'cobble.b': r => grains(r, 1.6, 11, 0.105, 0.6, cobbleHit(r), pinkBed(r, 1100), 0.22, 0.95),
    'stone.a': r => grains(r, 2.4, 4, 0.4, 0.25, stoneHit(r), pinkBed(r, 900), 0.12, 0.5), 'stone.b': r => grains(r, 2, 11, 0.4, 0.25, stoneHit(r), pinkBed(r, 1300), 0.14, 0.55),
    'wood.a': r => grains(r, 2.4, 4, 0.16, 0.12, woodHit(r), pinkBed(r, 420), 0.25), 'wood.b': r => grains(r, 1.6, 11, 0.16, 0.12, woodHit(r), pinkBed(r, 600), 0.3),
    'tile.a': r => grains(r, 2, 4, 0.14, 0.4, tileHit(r), pinkBed(r, 900), 0.3), 'tile.b': r => grains(r, 1.6, 11, 0.14, 0.45, tileHit(r), pinkBed(r, 1400), 0.35),
    'metal.a': r => grains(r, 2, 4, 0.22, 0.4, metalHit(r), pinkBed(r, 1600), 0.3), 'metal.b': r => grains(r, 1.6, 11, 0.22, 0.4, metalHit(r), pinkBed(r, 2000), 0.35),
    brick: r => grains(r, 2, 8, 0.11, 0.3, stoneHit(r), pinkBed(r, 1300), 0.4, 0.6),
    dirt: r => { const d = crackle(r, 2.2, 430, 560, 1900, 0.0026), b = loop(filter(pink(S(2.5), r), 'bp', 640, 0.6), 0.3); return level(add(norm(b, 0.55), norm(d, 0.9), 1), 0.17); }, // gevşek toprak: tok, sık hışırtı
    trail: r => { const d = crackle(r, 2.2, 26, 1300, 3400, 0.0035), t = crackle(r, 2.2, 15, 480, 760, 0.008), b = loop(filter(pink(S(2.5), r), 'bp', 760, 0.5), 0.3); return level(add(add(norm(b, 0.5), norm(d, 0.9), 0.8), norm(t, 0.9), 0.9), 0.17); }, // basılmış patika: düz akar, arada taş sıçrar
    gravel: r => { const d = crackle(r, 2.2, 620, 1300, 5600, 0.0026), b = loop(filter(pink(S(2.5), r), 'bp', 1500, 0.4), 0.3); return level(add(norm(b, 0.3), norm(d, 0.9), 1), 0.17); },
    grass: r => { const n = S(2.5), d = filter(white(n, r), 'bp', 3100, 0.8), m = filter(white(n, r), 'lp', 11, 0.7); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= Math.max(0.12, 0.5 + 0.9 * m[i]); return level(loop(add(d, filter(pink(n, r), 'lp', 330, 0.7), 0.5), 0.3), 0.17); },
    sand: r => level(loop(filter(filter(white(S(2.5), r), 'lp', 1500, 0.5), 'hp', 160, 0.6), 0.3), 0.17),
    // Tek teker turu: 36 diş. Dar, keskin kenarlı darbeler; tını oyunda sabit süzgeçten gelir.
    drive: r => { const d = buf(1.2), n = 44; for (let k = 0; k < n; k++) add(d, puff(r, 0.02, 2600 + r() * 1400, 1.4, 0.003), 0.5 + r() * 0.5, k / n * 1.2, true); return level(add(d, loop(filter(white(S(1.4), r), 'bp', 1500, 0.8), 0.2), 0.25), 0.12); },
    disk: r => { const slots = 150, n = Math.round(SR * slots / 118), w = white(n, r), d = add(filter(w.slice(), 'bp', 2900, 0.7), filter(w, 'bp', 1250, 1.1), 0.7), g = Array.from({ length: slots }, () => 0.75 + 0.5 * r()); for (let i = 0; i < n; i++) { const t = i / n * slots, k = Math.floor(t), p = Math.sin((t - k) * Math.PI); d[i] *= 0.16 + 1.1 * g[k] * p * p * p; } return level(d, 0.17); }, // delikli diske basan balata: 8 m/s'de saniyede 118 delik
    wind: r => level(loop(pink(S(4.4), r), 0.4), 0.2),
    kumas: r => { const n = S(2.9), d = add(filter(pink(n, r), 'bp', 620, 0.6), filter(white(n, r), 'bp', 1900, 0.7), 0.16), m = filter(filter(white(n, r), 'lp', 17, 0.9), 'hp', 6, 0.7); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= 0.16 + 1.5 * Math.abs(m[i]) ** 1.4; return level(loop(d, 0.4), 0.17); }, // havada çırpınan bol giysi: düzensiz, pes
    hiss: r => level(loop(white(S(2.3), r), 0.3), 0.2),
    scrape: r => { const n = S(2.4), d = filter(white(n, r), 'bp', 1300, 0.7), m = filter(white(n, r), 'lp', 38, 0.8); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= Math.max(0, m[i] * 1.6); const o = loop(d, 0.3); for (let k = 0; k < 9; k++) { const c = metal(r, buf(0.2), 800 + r() * 900, 0.5, 0.025); add(o, c, 0.25, r() * 2, true); } return level(o, 0.16); },
    // Kayan lastik: taşta tutup bırakan ciyaklama, toprakta kazıma; ıslak yolda ince serpinti
    ciyak: r => { const n = S(1.8), d = filter(white(n, r), 'bp', 1150, 7), m = filter(white(n, r), 'lp', 40, 0.8); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= Math.max(0.1, 0.5 + m[i]); return level(loop(d, 0.3), 0.17); },
    kazi: r => level(add(loop(filter(white(S(2.5), r), 'bp', 820, 0.7), 0.3), crackle(r, 2.2, 300, 900, 3200, 0.003), 0.6), 0.17), islak: r => level(add(loop(filter(white(S(2.3), r), 'bp', 3000, 0.5), 0.3), crackle(r, 2, 400, 2200, 5200, 0.0016), 0.4), 0.17),
    // --- ortam
    yagmur: r => level(add(loop(filter(filter(pink(S(4.1), r), 'hp', 420, 0.5), 'lp', 5200, 0.5), 0.3), crackle(r, 3.8, 240, 1300, 4800, 0.0024), 0.5), 0.15), // sağanak: geniş hışırtı, üstünde yakın damlalar
    cicada: r => { const n = S(3.3), d = add(filter(white(n, r), 'bp', 4700, 5), filter(white(n, r), 'bp', 6600, 6), 0.6), e = white(64, r); for (let i = 0; i < n; i++) { const t = i / SR, k = 0.5 + 0.5 * Math.sin(t * TAU * 88), s = 0.72 + 0.28 * Math.sin(t * TAU / 1.5 + e[1]); d[i] *= (0.25 + 0.75 * k * k) * s; } return level(loop(d, 0.3), 0.1); },
    cricket: r => { const d = buf(3.2); for (const [f, g, off, per] of [[4150, 1, 0, 0.8], [4480, 0.55, 0.31, 0.64], [3870, 0.4, 0.13, 1.0667]]) for (let t = off; t < off + 3.2 - 0.01; t += per) for (let k = 0; k < 4; k++) add(d, shape(glide(S(0.024), [f, f * 0.985]), [[0, 0], [0.007, 1], [0.024, 0]]), g * (0.6 + k * 0.13) * (0.9 + r() * 0.2), (t + k * 0.037) % 3.2, true); return level(d, 0.07); },
    sea: r => { const n = S(12.8), a = pink(n, r), b = filter(white(n, r), 'bp', 2400, 0.4), o = new Float32Array(n); filter(a, 'lp', 620, 0.5); for (let i = 0; i < n; i++) { const t = i / SR; let w = 0, f = 0; for (const [p, q, g] of [[6.4, 0, 1], [4.2667, 1.7, 0.7]]) { const k = ((t + q) % p) / p, c = k < 0.35 ? Math.pow(k / 0.35, 2) : Math.pow(1 - (k - 0.35) / 0.65, 1.6); w += c * g; f += (k > 0.3 ? Math.pow(1 - (k - 0.3) / 0.7, 2.5) : Math.pow(k / 0.3, 5)) * g; } o[i] = a[i] * (0.35 + w * 0.75) + b[i] * f * 0.2; } const m = S(0.8), L = n - m, c = o.slice(0, L); for (let i = 0; i < m; i++) { const k = i / m; c[i] = o[i] * Math.sqrt(k) + o[L + i] * Math.sqrt(1 - k); } return level(c, 0.12); },
    town: r => level(loop(babble(r, 9.5, 7), 0.5), 0.1),
    trees: r => { const n = S(6.5), d = filter(pink(n, r), 'bp', 850, 0.35), m = filter(white(n, r), 'lp', 0.6, 0.7); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= 0.55 + 0.45 * m[i]; return level(loop(d, 0.8), 0.12); },
  };

  /** Tarayıcısız üretim (test + AudioBuffer dolgusu). */
  function renderHit(name, i = 0) { const [, make, even] = HITS[name], d = norm(make(rng(hash(name) + i * 7919), i), 0.9); if (even) gain(d, Math.min(1, even / rms(filter(d.slice(), 'hp', 450)))); return edges(d, 0.0003, Math.min(0.01, d.length / SR / 4)); }
  function renderLoop(name) { return LOOPS[name](rng(hash(name))); }
  const hash = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  return { HITS, LOOPS, SAZ_ROOTS, CIN, renderHit, renderLoop };
}
export const { HITS, LOOPS, SAZ_ROOTS, CIN, renderHit, renderLoop } = makeBank(DSP, rng);
