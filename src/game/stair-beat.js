/**
 * Merdivenin ortak vuruşu. Tekerler saniyede 17-37 basamağa vurur; tek tek çalınan ses uğultuya, tek tek gösterilen sarsıntı bulanıklığa döner.
 * Her n basamaktan biri vuruş olur (saniyede en çok BEAT). Sayaç tektir ve P.stair'de durur (S.every kaç basamakta bir, S.next sıradaki vuruşun, S.last son vuruşun sırası):
 * ses (audio/stairs.js), bisikletin takırtısı (wheels.js), toz (fx.js) ve titreşim (ui/haptics.js) aynı basamakta, aynı güçte vurur; hiçbiri kendi saymaz.
 */
export const BEAT = 10.5;
const NONE = {};
/** Basamak sıklığı (1/sn). Sayaç inişin başında sıfırdan ısınır; o ana dek hızdan kestirilir (0,3 m basamak, 28° eğim: yol boyunca 0,34 m'de bir). */
export const stepRate = (S, v) => Math.max(S.rate, S.t < 0.4 ? v * 2.9 : 0.8);
/** Kaç basamakta bir vurulur. was: önceki değer; sınırda gidip gelmesin diye geri dönüş daha geç olur. */
export function beatEvery(S, rate, was = 1) {
  if (S.every > 0) return S.every; let n = Math.max(1, was); while (rate / n > BEAT) n++; while (n > 1 && rate / (n - 1) < BEAT * 0.86) n--; return n;
}
/** İnişin ilk vuruşu, basamak sayacıyla. Teker iki basamak burnunun tam ortasında öbürüne çarpar (ground.js, _top): vuruşlar buçuklu basamaklardadır; ilki girişin tok sesine yer bırakır. */
export const beatFirst = (S, every) => Math.floor(S.step + 0.4) + 0.5 + Math.max(1, every - 1);
/** Sayacı S.step'e getirir. Aynı karede kaç kez çağrılırsa çağrılsın sonuç aynıdır. v: hız (m/s). */
export function countBeats(S, v) {
  const n = beatEvery(NONE, stepRate(S, v), S.every || 1); if (!(S.next >= 0)) { S.next = beatFirst(S, n); S.last = -1; } S.every = n; while (S.step >= S.next) { S.last = S.next; S.next += n; }
}
/** Yeni bir iniş başlarken. */
export function clearBeats(S) { S.every = 0; S.next = S.last = -1; }
/**
 * Vuruşun kendi gücü (lo..hi): basamağın sırasından gelir, bu yüzden göz, kulak ve el aynı vuruşu aynı güçte duyar; ama art arda iki vuruş birbirine benzemez, örüntü hiç yinelenmez.
 */
export function accent(n, lo = 0.5, hi = 1.25) { let a = Math.sin(n * 12.9898 + 4.137) * 43758.5453; a -= Math.floor(a); return lo + (hi - lo) * a; }
