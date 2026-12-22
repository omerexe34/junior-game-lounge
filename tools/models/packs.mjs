// assets/models içindeki paketlerin (.bin) ve dokuların (.webp) içe aktarma listesini yazar: src/models2/packs.js, images.js (yeni dosya eklenince çalıştır)
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
const root = new URL('../../', import.meta.url), dir = existsSync(new URL('src/models2/pack.js', root)) ? 'models2' : 'models', all = readdirSync(new URL('assets/models/', root)).sort(), of = e => all.filter(f => f.endsWith(e)).map(f => f.slice(0, -e.length)), names = of('.bin'), pics = of('.webp');
writeFileSync(new URL(`src/${dir}/packs.js`, root), `/** Üretilmiş dosya: node tools/models/packs.mjs. Model paketleri; ilk istendiğinde açılır. */
import { Pack } from './pack.js';
${names.map(n => `import ${n} from '../../assets/models/${n}.bin';`).join('\n')}
const BYTES = { ${names.join(', ')} }, OPEN = {};
/** Paket yazısı (base64) -> bayt. Yeni tarayıcıda yerleşik çözücü kullanılır. */
const bytes = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), r = new Uint8Array(b.length); for (let i = 0; i < r.length; i++) r[i] = b.charCodeAt(i); return r; };
/** Paket yoksa boş paket döner: eksik parça uyarıyla atlanır, oyun çalışmayı sürdürür. */
export const pack = name => OPEN[name] || (OPEN[name] = BYTES[name] ? new Pack(bytes(BYTES[name])) : { mats: [], meta: {}, parts: {}, has: () => false, get: () => null, alt: () => null });
export const packNames = Object.keys(BYTES);
`);
writeFileSync(new URL(`src/${dir}/images.js`, root), `/** Üretilmiş dosya: node tools/models/packs.mjs. Model dokuları: ilk istendiğinde çözülmeye başlar. */
${pics.map(n => `import ${n} from '../../assets/models/${n}.webp';`).join('\n')}
const BYTES = { ${pics.join(', ')} }, OPEN = {};
/** -> { bitmap: ImageBitmap | null, ready: Promise }. Tarayıcı dışında (testler) bitmap hep null'dır. */
export const imageNames = Object.keys(BYTES);
export function image(name) {
  if (OPEN[name]) return OPEN[name]; const r = { bitmap: null, ready: null }; OPEN[name] = r; if (!BYTES[name] || typeof createImageBitmap === 'undefined' || typeof document === 'undefined') { r.ready = Promise.resolve(null); return r; }
  r.ready = createImageBitmap(new Blob([BYTES[name]], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(b => (r.bitmap = b), e => { console.warn('doku açılamadı:', name, e.message); return null; }); return r;
}
`); console.log(names.join(' '), '|', pics.join(' '));
