/** Üretilmiş dosya: node tools/models/packs.mjs. Model paketleri; ilk istendiğinde açılır. */
import { Pack } from './pack.js';
import firtina from '../../assets/models/firtina.bin';
const BYTES = { firtina }, OPEN = {};
/** Paket yoksa boş paket döner: eksik parça uyarıyla atlanır, oyun çalışmayı sürdürür. */
export const pack = name => OPEN[name] || (OPEN[name] = BYTES[name] ? new Pack(BYTES[name]) : { mats: [], meta: {}, parts: {}, has: () => false, get: () => null });
export const packNames = Object.keys(BYTES);
