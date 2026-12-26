/** Arayüzün stili ve yazı tipleri: derleme, sınamalar ve deneme araçları buradan okur.
 *  src/ui/css/ içindeki dosyalar bu sırayla tek yaprak olur. Ortak parçalar baştadır; sonra gelen dosya onları yalnız kendi ekranı için değiştirir. */
import { readFileSync } from 'node:fs';

const at = p => new URL('../src/' + p, import.meta.url);
export const STILLER = ['temel', 'baslik', 'garaj', 'online', 'hud', 'harita'].map(n => `ui/css/${n}.css`);
export const stil = () => STILLER.map(f => readFileSync(at(f), 'utf8')).join('\n');

/** Gömülü yazı tipleri: ad, kalınlık, dosya. Alt kümeler tools/fonts.py ile üretilir. 'Sofia Dar' (Sofia Sans Extra Condensed Black Italic) hep yatık ve en kalındır:
 *  tek yüzü düz yazı diye tanıtılır, "font: 700" yeter; italic yazılırsa tarayıcı onu bir daha yatırır. */
export const YAZILAR = [['Sofia Dar', '400 900', 'sofia-dar-900i'], ['Sofia', 600, 'sofia-600'], ['Sofia', 700, 'sofia-700'], ['Sofia', 800, 'sofia-800']];
export const yaziCss = () => YAZILAR.map(([family, weight, file]) => `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;font-display:block;`
  + `src:url(data:font/woff2;base64,${readFileSync(at(`fonts/${file}.woff2`)).toString('base64')}) format('woff2')}`).join('\n');
