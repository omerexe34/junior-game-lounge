/** Bisiklet ekleri (numara, çamurluk, yük, lamba, zil, çıkartma) ile sürücünün çantası, boyunluğu ve çorabı: tek çizim, bütçe, kayıt ve oda uyumu. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, ITEMS, PRO_LOADOUT, SLOTS, byId, deriveStats, withBike, worn } from '../src/data/catalog.js'; import { EXTRAS, EXTRA_DEFAULTS, EXTRA_SLOTS } from '../src/data/ek.js';
import { createBike } from '../src/models/bike.js'; import { ROOM } from '../src/models/builder.js'; import { createRider } from '../src/models/rider.js'; import { loadoutOf, wearOf } from '../src/net/wear.js'; import { repairSave } from '../src/game/store.js'; import { gather, wash } from '../src/game/mud.js'; import { Vector3 } from 'three'; import { SCALE } from '../src/models/builder.js'; import { createHeadlamp } from '../src/models/headlamp.js'; import { LAMP } from '../src/models/ek-kit.js'; import { bare } from '../src/models/gear/diz.js'; import { KITS as SETS, kitOf } from '../src/data/takim.js';
const bikes = ITEMS.filter(i => i.slot === 'bike'), of = slot => EXTRAS.filter(i => i.slot === slot), KITS = ['yu_tup', 'yu_kafes', 'yu_matara', 'yu_sele'].map((carry, i) => ({ carry, plate: 'pl_mx_alev', fender: 'fe_set', light: 'is_dev', bell: i % 2 ? 'ze_can' : 'ze_ordek', sticker: 'et_bomba' }));

test('her ek dolu takılıyken bisiklet tek çizimdir, paleti taşmaz, üçgeni bütçededir', () => {
  const warn = console.warn, said = []; console.warn = (...a) => said.push(a.join(' '));
  for (const [i, { id }] of bikes.entries()) for (const [level, most, extra] of [['high', 104000, 5500], ['low', 31500, 1400]]) {
    const plain = createBike({ ...DEFAULT_LOADOUT, bike: id, brakes: 'br_pro', tires: 'ti_dh' }, { quality: { level }, game: true }), n = plain.tris; plain.dispose(); /* çıplak bisikletin sınırı bike.test.mjs'tedir, burada eklerin payı ölçülür */
    const b = createBike({ ...DEFAULT_LOADOUT, bike: id, brakes: 'br_pro', tires: 'ti_dh', ...KITS[i % KITS.length] }, { quality: { level }, game: true }), g = b.group.children[0].geometry;
    assert.equal(b.group.children.length, 1); assert.ok(b.mats.length <= ROOM, `${id} ${b.mats.length} malzeme`); assert.ok(n <= most && b.tris - n <= extra, `${id} ${level} ${n} + ${b.tris - n}`); assert.ok(g.attributes.position.array.every(Number.isFinite), id); b.dispose();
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

