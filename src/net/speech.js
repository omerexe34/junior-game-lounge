/**
 * Konuşma var mı? Mikrofonun 60 ms'lik parçalarını dinler, yalnız konuşulurken olanları geçirir: susarken sunucuya tek ileti gitmez.
 * Kapı, ortamın gürültüsünden 10 dB yüksek ve insan sesi gibi titreşen (80-400 Hz) bir parçayla açılır: ekrana vuran parmak, rüzgâr ve tıkırtı açmaz. Açılınca son 120 ms de gider ki sözün başı kesilmesin.
 * Parçalar üçer gider; 360 ms susulunca üçlünün sonunda kapanır. Hoparlörden arkadaş konuşurken eşik 9 dB yükselir: yankısı geri gitmesin.
 */
const RATE = 48000, PART = 2880, STEP = 6, N = PART / STEP, SUBS = 6, SUB = N / SUBS; // 8 kHz'e indirilir: 480 örnek, 10 ms'lik altı dilim
const ABOVE = 10, LEAST = -50, ECHO = 9, CLEAR = 0.5, HANG = 6, GROUP = 3; // dB, dB, dB, titreşimin düzgünlüğü, susunca beklenen parça, bir iletideki parça

export function createSpeech() {
  const x = new Float32Array(N), subs = new Float32Array(SUBS), old = []; let floor = -45, hp = 0, prev = 0, open = false, n = 0, still = 0, hot = 0;
  /** Seslerin 80-400 Hz arasındaki en düzgün yinelenmesi, 0..1. Önce benzemez olup sonra yeniden benzemelidir: ağır uğultu kısa kaymada da kendine benzer. */
  function hum() {
    let best = 0, dip = 1; for (let lag = 6; lag <= 100; lag += lag < 50 ? 1 : 2) { let ab = 0, aa = 1e-9, bb = 1e-9; for (let i = 0; i + lag < N; i += 2) { const a = x[i], b = x[i + lag]; ab += a * b; aa += a * a; bb += b * b; } const c = ab / Math.sqrt(aa * bb); if (c < dip) dip = c; else if (lag >= 20 && c - dip > 0.35) best = Math.max(best, c); } return best;
  }
  return {
    get open() { return open; }, get floor() { return floor; }, reset() { old.length = n = still = hot = 0; open = false; },
    /** part: 2880 örnek; echo: hoparlörden konuşma çıkıyor. Dönen: yollanacaklar { parts, start, end } ya da null. */
    push(part, echo = false) {
      for (let i = 0, k = 0; i < N; i++) { let s = 0; for (let j = 0; j < STEP; j++) s += part[k++]; s /= STEP; hp = 0.91 * (hp + s - prev); prev = s; x[i] = hp; } // 120 Hz'in altı atılır: rüzgâr ve elin tuttuğu telefonun uğultusu
      for (let i = 0; i < SUBS; i++) { let e = 0; for (let j = i * SUB; j < (i + 1) * SUB; j++) e += x[j] * x[j]; subs[i] = 10 * Math.log10(e / SUB + 1e-9); } subs.sort(); const quiet = subs[1], loud = subs[SUBS - 3]; // 30 ms'den kısa vuruş sayılmaz
      floor += quiet < floor ? (quiet - floor) * 0.3 : Math.min(open ? 0.05 : 0.18, quiet - floor); const on = loud > Math.max(floor + ABOVE, LEAST) + (echo ? ECHO : 0);
      if (open) { still = on ? 0 : still + 1; n++; const end = n % GROUP === 0 && still >= HANG; if (end) { open = false; hot = 0; } return { parts: [part], start: false, end }; }
      hot = on ? hot + 1 : 0; if (hot > 0 && hum() > CLEAR && (hot > 1 || loud > floor + ABOVE * 1.6)) { open = true; still = 0; const parts = [...old, part]; n = parts.length; old.length = 0; return { parts, start: true, end: false }; }
      old.push(part); if (old.length > GROUP - 1) old.shift(); return null;
    },
  };
}
export { PART, RATE };
