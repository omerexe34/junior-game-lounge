/**
 * Birlikte sürüş sunucusunun adresi: 'wss://sunucu.adresi' (sonunda yol yok). Boşsa oyun ağdan tek istek yollamaz; birlikte sürüş, hesap ve listeler hiçbir ekranda görünmez.
 * Derlerken de verilebilir: ONLINE=wss://sunucu.adresi node tools/build.mjs (tools/app.mjs de okur). Android kabuğu yalnız bu adrese izin verir.
 */
export const SERVER = '';
const BUILT = typeof __ONLINE__ === 'string' ? __ONLINE__ : '';

/** Geçerli sunucu adresi ya da ''. Şifresiz ws:// yalnız geliştirenin kendi bilgisayarında olur: oyuncunun parolası ağda açık gitmez. */
export function readServer(text) {
  const m = /^(wss?):\/\/([a-z0-9.-]+)(:\d{1,5})?\/?$/i.exec(String(text ?? '').trim()); if (!m) return '';
  return m[1].toLowerCase() === 'wss' || /^(localhost|127\.0\.0\.1)$/i.test(m[2]) ? `${m[1]}://${m[2]}${m[3] || ''}`.toLowerCase() : '';
}
/** Bu oyunun sunucusu. saved: denemeler için kayda elle yazılan adres (store.data.net.server); oyunda onu değiştiren bir düğme yoktur. */
export const serverOf = saved => readServer(saved) || readServer(BUILT) || readServer(SERVER);
/** Aynı sunucunun HTTP kökü. */
export const httpOf = server => server.replace(/^ws/, 'http');

// 10 cm'lik basamak, sınırı kimsenin yazmadığı bir kesirde: açıların son hanesi tarayıcıdan tarayıcıya oynar, yuvarlamanın tam sınırındaki nokta Android ile iPhone'u ayrı haritada gösterirdi
const HASH = 2166136261, mix = (h, v) => Math.imul(h ^ Math.floor(v * 10 + 0.1371), 16777619);
/**
 * Haritanın sürümü: hatların, transferlerin ve durakların yerlerinden çıkan kısa yazı. Yalnız haritası aynı olan telefonlar bir odada buluşur; yoksa arkadaşın havada ya da yerin altında görünürdü.
 * Oyunun sürümü değil haritanınki sorulur: yalnız düğmesi değişen yeni sürüm eskisiyle birlikte sürer.
 */
export function mapOf(world) {
  let h = HASH; const eat = p => { h = mix(mix(mix(h, p.x), p.y), p.z); }; for (const r of world.races || []) r.points.forEach(eat); for (const t of world.transfers || []) { eat(t.from); eat(t.to); } for (const s of world.shuttleStops || []) eat(s);
  return 'm' + (h >>> 0).toString(36);
}
