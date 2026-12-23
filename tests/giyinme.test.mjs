// Uzun işi karelere yaymak (core/slice.js) ve dükkânda adım adım giyinmek: sonuç, tek seferde kurulanla aynı olmalı
import test from 'node:test';
import assert from 'node:assert/strict';
import { WAIT, advance, finish } from '../src/core/slice.js';
import { createBike } from '../src/models/bike.js';
import { createRider } from '../src/models/rider.js';
import { DEFAULT_LOADOUT, PRO_LOADOUT } from '../src/data/catalog.js';

test('slice: süre dolunca durur, en az bir adım atar, bekleyen işte kareyi bırakır', () => {
  let t = 0; const now = () => t, log = []; function* job() { for (let i = 0; i < 5; i++) { t += 3; log.push(i); yield; } return 'bitti'; }
  let it = job(); assert.equal(advance(it, 7, now), false); assert.deepEqual(log, [0, 1, 2]); // 3, 6, 9: üçüncü adımda süre doldu
  assert.equal(advance(it, 0, now), false); assert.equal(log.length, 4, 'süre 0 olsa da bir adım'); assert.equal(advance(it, 1e9, now), true); assert.equal(advance(it, 1, now), true, 'biten iş bitmiş kalır');
  assert.equal(finish(job()), 'bitti');
  let n = 0; function* waits() { while (n < 3) { n++; yield WAIT; } } it = waits(); assert.equal(advance(it, 1e9, now), false); assert.equal(n, 1, 'beklerken aynı karede dönüp durmaz'); assert.equal(advance(it, 1e9, now), false); assert.equal(advance(it, 1e9, now), false); assert.equal(advance(it, 1e9, now), true);
});

/** Ağın tamamı: köşe konumları, malzeme numaraları ve üçgenler. */
const print = group => { let s = ''; group.traverse(m => { if (!m.isMesh) return; const g = m.geometry; let h = 0; for (const k of ['position', 'aMix', 'uv']) if (g.attributes[k]) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i += 7) h = Math.imul(h ^ (a[i] * 4096 | 0), 16777619); } for (let i = 0; i < g.index.count; i += 5) h = Math.imul(h ^ g.index.array[i], 16777619); s += `${m.name} ${g.index.count} ${g.attributes.position.count} ${h >>> 0}\n`; }); return s; };
const steps = it => { let n = 0; for (;;) { n++; if (it.next().done) return n; } };

for (const [name, make, looks] of [
  ['sürücü', (l, o) => createRider(l, { quality: { level: 'mid' }, ...o }), [DEFAULT_LOADOUT, PRO_LOADOUT, { ...PRO_LOADOUT, helmet: 'he_karbon', armor: 'ar_zirh', pants: 'pt_sort' }]],
  ['bisiklet', (l, o) => createBike(l, { quality: { level: 'mid' }, ...o }), [DEFAULT_LOADOUT, PRO_LOADOUT, { ...DEFAULT_LOADOUT, bike: 'ida', brakes: 'br_pro', tires: 'ti_tan' }]],
]) test(`${name}: adım adım giyinmek tek seferde kurmakla aynı ağı verir; eskisi son adıma kadar yerinde durur, yarım kalan iz bırakmaz`, () => {
  const [a, b, c] = looks, whole = l => { const x = make(l), s = print(x.group); x.dispose(); return s; }, r = make(a, { lazy: true });
  assert.equal(r.group.children.length, 0, 'lazy: kurulunca boş'); const n = steps(r.dressing(a)); assert.ok(n > 5, `${n} adım`); assert.equal(print(r.group), whole(a));
  const before = print(r.group), it = r.dressing(b); for (let i = 0; i < 4; i++) it.next(); assert.equal(print(r.group), before, 'yarıdayken eski görünüm durur'); it.return(); // hızlı dokunuş: b bırakılır, c seçilir
  finish(r.dressing(c)); assert.equal(print(r.group), whole(c)); finish(r.dressing(b)); assert.equal(print(r.group), whole(b)); assert.equal(steps(r.dressing(b)), 1, 'aynı donanım yeniden kurulmaz'); r.dispose();
});
