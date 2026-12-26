// assets/models içindeki paketlerin (.bin) ve dokuların (.webp) içe aktarma listesini yazar: src/models/packs.js, images.js (yeni dosya eklenince çalıştır)
import { readdirSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url), dir = 'models', all = readdirSync(new URL('assets/models/', root)).sort(), of = e => all.filter(f => f.endsWith(e)).map(f => f.slice(0, -e.length)), names = of('.bin'), pics = of('.webp');
writeFileSync(new URL(`src/${dir}/packs.js`, root), `/** Üretilmiş dosya: node tools/models/packs.mjs. Model paketleri; ilk istendiğinde açılır. */
import { fromBase64 } from './inflate.js';
import { Pack } from './pack.js';
${names.map(n => `import ${n} from '../../assets/models/${n}.bin';`).join('\n')}
const BYTES = { ${names.join(', ')} }, OPEN = {};
/** Paket yoksa boş paket döner: eksik parça uyarıyla atlanır, oyun çalışmayı sürdürür. */
export const pack = name => OPEN[name] || (OPEN[name] = BYTES[name] ? new Pack(fromBase64(BYTES[name])) : { mats: [], meta: {}, parts: {}, has: () => false, get: () => null, alt: () => null });
export const packNames = Object.keys(BYTES);
/** Çözülmüş ara veriyi bırakır (dükkândan çıkınca); paket yeniden istenirse baştan çözülür. */
export function freePacks() { for (const k in OPEN) OPEN[k].free?.(); }
`);
writeFileSync(new URL(`src/${dir}/images.js`, root), `/** Üretilmiş dosya: node tools/models/packs.mjs. Model dokuları: ilk istendiğinde çözülmeye başlar. */
import { picture } from '../core/crate.js';
${pics.map(n => `import ${n} from '../../assets/models/${n}.webp';`).join('\n')}
const BYTES = { ${pics.join(', ')} }, OPEN = {};
export const imageNames = Object.keys(BYTES);
/** -> { bitmap: ImageBitmap | null, ready: Promise }. Ten olduğu gibi doku olur: alttan başlar, belleğini yükleyen bırakır (rider.js). Tarayıcı dışında (testler) bitmap hep null'dır. */
export function image(name) {
  if (OPEN[name]) return OPEN[name]; const r = { bitmap: null, ready: null }; OPEN[name] = r; if (!BYTES[name] || typeof createImageBitmap === 'undefined' || typeof document === 'undefined') { r.ready = Promise.resolve(null); return r; }
  r.ready = picture(BYTES[name]).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(name === 'ten' && { imageOrientation: 'flipY' }) })).then(b => (r.bitmap = b), e => { console.warn('doku açılamadı:', name, e.message); return null; }); return r;
}
/** Çözülmüş resimleri (her biri 4 MB) bırakır; yeniden istenen baştan çözülür. Henüz çözülmekte olana dokunmaz. */
export function freeImages() { for (const k in OPEN) if (k !== 'ten' && OPEN[k].bitmap) { OPEN[k].bitmap.close(); delete OPEN[k]; } }
`); console.log(names.join(' '), '|', pics.join(' '));
