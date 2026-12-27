// Arayüz denemelerinin dünyası: gerçek kasabanın ve dağın verisi (hatlar, transferler, meydanlar, tek teker yolları, duraklar), tarayıcısız kurulup JSON olarak yazılır.
// node --import ./tools/node-assets.mjs dev/ui-dunya.mjs   (dev/ui-tour.mjs kendisi çağırır)
import { makeWorld } from '../tests/feel-world.mjs';
const { world: w } = makeWorld(), plain = {}; for (const k of ['spawn', 'places', 'transfers', 'races', 'scoreZones', 'miles', 'deliveries', 'simit', 'zones', 'shuttleStops']) plain[k] = w[k];
process.stdout.write(JSON.stringify(plain, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
