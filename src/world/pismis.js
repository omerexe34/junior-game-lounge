import { readBaked } from './pismis-oku.js';
import { regrow } from './terrain-set.js';
/**
 * Pişmiş dünya. Kasabayı ve dağı kurmak telefonun ana çekirdeğini saniyelerce meşgul eder; sonuç ise her açılışta aynıdır. Bu yüzden kurulmuş dünya (çarpışma, ağlar,
 * eşya sürüleri, görev noktaları) oyunun sayfasının yanında kademe başına bir dosyada hazır durur: dunya-low.bin, dunya-mid.bin. tools/pisir.mjs sayfayı bir kez açıp
 * kaydeder. Dosya yoksa, başka derlemeninse, bozuksa ya da ağ yavaşsa dünya eskisi gibi burada kurulur: tek dosyalık sayfa her yerde çalışır.
 * Dosyayı pismis-oku.js okur. Arazinin ağları tohumundan örülür (terrain-set.js regrow): dünya kurulurken biter, arazi.meshes onun sözüdür.
 */
/** Pişirme kaydı: tools/pisir.mjs sayfayı __pisir nesnesiyle açar, dünya kurulurken her parça oraya da yazılır. */
const tape = globalThis.__pisir || null;
export const baking = !!tape;
/** Düz ağacın kopyası. Sınıf örneğine dokunmaz: onu pakete koymaya kalkan pişirme aracı durur (core/paket.js encode). */
const copy = v => (ArrayBuffer.isView(v) ? v.slice() : Array.isArray(v) ? v.map(copy) : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, copy(q)])) : v);
/** Parçayı pişirme kaydına kopyalar, değeri geri verir. Adı yoksa kaydedilmez. */
export function keep(name, value) { if (tape && name) tape[name] = copy(value); return value; }

/** Paketi ister; sayfanın başında başlamış okuma bu kademenin ise onu sürdürür (erken.js). Dönen söz, parçaları açılınca { ad: ağaç }, kullanılamıyorsa null verir; hata vermez. found: bkz. readBaked. */
export function openBaked(level) {
  const early = globalThis.__dunya; globalThis.__dunya = null; if (early && early.level !== level) early.stop(); const { hot, found } = early?.level === level ? early : readBaked(level);
  return Object.assign(hot.then(r => { performance.mark?.('jf:pismis ' + (r ? 'hazır' : 'yok')); if (r) r.arazi.meshes = r.arazi.meshes.then(m => m || regrow(r.arazi)); return r; }), { found });
}
