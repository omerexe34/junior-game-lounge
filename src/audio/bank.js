import { rng } from '../core/math.js';
import { DSP } from './dsp.js';
/**
 * Ses bankası: her ad bir ya da birkaç hazır örnek üretir. `make(r, varyant)` -> Float32Array (32 kHz).
 * Tek vuruşlar tepe 0.9'a, döngüler sabit RMS'e getirilir; oyundaki düzeyler çalan modüldedir.
 * makeBank kendine yeter (bkz. dsp.js): oyunda bir işçide, testlerde burada çalışır.
 */
export function makeBank(D, rng) {
  const { SR, white, pink, filter, decay, shape, add, modes, glide, drive, norm, level, loop, edges, pluck, peak } = D, TAU = Math.PI * 2;
  const S = s => Math.round(s * SR), buf = s => new Float32Array(S(s));
  /** Kısa süzülmüş gürültü vuruşu. */
  const puff = (r, dur, f, q, tau, a = 0.001, type = 'bp', f1 = f) => decay(filter(white(S(dur), r), type, f, q, f1), a, tau);
  const low = (n, f0, f1, tau, a = 0.002) => decay(glide(S(n), k => f1 + (f0 - f1) * Math.exp(-k * 9)), a, tau);
  /** Titreşen, kipleri hafif oynayan metal çınlaması. */
  const metal = (r, d, f, g, tau, at = 0) => modes(d, [1, 1.51, 2.27, 2.94, 3.86, 5.21].map((m, i) => [f * m * (0.97 + r() * 0.06), (0.5 + r() * 0.5) / (1 + i * 0.5), tau / (1 + i * 0.6)]), g, at);

  /** Taneli yuvarlanma: v0 hızında, 'gap' metrede bir vuruş; hem ön hem arka teker. Baş ve son birbirine sarar. */
  function grains(r, dur, v0, gap, jit, hit, bed, bedG) {
    const n = Math.round(dur * v0 / gap), d = buf(dur), b = loop(bed(S(dur + 0.25)), 0.25), kit = Array.from({ length: 7 }, (_, i) => hit(i));
    for (const [ph, g] of [[0, 1], [0.37, 0.75]]) for (let i = 0; i < n; i++) add(d, kit[Math.floor(r() * 7)], g * (0.45 + r() * r() * 0.8), ((i + ph + (r() - 0.5) * jit) / n * dur + dur) % dur, true);
    return level(add(d, b, bedG * (peak(d) || 1) / (peak(b) || 1)), 0.17);
  }
  /** Yoğun çıtırtı (toprak, çakıl): saniyede 'rate' minik tane. */
  function crackle(r, dur, rate, f0, f1, tau) {
    const d = buf(dur), n = Math.round(rate * dur);
    for (let i = 0; i < n; i++) { const f = f0 * Math.pow(f1 / f0, r()), g = Math.pow(r(), 3), o = Math.floor(r() * d.length), w = TAU * f / SR, k = Math.exp(-1 / (tau * (0.5 + r()) * SR)); let e = g, p = r() * 6; for (let j = 0; j < 260 && e > 0.002; j++) { d[(o + j) % d.length] += Math.sin(p) * e * Math.min(1, j / 3); p += w; e *= k; } }
    return d;
  }
  const cobbleHit = r => i => { const d = buf(0.06); modes(d, [[120 + i * 9, 0.9, 0.011], [225 + i * 17, 0.45, 0.008]], 1); return add(d, puff(r, 0.03, 760 + i * 90, 1.2, 0.005), 0.9); };
  const stoneHit = r => i => { const d = buf(0.07); modes(d, [[105 + i * 6, 1, 0.014], [310 + i * 20, 0.35, 0.007]], 1); return add(d, puff(r, 0.03, 1100 + i * 80, 1, 0.004), 0.6); };
  const woodHit = r => i => { const d = buf(0.14); modes(d, [[92 + i * 5, 1, 0.035], [176 + i * 11, 0.8, 0.026], [334 + i * 19, 0.5, 0.014], [612 + i * 30, 0.2, 0.008]], 1, 0, 0.0015); return add(d, puff(r, 0.02, 1500, 0.9, 0.003), 0.3); };
  const tileHit = r => i => { const d = buf(0.06); modes(d, [[860 + i * 70, 0.7, 0.008], [1720 + i * 120, 0.5, 0.006], [2600 + i * 150, 0.25, 0.004], [170, 0.6, 0.01]], 1); return add(d, puff(r, 0.02, 2400, 1, 0.003), 0.5); };
  const metalHit = r => i => { const d = buf(0.2); modes(d, [[210 + i * 14, 0.8, 0.05], [540 + i * 31, 0.55, 0.045], [1130 + i * 47, 0.35, 0.03], [2210 + i * 63, 0.2, 0.02]], 1); return d; };
  const pinkBed = (r, f, q = 0.6) => n => filter(pink(n, r), 'lp', f, q);

  /** Adım/teker darbeleri için basamak takırtısı: lastik topuğu + kadro + zincir. */
  function stairHit(r, i) {
    const d = buf(0.16); add(d, low(0.12, 165, 84 + i * 5, 0.016), 0.62); add(d, puff(r, 0.05, 420 + i * 45, 0.9, 0.009), 1.3); add(d, puff(r, 0.03, 1700 + i * 130, 1.1, 0.004), 0.5);
    metal(r, d, 640 + i * 55, 0.09, 0.018, 0.006); for (let k = 0; k < 3; k++) modes(d, [[3100 + r() * 2200, 0.05, 0.006]], 1, 0.008 + r() * 0.03); return d;
  }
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
  /** Kâğıt gibi kısa el çırpma. */
  const clap = r => { const d = buf(0.12); for (const t of [0, 0.007, 0.013]) add(d, puff(r, 0.03, r.range(950, 1500), 1.3, 0.004), r.range(0.5, 0.9), t); return add(d, puff(r, 0.09, r.range(1000, 1700), 1, 0.018), 1, 0.017); };

  const bellHit = (f, tau) => { const d = buf(tau * 4); modes(d, [[f, 1, tau], [f * 1.005, 0.6, tau * 0.9], [f * 2.41, 0.6, tau * 0.55], [f * 3.9, 0.35, tau * 0.3], [f * 5.7, 0.18, tau * 0.16]], 1); return d; };

  /** ad: [varyant sayısı, üretici, tepe] */
  const HITS = {
    // --- bisiklet
    stair: [6, (r, i) => stairHit(r, i)],
    chain: [5, (r, i) => { const d = buf(0.22), n = 5 + i; for (let k = 0; k < n; k++) metal(r, d, 1900 + r() * 1500, 0.2 + r() * 0.6, 0.012 + r() * 0.012, r() * 0.11); add(d, puff(r, 0.04, 900, 1.4, 0.006), 0.5); return d; }],
    hop: [3, (r, i) => { const d = buf(0.3); add(d, puff(r, 0.09, 260 + i * 25, 1.1, 0.018), 1.1); add(d, puff(r, 0.1, 720 + i * 60, 0.8, 0.026), 0.9); add(d, low(0.12, 130, 190, 0.03), 0.5); add(d, puff(r, 0.28, 1500, 0.7, 0.07, 0.02, 'bp', 3600), 0.32); add(d, modes(buf(0.1), [[410 + i * 20, 0.4, 0.02]]), 0.5, 0.01); return d; }],
    whoosh: [3, (r, i) => { const d = filter(white(S(0.55), r), 'bp', 380 + i * 60, 0.9, 1300 + i * 200); return shape(d, [[0, 0], [0.16, 1], [0.3, 0.55], [0.55, 0]]); }],
    land: [4, (r, i) => { const d = buf(0.42); add(d, low(0.4, 135 - i * 6, 46 + i * 3, 0.075), 1.25); add(d, puff(r, 0.16, 330 + i * 35, 0.8, 0.026), 1.1); add(d, puff(r, 0.2, 640 + i * 60, 0.9, 0.042), 1.5); add(d, puff(r, 0.12, 1700 + i * 160, 0.7, 0.02), 1.5); add(d, modes(buf(0.2), [[430 + i * 14, 0.5, 0.05], [705 + i * 22, 0.4, 0.036], [1120, 0.28, 0.022]]), 0.8, 0.002); add(d, puff(r, 0.3, 5200, 0.6, 0.05, 0.015, 'hp'), 0.05, 0.02); return drive(d, 1.5); }],
    soft: [3, (r, i) => { const d = buf(0.2); add(d, low(0.16, 105, 58 + i * 5, 0.03), 1); add(d, puff(r, 0.09, 300 + i * 40, 0.8, 0.016), 0.7); add(d, puff(r, 0.1, 760 + i * 70, 0.8, 0.024), 0.9); return d; }],
    bottom: [3, (r, i) => { const d = buf(0.5); add(d, low(0.3, 88, 40, 0.08), 1); metal(r, d, 176 + i * 13, 0.75, 0.05, 0.012); metal(r, d, 432 + i * 21, 0.45, 0.035, 0.014); add(d, puff(r, 0.05, 900, 1, 0.008), 0.7, 0.012); return drive(d, 1.8); }],
    psss: [3, (r, i) => shape(filter(white(S(0.26), r), 'bp', 3300 + i * 350, 0.8, 1500), [[0, 0], [0.03, 1], [0.1, 0.45], [0.26, 0]])],
    clang: [6, (r, i) => { const d = buf(0.9); metal(r, d, 330 + i * 88, 0.8, 0.13 + r() * 0.1); metal(r, d, 1240 + i * 140, 0.35, 0.06, 0.003); add(d, puff(r, 0.04, 2400, 0.8, 0.005), 0.8); add(d, low(0.1, 150, 80, 0.02), 0.5); return drive(d, 1.3); }],
    body: [4, (r, i) => { const d = buf(0.4); add(d, low(0.36, 100 - i * 5, 48, 0.06, 0.004), 1.3); add(d, puff(r, 0.2, 230 + i * 25, 0.7, 0.035, 0.004), 1); add(d, puff(r, 0.2, 610 + i * 50, 0.8, 0.045, 0.003), 1); add(d, puff(r, 0.3, 1900, 0.5, 0.06, 0.02), 0.24, 0.02); return drive(d, 1.4); }],
    helmet: [3, (r, i) => { const d = buf(0.55), t = [0, 0.05 + r() * 0.03]; for (const q of t) { modes(d, [[540 + i * 60, 0.9, 0.014], [1180 + i * 90, 0.6, 0.01], [2350, 0.25, 0.006]], q ? 0.5 : 1, q); } const s = filter(white(S(0.45), r), 'bp', 2100 + i * 250, 1.8, 1150); for (let k = 0; k < s.length; k++) s[k] *= 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(k / SR * (74 + i * 9) * (1 - k / s.length * 0.6))), 3); return add(d, shape(s, [[0, 0], [0.04, 1], [0.2, 0.5], [0.45, 0]]), 1.5, 0.07); }],
    bump: [3, (r, i) => { const d = buf(0.3); add(d, low(0.2, 170, 75, 0.032), 1); add(d, puff(r, 0.08, 520 + i * 80, 0.9, 0.012), 1); add(d, puff(r, 0.12, 900 + i * 90, 0.8, 0.026), 1.1); metal(r, d, 760 + i * 90, 0.3, 0.03, 0.002); return d; }],
    splash: [1, r => { const d = buf(1.7); add(d, low(0.35, 95, 45, 0.08), 0.8); add(d, shape(filter(white(S(1.6), r), 'bp', 1500, 0.5, 600), [[0, 0], [0.04, 1], [0.25, 0.55], [0.8, 0.2], [1.6, 0]]), 1.6); for (let k = 0; k < 26; k++) { const f = r.range(500, 1500); add(d, decay(glide(S(0.07), [f, f * 1.9]), 0.004, 0.014), r.range(0.05, 0.22), 0.25 + r() * r() * 1.2); } return d; }],
    bell: [1, r => { const d = buf(1.5); for (const [t, g] of [[0, 1], [0.055, 0.6], [0.11, 0.8], [0.165, 0.45], [0.36, 0.9], [0.415, 0.5], [0.47, 0.65]]) add(d, bellHit(2140, 0.2), g * (0.9 + r() * 0.2), t); return add(d, puff(r, 0.02, 4200, 1, 0.003), 0.6); }],
    clack: [2, (r, i) => { const d = buf(0.2); for (const [t, g] of [[0, 1], [0.06, 0.6]]) { modes(d, [[700 + i * 90, 0.6, 0.012], [1480 + i * 70, 0.5, 0.009], [2900, 0.25, 0.006]], g, t); add(d, puff(r, 0.03, 1800, 1, 0.005), g * 0.5, t); } return d; }],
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
    alkis: [4, r => clap(r)],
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
  /** Bağlama ses telleri: [ad, frekans]. Ara perdeler en yakın örnekten playbackRate ile gelir. */
  const SAZ = [['saz0', 110], ['saz1', 146.83], ['saz2', 196], ['saz3', 261.63], ['saz4', 349.23], ['saz5', 466.16]];
  const SAZ_ROOTS = SAZ.map(s => s[1]);
  SAZ.forEach(([n, f], i) => { HITS[n] = [2, (r, v) => pluck(f, 1.9 - i * 0.12, r, { bright: 0.52 + v * 0.16, sus: 1.25 - i * 0.12, courses: i < 3 ? [[1, 1], [1.004, 0.7], [2.003, 0.45]] : [[1, 1], [1.004, 0.85]] })]; });

  /** Sürekli sesler. Hız varyantlı olanlar "ad.a" (yavaş, 4 m/s) ve "ad.b" (hızlı, 11 m/s). */
  const LOOPS = {
    smooth: r => level(loop(add(filter(pink(S(2.6), r), 'lp', 1100, 0.6), filter(white(S(2.6), r), 'bp', 2600, 0.5), 0.05), 0.3), 0.17),
    'cobble.a': r => grains(r, 2, 4, 0.105, 0.5, cobbleHit(r), pinkBed(r, 700), 0.35), 'cobble.b': r => grains(r, 1.6, 11, 0.105, 0.6, cobbleHit(r), pinkBed(r, 1100), 0.45),
    'stone.a': r => grains(r, 2.4, 4, 0.4, 0.25, stoneHit(r), pinkBed(r, 900), 0.4), 'stone.b': r => grains(r, 2, 11, 0.4, 0.25, stoneHit(r), pinkBed(r, 1300), 0.5),
    'wood.a': r => grains(r, 2.4, 4, 0.16, 0.12, woodHit(r), pinkBed(r, 420), 0.25), 'wood.b': r => grains(r, 1.6, 11, 0.16, 0.12, woodHit(r), pinkBed(r, 600), 0.3),
    'tile.a': r => grains(r, 2, 4, 0.14, 0.4, tileHit(r), pinkBed(r, 900), 0.3), 'tile.b': r => grains(r, 1.6, 11, 0.14, 0.45, tileHit(r), pinkBed(r, 1400), 0.35),
    'metal.a': r => grains(r, 2, 4, 0.22, 0.4, metalHit(r), pinkBed(r, 1600), 0.3), 'metal.b': r => grains(r, 1.6, 11, 0.22, 0.4, metalHit(r), pinkBed(r, 2000), 0.35),
    dirt: r => { const d = crackle(r, 2.2, 520, 700, 3200, 0.0016), b = loop(filter(pink(S(2.5), r), 'bp', 420, 0.5), 0.3); return level(add(norm(b, 0.7), norm(d, 0.9), 0.8), 0.17); },
    gravel: r => { const d = crackle(r, 2.2, 900, 900, 5200, 0.0026), b = loop(filter(pink(S(2.5), r), 'bp', 900, 0.4), 0.3); return level(add(norm(b, 0.4), norm(d, 0.9), 1), 0.17); },
    grass: r => { const n = S(2.5), d = filter(white(n, r), 'bp', 2100, 0.5), m = filter(white(n, r), 'lp', 9, 0.7); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= 0.55 + 0.45 * m[i]; return level(loop(add(d, filter(pink(n, r), 'lp', 330, 0.7), 0.9), 0.3), 0.17); },
    sand: r => level(loop(filter(filter(white(S(2.5), r), 'lp', 1500, 0.5), 'hp', 160, 0.6), 0.3), 0.17),
    // Tek teker turu: 36 diş. Dar, keskin kenarlı darbeler; tını oyunda sabit süzgeçten gelir.
    ratchet: r => { const n = Math.round(SR * TAU * 0.345 / 22), d = new Float32Array(n); for (let k = 0; k < 36; k++) { const o = Math.round((k + (r() - 0.5) * 0.12) / 36 * n + n) % n, g = 0.7 + r() * 0.3; d[o] += g; d[(o + 1) % n] -= g * 0.8; d[(o + 2) % n] += g * 0.25; } return d; },
    drive: r => { const d = buf(1.2), n = 44; for (let k = 0; k < n; k++) add(d, puff(r, 0.02, 2600 + r() * 1400, 1.4, 0.003), 0.5 + r() * 0.5, k / n * 1.2, true); return level(add(d, loop(filter(white(S(1.4), r), 'bp', 1500, 0.8), 0.2), 0.25), 0.12); },
    wind: r => level(loop(pink(S(4.4), r), 0.4), 0.2),
    hiss: r => level(loop(white(S(2.3), r), 0.3), 0.2),
    scrape: r => { const n = S(2.4), d = filter(white(n, r), 'bp', 1300, 0.7), m = filter(white(n, r), 'lp', 38, 0.8); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= Math.max(0, m[i] * 1.6); const o = loop(d, 0.3); for (let k = 0; k < 9; k++) { const c = metal(r, buf(0.2), 800 + r() * 900, 0.5, 0.025); add(o, c, 0.25, r() * 2, true); } return level(o, 0.16); },
    // --- ortam
    cicada: r => { const n = S(3.3), d = add(filter(white(n, r), 'bp', 4700, 5), filter(white(n, r), 'bp', 6600, 6), 0.6), e = white(64, r); for (let i = 0; i < n; i++) { const t = i / SR, k = 0.5 + 0.5 * Math.sin(t * TAU * 88), s = 0.72 + 0.28 * Math.sin(t * TAU / 1.5 + e[1]); d[i] *= (0.25 + 0.75 * k * k) * s; } return level(loop(d, 0.3), 0.1); },
    cricket: r => { const d = buf(3.2); for (const [f, g, off, per] of [[4150, 1, 0, 0.8], [4480, 0.55, 0.31, 0.64], [3870, 0.4, 0.13, 1.0667]]) for (let t = off; t < off + 3.2 - 0.01; t += per) for (let k = 0; k < 4; k++) add(d, shape(glide(S(0.024), [f, f * 0.985]), [[0, 0], [0.007, 1], [0.024, 0]]), g * (0.6 + k * 0.13) * (0.9 + r() * 0.2), (t + k * 0.037) % 3.2, true); return level(d, 0.07); },
    sea: r => { const n = S(12.8), a = pink(n, r), b = filter(white(n, r), 'bp', 2400, 0.4), o = new Float32Array(n); filter(a, 'lp', 620, 0.5); for (let i = 0; i < n; i++) { const t = i / SR; let w = 0, f = 0; for (const [p, q, g] of [[6.4, 0, 1], [4.2667, 1.7, 0.7]]) { const k = ((t + q) % p) / p, c = k < 0.35 ? Math.pow(k / 0.35, 2) : Math.pow(1 - (k - 0.35) / 0.65, 1.6); w += c * g; f += (k > 0.3 ? Math.pow(1 - (k - 0.3) / 0.7, 2.5) : Math.pow(k / 0.3, 5)) * g; } o[i] = a[i] * (0.35 + w * 0.75) + b[i] * f * 0.2; } const m = S(0.8), L = n - m, c = o.slice(0, L); for (let i = 0; i < m; i++) { const k = i / m; c[i] = o[i] * Math.sqrt(k) + o[L + i] * Math.sqrt(1 - k); } return level(c, 0.12); },
    town: r => level(loop(babble(r, 9.5, 7), 0.5), 0.1),
    trees: r => { const n = S(6.5), d = filter(pink(n, r), 'bp', 850, 0.35), m = filter(white(n, r), 'lp', 0.6, 0.7); norm(m, 1); for (let i = 0; i < n; i++) d[i] *= 0.55 + 0.45 * m[i]; return level(loop(d, 0.8), 0.12); },
  };

  /** Tarayıcısız üretim (test + AudioBuffer dolgusu). */
  function renderHit(name, i = 0) { const [, make] = HITS[name], r = rng(hash(name) + i * 7919); const d = make(r, i); return edges(norm(d, 0.9), 0.0003, Math.min(0.01, d.length / SR / 4)); }
  function renderLoop(name) { return LOOPS[name](rng(hash(name))); }
  const hash = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  return { HITS, LOOPS, SAZ_ROOTS, renderHit, renderLoop };
}
export const { HITS, LOOPS, SAZ_ROOTS, renderHit, renderLoop } = makeBank(DSP, rng);
