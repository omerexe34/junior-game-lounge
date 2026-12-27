// Birlikte sürerken öteki sürücüler: uzak ağ (üçgen sınırı, kemikler, bozuk giysi) ve hattan akan durumdan duruş
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import { DEFAULT_LOADOUT, ITEMS } from '../src/data/catalog.js';
import { finish } from '../src/core/slice.js';
import { FAR_BONES } from '../src/models/lite-model.js';
import { TARGET, createFarRider, shelf } from '../src/models/far-model.js';
import { createBreakage } from '../src/game/kirik.js';
import { createOtherPose } from '../src/game/other-pose.js';
import { loadoutOf } from '../src/net/wear.js';

const flat = { height: () => 0, cover: () => 0, normal: (x, z, y, n) => { n.x = n.z = 0; n.y = 1; return n; }, collide: (x, z, r, lo, hi, o) => { if (o) o.hit = false; return o; } };
const view = o => ({ mode: 'ride', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 6, yaw: 0, pitch: 0, lean: 0, steer: 0, crouch: 0, manual: 0, trick: null, k: 0, spin: 0, compF: 0.2, compR: 0.2, air: false, pedal: true, brake: false, stairs: false, skid: false, still: false, speed: 6, fresh: false, hidden: false, ...o });
const gl = { getCurrentViewport: v => v.set(0, 0, 844, 390) }, cam = new PerspectiveCamera(); // lite-light.js aim'in okuduğu
const far = createFarRider({ quality: { level: 'mid' } });

test('uzaktaki sürücü her bisikletle 3000 üçgeni geçmez, kemikleri yerinde', () => {
  const bikes = ITEMS.filter(i => i.slot === 'bike').map(i => i.id), helmets = ITEMS.filter(i => i.slot === 'helmet').map(i => i.id);
  for (const [k, bike] of bikes.entries()) {
    finish(far.dressing(loadoutOf({ bike, helmet: helmets[k * 3 % helmets.length] }))); assert.ok(far.tris > 1500 && far.tris <= TARGET, `${bike} ${far.tris}`); far.tiny(true); far.mesh.onBeforeRender(gl, null, cam); assert.ok(far.mesh.geometry.drawRange.count <= 3000 && far.mesh.geometry.drawRange.count > 2400, `${bike} çok uzakta ${far.mesh.geometry.drawRange.count / 3}`); far.tiny(false); far.mesh.onBeforeRender(gl, null, cam); const { position: p, aSkin: s } = far.mesh.geometry.attributes, used = new Set(); let high = 0;
    for (let i = 0; i < s.count; i++) { assert.ok(s.getX(i) < FAR_BONES && s.getY(i) < FAR_BONES); used.add(s.getX(i)); high = Math.max(high, p.getY(i)); } assert.ok(used.has(3) && used.has(4) && high > 1.7 && high < 2, `${bike}: tekerler ya da baş eksik`);
  }
});

test('bilinmeyen giysi başlangıç donanımıyla çizilir', () => { finish(far.dressing(loadoutOf({ bike: 'uzaylı', helmet: 7, jersey: { id: 1 } }))); assert.ok(far.tris > 1500); });

test('duruş: teker yolu kadar döner, havada, harekette, yürürken, düşerken sayılar sağlam', () => {
  finish(far.dressing(loadoutOf({}))); const pose = createOtherPose({ ground: flat, deck: flat }), dt = 1 / 60, ok = () => { for (const M of [pose.vf, pose.body, ...far.bike.bones]) assert.ok(M.elements.every(Number.isFinite)); assert.ok(far.rider.rig.skeleton.boneMatrices.every(Number.isFinite)); }; pose.use(far); let z = 0;
  const run = (o, n, near) => { for (let i = 0; i < n; i++) { z += 6 * dt; const v = view({ z, ...o }); pose.place(v, dt, near, 'marti'); pose.pose(v, dt, near, true); ok(); } };
  run({}, 60, true); run({ air: true, y: 1.5, vy: 2, trick: 'barspin', k: 1, spin: 2, pedal: false }, 30, true); for (const g of [-1, 1]) { run({ air: true, y: 1.5, trick: 'whip', k: 1, spin: g * 1.5, pedal: false }, 40, true); const P = far.bike.points; assert.ok((P.axleR.x - P.axleF.x) * g > 0.7, `whip arkası ${g}: ${P.axleR.x.toFixed(2)}`); run({}, 60, true); assert.ok(Math.abs(P.axleR.x - P.axleF.x) < 0.02, 'whip sonrası düz'); } run({ stairs: true, crouch: 0.5 }, 30, false); assert.ok(Math.abs(pose.vf.elements[14] - z) < 0.05);
  run({ mode: 'crash', lean: 1.2, speed: 3 }, 60, true); assert.ok(pose.doll); assert.ok(pose.at.y > -0.2 && pose.at.y < 2); { far.place(pose.vf, pose.body, false, pose.at); const b = far.mesh.boundingSphere; assert.ok(b.containsPoint(pose.at) && Math.abs(b.center.z - z) < 6, 'düşen sürücü görüş dışında sanılıyor'); } run({ mode: 'walk', speed: 0 }, 20, true); assert.ok(!pose.doll && !pose.bikeless); pose.reset(); run({ mode: 'walk', speed: 0 }, 2, false); assert.ok(pose.bikeless); run({}, 5, false);
});

