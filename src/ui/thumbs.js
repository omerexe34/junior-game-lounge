import { byId } from '../data/catalog.js';
import { h } from './dom.js';
import { COLS, DIZGI } from './kartlar.js';

/** Dükkân kartı resimleri: ürünün gerçek modelinden çekilmiş kare (tools/models/kart.mjs). "Takmıyorum" seçeneklerinin resmi yoktur, üstü çizili bir çerçeve gösterilir. */
const AT = {}, SHEET = {};
for (const g in DIZGI) DIZGI[g].ids.forEach((id, i) => { AT[id] = [g, (i % COLS) * DIZGI[g].w, Math.floor(i / COLS) * DIZGI[g].h]; });
const sheet = g => (SHEET[g] ||= createImageBitmap(new Blob([DIZGI[g].bytes], { type: 'image/webp' })).catch(e => { console.warn('kart resmi açılamadı:', g, e.message); return null; }));

const OUTLINE = {
  goggles: 'M14 24c20-5 48-5 68 0v18c0 11-8 14-16 14-10 0-11-8-18-8s-8 8-18 8c-8 0-16-3-16-14z',
  armor: 'M30 10L20 17l5 17-4 28h54l-4-28 5-17-10-7c-3 7-10 10-18 10S33 17 30 10z',
  pads: 'M22 8h20l-1 18 3 10-5 28H25L20 36l3-10zM54 8h20l-1 18 3 10-5 28H57L52 36l3-10z',
  gloves: 'M34 64V47L23 33c-4-6 4-11 8-5l6 8V17c0-7 8-7 8 0v-4c0-7 8-7 8 0v4c0-6 8-6 8 0v5c0-5 7-5 7 0v25l-4 17z',
};
const line = (d, c, dash = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
const none = slot => `<svg viewBox="0 0 96 72" aria-hidden="true" focusable="false">${line(OUTLINE[slot] || OUTLINE.armor, '#8b9199', ' stroke-dasharray="4 5"')}${line('M22 62L74 10', '#c8502b')}</svg>`;

export const hasPicture = id => !!AT[id];
/** Bütün dizgileri önceden aç: bölüm değişince kartlar boş görünmesin. */
export const warmThumbs = () => { for (const g in DIZGI) sheet(g); };
/** Açılmış dizgiler 13 MB tutar: dükkândan çıkınca bırakılır. */
export function freeThumbs() { for (const g in SHEET) { SHEET[g].then(b => b?.close()); delete SHEET[g]; } }
/** Ürünün kart resmi (span.thumb). Resim dizgisi ilk istendiğinde açılır, gelince yerine çizilir. */
export function thumb(id) {
  const at = AT[id]; if (!at) return h('span.thumb', { svg: none(byId[id].slot) });
  const [g, x, y] = at, p = byId[id].slot === 'bike' ? 12 : 0, w = DIZGI[g].w, k = DIZGI[g].h - 2 * p, c = h('canvas', { width: w, height: k, 'aria-hidden': 'true' }); // p: bisikletin altındaki ve üstündeki boşluk kırpılır
  sheet(g).then(b => b && c.getContext('2d').drawImage(b, x, y + p, w, k, 0, 0, w, k)); return h('span.thumb', null, c);
}
