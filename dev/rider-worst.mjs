// node dev/rider-worst.mjs : donanım biçimleri içinde en kötü üçgen ve çizim sayısı (parça parça tırmanarak)
import { createRider } from '../src/models/rider.js';
import { ITEMS, PRO_LOADOUT } from '../src/data/catalog.js';
const SLOTS = ['helmet', 'goggles', 'armor', 'jersey', 'pants', 'pads', 'gloves', 'shoes'], seen = new Set();
const kinds = slot => ITEMS.filter(i => { const k = [slot, i.style, i.sleeve].join(); return i.slot === slot && !seen.has(k) && seen.add(k); }).map(i => i.id);
const options = SLOTS.map(kinds);
for (const lod of [0, 1]) {
  let best = { tris: 0 }, loadout = { ...PRO_LOADOUT };
  for (let pass = 0; pass < 2; pass++) SLOTS.forEach((slot, i) => {
    for (const id of options[i]) {
      const t = { ...loadout, [slot]: id }, r = createRider(t, { lod });
      if (r.tris > best.tris) { best = { tris: r.tris, calls: r.drawCalls, t }; loadout = t; }
      r.dispose();
    }
  });
  console.log(`lod${lod}`, best.tris, 'üçgen', best.calls, 'çizim', JSON.stringify(best.t));
}
