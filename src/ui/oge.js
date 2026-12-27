import { h } from './dom.js';

/** Ortak küçük parçalar (docs/GORUNUM.md). Görünüşleri css/temel.css'tedir; sözler dışarıdan t()'den geçmiş gelir. */

/** Sayı ve birimi: rakam iri, birim küçük. fark: değişim (+4), yanında ters renkli kutuda; eksiyse kırmızı. */
export const sayi = (n, birim, fark) => h('b.sayi', null, n, birim && h('small', null, birim), fark ? h('i.fark' + (/^[-−]/.test(fark) ? '.az' : ''), null, fark) : null);
/** İlerleme çizgisi. set(k): 0..1. */
export function ilerle(k = 0) { const el = h('i.ilerle', { 'aria-hidden': 'true' }), set = v => el.style.setProperty('--k', Math.max(0, Math.min(1, v))); set(k); return { el, set }; }
/** Yarış bandı: yalnız asıl işin üstünde ya da bitişte. */
export const bant = () => h('div.bant', { 'aria-hidden': 'true' });
/** Sığdırma: tek satırlık iri yazı kutusundan uzunsa (uzun kelimeli dil, iri para) kutuya inecek kadar küçülür. Ekran görünürken çağrılır. */
export function sigdir(...els) {
  for (const el of els) { el.style.fontSize = ''; const w = el.clientWidth, s = el.scrollWidth; if (w && s > w) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * Math.max(0.4, w / s) * 0.985).toFixed(1)}px`; }
}
/** Yan yana ölçüler: [ad, sayı, birim]. Ad küçük, sayı iri. */
export const olculer = list => h('dl.olculer', null, list.filter(Boolean).map(([name, n, unit]) => h('div', null, h('dt', null, name), h('dd', null, sayi(n, unit)))));