/** Bir yuvanın üçgenlerinden örnek noktalar, araç çerçevesinde: [{ p, mat, bone }]. */
function dots(b, slot) {
  const g = b.group.children[0].geometry, { position: P, aMix: M } = g.attributes, I = g.index.array, parts = g.userData.parts, out = [], at = i => { const k = M.array[i * 4 + 2]; return new Vector3().fromArray(P.array, i * 4).multiplyScalar(SCALE / 32767).applyMatrix4(b.bones[k > 199 ? 0 : k]); };
  for (let t = 0, q = 0; t < g.userData.main; t += 3) { while (parts[q + 1]?.[1] <= t) q++; if (parts[q][0] !== slot) continue; const v = [0, 1, 2].map(e => at(I[t + e])), mat = b.mats[M.array[I[t] * 4]], bone = M.array[I[t] * 4 + 2]; for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) out.push({ p: new Vector3().addScaledVector(v[0], x).addScaledVector(v[1], y).addScaledVector(v[2], z), mat, bone }); }
  return out;
}
test('arka çamurluk 19 bisiklette, süspansiyonun her yerinde lastiğe değmez; sele çantası ve seleyle iç içe geçmez', () => {
  for (const bike of bikes) {
    const b = createBike({ ...DEFAULT_LOADOUT, bike: bike.id, fender: 'fe_set', carry: 'yu_sele' }, { quality: { level: 'low' }, game: true }), R = bike.geo.wheelRr || bike.geo.wheelR;
    for (const compR of bike.geo.shock ? [0, 0.25, 0.5, 0.75, 1] : [0]) {
      b.update({ compF: 0, compR }); const ax = b.points.axleR, far = p => Math.hypot(p.y - ax.y, p.z - ax.z) - R, rear = dots(b, 'fender').filter(d => d.p.z < 0 && d.mat === 'camurluk'), near = [...dots(b, 'carry'), ...dots(b, 'saddle')]; assert.ok(rear.length > 50, bike.id);
      const low = Math.min(...rear.map(d => far(d.p))); assert.ok(low > 0.002, `${bike.id} ${compR}: çamurluk lastikte, ${(low * 1000).toFixed(0)} mm`);
      let gap = 9; for (const a of rear) for (const c of near) gap = Math.min(gap, a.p.distanceTo(c.p)); assert.ok(gap > 0.004, `${bike.id} ${compR}: sele ya da çanta çamurlukta, ${(gap * 1000).toFixed(0)} mm`);
    } b.dispose();
  }
});
test('lastik kayışında pompa ve levye çizilir: takım rulosundan zengindir', () => { for (const level of ['high', 'low']) { const n = id => { const b = createBike({ ...DEFAULT_LOADOUT, carry: id }, { quality: { level }, game: true }), t = b.tris; b.dispose(); return t; }; assert.ok(n('yu_tup') >= n('yu_rulo') + (level === 'low' ? 8 : 40), level); } });
test('satın alınan lamba gece kendi gözlerinde parlar: göz sayısı kadar ışık, hepsi yola düz bakar', () => {
  const env = { nightFactor: 1, setBeam() {} }, b = createBike(DEFAULT_LOADOUT, { quality: { level: 'mid' }, game: true }), h = createHeadlamp(b), lit = () => { b.update({ compF: 0 }); h.update(env); const P = h.far.geometry.attributes.position, C = h.far.geometry.attributes.color, s = new Set(); for (let i = 0; i < P.count; i++) if (C.getX(i) > 0.9 && C.getZ(i) > 0.8 && P.getZ(i) > 0) s.add(P.getX(i).toFixed(4) + P.getY(i).toFixed(4)); return { n: s.size, g: h.far.geometry }; }, base = lit().g;
  for (const i of of('light').filter(i => i.model)) { b.apply({ ...DEFAULT_LOADOUT, light: i.id }); const { g } = lit(); assert.notEqual(g, base, i.id); const lens = dots(b, 'light').filter(d => d.p.z > 0 && d.mat === 'fener'), P = g.attributes.position; for (const [x, y] of LAMP[i.model].eyes) { let hit = 0; for (let k = 0; k < P.count; k++) if (Math.hypot(P.getX(k) - x, P.getY(k) - 0.036 - y) < 1e-4) hit++; assert.ok(hit >= 2, `${i.id} gözü karanlık`); } const front = Math.max(...lens.map(d => d.p.z)), glass = new Vector3(0, 0.036, Math.max(...Array.from({ length: P.count }, (_, k) => P.getZ(k)))).applyMatrix4(h.far.matrix).z; assert.ok(glass > front, `${i.id} ışığı gövdenin içinde kalıyor`); }
  b.apply(DEFAULT_LOADOUT); assert.equal(lit().g, base); h.dispose(); b.dispose();
});
test('dirseklik uzun kolun da üstünde görünür; tam zırhla takılmaz, altında kalan kumaş çizilmez', () => {
  const n = l => { const r = createRider({ ...DEFAULT_LOADOUT, ...l }, { quality: { level: 'mid' }, game: true, own: true }), t = r.tris; r.dispose(); return t; };
  for (const jersey of ['je_tisort', 'je_at_gumus', 'je_co_mavi']) assert.ok(n({ jersey, pads: 'pa_vk_mavi' }) > n({ jersey, pads: 'pa_sert' in byId ? 'pa_sert' : ITEMS.find(i => i.slot === 'pads' && i.style === 'hard' && !i.elbow).id }) + 300, jersey);
  assert.ok(bare(0.1, 1.2, 0) && !bare(0.405, 1.235, -0.01) && !bare(-0.405, 1.235, -0.01)); assert.equal(n({ armor: 'ar_zirh', jersey: 'je_at_gumus', pads: 'pa_vk_mavi' }), n({ armor: 'ar_zirh', jersey: 'je_at_gumus', pads: ITEMS.find(i => i.slot === 'pads' && i.style === 'hard' && !i.elbow).id }));
});
test('tam takımlar: her yuvadan bir ürün, hepsi satılıktır; giyilene en yakın takım önerilir', () => {
  for (const k of SETS) { assert.equal(new Set(k.map(i => byId[i].slot)).size, k.length); assert.ok(k.every(i => byId[i].price > 0)); } assert.equal(kitOf('go_gumus', { jersey: 'je_at_gumus' }), SETS[3]); assert.equal(kitOf('je_tisort'), undefined);
});
