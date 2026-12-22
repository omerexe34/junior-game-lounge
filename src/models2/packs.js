/** Üretilmiş dosya: node tools/models/packs.mjs. Model paketleri; ilk istendiğinde açılır. */
import { Pack } from './pack.js';
import ayak from '../../assets/models/ayak.bin';
import brakes from '../../assets/models/brakes.bin';
import cakal from '../../assets/models/cakal.bin';
import drive from '../../assets/models/drive.bin';
import eldiven from '../../assets/models/eldiven.bin';
import firtina from '../../assets/models/firtina.bin';
import forks from '../../assets/models/forks.bin';
import forma from '../../assets/models/forma.bin';
import govde from '../../assets/models/govde.bin';
import gozluk from '../../assets/models/gozluk.bin';
import ida from '../../assets/models/ida.bin';
import kackar from '../../assets/models/kackar.bin';
import kask from '../../assets/models/kask.bin';
import keci from '../../assets/models/keci.bin';
import pantolon from '../../assets/models/pantolon.bin';
import poyraz from '../../assets/models/poyraz.bin';
import shocks from '../../assets/models/shocks.bin';
import taklaci from '../../assets/models/taklaci.bin';
const BYTES = { ayak, brakes, cakal, drive, eldiven, firtina, forks, forma, govde, gozluk, ida, kackar, kask, keci, pantolon, poyraz, shocks, taklaci }, OPEN = {};
/** Paket yoksa boş paket döner: eksik parça uyarıyla atlanır, oyun çalışmayı sürdürür. */
export const pack = name => OPEN[name] || (OPEN[name] = BYTES[name] ? new Pack(BYTES[name]) : { mats: [], meta: {}, parts: {}, has: () => false, get: () => null, alt: () => null });
export const packNames = Object.keys(BYTES);
