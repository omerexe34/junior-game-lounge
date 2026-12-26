/**
 * Oyunun verisi: model paketleri (.bin) ve resimler. Betiğe konmaz: 14 MB'lık yazı bellekte hem kaynak hem dizgi olarak dururdu. İki yerleşimi vardır (tools/build.mjs):
 *   uygulama (www/): her biri sayfanın yanında dosyadır. Paketleri sayfanın başı ister (__veri), oyun ilk modelden önce stocked sözünü bekler; kurucular sonra eşzamanlı okur. Resmin yalnız adresi bilinir, görüneceği zaman okunur.
 *   tek dosyalı sayfa (sınama): her biri kendi <script type="text/plain"> kutusunda base64 yazısıdır. crate() okur ve kutuyu siler.
 */
export function crate(id) { const e = document.getElementById(id), t = e.textContent; e.remove(); return t; }
const files = {};
/** Uygulamada bütün paketler okundu. Tek dosyalı sayfada beklenecek bir şey yoktur. */
export const stocked = Promise.all(Object.entries(globalThis.__veri || {}).map(async ([name, load]) => { files[name] = new Uint8Array(await load); }));
stocked.catch(() => {}); // beklenmeden bozulursa konsola düşmez; bekleyen (main.js) yine öğrenir
/** Paketi verir ve raftan indirir: kutu gibi o da bir kez okunur, açıldıktan sonra sıkışık hâli bellekte kalmaz. */
export const shelf = name => { const b = files[name]; delete files[name]; return b; };
/** Resmin içeriği (createImageBitmap için). x: içe aktarılan resim; uygulamada adres, tek dosyalı sayfada bayt dizisi. */
export const picture = async x => (typeof x === 'string' ? (await fetch(x)).blob() : new Blob([x], { type: 'image/webp' }));
/** Resmin adresi (<img> için). */
export const pictureUrl = x => (typeof x === 'string' ? x : URL.createObjectURL(new Blob([x], { type: 'image/webp' })));
