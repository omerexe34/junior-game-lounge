/** Üretilmiş dosya: node tools/models/packs.mjs. Model dokuları: ilk istendiğinde çözülmeye başlar. */
import dh_n from '../../assets/models/dh_n.webp';
import jean_n from '../../assets/models/jean_n.webp';
import kisa_n from '../../assets/models/kisa_n.webp';
import sort_n from '../../assets/models/sort_n.webp';
import ten from '../../assets/models/ten.webp';
import uzun_n from '../../assets/models/uzun_n.webp';
const BYTES = { dh_n, jean_n, kisa_n, sort_n, ten, uzun_n }, OPEN = {};
/** -> { bitmap: ImageBitmap | null, ready: Promise }. Tarayıcı dışında (testler) bitmap hep null'dır. */
export const imageNames = Object.keys(BYTES);
export function image(name) {
  if (OPEN[name]) return OPEN[name]; const r = { bitmap: null, ready: null }; OPEN[name] = r; if (!BYTES[name] || typeof createImageBitmap === 'undefined' || typeof document === 'undefined') { r.ready = Promise.resolve(null); return r; }
  r.ready = createImageBitmap(new Blob([BYTES[name]], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(b => (r.bitmap = b), e => { console.warn('doku açılamadı:', name, e.message); return null; }); return r;
}
