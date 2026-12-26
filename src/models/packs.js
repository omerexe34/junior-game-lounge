/** Üretilmiş dosya: node tools/models/packs.mjs. Model paketleri; ilk istendiğinde açılır. */
import { fromBase64 } from './inflate.js';
import { Pack } from './pack.js';
import ayak from '../../assets/models/ayak.bin';
import brakes from '../../assets/models/brakes.bin';
import cakal from '../../assets/models/cakal.bin';
import cockpit from '../../assets/models/cockpit.bin';
import devran from '../../assets/models/devran.bin';
import disk from '../../assets/models/disk.bin';
import diz from '../../assets/models/diz.bin';
import drive from '../../assets/models/drive.bin';
import eldiven from '../../assets/models/eldiven.bin';
import firtina from '../../assets/models/firtina.bin';
import forks from '../../assets/models/forks.bin';
import forks_dar from '../../assets/models/forks_dar.bin';
import forks_rokko from '../../assets/models/forks_rokko.bin';
import forks_rox from '../../assets/models/forks_rox.bin';
import forma from '../../assets/models/forma.bin';
import fren_magma from '../../assets/models/fren_magma.bin';
import fren_shimada from '../../assets/models/fren_shimada.bin';
import govde from '../../assets/models/govde.bin';
import gozluk from '../../assets/models/gozluk.bin';
import ida from '../../assets/models/ida.bin';
import kackar from '../../assets/models/kackar.bin';
import kartal from '../../assets/models/kartal.bin';
import kasirga from '../../assets/models/kasirga.bin';
import kask from '../../assets/models/kask.bin';
import kaskb from '../../assets/models/kaskb.bin';
import kaskc from '../../assets/models/kaskc.bin';
import keci from '../../assets/models/keci.bin';
import koruma from '../../assets/models/koruma.bin';
import marti from '../../assets/models/marti.bin';
import pantolon from '../../assets/models/pantolon.bin';
import poyraz from '../../assets/models/poyraz.bin';
import sahin from '../../assets/models/sahin.bin';
import shocks from '../../assets/models/shocks.bin';
import shocks_nordin from '../../assets/models/shocks_nordin.bin';
import shocks_rokko from '../../assets/models/shocks_rokko.bin';
import shocks_rox from '../../assets/models/shocks_rox.bin';
import taklaci from '../../assets/models/taklaci.bin';
import telsiz from '../../assets/models/telsiz.bin';
import yoruk from '../../assets/models/yoruk.bin';
const BYTES = { ayak, brakes, cakal, cockpit, devran, disk, diz, drive, eldiven, firtina, forks, forks_dar, forks_rokko, forks_rox, forma, fren_magma, fren_shimada, govde, gozluk, ida, kackar, kartal, kasirga, kask, kaskb, kaskc, keci, koruma, marti, pantolon, poyraz, sahin, shocks, shocks_nordin, shocks_rokko, shocks_rox, taklaci, telsiz, yoruk }, OPEN = {};
/** Paket yoksa boş paket döner: eksik parça uyarıyla atlanır, oyun çalışmayı sürdürür. */
export const pack = name => OPEN[name] || (OPEN[name] = BYTES[name] ? new Pack(fromBase64(BYTES[name])) : { mats: [], meta: {}, parts: {}, has: () => false, get: () => null, alt: () => null });
export const packNames = Object.keys(BYTES);
/** Çözülmüş ara veriyi bırakır (dükkândan çıkınca); paket yeniden istenirse baştan çözülür. */
export function freePacks() { for (const k in OPEN) OPEN[k].free?.(); }
