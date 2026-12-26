/** Oyunun logosu: kaynağı oyuncunun seçtiği resimden çizgiye çevrilen tools/arayuz/logo.svg. Buradan src/ui/logo.js yazılır (başlık; yükleme ekranına tools/build.mjs koyar).
 *  node tools/arayuz/logo.mjs — uygulama simgeleri ayrı: tools/android/icon.svg ve icons.mjs. */
import { readFileSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url), svg = readFileSync(new URL('tools/arayuz/logo.svg', ROOT), 'utf8').trim().replace(' xmlns="http://www.w3.org/2000/svg"', '').replace('">', '" aria-hidden="true">');
if (svg.includes("'")) throw new Error('logoda tek tırnak olamaz');
writeFileSync(new URL('src/ui/logo.js', ROOT), `/** Oyunun adı (tools/arayuz/logo.mjs yazar): STEP yukarıda, DOWN bir basamak aşağıda, binici basamaktan uçar. */\nexport const LOGO = '${svg}';\n`);
