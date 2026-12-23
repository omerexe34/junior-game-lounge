import test from 'node:test'; import assert from 'node:assert/strict';
import { num, tl, upper, dist, clock } from '../src/ui/dom.js'; import { hasPicture } from '../src/ui/thumbs.js'; import { DIZGI } from '../src/ui/kartlar.js'; import { ICON_NAMES, iconSVG } from '../src/ui/icons.js'; import { ITEMS, byId } from '../src/data/catalog.js';
test('sayı, para, süre ve uzaklık Türkçe yazılır', () => { assert.equal(num(12480), '12.480'); assert.match(tl(1500), /^1\.500\s?₺$/); assert.equal(upper('liman içi'), 'LİMAN İÇİ'); assert.equal(clock(67), '1:07,0'); assert.equal(clock(59.97), '1:00,0'); assert.equal(clock(59.94), '0:59,9'); assert.match(dist(72), /^72\s?m$/); assert.match(dist(1500), /^1,5\s?km$/); });
test('her ürünün kart resmi dizgide var, yalnız "takmıyorum" seçeneklerinin yok', () => {
  for (const i of ITEMS) assert.equal(hasPicture(i.id), i.style !== 'none' || i.slot === 'helmet', i.id); const ids = Object.values(DIZGI).flatMap(g => g.ids); assert.equal(new Set(ids).size, ids.length); for (const id of ids) assert.ok(byId[id], `kataloğda olmayan resim ${id} (node tools/models/kart.mjs)`);
  for (const g in DIZGI) { const { bytes: b, ids } = DIZGI[g], at = b.indexOf(0x2a), w = b[at + 1] | (b[at + 2] & 63) << 8; assert.equal(String.fromCharCode(...b.slice(8, 12)), 'WEBP'); assert.ok(b.length > 4000 * ids.length / 2, `${g} dizgisi boş görünüyor`); void w; }
});
test('simgeler eksiksiz çizilir', () => { for (const n of ICON_NAMES) assert.doesNotMatch(iconSVG(n), /undefined|NaN/, n); });