test('tek teker: ön kalkıkken arka teker yerde kalır, yakında da uzakta da', () => {
  finish(far.dressing(loadoutOf({}))); const pose = createOtherPose({ ground: flat, deck: flat }), dt = 1 / 60; pose.use(far); const at = p => p.y * pose.vf.elements[5] + p.z * pose.vf.elements[9] + pose.vf.elements[13]; let z = 0;
  const rear = (near, o) => { pose.reset(); for (let i = 0; i < 60; i++) { z += 6 * dt; pose.place(view({ z, ...o }), dt, near, 'marti'); } const { axleR, axleF } = far.bike.points; return [at(axleR), at(axleF)]; };
  for (const near of [false, true]) for (const pitch of [0.42, 0.85]) { const [r0] = rear(near, {}), y = -far.bike.points.axleR.z * Math.sin(pitch), [r, f] = rear(near, { pitch, manual: 1, y }); assert.ok(Math.abs(r - r0) < 0.06, `arka teker ${r - r0}`); assert.ok(f - r > 0.35, `ön teker ${f - r}`); }
});
test('ön tekerin üstünde: hattan yalnız burnun açısı gelir, ön teker yerde kalır, arka havada; düz sürüşte ve yokuşta karışmaz', () => {
  finish(far.dressing(loadoutOf({}))); const pose = createOtherPose({ ground: flat, deck: flat }), dt = 1 / 60; pose.use(far); const at = p => p.y * pose.vf.elements[5] + p.z * pose.vf.elements[9] + pose.vf.elements[13]; let z = 0;
  const both = (near, o) => { pose.reset(); for (let i = 0; i < 60; i++) { z += 6 * dt; const v = view({ z, ...o }); pose.place(v, dt, near, 'marti'); pose.pose(v, dt, near, true); } const { axleR, axleF } = far.bike.points; return [at(axleR), at(axleF)]; };
  for (const near of [false, true]) for (const pitch of [-0.4, -0.76]) { const [, f0] = both(near, {}); assert.ok(!pose.rp.nose); const y = far.bike.points.axleF.z * Math.sin(-pitch), [r, f] = both(near, { pitch, y }); assert.ok(Math.abs(f - f0) < 0.075, `ön teker ${f - f0}`); assert.ok(r - f > 0.3, `arka teker ${r - f}`); assert.ok(pose.rp.nose > 0.9); }
});

test('ad levhaları birbirinin üstüne binmez, kalabalıkta yalnız öndekilerin adı yazılır', async () => {
  const g = new Proxy({}, { get: (o, k) => (k === 'measureText' ? s => ({ width: s.length * 16 }) : o[k] ?? (() => {})), set: (o, k, v) => { o[k] = v; return true; } }), had = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => g }) }; const { createTags } = await import('../src/game/other-tags.js'), { Scene } = await import('three');
  try {
    const tags = createTags(new Scene(), 15), cam = new PerspectiveCamera(60, 844 / 390, 0.1, 900); cam.updateMatrixWorld(); const box = tags.mesh.geometry.attributes.aBox.array;
    for (const n of [2, 4, 15]) {
      const all = Array.from({ length: n }, (_, i) => { tags.name(i, i, 'Rider' + (10000 + i)); return { i, s: i, x: 0.2 * (i % 3), y: 0, z: -8 - i * 2, d: 8 + i * 2, a: 1, call: i < 3 ? i : -1, near: false }; }); for (let f = 0; f < 90; f++) { tags.begin(); all.forEach(tags.add); tags.end(1 / 60, cam, 844, 390); }
      const N = tags.mesh.geometry.instanceCount, R = Array.from({ length: N }, (_, i) => box.slice(i * 4, i * 4 + 4)); assert.equal(N, n + Math.min(n, 3)); for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) { const [a, b, c, d] = R[i], [x, y, w, h] = R[j]; assert.ok(Math.abs(a - x) >= c + w - 1e-4 || Math.abs(b - y) >= d + h - 3e-3, `${n} kişide ${i} ile ${j} üst üste`); }
      assert.equal(R.filter(r => r[2] > 0.05).length, Math.min(n, 8));
    }
  } finally { globalThis.document = had; }
});

