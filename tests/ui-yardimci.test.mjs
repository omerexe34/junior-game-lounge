import test from 'node:test'; import assert from 'node:assert/strict';
import { hasPicture } from '../src/ui/thumbs.js'; import { DIZGI } from '../src/ui/kartlar.js'; import { ICON_NAMES, iconSVG } from '../src/ui/icons.js'; import { FACTORY, ITEMS, byId, choices } from '../src/data/catalog.js'; import { pictureOf } from '../src/models/bike-kit.js';
test('her ürünün kart resmi dizgide var; boyanın kartı rengidir, fabrika parçasının resmi bisikletin taşıdığı modeldir', () => {
  const want = new Set(ITEMS.filter(i => !/^paint/.test(i.slot) && i.id !== FACTORY[i.slot] && (i.style !== 'none' || i.slot === 'helmet')).map(i => i.id)), ids = Object.values(DIZGI).flatMap(g => g.ids);
  for (const b of ITEMS) if (b.slot === 'bike') for (const s in FACTORY) if (!/^paint/.test(s) && choices(b, s).length > 1) want.add(pictureOf(byId[FACTORY[s]], b));
  for (const id of want) assert.ok(hasPicture(id), `resmi yok: ${id} (node tools/models/kart.mjs)`); assert.equal(new Set(ids).size, ids.length); for (const id of ids) assert.ok(want.has(id), `kimsenin göstermediği resim: ${id} (node tools/models/kart.mjs)`);
  for (const g in DIZGI) { const { bytes: b, ids, len } = DIZGI[g]; let at = 0; assert.equal(len.length, ids.length); for (const n of len) { assert.equal(String.fromCharCode(...b.slice(at + 8, at + 12)), 'WEBP', `${g} ${at}`); at += +n; } assert.equal(at, b.length); assert.ok(b.length > 1000 * ids.length, `${g} dizgisi boş görünüyor`); }
});
test('simgeler eksiksiz çizilir', () => { for (const n of ICON_NAMES) assert.doesNotMatch(iconSVG(n), /undefined|NaN/, n); });
