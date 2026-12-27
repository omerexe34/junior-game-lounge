/**
 * Takım yuvaları (sözleşme: docs/MODELLER.md, "Sürücü"). Her modül: { pack (adı ya da kendi kurduğu paket), box: [x, y, g, y] resminin takım atlasındaki karesi (0..1, sol alt) ya da null,
 * parts(item, g) -> [[parça, alt?]...], mats(item, g) -> { malzeme: palet kaydı }, paint?(c2d, item, W, H, meta, g) }. g: bütün kuşanımın katalog kayıtları.
 */
import aksiyon from './aksiyon.js';
import ayak from './ayak.js';
import { boyun, canta, corap } from './canta.js';
import diz from './diz.js';
import eldiven from './eldiven.js';
import gozluk from './gozluk.js';
import kask from './kask.js';
import kaskb from './kaskb.js';
import kaskc from './kaskc.js';
import koruma from './koruma.js';
import pantolon from './pantolon.js';
import ten from './ten.js';
export const SLOTS = { ten, pantolon, kask, kaskb, kaskc, gozluk, koruma, ayak, diz, eldiven, aksiyon, canta, boyun, corap };
