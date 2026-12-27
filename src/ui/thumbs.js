import { picture } from '../core/crate.js';
import { byId } from '../data/catalog.js';
import { h } from './dom.js';
import { DIZGI } from './kartlar.js';

/** Dükkân kartı resimleri: ürünün gerçek modelinden çekilmiş kare (tools/models/kart.mjs). Resmi henüz çekilmemiş yeni ürün kendi renklerinde bir levhadır: adı zaten altında yazar. */
const AT = {}, SHEET = {}, URLS = new Map(), DENSE = 2; // DENSE: karede bir CSS pikseline düşen piksel; yerleşim resmin yarı boyunu görür
for (const g in DIZGI) { let at = 0; DIZGI[g].ids.forEach((id, i) => { AT[id] = [g, at, at += +DIZGI[g].len[i]]; }); }
const sheet = g => (SHEET[g] ||= picture(DIZGI[g].bytes).catch(e => { console.warn('kart resmi açılamadı:', g, e.message); return null; }));

export const hasPicture = id => !!AT[id];
/** Bütün dizgileri önceden oku: bölüm değişince kartlar boş görünmesin. Kareleri tarayıcı görününce, tek tek çözer. */
export const warmThumbs = () => { for (const g in DIZGI) sheet(g); };
/** Dükkândan çıkınca bırakılır. */
export function freeThumbs() { for (const g in SHEET) delete SHEET[g]; for (const u of URLS.values()) URL.revokeObjectURL(u); URLS.clear(); }
/** Ürünün kart resmi (span.thumb). Dizgisi ilk istendiğinde okunur, içinden yalnız kendi karesi alınır. Fabrika parçasının kimliğinde modeli de yazar ('ma_orj.rox40', models/bike-kit.js pictureOf). */
export function thumb(id) {
  const at = AT[id]; if (!at) { const i = byId[id.split('.')[0]], [a = '#8a96a0', b = a] = i.colors?.length ? i.colors : [i.color, i.ink || i.second].filter(Boolean); return h('span.thumb.resimsiz', null, h('i', { style: `background:linear-gradient(115deg,${a} 62%,${b} 62.5%)` })); }
  const [g, a, b] = at, { w, h: k } = DIZGI[g], img = h('img', { width: w / DENSE, height: k / DENSE, alt: '', draggable: 'false', decoding: 'async', style: `display:block;width:${w / DENSE}px;max-width:100%;max-height:100%;object-fit:contain` }), put = u => { img.srcset = `${u} ${DENSE}x`; };
  if (URLS.has(id)) put(URLS.get(id)); else sheet(g).then(s => { if (!s) return; let u = URLS.get(id); if (!u) URLS.set(id, u = URL.createObjectURL(s.slice(a, b, 'image/webp'))); put(u); }); return h('span.thumb', null, img);
}
