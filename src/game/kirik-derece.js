/**
 * Kaza bisiklete ne yapar? Tek yer: fizik kaza anında sorar (physics.js crash), cevap P.hurt'te durur; görüntü (kirik.js), ses, kamera ve arkadaşın telefonu (net/pose.js) onu okur.
 * grade 0 hiçbir şey kırılmaz · 1 bir parça gider (jant cips gibi yamulur, gidon eğilir, sele burulur, zincir atar, lastik janttan çıkar) · 2 bisiklet dağılır.
 * part nereden vurduysa: 0 ön, 1 arka, 2 yan, 3 düz. seed 0-15: aynı kazada hangi parçanın gideceği; iki telefonda aynı çıksın diye yerden hesaplanır.
 * Dağılma seyrektir: sınırın çok üstündeki darbe ister ve arka arkaya gelmez. Kolayda düşmek zaten çok zordur (sınır 14 m/s): SURE ve BENT bu yüzden var, orada düşenin bisikleti hep bir şey yaşar, yoksa yeni oyuncu kırılmayı hiç görmezdi.
 */
export const PART = { front: 0, tail: 1, side: 2, flat: 3 }, HARD = 7.9, APART = 11.7; // m/s
const OVER = 1.35, SURE = 16, BENT = 12, REST = 4, AGAIN = 1.3; // sınırın kaç katı; bu hızda (m/s) sınır ne olursa olsun dağılır, bir parçası gider; dağıldıktan sonra kaç kaza boyunca kaç kat daha sert vurmak gerekir

/** Darbenin bisiklete geçen hızı (m/s). side: yan inişte tekerlere yandan binen yol hızı da kırar; over: gidonun üstünden uçulurken bisiklet yalnız burnunun üstüne kapanır. */
export const force = (impact, hs, how) => (how === 'side' ? Math.hypot(impact, hs * 0.55) : how === 'over' ? impact * 0.95 : how === 'trick' ? Math.hypot(impact, hs * 0.4) : impact);

export function createHurt() {
  let calm = 0; const H = { grade: 0, part: 0, seed: 0, force: 0.5, limit: 0.5 };
  return {
    now: H, clear() { H.grade = 0; },
    /** how: 'wall' | 'land' | 'side' | 'over' | 'trick'. limit: bu düzeyde kaza yaptıran en küçük darbe (0: yok). */
    judge(impact, hs, how, part, limit, x, z) {
      const f = H.force = force(impact, hs, how), top = Math.max(APART, Math.min(OVER * limit, SURE)) * (calm > 0 ? AGAIN : 1); calm--; H.part = part; H.limit = limit; H.seed = Math.abs(Math.round(x * 31 + z * 17 + impact * 7)) & 15;
      H.grade = f >= top ? 2 : f >= Math.max(HARD, Math.min(limit * 1.04, BENT)) ? 1 : 0; if (H.grade === 2) calm = REST; return H;
    },
  };
}
