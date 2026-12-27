/**
 * Kaza bisiklete ne yapar? Tek yer: fizik kaza anında sorar (physics.js crash), cevap P.hurt'te durur; görüntü (kirik.js), ses, kamera ve arkadaşın telefonu (net/pose.js) onu okur.
 * grade 0 hiçbir şey kırılmaz · 1 bir parça gider (teker ortasından katlanır ya da lastik janttan sarkar) · 2 bisiklet dağılır.
 * part nereden vurduysa: 0 ön, 1 arka, 2 yan, 3 düz. seed 0-15: aynı kazada hangi parçanın gideceği; iki telefonda aynı çıksın diye yerden hesaplanır.
 * İkisi de seyrektir, yoksa anlamı kalmaz: gözü kara robotun normalde 26 düşüşünden 7'sinde bir parça, 3'ünde bütün bisiklet, profesyonelde 193 düşüşünden 16'sında ve 15'inde. Düşüren en küçük darbe hiçbir şey kırmaz; kırılmanın ardından bir süre ancak belirgin daha sert vuran kırar. Kolayda düşmek zaten çok zordur (sınır 14 m/s): SURE ve BENT bu yüzden var, orada düşenin bisikleti hep bir şey yaşar, yoksa yeni oyuncu kırılmayı hiç görmezdi.
 */
export const PART = { front: 0, tail: 1, side: 2, flat: 3 }, HARD = 9.5, APART = 12; // m/s
const BREAK = 1.2, OVER = 1.4, BENT = 12, SURE = 16, REST = [0, 2, 4], AGAIN = 1.3; // sınırın kaç katında bir parça gider, dağılır; bu hızlarda (m/s) sınır ne olursa olsun; o dereceden sonra kaç kaza boyunca kaç kat daha sert vurmak gerekir

/** Darbenin bisiklete geçen hızı (m/s). side: yan inişte tekerlere yandan binen yol hızı da kırar; over: gidonun üstünden uçulurken bisiklet yalnız burnunun üstüne kapanır. */
export const force = (impact, hs, how) => (how === 'side' ? Math.hypot(impact, hs * 0.55) : how === 'over' ? impact * 0.95 : how === 'trick' ? Math.hypot(impact, hs * 0.4) : impact);

export function createHurt() {
  let one = 0, two = 0; const H = { grade: 0, part: 0, seed: 0, force: 0.5, limit: 0.5 };
  return {
    now: H, clear() { H.grade = 0; },
    /** how: 'wall' | 'land' | 'side' | 'over' | 'trick'. limit: bu düzeyde kaza yaptıran en küçük darbe (0: yok). */
    judge(impact, hs, how, part, limit, x, z) {
      const f = H.force = force(impact, hs, how), top = Math.max(APART, Math.min(OVER * limit, SURE)) * (two > 0 ? AGAIN : 1), low = Math.max(HARD, Math.min(BREAK * limit, BENT)) * (one > 0 ? AGAIN : 1); one--; two--; H.part = part; H.limit = limit; H.seed = Math.abs(Math.round(x * 31 + z * 17 + impact * 7)) & 15;
      const g = H.grade = f >= top ? 2 : f >= low ? 1 : 0; if (g) one = REST[g]; if (g > 1) two = REST[2]; return H;
    },
  };
}