test('gözden uzaklaşan ya da kaybolan düşmüş sürücü savrulan beden yerini bırakır', () => {
  finish(far.dressing(loadoutOf({}))); const pose = createOtherPose({ ground: flat, deck: flat }), v = view({}); pose.use(far); const fall = () => { v.mode = 'ride'; for (let i = 0; i < 5; i++) { pose.place(v, 1 / 60, true, 'marti'); pose.pose(v, 1 / 60, true, true); } v.mode = 'crash'; for (let i = 0; i < 5; i++) { pose.place(v, 1 / 60, true, 'marti'); pose.pose(v, 1 / 60, true, true); } assert.ok(pose.doll); };
  fall(); pose.away(); assert.ok(!pose.doll); fall(); pose.reset(true); assert.ok(pose.doll); pose.reset(); assert.ok(!pose.doll);
});

test('yeni gelen, giysisi hazırlanana dek başlangıç donanımıyla görünür; ortak ağ kimseyle birlikte silinmez', () => {
  const plain = createFarRider({ quality: { level: 'mid' } }); finish(plain.dressing(DEFAULT_LOADOUT)); const base = plain.mesh.geometry, a = createFarRider({ quality: { level: 'mid' }, plain }), b = createFarRider({ quality: { level: 'mid' }, plain }); let gone = 0; base.addEventListener('dispose', () => gone++);
  a.stand(); b.stand(); assert.ok(a.dressed && a.mesh.geometry === base && b.mesh.geometry === base); assert.equal(a.bike.spec.R, plain.bike.spec.R); const it = a.dressing(loadoutOf({ bike: 'cakal' })), small = a.bike.spec; let n = 0; while (n++ < 40) it.next(); assert.ok(a.mesh.geometry === base && a.bike.spec === small, 'yarıda kemikler değişti'); finish(it); assert.ok(a.mesh.geometry !== base && a.bike.spec !== small);
  finish(b.dressing(loadoutOf({}))); assert.ok(b.mesh.geometry === base); a.tiny(true); b.stand(); plain.tiny(false); b.tiny(true); b.mesh.onBeforeRender(gl, null, cam); assert.ok(base.drawRange.start > 0); plain.mesh.onBeforeRender(gl, null, cam); assert.equal(base.drawRange.start, 0); a.stand(); b.dispose(); assert.equal(gone, 0);
});

test('iki sürücü aynı anda kurulur: tezgâh sırayla kullanılır, kimsenin giysisi ötekine geçmez', () => {
  const A = { ...DEFAULT_LOADOUT, bike: 'kartal', jersey: 'je_siyah' }, B = { ...DEFAULT_LOADOUT, bike: 'ida', jersey: 'je_begonvil' }, make = () => createFarRider({ quality: { level: 'mid' } }), sum = f => { let s = ''; for (const [k, a] of Object.entries(f.mesh.geometry.attributes)) { let h = 0; for (let i = 0; i < a.array.length; i++) h = Math.imul(h ^ (a.array[i] * 1000 | 0), 16777619); s += k + h; } return s; };
  const a = make(), b = make(); finish(a.dressing(A)); finish(b.dressing(B)); const want = [sum(a), sum(b)]; shelf.clear(); const c = make(), d = make(), L = [c.dressing(A), d.dressing(B)], left = new Set([0, 1]); while (left.size) for (const i of left) if (L[i].next().done) left.delete(i); assert.deepEqual([sum(c), sum(d)], want); shelf.clear();
  const e = make().dressing(A), f = make().dressing(B); for (let i = 0; i < 6; i++) e.next(); f.next(); e.return(); finish(f); // yarıda bırakılan tezgâhı bırakır
});

