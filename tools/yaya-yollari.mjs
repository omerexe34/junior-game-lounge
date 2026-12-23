// Kasabalıların yürüdüğü yollar: node --import ./tools/node-assets.mjs tools/yaya-yollari.mjs  → src/world/town-walks.js
// Yollar gerçek çarpışmayla aranır ve hep aynı çıkar; açılışta yeniden aranmasın diye hazır tabloda durur. Sokak, duvar ya da uğrak noktaları
// (town-routes.js WALKS) değişince yeniden çalıştırın: tests/town.test.mjs tabloyu denetler.
import { writeFileSync } from 'node:fs'; import { buildHeadless } from '../dev/town-headless.mjs'; import { createKit } from '../src/world/kit.js'; import { findWalks } from '../src/world/town-routes.js';
const { ground } = buildHeadless(createKit), list = findWalks(ground);
writeFileSync(new URL('../src/world/town-walks.js', import.meta.url), `/** Üretilir: tools/yaya-yollari.mjs. Yol başına köşeler: x, z, x, z... (m). */\nexport const WALK_POINTS = [\n${list.map(p => `  [${p.map(q => q.x + ',' + q.z).join(',')}],`).join('\n')}\n];\n`);
console.log(list.length + ' yol, ' + list.reduce((n, p) => n + p.length, 0) + ' köşe');
