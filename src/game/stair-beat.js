/**
 * Merdivenin ortak vuruşu. Tekerler saniyede 17-37 basamağa vurur; tek tek çalınan ses uğultuya, tek tek gösterilen sarsıntı bulanıklığa döner.
 * Her n basamaktan biri vuruş olur (saniyede en çok BEAT): ses (audio/stairs.js) ve toz (fx.js) aynı basamakta vurur. n ile evre fizikten gelirse (S.every, S.beat) onlar geçerlidir.
 */
export const BEAT = 10.5;
/** Basamak sıklığı (1/sn). Sayaç inişin başında sıfırdan ısınır; o ana dek hızdan kestirilir (merdiven boyunca 0,3 m'de bir basamak). */
export const stepRate = (S, v) => Math.max(S.rate, S.t < 0.4 ? v * 2.7 : 0.8);
/** Kaç basamakta bir vurulur. was: önceki değer; sınırda gidip gelmesin diye geri dönüş daha geç olur. */
export function beatEvery(S, rate, was = 1) {
  if (S.every > 0) return S.every; let n = Math.max(1, was); while (rate / n > BEAT) n++; while (n > 1 && rate / (n - 1) < BEAT * 0.86) n--; return n;
}
/** İnişin ilk vuruşu, basamak sayacıyla. Teker iki basamak burnunun tam ortasında öbürüne çarpar (ground.js, _top): vuruşlar buçuklu basamaklardadır; ilki girişin tok sesine yer bırakır. */
export const beatFirst = (S, every) => Math.floor(S.step + 0.4) + 0.5 + Math.max(1, every - 1);
/** Sıradaki vuruşa kaç basamak var. next: çağıranın beklediği vuruş. */
export const beatAhead = (S, every, next) => (S.beat >= 0 ? (1 - S.beat) * every : next - S.step);
/**
 * Vuruşun kendi gücü (lo..hi): basamağın sırasından gelir, bu yüzden göz, kulak ve el aynı vuruşu aynı güçte duyar; ama art arda iki vuruş birbirine benzemez, örüntü hiç yinelenmez.
 */
export function accent(n, lo = 0.5, hi = 1.25) { let a = Math.sin(n * 12.9898 + 4.137) * 43758.5453; a -= Math.floor(a); return lo + (hi - lo) * a; }
