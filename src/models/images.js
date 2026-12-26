/** Üretilmiş dosya: node tools/models/packs.mjs. Model dokuları: ilk istendiğinde çözülmeye başlar. */
import { picture } from '../core/crate.js';
import dh_n from '../../assets/models/dh_n.webp';
import jean_n from '../../assets/models/jean_n.webp';
import kisa_n from '../../assets/models/kisa_n.webp';
import sort_n from '../../assets/models/sort_n.webp';
import ten from '../../assets/models/ten.webp';
import uzun_n from '../../assets/models/uzun_n.webp';
const BYTES = { dh_n, jean_n, kisa_n, sort_n, ten, uzun_n }, OPEN = {};
export const imageNames = Object.keys(BYTES);
/** -> { bitmap: ImageBitmap | null, ready: Promise }. Ten olduğu gibi doku olur: alttan başlar, belleğini yükleyen bırakır (rider.js). Tarayıcı dışında (testler) bitmap hep null'dır. */
export function image(name) {
  if (OPEN[name]) return OPEN[name]; const r = { bitmap: null, ready: null }; OPEN[name] = r; if (!BYTES[name] || typeof createImageBitmap === 'undefined' || typeof document === 'undefined') { r.ready = Promise.resolve(null); return r; }
  r.ready = picture(BYTES[name]).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(name === 'ten' && { imageOrientation: 'flipY' }) })).then(b => (r.bitmap = b), e => { console.warn('doku açılamadı:', name, e.message); return null; }); return r;
}
/** Çözülmüş resimleri (her biri 4 MB) bırakır; yeniden istenen baştan çözülür. Henüz çözülmekte olana dokunmaz. */
export function freeImages() { for (const k in OPEN) if (k !== 'ten' && OPEN[k].bitmap) { OPEN[k].bitmap.close(); delete OPEN[k]; } }
