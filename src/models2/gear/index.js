/**
 * Takım yuvaları (sözleşme: docs/MODELLER.md, "Sürücü"). Her modül: { pack, box: [x, y, g, y] resminin takım atlasındaki karesi (0..1, sol alt) ya da null,
 * parts(item, g) -> [[parça, alt?]...], mats(item, g) -> { malzeme: palet kaydı }, paint?(c2d, item, W, H, meta, g) }. g: bütün kuşanımın katalog kayıtları.
 */
import pantolon from './pantolon.js';
import ten from './ten.js';
export const SLOTS = { ten, pantolon };
