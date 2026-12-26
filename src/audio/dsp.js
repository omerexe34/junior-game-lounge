/**
 * Saf örnek işleme: hepsi Float32Array üzerinde çalışır, tarayıcı gerektirmez (testler Node'da koşar).
 * Ses bankası (bank.js) bu parçalardan kurulur; çalma anında yalnızca hazır tampon çalınır.
 * makeDsp kendine yeter (dışarıdan hiçbir ad kullanmaz): bank-worker.js onu metin olarak işçiye taşır.
 */
export function makeDsp() {
  const TAU = Math.PI * 2, SR = 32000;
  function white(n, r) { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1; return d; }
  /** Pembe gürültü (Kellet süzgeci), yaklaşık -1..1. */
  function pink(n, r) {
    const d = new Float32Array(n); let a = 0, b = 0, c = 0;
    for (let i = -2000; i < n; i++) { const w = r() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; if (i >= 0) d[i] = (a + b + c + w * 0.1848) * 0.22; }
    return d;
  }
  /** RBJ biquad, yerinde. f1 verilirse frekans baştan sona üstel kayar. */
  function filter(d, type, f, q = 0.7, f1 = f) {
    const n = d.length, k = Math.log(f1 / f); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    const set = fr => {
      const w = TAU * Math.min(fr, SR * 0.47) / SR, s = Math.sin(w), c = Math.cos(w), al = s / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else { b0 = al; b1 = 0; b2 = -al; }
      b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
    };
    set(f);
    for (let i = 0; i < n; i++) {
      if (k && !(i & 31)) set(f * Math.exp(k * i / n));
      const x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y;
    }
    return d;
  }
  /** Saldırı a (sn, doğrusal) + üstel sönüm tau (sn). */
  function decay(d, a, tau) { const na = Math.max(1, a * SR), k = Math.exp(-1 / (tau * SR)); let e = 1; for (let i = 0; i < d.length; i++) { if (i < na) d[i] *= i / na; else { d[i] *= e; e *= k; } } return d; }
  /** Noktalardan doğrusal zarf: [[t, g], ...] (sn). */
  function shape(d, pts) {
    let j = 0; for (let i = 0; i < d.length; i++) { const t = i / SR; while (j < pts.length - 2 && t > pts[j + 1][0]) j++; const [a, x] = pts[j], [b, y] = pts[j + 1]; d[i] *= t >= b ? y : t <= a ? x : x + (y - x) * (t - a) / (b - a); }
    return d;
  }
  function add(dst, src, g = 1, at = 0, wrap = false) { let o = Math.round(at * SR); const n = dst.length; for (let i = 0; i < src.length; i++, o++) { if (o >= n) { if (!wrap) break; o -= n; } dst[o] += src[i] * g; } return dst; }
  /** Tınlayan kipler: [[frekans, genlik, sönüm sn], ...] */
  function modes(d, list, g = 1, at = 0, atk = 0.0008) {
    const o = Math.round(at * SR);
    for (const [f, a, tau] of list) {
      if (f > SR * 0.47) continue; const w = TAU * f / SR, c = 2 * Math.cos(w), e = Math.exp(-1 / (tau * SR)), n = Math.min(d.length - o, Math.ceil(tau * SR * 7)), na = atk * SR; let s1 = -Math.sin(w), s2 = -Math.sin(2 * w), env = a * g;
      for (let i = 0; i < n; i++) { const s = c * s1 - s2; s2 = s1; s1 = s; d[o + i] += s * env * (i < na ? i / na : 1); env *= e; }
    }
    return d;
  }
  /** Perdesi kayan sinüs/üçgen/testere. f: t(0..1)->Hz fonksiyonu ya da [f0,f1]. */
  function glide(n, f, wave = 'sin') {
    const d = new Float32Array(n), fn = Array.isArray(f) ? k => f[0] * Math.pow(f[1] / f[0], k) : f; let p = 0;
    for (let i = 0; i < n; i++) { p += fn(i / n) / SR; p -= Math.floor(p); d[i] = wave === 'sin' ? Math.sin(p * TAU) : wave === 'tri' ? 1 - 4 * Math.abs(p - 0.5) : 2 * p - 1; }
    return d;
  }
  function gain(d, g) { for (let i = 0; i < d.length; i++) d[i] *= g; return d; }
  function drive(d, k) { const n = 1 / Math.tanh(k); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) * n; return d; }
  function peak(d) { let m = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; } return m; }
  function rms(d) { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); }
  const norm = (d, p = 0.9) => gain(d, p / (peak(d) || 1));
  /** Döngüler tepeye değil RMS'e göre eşitlenir; tepe 0.98'i aşarsa yumuşakça bastırılır. */
  function level(d, target) { gain(d, target / (rms(d) || 1)); const p = peak(d); return p > 0.98 ? gain(drive(gain(d, 1 / p), Math.min(3, p)), 0.97) : d; }
  /** Kuyruğu başa eşit güçle karıştırıp dikişsiz döngü yapar; dönen dizi 'fade' kadar kısadır. */
  function loop(d, fade = 0.25) { const m = Math.round(fade * SR), n = d.length - m, o = d.slice(0, n); for (let i = 0; i < m; i++) { const k = i / m; o[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k); } return o; }
  /** Baştaki ve sondaki tıkı siler. */
  function edges(d, a = 0.001, b = 0.01) { const m = Math.round(a * SR), q = Math.round(b * SR), n = d.length; for (let i = 0; i < m; i++) d[i] *= i / m; for (let i = 0; i < q; i++) d[n - 1 - i] *= i / q; return d; }

  /**
   * Penalı tel (Karplus-Strong): gitar gibi çift tel + pena yeri tarağı + gövde tınısı (hava boşluğu ve kapak).
   * bright 0..1, sus sn.
   */
  function pluck(f, dur, r, { bright = 0.6, sus = 0.9, courses = [[1, 1], [1.0015, 0.5]], pick = 0.18, body = true } = {}) {
    const n = Math.round(dur * SR), out = new Float32Array(n);
    for (const [m, g] of courses) {
      const P = SR / (f * m) - 0.5, N = Math.floor(P), fr = P - N, L = new Float32Array(N + 1), ex = filter(white(N + 1, r), 'lp', 1400 + bright * 7000, 0.6), cb = Math.max(1, Math.round(N * pick));
      for (let i = 0; i <= N; i++) L[i] = ex[i] - 0.85 * ex[(i + cb) % (N + 1)];
      const rho = Math.pow(0.001, 1 / (sus * 2.2 * f * m)), al = (1 - fr) / (1 + fr); let p = 0, last = 0, ax = 0, ay = 0; // al: kesirli gecikme (allpass)
      for (let i = 0; i < n; i++) { const x = L[p], lp = x * (0.5 + bright * 0.32) + last * (0.5 - bright * 0.32); last = x; const y = al * lp + ax - al * ay; ax = lp; ay = y; L[p] = y * rho; out[i] += x * g; if (++p > N) p = 0; }
    }
    if (body) { const b = out.slice(), c = out.slice(); filter(b, 'bp', 205, 1.8); filter(c, 'bp', 520, 1.5); add(out, b, 0.8); add(out, c, 0.7); }
    filter(out, 'hp', 70); return edges(norm(out, 0.85), 0.0006, 0.05);
  }
  return { SR, white, pink, filter, decay, shape, add, modes, glide, gain, drive, peak, rms, norm, level, loop, edges, pluck };
}
export const DSP = makeDsp();
export const { SR, white, pink, filter, decay, shape, add, modes, glide, gain, drive, peak, rms, norm, level, loop, edges, pluck } = DSP;