test('arkadaşın kazasında bisikleti dağılır, kalkınca bütündür; ayar kapalıyken dağılmaz', () => {
  finish(far.dressing(loadoutOf({}))); const wreck = createBreakage({ ground: flat, few: true }), wrecks = { on: true, list: [wreck] }, pose = createOtherPose({ ground: flat, deck: flat, wrecks }), dt = 1 / 60; pose.use(far);
  const run = (o, n) => { for (let i = 0; i < n; i++) { const v = view(o); pose.place(v, dt, true, 'marti'); pose.pose(v, dt, true, true); } }, crash = { mode: 'crash', k: (2 | 0 << 2) / 15, crouch: 6 / 15, y: 0.5 };
  run({}, 5); run(crash, 40); assert.equal(wreck.grade, 2); assert.equal(wreck.seed ?? 6, 6); assert.ok(wreck.busy && wreck.lead.name === 'wheelF' && wreck.pieces.some(p => p.on)); for (const b of far.bike.bones) assert.ok(b.elements.every(Number.isFinite));
  run({}, 2); assert.ok(!wreck.busy && wreck.grade === 0 && far.bike.hurt.wheelF === 0); run({ mode: 'crash', k: 0, crouch: 0 }, 5); assert.equal(wreck.grade, 0, 'eski sürüm sıfır yollar, kırılmaz'); run({}, 2); wrecks.on = false; run(crash, 5); assert.equal(wreck.grade, 0); pose.reset?.();
});

test('aynı giysi ikinci kez kurulmaz, giyen varken silinmez', () => {
  shelf.clear(); const l = { ...DEFAULT_LOADOUT, bike: 'kartal' }, make = () => createFarRider({ quality: { level: 'mid' } }), a = make(), b = make(); let n = 0; for (const it = a.dressing(l); !it.next().done;) n++; assert.ok(b.ready(l)); let m = 0; for (const it = b.dressing(l); !it.next().done;) m++; assert.ok(m < n / 3, `${m} adım, ilki ${n}`); assert.equal(a.mesh.geometry, b.mesh.geometry); assert.notEqual(a.rider, b.rider); assert.notEqual(a.bike, b.bike);
  let gone = 0; a.mesh.geometry.addEventListener('dispose', () => gone++); const [s] = shelf.values(); assert.equal(s.n, 2); b.dispose(); assert.equal(s.n, 1); const c = make(), hold = c.dressing(l, () => true); for (let i = 0; i < 200; i++) hold.next(); assert.ok(!c.dressed); hold.return(); assert.equal(s.n, 1); finish(c.dressing(l)); assert.equal(s.n, 2); assert.equal(gone, 0);
});

