/**
 * Dil desteği. Kaynak dil İngilizcedir: kodda ve veride İngilizce söz durur, tablo onu öteki dile çevirir (src/i18n/<dil>.js: { 'English': 'Türkçe' }).
 *   t('Ride again')                       söz tabloda yoksa İngilizcesi görünür
 *   t('Best: {time}', { time: '0:42' })   süslü ayraçlar değerle dolar
 *   t('Back|direction')                   aynı İngilizce sözün iki anlamı varsa çizgiden sonrası ayırır; ekranda görünmez
 *   tn('{n} step|{n} steps', 3)           çoğul: İngilizce tekil|çoğul; tabloda dilin Intl.PluralRules sınıfları: { one, few, many, other } ya da tek söz
 *   num(12480), time(42.31)               sayının ve sürenin dildeki yazılışı
 * Veri dosyalarındaki adlar ve açıklamalar da İngilizcedir; onları ekrana basan çağırır: t(item.desc). Marka ve ürün adları çevrilmez.
 * Eksik çeviriyi ve kodda kalan başka dilden sözü tests/dil.test.mjs yakalar.
 */
import tr from './tr.js';

export const LANGS = [{ code: 'en', name: 'English', table: {} }, { code: 'tr', name: 'Türkçe', table: tr }];
const find = code => LANGS.find(l => l.code === code);
let cur = LANGS[0], plural = new Intl.PluralRules('en'), fmt = new Intl.NumberFormat('en');

const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m) : s);
export const t = (s, v) => fill(cur.table[s] ?? s.replace(/\|.*$/, ''), v);
export function tn(s, n, v) {
  const e = cur.table[s], [one, other = one] = s.split('|'), q = !e ? (n === 1 ? one : other) : typeof e === 'string' ? e : e[plural.select(n)] ?? e.other; return fill(q, { n: num(n), ...v });
}
export const num = n => fmt.format(n);
/** 42.31 -> 0:42.3 */
export const time = (s, digits = 1) => { const m = Math.floor(s / 60), r = (s - m * 60).toFixed(digits); return `${m}:${+r < 10 ? '0' : ''}${r}`; };

export const lang = () => cur.code;
/** Dili seçer. Çağıran ekranı yeniden kurar. */
export function setLang(code) {
  cur = find(code) || LANGS[0]; plural = new Intl.PluralRules(cur.code); fmt = new Intl.NumberFormat(cur.code); if (typeof document !== 'undefined') document.documentElement.lang = cur.code; return cur.code;
}
/** Telefonun dillerinden bilinen ilki: 'pt-BR' -> pt. Hiçbiri yoksa İngilizce. */
export const guess = (wanted = globalThis.navigator?.languages || []) => { for (const w of wanted) { const c = String(w).toLowerCase(), l = find(c) || find(c.split('-')[0]); if (l) return l.code; } return 'en'; };
