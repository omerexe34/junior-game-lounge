/** Bisiklet ekleri (numara, çamurluk, yük, lamba, zil, çıkartma) ile sürücünün çantası, boyunluğu ve çorabı: tek çizim, bütçe, kayıt ve oda uyumu. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, ITEMS, PRO_LOADOUT, SLOTS, byId, deriveStats, withBike, worn } from '../src/data/catalog.js'; import { EXTRAS, EXTRA_DEFAULTS, EXTRA_SLOTS } from '../src/data/ek.js';
import { createBike } from '../src/models/bike.js'; import { ROOM } from '../src/models/builder.js'; import { createRider } from '../src/models/rider.js'; import { loadoutOf, wearOf } from '../src/net/wear.js'; import { repairSave } from '../src/game/store.js'; import { gather, wash } from '../src/game/mud.js';
const bikes = ITEMS.filter(i => i.slot === 'bike'), of = slot => EXTRAS.filter(i => i.slot === slot), KITS = ['yu_tup', 'yu_kafes', 'yu_matara', 'yu_sele'].map((carry, i) => ({ carry, plate: 'pl_mx_alev', fender: 'fe_set', light: 'is_dev', bell: i % 2 ? 'ze_can' : 'ze_ordek', sticker: 'et_bomba' }));

test('her ek dolu takılıyken bisiklet tek çizimdir, paleti taşmaz, üçgeni bütçededir', () => {
  const warn = console.warn, said = []; console.warn = (...a) => said.push(a.join(' '));
  for (const [i, { id }] of bikes.entries()) for (const [level, most] of [['high', 106500], ['low', 31500]]) {
    const b = createBike({ ...DEFAULT_LOADOUT, bike: id, brakes: 'br_pro', tires: 'ti_dh', ...KITS[i % KITS.length] }, { quality: { level }, game: true }), g = b.group.children[0].geometry;
    assert.equal(b.group.children.length, 1); assert.ok(b.mats.length <= ROOM, `${id} ${b.mats.length} malzeme`); assert.ok(b.tris <= most, `${id} ${level} ${b.tris}`); assert.ok(g.attributes.position.array.every(Number.isFinite), id); b.dispose();
  }
  console.warn = warn; assert.deepEqual(said, []);
});
test('ekler takılıp çıkarılır: ağ eski hâline döner', () => {
  const quality = { level: 'low' }, b = createBike(DEFAULT_LOADOUT, { quality, game: true }), n = b.tris; for (const s of EXTRA_SLOTS.filter(s => s.group === 'ek')) for (const i of of(s.id)) { b.apply({ ...DEFAULT_LOADOUT, [s.id]: i.id }); if (i.model && s.id !== 'sticker') assert.ok(b.tris > n - 1500 && b.tris !== n, i.id); }
  b.apply(DEFAULT_LOADOUT); assert.equal(b.tris, n); b.dispose();
});
test('sürücünün her çantası, boyunluğu ve çorabı kurulur; çizim sayısı artmaz, sayı geçerlidir', () => {
  const quality = { level: 'low' }, make = l => { const r = createRider({ ...DEFAULT_LOADOUT, pants: 'pt_sort', ...l }, { quality, game: true, own: true }), m = []; r.group.traverse(o => o.isMesh && m.push(o)); for (const o of m) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite)); const s = { draws: m.length, tris: r.tris }; r.dispose(); return s; }, base = make({});
  for (const i of [...of('bag'), ...of('neck'), ...of('socks')]) { const s = make({ [i.slot]: i.id }); assert.equal(s.draws, base.draws, i.id); assert.ok(s.tris - base.tris <= 1800, `${i.id} ${s.tris - base.tris}`); }
  const all = make({ bag: 'cn_sirt', neck: 'bo_karbon', armor: 'ar_gogus', socks: 'co_blok' }); assert.equal(all.draws, base.draws);
});
test('eski kayıtta bu yuvalar yoktur: boş başlar, bisiklet değişince ekler sürücüde kalır', () => {
  const l = { ...DEFAULT_LOADOUT }; for (const { id } of EXTRA_SLOTS) delete l[id]; const d = repairSave({ v: 1, loadout: l }); for (const { id } of EXTRA_SLOTS) assert.equal(worn(d.loadout, id).id, EXTRA_DEFAULTS[id], id);
  for (const [slot, id] of Object.entries(EXTRA_DEFAULTS)) { assert.equal(byId[id].price, 0); assert.equal(PRO_LOADOUT[slot], id); } const m = withBike({ ...DEFAULT_LOADOUT, plate: 'pl_mini', bag: 'cn_bel' }, 'kaya'); assert.equal(m.plate, 'pl_mini'); assert.equal(m.bag, 'cn_bel');
});
test('oda: en uzun kuşanım sunucunun sınırındadır (64 parça, 40 harf, 1200 bayt); eski sürümün tanımı boş yuvayla açılır', () => {
  const l = {}; for (const { id } of SLOTS) l[id] = ITEMS.filter(i => i.slot === id).map(i => i.id).sort((a, b) => b.length - a.length)[0]; const w = wearOf({ loadout: l }); assert.ok(Object.keys(w).length <= 64); assert.ok(JSON.stringify(w).length <= 1200, String(JSON.stringify(w).length)); for (const v of Object.values(w)) assert.match(v, /^[\w#.:-]{1,40}$/);
  const old = loadoutOf({ bike: 'kaya', bag: 'yarinki_canta' }); for (const { id } of EXTRA_SLOTS) assert.equal(old[id], EXTRA_DEFAULTS[id]);
});
test('boyunluk korur, çamurluk sıçrayan çamuru azaltır, lastiği temiz tutmaz', () => {
  assert.ok(deriveStats({ ...DEFAULT_LOADOUT, neck: 'bo_siyah' }).guard > deriveStats(DEFAULT_LOADOUT).guard); const run = keep => { wash(); let m; for (let i = 0; i < 3000; i++) m = gather(1 / 30, 9, 'dirt', true, 1, 0, keep); const r = [m.x, m.y, m.z]; wash(); return r; };
  const a = run(), b = run(byId.fe_set.keep); assert.equal(a[0], b[0]); assert.ok(b[1] < a[1] * 0.5 && b[2] < a[2] * 0.5);
});