test('kalabalık: çizilen kişi sayılıdır, en yakınlardır; en yakın birkaçı dışında herkes tek ağda; görünmeyen yazılmaz, yerler önceden kurulur', async () => {
  const g = new Proxy({}, { get: (o, k) => (k === 'measureText' ? s => ({ width: s.length * 16 }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : o[k] ?? (() => {})), set: (o, k, v) => { o[k] = v; return true; } }), had = { document: globalThis.document, innerWidth: globalThis.innerWidth, innerHeight: globalThis.innerHeight, addEventListener: globalThis.addEventListener };
  const { createTags } = await import('../src/game/other-tags.js'), { createOthers } = await import('../src/game/others.js'), { Scene } = await import('three'); void createTags; Object.assign(globalThis, { innerWidth: 844, innerHeight: 390, addEventListener() {}, document: { createElement: () => ({ getContext: () => g }) } });
  try {
    const scene = new Scene(), camera = new PerspectiveCamera(60, 844 / 390, 0.1, 900), riders = new Map(), ears = [], bus = { on: (n, f) => ears.push(f), emit: () => ears.forEach(f => f({})) }, quality = { level: 'low' }, O = createOthers({ scene, camera, quality, bus, ground: flat, view: {}, renderer: { compileAsync: async () => {}, initTexture() {} }, net: { room: { code: 'A' }, seats: 25, riders }, player: { mode: 'ride', speed: 6, pos: { x: 0, y: 0, z: 60 } } }); camera.position.set(0, 2, 0); camera.updateMatrixWorld();
    delete globalThis.document; const rider = (s, z) => ({ s, id: 'k' + s, name: 'K' + s, wear: {}, look: '{}', call: -1, talks: false, track: { n: 1, shown: 1, view: view({ x: s % 5 - 2, z }) } }); for (let i = 0; i < 400 && !O.ready; i++) { O.update(1 / 60, false); await new Promise(r => setTimeout(r)); } riders.set(1, rider(1, -10)); bus.emit('net'); for (let i = 0; i < 400 && !O.ready; i++) { O.update(1 / 60, false); await new Promise(r => setTimeout(r)); } assert.ok(O.ready);
    const kin = () => O.list.filter(q => q.own?.far.mesh.visible), bikes = ITEMS.filter(i => i.slot === 'bike').map(i => i.id), run = n => { for (let i = 0; i < n; i++) O.update(1 / 60, false); }, ids = L => L.map(q => q.r.s).sort((a, b) => a - b);
    for (let s = 2; s <= 24; s++) riders.set(s, { ...rider(s, -6 - s * 2), wear: { bike: bikes[s % bikes.length] }, look: 'g' + s % bikes.length }); bus.emit('net'); run(1500); assert.equal(O.list.length, 24); assert.equal(O.marks.length, 24); assert.deepEqual(ids(kin()).slice(0, 5), [1, 2, 3, 4, 5]); assert.ok(kin().length <= 7); assert.equal(O.crowd.count, 24 - kin().length); assert.ok(O.owns.every(o => o.done || !o.q)); // en yakın beşi kendi ağıyla (alan iki sıra geç bırakır), kalanlar ortak ağda
    const tris = kin().reduce((a, q) => { q.own.far.mesh.onBeforeRender(gl, null, cam); return a + q.own.far.mesh.geometry.drawRange.count / 3; }, O.crowd.tris); assert.ok(tris < 2 * 2000 + 5 * 1000 + 19 * 760, `${tris} üçgen`); assert.ok(O.crowd.meshes.filter(m => m.visible).length <= 8 && O.crowd.map.image.data.every(Number.isFinite));
    for (const r of riders.values()) r.track.view.z = r.s <= 14 ? -90 - r.s : -6 - r.s; run(60); assert.equal(O.crowd.count + kin().length, 10, 'görüş sınırının ötesindeki çizildi'); for (const r of riders.values()) r.track.view.z = 20 + r.s; run(30); assert.equal(O.crowd.count + kin().length, 0, 'arkada kalan çizildi');
    for (const r of riders.values()) r.track.view.z = -6 - r.s * 2; run(30); const r = riders.get(16), q = O.list.find(q => q.r === r), tone = [...q.tones]; riders.delete(16); bus.emit('net'); run(1); assert.equal(O.list.length, 23); riders.set(16, r); bus.emit('net'); run(1); assert.equal(O.list.length, 24); assert.deepEqual([...O.list.find(q => q.r === r).tones], tone);
    riders.clear(); bus.emit('net'); run(2); assert.ok(!O.list.length && !O.crowd.meshes.some(m => m.visible) && O.owns.every(o => !o.q)); for (let s = 1; s <= 24; s++) riders.set(s, rider(s, -6 - s * 2)); bus.emit('net'); run(1); assert.equal(O.list.length, 2, 'yirmi dört kişi tek kareye yığıldı'); run(11); assert.equal(O.list.length, 24, 'yerler hazırken yirmi dört kişi beşte bir saniyede yerindedir'); run(10); assert.equal(O.crowd.count + kin().length, 24);
  } finally { Object.assign(globalThis, had); }
});

test('kalabalıkta ad hücreleri paylaşılır: önce iğne, sonra adı; doku her karede yeniden yollanmaz', async () => {
  const g = new Proxy({}, { get: (o, k) => (k === 'measureText' ? s => ({ width: s.length * 16 }) : o[k] ?? (() => {})), set: (o, k, v) => { o[k] = v; return true; } }), had = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => g }) }; const { createTags } = await import('../src/game/other-tags.js'), { Scene } = await import('three');
  try {
    const tags = createTags(new Scene(), 26), cam = new PerspectiveCamera(60, 844 / 390, 0.1, 900), box = tags.mesh.geometry.attributes.aBox.array; cam.updateMatrixWorld(); const L = Array.from({ length: 24 }, (_, i) => { tags.name(i, i % 16, 'Rider' + (10000 + i)); return { i, s: i % 16, x: 0, y: 0, z: -8 - i, d: 8 + i, a: 1, call: -1, near: false }; });
    const run = (n, near) => { let ups = 0; for (let f = 0; f < n; f++) { const v0 = tags.tex.version; tags.begin(); for (const o of L) { o.d = near(o.i); tags.add(o); } tags.end(1 / 60, cam, 844, 390); if (tags.tex.version !== v0) ups++; } return ups; }, wide = () => Array.from({ length: tags.mesh.geometry.instanceCount }, (_, i) => box[i * 4 + 2]).filter(w => w > 0.05).length;
    const ups = run(60, i => 8 + i); assert.ok(ups > 0 && ups <= 3, `yirmi dört ad dokuyu ${ups} kez yolladı`); assert.equal(tags.mesh.geometry.instanceCount, 24); assert.equal(wide(), 5); assert.ok(run(60, i => 40 - i) <= 3); assert.equal(wide(), 5, 'öne geçenlerin adı yazılmadı'); assert.equal(run(120, i => 40 - i), 0);
  } finally { globalThis.document = had; }
});

