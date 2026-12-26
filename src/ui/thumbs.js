import { picture } from '../core/crate.js';
import { byId } from '../data/catalog.js';
import { t } from '../i18n/index.js';
import { h } from './dom.js';
import { COLS, DIZGI } from './kartlar.js';

/** Dükkân kartı resimleri: ürünün gerçek modelinden çekilmiş kare (tools/models/kart.mjs). Resmi henüz çekilmemiş yeni ürün adıyla durur. */
const AT = {}, SHEET = {};
for (const g in DIZGI) DIZGI[g].ids.forEach((id, i) => { AT[id] = [g, (i % COLS) * DIZGI[g].w, Math.floor(i / COLS) * DIZGI[g].h]; });
const sheet = g => (SHEET[g] ||= picture(DIZGI[g].bytes).then(b => createImageBitmap(b)).catch(e => { console.warn('kart resmi açılamadı:', g, e.message); return null; }));

export const hasPicture = id => !!AT[id];
/** Bütün dizgileri önceden aç: bölüm değişince kartlar boş görünmesin. */
export const warmThumbs = () => { for (const g in DIZGI) sheet(g); };
/** Açılmış dizgiler 13 MB tutar: dükkândan çıkınca bırakılır. */
export function freeThumbs() { for (const g in SHEET) { SHEET[g].then(b => b?.close()); delete SHEET[g]; } }
/** Ürünün kart resmi (span.thumb). Resim dizgisi ilk istendiğinde açılır, gelince yerine çizilir. Fabrika parçasının kimliğinde modeli de yazar ('ma_orj.rox40', models/bike-kit.js pictureOf). */
export function thumb(id) {
  const at = AT[id], item = byId[id.split('.')[0]]; if (!at) return h('span.thumb', null, h('b', null, t(item.name)));
  const [g, x, y] = at, p = item.slot === 'bike' ? 12 : 0, w = DIZGI[g].w, k = DIZGI[g].h - 2 * p, c = h('canvas', { width: w, height: k, 'aria-hidden': 'true' }); // p: bisikletin altındaki ve üstündeki boşluk kırpılır
  sheet(g).then(b => b && c.getContext('2d').drawImage(b, x, y + p, w, k, 0, 0, w, k)); return h('span.thumb', null, c);
}
