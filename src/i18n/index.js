/**
 * Dil desteği. Kaynak dil İngilizcedir: kodda ve veride İngilizce söz durur, tablo onu öteki dile çevirir (src/i18n/<dil>.js: { 'English': 'Türkçe' }).
 *   t('Ride again')                       söz tabloda yoksa İngilizcesi görünür
 *   t('Best: {time}', { time: '0:42' })   süslü ayraçlar değerle dolar
 *   t('Back|direction')                   aynı İngilizce sözün iki anlamı varsa çizgiden sonrası ayırır; ekranda görünmez
 *   tn('{n} step|{n} steps', 3)           çoğul: İngilizce tekil|çoğul; tabloda dilin Intl.PluralRules sınıfları: { one, few, many, other } ya da tek söz
 *   mark('Easy')                          söz burada yalnız yazılı durur, ekrana basan t() ile çevirir (sabit tablolar); sınama onu da anahtar sayar
 *   num(12480) num(2.5, 1) time(42.31)    sayının, sürenin, uzaklığın, yüzdenin dildeki yazılışı
 *   dist(1240) pct(0.6) upper('Finish')
 *   coins(1200)                           para: sayı ve oyunun kendi parası (işareti yazı tiplerimizde durur, tools/fonts.py)
 * Veri dosyalarındaki adlar ve açıklamalar da İngilizcedir; onları ekrana basan çağırır: t(item.desc). Marka ve ürün adları çevrilmez.
 * Eksik çeviriyi ve kodda kalan başka dilden sözü tests/dil.test.mjs yakalar.
 *
 * Açılış dili sayfanın başında seçilir (index.html: önce kayıttaki ayar, yoksa telefonun dili) ve <html lang> üstünde durur; bu dosya oradan
 * başlar. Böylece dosyaların en üstünde çağrılan t() de doğru dildedir. Dil değişince sayfa yeniden açılır (ui/settings.js).
 */
import tr from './tr.js';

/** Tablo, derlenmiş oyunda kendi yazı kutusunda durur ve yalnız o dil seçilince okunur (tools/build.mjs): o zaman nesne değil, işlevdir. */
export const LANGS = [{ code: 'en', name: 'English', table: {} }, { code: 'tr', name: 'Türkçe', table: tr }];
const find = code => LANGS.find(l => l.code === code), page = globalThis.document?.documentElement;
let cur = LANGS[0], plural, fmt, percent, group, point, least;

const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m) : s), bare = s => { const i = s.indexOf('|'); return i < 0 ? s : s.slice(0, i); };
export const t = (s, v) => fill(cur.table[s] ?? bare(s), v);
export function tn(s, n, v) {
  const e = cur.table[s], [one, other = one] = s.split('|'), q = !e ? (n === 1 ? one : other) : typeof e === 'string' ? e : e[plural.select(n)] ?? e.other; return fill(q, { n: num(n), ...v });
}
export const mark = s => s;

/** Basamak sayısı verilmezse yazıldığı gibi. Tam sayıda Intl çalışmaz: para sayarken her karede çağrılabilir. */
export function num(n, digits) {
  n = +n || 0; if (digits == null && !Number.isInteger(n)) return fmt.format(n);
  const s = Math.abs(n).toFixed(digits || 0), dot = s.indexOf('.'); let whole = dot < 0 ? s : s.slice(0, dot); const frac = dot < 0 ? '' : point + s.slice(dot + 1);
  if (+whole >= least) whole = whole.replace(/\B(?=(\d{3})+$)/g, group); return (n < 0 && +s ? '-' : '') + whole + frac;
}
/** 42.31 -> 0:42.3; süre yoksa '--'. Önce yuvarlanır: 59.97 saniye 1:00.0 yazılır. */
export function time(s, digits = 1) {
  if (s == null || !isFinite(s)) return '--'; const k = 10 ** digits, r = Math.round(Math.max(0, s) * k) / k, m = Math.floor(r / 60), q = r - m * 60; return `${m}:${q < 10 ? '0' : ''}${q.toFixed(digits).replace('.', point)}`;
}
export const dist = m => (m >= 1000 ? t('{n} km', { n: num(m / 1000, 1) }) : t('{n} m', { n: Math.round(m) }));
export const pct = v => percent.format(v);
export const upper = s => String(s).toLocaleUpperCase(cur.code);
export const COIN = '\ue000', coins = n => (Number.isFinite(n) ? num(Math.round(n)) + COIN : t('Unlimited'));

export const lang = () => cur.code;
/** Dili seçer. Ekranda duran yazı değişmez: çağıran ekranı yeniden kurar. */
export function setLang(code) {
  cur = find(code) || LANGS[0]; if (typeof cur.table === 'function') cur.table = cur.table();
  plural = new Intl.PluralRules(cur.code); fmt = new Intl.NumberFormat(cur.code); percent = new Intl.NumberFormat(cur.code, { style: 'percent' });
  const p = {}; for (const { type, value } of fmt.formatToParts(12345.6)) p[type] = value; group = p.group || ''; point = p.decimal || '.'; least = fmt.format(1234).length > 4 ? 1000 : 10000; // İspanyolca ve Lehçe dört haneliyi bölmez
  if (page) page.lang = cur.code; return cur.code;
}
/** Telefonun dillerinden bilinen ilki: 'pt-BR' -> pt. Hiçbiri yoksa İngilizce. Aynı kural sayfanın başında da vardır (index.html). */
export const guess = (wanted = globalThis.navigator?.languages || []) => { for (const w of wanted) { const c = String(w).toLowerCase(), l = LANGS.find(q => q.code.toLowerCase() === c || q.code === c.split('-')[0]); if (l) return l.code; } return 'en'; };

setLang(page?.lang);