test('kalabalığın ortak ağı: iki sade düzey, renkler kişinin; her donanımdan sonlu renk çıkar', async () => {
  const { FORMS, SHAPES, createFarCrowd, shapeOf, toner, tonesOf } = await import('../src/models/far-crowd.js'), { CROWD } = await import('../src/models/lite-model.js'), one = createFarRider({ quality: { level: 'mid' }, toneOf: toner() }); finish(one.dressing(DEFAULT_LOADOUT)); const geo = one.mesh.geometry, L = geo.userData.levels, used = new Set(), { aSurf } = geo.attributes; assert.equal(L.length, 4); assert.ok(L[2] / 3 <= 800 && L[3] / 3 <= 400 && L[3] / 3 > 200, L.join());
  let at = L[0] + L[1]; for (let i = at; i < at + L[2]; i++) used.add(Math.round(aSurf.getZ(geo.index.getX(i)) * 255)); assert.ok([1, 3, 5, 7, 9, 11].every(k => used.has(k)) && Math.max(...used) < CROWD.tones, [...used].join()); // kadro, çatal, kask, forma, pantolon, ayakkabı kişinin renginde
  for (const i of ITEMS) { const t = tonesOf({ ...DEFAULT_LOADOUT, [i.slot]: i.id }); assert.ok(t.length === CROWD.tones * 4 && t.every(v => v >= 0 && v <= 1), i.id); } const C = createFarCrowd({ quality: { level: 'mid' }, seats: 4 }); C.start(0, geo); assert.ok(C.has(0) && !C.has(2)); C.begin(); const { Matrix4 } = await import('three'), m = new Matrix4(), b = new Float32Array(FAR_BONES * 12); for (let i = 0; i < 6; i++) C.put(b, tonesOf(DEFAULT_LOADOUT), m, m, false, 1, 0, i % 2); C.end(); assert.equal(C.count, 4); assert.deepEqual(C.meshes.map(m => m.geometry.instanceCount), [2, 0, 0, 0, 0, 2, 0, 0]); C.dispose(); assert.equal(C.meshes.length, SHAPES.length + FORMS);
  for (const [bike, helmet, k] of [['marti', 'he_transit', 0], ['kaya', 'he_bere', 1], ['devran', 'he_ff', 2], ['taklaci', 'he_yarim', 3], ['kasirga', 'he_dh', 4], ['ida', 'he_yarim', 4]]) assert.equal(shapeOf({ ...DEFAULT_LOADOUT, bike, helmet }), k, bike);
});

