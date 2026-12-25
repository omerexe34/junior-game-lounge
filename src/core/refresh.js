const RATES = [48, 50, 60, 72, 75, 80, 90, 96, 100, 120, 144, 165, 180, 240];
/**
 * Ekranın tazeleme aralığını (ms) kare geri çağrılarından bulur. Yük altında aralıklar tazelemenin katları olur; bu yüzden bütün
 * aralıkları tam kat olarak açıklayan en yavaş bilinen hız aranır. Bilinenden yavaş bir hıza ancak tek tazelemelik aralıklar
 * çoğunluktaysa ve bir süre böyle kalırsa geçilir (ekran kartı yetişmiyor diye 120 Hz ekran 60 sanılmasın).
 * Bilinen hızın katı OLMAYAN aralıklar ise yük olamaz: 90 Hz ekranda 16,7 ms ancak ekran 60'a indiyse görülür. O zaman on iki kare yeter.
 */
export function createRefreshMeter(guess = 1000 / 60) {
  const N = 48, ring = new Float64Array(N), tmp = new Float64Array(N); let n = 0, m = 0, fresh = 0, cand = 0, hold = 0, ones = 0;
  const fits = p => {
    const tol = Math.min(0.22, Math.max(0.12, 0.8 / p)); let f = 0; ones = 0;
    for (let i = 0; i < m; i++) { const k = ring[i] / p, r = Math.round(k); if (r && Math.abs(k - r) < tol) { f++; if (r === 1) ones++; } } ones /= m; return f / m;
  };
  /** Son on iki aralıktan kaçı p'nin tam katı? single: kaçı tek tazelemelik, off: ortalama sapma. */
  let single = 0, off = 0; const recent = (p, tol = 0.12) => { let f = 0; single = off = 0; for (let i = 1; i <= 12; i++) { const k = ring[(n - i + N) % N] / p, r = Math.round(k); off += Math.abs(k - r) / 12; if (r && Math.abs(k - r) < tol) { f++; if (r === 1) single++; } } return f; };
  /** Son aralıklar bugünkü hıza hiç uymuyor, başka bir bilinen hıza ise tıpatıp uyuyor: ekran hız değiştirdi. */
  const hop = () => { if (n < 12 || recent(M.period, 0.2) > 4) return; let best = 1, p = 0; for (const hz of RATES) if (recent(1000 / hz) > 10 && single > 6 && off < best) { best = off; p = 1000 / hz; } if (p) { M.period = p; ring.fill(p); hold = 0; } };
  const M = {
    period: guess, known: false,
    push(d) {
      if (!(d > 2.5 && d < 100)) return; ring[n++ % N] = d; if (++fresh < (M.known ? 12 : 8)) return; fresh = 0; if (M.known) hop(); m = Math.min(n, N);
      for (let i = 0; i < m; i++) { const v = ring[i]; let j = i - 1; while (j >= 0 && tmp[j] > v) { tmp[j + 1] = tmp[j]; j--; } tmp[j + 1] = v; }
      // alt yüzdelik en kısa aralıkların kümesini bulur; titreme kümenin ortalamasında söner
      const low = tmp[Math.floor(m * 0.14)]; let sum = 0, near = 0; for (let i = 0; i < m; i++) if (tmp[i] > low * 0.7 && tmp[i] < low * 1.45) { sum += tmp[i]; near++; }
      const q = sum / near; let p = 0; for (let i = 0; i < RATES.length && !p; i++) { const c = 1000 / RATES[i], k = q / c; if (k > 0.95 && Math.abs(k / Math.round(k) - 1) < 0.035 && fits(c) > 0.9 && ones > 0.3) p = c; } // k: ortalama tam kat olmalı (90 Hz'de hep iki tazeleme süren kare 48 Hz ekran değildir)
      if (!p && q < 1000 / 46 && fits(q) > 0.9 && !(M.known && fits(M.period) > 0.9)) p = q;
      // tek tazelemelik aralık hiç yok (her kare iki tazeleme sürüyor) ve bilinen hız da açıklamıyor: katları tutan en yavaş hız
      if (!p && fits(M.period) < 0.5) for (let i = 0; i < RATES.length && !p; i++) { const k = q * RATES[i] / 1000; if (k > 1.5 && Math.abs(k / Math.round(k) - 1) < 0.015 && fits(1000 / RATES[i]) > 0.9 && (!M.known || recent(q) > 10)) p = 1000 / RATES[i]; }
      if (!p) return; // ölçü gürültülü ya da ekran hiç yetişilemiyor: bilinen değer kalsın
      if (Math.abs(p / M.period - 1) < 0.02) { M.known = true; hold = 0; return; }
      if (Math.abs(p / cand - 1) < 0.02) hold++; else { cand = p; hold = 1; }
      const twice = p / M.period, even = twice > 1.5 && Math.abs(twice - Math.round(twice)) < 0.03; // tam katı: ekran yavaşlamamış, kareler yetişmiyor olabilir; uzun beklenir
      if (!M.known || hold >= (p < M.period ? 2 : even ? 40 : 6)) { M.period = p; M.known = true; hold = 0; }
    },
  };
  return M;
}

/** Ekranın hızını boş karelerle ölçer (Hz). Sayfa gizliyse ya da kareler gelmiyorsa limit ms sonra tahminle döner. */
export function measureRefresh({ meter = createRefreshMeter(), raf = globalThis.requestAnimationFrame, count = 12, limit = 420 } = {}) {
  return new Promise(done => {
    let k = 0, was = 0, over = false; const end = () => { if (over) return; over = true; clearTimeout(timer); done(1000 / meter.period); }, timer = setTimeout(end, limit);
    raf(function f(t) { if (over) return; if (was) meter.push(t - was); was = t; if (++k > count) end(); else raf(f); });
  });
}
