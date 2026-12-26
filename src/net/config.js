/**
 * Birlikte sürüş sunucusunun oyuna gömülen adresi: 'wss://sunucu.adresi' (sonunda yol yok). Derlerken de verilebilir: ONLINE=wss://sunucu.adresi node tools/build.mjs (tools/app.mjs de okur).
 * Boş kalabilir: oyun adresi aşağıdaki herkese açık dosyadan öğrenir, oyuncu da yazabilir (server.js).
 */
export const SERVER = '';
/**
 * Herkese açık adres dosyası: { "server": "wss://sunucu.adresi" }. Bu deponun kökündeki online.json, oyuncuların kurduğu dalın üstünden okunur; sunucu alınınca yalnız o dosya değişir, kurulu bütün oyunlar bulur.
 * Yeri yalnız burada yazar (derlerken POINTER=https://…; Android kabuğu izni oyundan öğrenir).
 */
export const POINTER = (typeof __POINTER__ === 'string' && __POINTER__) || 'https://raw.githubusercontent.com/omerexe34/junior-game-lounge/claude/happy-cori-yyjnyj/online.json';
const BUILT = typeof __ONLINE__ === 'string' ? __ONLINE__ : '', LOCAL = /^(localhost|127\.0\.0\.1)$/i;

/** Geçerli sunucu adresi ya da ''. Şifresiz ws:// yalnız geliştirenin kendi bilgisayarında olur: oyuncunun parolası ağda açık gitmez. */
export function readServer(text) {
  const m = /^(wss?):\/\/([a-z0-9.-]+)(:\d{1,5})?\/?$/i.exec(String(text ?? '').trim()); if (!m) return '';
  return m[1].toLowerCase() === 'wss' || LOCAL.test(m[2]) ? `${m[1]}://${m[2]}${m[3] || ''}`.toLowerCase() : '';
}
/** Oyuncunun yazdığından sunucu adresi; anlaşılmıyorsa ''. Telefonda yazılır ve yapıştırılır: boşluk, büyük harf, nokta yerine virgül, http(s) ve ws(s) öneki, sondaki yol, bütün bir davet sözü bağışlanır. */
export function typedServer(text) {
  let s = String(text ?? '').slice(0, 2000).replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/İ/g, 'i').trim(); s = /\b(?:https?|wss?):\/\/[^\s/]\S+/i.exec(s)?.[0] || s;
  if (/\s/.test(s)) s = /(?:^|[^\d.])((?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?)(?![\d.]*\d)/.exec(s)?.[1] || s; // cümlenin içindeki adres
  s = s.replace(/^(\d{1,3})[\s.,]+(\d{1,3})[\s.,]+(\d{1,3})[\s.,]+(\d{1,3})(?!\d)/, '$1.$2.$3.$4').replace(/\s+/g, '').replace(/,/g, '.'); const [, scheme = '', rest] = /^(?:(https?|wss?):\/*)?(.*)$/i.exec(s), m = /^([^/?#@:\\]+?)\.*(?::(\d{1,5}))?(?:[/?#].*)?$/.exec(rest); if (!m || +m[2] > 65535 || m[2] && !+m[2]) return '';
  let host = m[1]; if (/^[\d.]+$/.test(host)) { const n = host.split('.'); if (n.length !== 4 || n.some(x => !x || +x > 255)) return ''; host = n.map(Number).join('.'); } else try { host = new URL('https://' + host).hostname; } catch { return ''; }
  if (!LOCAL.test(host) && !/^(\d+\.){3}\d+$/.test(host) && !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host)) return '';
  const plain = LOCAL.test(host) && !/^(https|wss)$/i.test(scheme); return `${plain ? 'ws' : 'wss'}://${host}${m[2] && +m[2] !== (plain ? 80 : 443) ? ':' + +m[2] : ''}`;
}
/** Herkese açık dosyanın yazısı -> adres; '' sunucu yok; null anlaşılmıyor (araya giren bir giriş sayfası da olabilir). Dosyayı sahibi telefonda elle düzeltir: kıvrık ya da unutulmuş tırnak, fazla virgül bütün oyunları sunucusuz bırakmasın. */
export function readPointer(text) { const m = /^\s*\{[^{}]*?\bserver["'\u201c\u201d\u201e]?\s*:\s*["'\u201c\u201d\u201e]?([^"'\u201c\u201d\u201e,{}]*)/i.exec(String(text ?? '')); return m && (m[1].trim() ? typedServer(m[1]) || null : ''); }
/** Bu oyuna derlenirken konan adres. */
export const builtServer = () => readServer(BUILT) || readServer(SERVER);
/** Aynı sunucunun HTTP kökü; ekranda gösterilen kısa adı. */
export const httpOf = server => server.replace(/^ws/, 'http'), nameOf = server => server.replace(/^wss?:\/\//, '');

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