/** createOthers düz zeminde, tarayıcısız: ortam, sürücüler, kare. */
async function yard(level, n, run) {
  const g = new Proxy({}, { get: (o, k) => (k === 'measureText' ? s => ({ width: s.length * 16 }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : o[k] ?? (() => {})), set: (o, k, v) => { o[k] = v; return true; } }), had = { document: globalThis.document, innerWidth: globalThis.innerWidth, innerHeight: globalThis.innerHeight, addEventListener: globalThis.addEventListener };
  const { createOthers } = await import('../src/game/others.js'), { Scene } = await import('three'); Object.assign(globalThis, { innerWidth: 844, innerHeight: 390, addEventListener() {}, document: { createElement: () => ({ getContext: () => g }) } });
  try {
    const riders = new Map(), ears = [], bus = { on: (n, f) => ears.push(f), emit: () => ears.forEach(f => f({})) }, V = {}, camera = new PerspectiveCamera(60, 844 / 390, 0.1, 900), P = { mode: 'ride', speed: 6, pos: { x: 0, y: 0, z: 60 } }, O = createOthers({ scene: new Scene(), camera, quality: { level }, bus, ground: flat, view: V, renderer: { compileAsync: async () => {}, initTexture() {} }, net: { room: { code: 'A' }, seats: 25, riders }, player: P }); camera.position.set(0, 2, 0); camera.updateMatrixWorld(); delete globalThis.document;
    const bikes = ITEMS.filter(i => i.slot === 'bike').map(i => i.id), frames = (k, f, dt = 1 / 60) => { for (let i = 0; i < k; i++) { f?.(i); O.update(dt, false); } }; for (let i = 0; i < 400 && !O.ready; i++) { O.update(1 / 60, false); await new Promise(r => setTimeout(r)); } for (let i = 0; i < 4000 && O.busy; i++) { O.update(1 / 60, false); if (i % 8 === 0) await new Promise(r => setTimeout(r)); }
    for (let s = 1; s <= n; s++) riders.set(s, { s, id: 'k' + s, name: 'K' + s, wear: { bike: bikes[(s * 5) % bikes.length] }, look: 'g' + s, call: -1, talks: false, track: { n: 1, shown: 1, view: view({ x: (s % 5 - 2) * 1.4, z: -4.5 - Math.floor(s / 5) * 2 }) } }); bus.emit('net'); await run({ O, riders, V, P, frames, bus });
  } finally { Object.assign(globalThis, had); }
}

test('arkadaş odasında herkes kendi bisikletiyledir, başkasınınkiyle hiç görünmez; yer değiştirirken de değişmez', async () => {
  for (const level of ['low', 'mid']) await yard(level, 11, async ({ O, riders, frames }) => {
    let wrong = 0; const look = () => { if (O.crowd.count) wrong++; }; frames(20 * 60, () => look()); assert.ok(O.list.every(q => q.own?.done && q.own.far.mesh.visible), 'kendi ağı olmayan arkadaş var'); assert.ok(wrong < 60 * 14, `${wrong} kare ortak ağla`); const mine = new Map(O.list.map(q => [q, q.own])); wrong = 0;
    frames(60 * 60, i => { const t = i / 60; for (const r of riders.values()) { const v = r.track.view; v.x = (r.s % 5 - 2) * 1.4 + Math.sin(t * 0.3 + r.s) * 0.8; v.z = -8 - Math.sin(t * (0.15 + r.s % 4 * 0.04) + r.s * 1.7) * 4; } look(); }); assert.equal(wrong, 0); assert.ok(O.list.every(q => mine.get(q) === q.own), 'ağ elden ele geçti');
  });
});

test('en yakındakilerin duruşu 144 Hz telefonda saniyede 72 kez, 60 Hz telefonda her karede; seyrek hesaplananın tekeri de her karede eşit döner', async () => {
  await yard('mid', 24, async ({ O, frames }) => {
    const many = new Map(), was = new Map(), big = new Map(); frames(300, null, 1 / 144); for (const q of O.list) { const f = q.pose.pose; q.pose.pose = (...a) => { many.set(q, (many.get(q) || 0) + 1); f(...a); }; }
    frames(288, () => { for (const q of O.list) { const n = q.flow.now[0], d = Math.abs(((n - (was.get(q) ?? n)) % 6.28319 + 9.42478) % 6.28319 - 3.14159); was.set(q, n); if (q.seen && q.blend >= 1) big.set(q, [...big.get(q) || [], d]); } }, 1 / 144); const L = O.list.filter(q => q.seen), rate = L.map(q => (many.get(q) || 0) / 2); assert.ok(rate.filter(v => v >= 70).length >= 3 && rate.every(v => v < 76), rate.join()); assert.ok(Math.min(...rate) >= 10, rate.join());
    for (const q of L) { const s = big.get(q).sort((a, b) => a - b), step = 6 / 0.36 / 144; assert.ok(s[s.length >> 1] > step * 0.8 && s[Math.floor(s.length * 0.95)] < step * 1.6, `teker ${s[Math.floor(s.length * 0.95)]}`); }
    many.clear(); frames(60, null, 1 / 60); assert.ok(O.list.filter(q => many.get(q) >= 58).length >= 3, [...many.values()].join());
  });
});

test('kareler yetişmeyince önce üçgen, uzun sürerse uzaktan dörder kişi azalır; gidip gelen kalabalık olmaz', async () => {
  await yard('low', 24, async ({ O, V, frames }) => {
    frames(20 * 60); const drawn = () => O.list.filter(q => q.on).length, log = []; let was = 0; assert.equal(drawn(), 24); frames(600 * 60, i => { V.lag = drawn() > 13 ? 1.45 : 1; if (O.tired !== was) { log.push([i / 60, O.tired, drawn()]); was = O.tired; } });
    assert.ok(log[0][0] > 1 && log[0][1] === 1 && log[1][0] > 15, 'tempo beklenmeden kişi azaldı'); assert.ok(log.length <= 12, `on dakikada ${log.length} değişim`); assert.ok(O.list.filter(q => q.on).every(q => q.place < 16), 'yakındaki kayboldu'); const back = log.filter((e, i) => i && e[1] < log[i - 1][1]).map(e => e[0]); for (let i = 2; i < back.length; i++) assert.ok(back[i] - back[i - 1] > 1.5 * (back[i - 1] - back[i - 2]), 'sabrı uzamıyor');
  });
});

test('sade düzeylerde kurulan lastiğin yüzü dışarı bakar: ters olsa tekerin içi görünür, göğü yansıtıp açık gri olurdu', async () => {
  const { BONE } = await import('../src/models/bike-spec.js'), far = createFarRider({ quality: { level: 'mid' }, toneOf: null }); finish(far.dressing(DEFAULT_LOADOUT)); const { index, attributes: { position: { array: p }, normal: { array: q }, aSkin } } = far.mesh.geometry, L = far.mesh.geometry.userData.levels; let n = 0, bad = 0;
  for (let i = L[0]; i < L[0] + L[1]; i += 3) { const [a, b, c] = [0, 1, 2].map(k => index.getX(i + k) * 3); if (![BONE.wheelF, BONE.wheelR].includes(aSkin.array[a / 3 * 4])) continue; const u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = [0, 0, 0]; for (const t of [a, b, c]) { const x = q[t / 3 * 2] / 32767, y = q[t / 3 * 2 + 1] / 32767, z = 1 - Math.abs(x) - Math.abs(y), f = Math.max(-z, 0); m[0] += x + (x >= 0 ? -f : f); m[1] += y + (y >= 0 ? -f : f); m[2] += z; } n++; if (g[0] * m[0] + g[1] * m[1] + g[2] * m[2] <= 0) bad++; } assert.ok(n >= 120 && bad < n * 0.05, `${bad}/${n}`);
});

test('ortak ağdaki çatal bisikletin gerçek boyasındadır: katalogdaki kaba renk değil', async () => {
  const { tonesOf } = await import('../src/models/far-crowd.js'), { ITEMS } = await import('../src/data/catalog.js'), { createBike } = await import('../src/models/bike.js');
  for (const { id } of ITEMS.filter(i => i.slot === 'bike')) { const l = { ...DEFAULT_LOADOUT, bike: id }, t = tonesOf(l), b = createBike(l, { lod: 1 }), k = b.mats.indexOf('lowers'), d = b.group.children[0].material.uniforms2.uPal.value.image.data; for (let j = 0; j < 3; j++) assert.ok(Math.abs(Math.sqrt(d[k * 4 + j]) - Math.sqrt(t[12 + j])) < 0.08, `${id}: ${d.slice(k * 4, k * 4 + 3)} / ${t.slice(12, 15)}`); }
});

test('bisiklete kemik eklenince uzaktaki ağlar da bilir: gölgelendiricide elle yazılmış kemik sayısı yok, sele kadroyla gider', async () => {
  const { BONE } = await import('../src/models/bike-spec.js'), { readFileSync } = await import('node:fs'), n = Object.keys(BONE).length; assert.equal(Math.max(...Object.values(BONE)) + 1, n);
  for (const f of ['lite-model', 'far-crowd', 'far-model']) assert.doesNotMatch(readFileSync(new URL(`../src/models/${f}.js`, import.meta.url), 'utf8'), /\b(i|bi) < \d|bone < \d/, f);
  const { liteCrowd } = await import('../src/models/lite-model.js'), { Lights, WORLD } = await import('../src/models/lite-light.js'); assert.match(liteCrowd(new Lights(WORLD, 0.9), null).vertexShader, new RegExp(`i < ${n * 3} \\?`));
});
