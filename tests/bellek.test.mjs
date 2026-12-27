// Bellek: ekran kartına yüklenen verinin ana bellekteki kopyası bırakılır (core/release.js). Bırakılanın sonradan gerekmediği burada, bütün telefon dünyası üstünde denenir.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Pile, drop, once, onceTexture, onceAll } from '../src/core/release.js';
import { Ground } from '../src/core/ground.js';
import { Batch } from '../src/world/batch.js';
import { createMaterials } from '../src/world/materials.js';
import { buildTerrain } from '../src/world/terrain.js';
import { createKit } from '../src/world/kit.js';
import { pickTiles } from '../src/world/lod-tiles.js';
import { Swarm, PIECE } from '../src/world/swarm.js';
import * as town from '../src/world/town.js';
import * as mountain from '../src/world/mountain.js';

const warned = async f => { const old = console.warn, list = []; console.warn = (...a) => list.push(a.join(' ')); try { await f(); } finally { console.warn = old; } return list; };
/** three'nin yükleyicisinin yaptığı: tamponu karta kopyalar, sonra haber verir (WebGLAttributes, WebGLTextures). */
const upload = o => (o.isTexture ? o.onUpdate?.(o) : o.onUploadCallback());
const attributes = g => [g.index, ...Object.values(g.attributes)].filter(a => a && !a.isInterleavedBufferAttribute);

test('sayı kutusu: büyür, tam boyda verir, boşalınca belleği hemen bırakır', () => {
  const p = new Pile(Float32Array); p.put([1, 2, 3]); const o = p.add(5000); p.a[o] = 9; p.add(1); assert.equal(o, 3); assert.equal(p.n, 5004); assert.ok(p.a.length > p.n); assert.deepEqual([...p.all.subarray(0, 4)], [1, 2, 3, 9]);
  const inner = p.a, a = p.take(); assert.equal(a.length, 5004); assert.equal(a.byteLength, a.buffer.byteLength, 'fazla yer kalmaz'); assert.equal(inner.length, 0); assert.equal(p.n, 0);
  const q = new Pile(Uint16Array); q.put([1]); const b = q.a; q.free(); assert.equal(b.buffer.byteLength, 0);
  const whole = new Float32Array(8), part = whole.subarray(0, 4); drop(part); assert.equal(whole.length, 8, 'paylaşılan tampona dokunulmaz'); drop(null);
});

test('duran geometri: yüklenince three onu her karede dolaşmaz, çizim yine bulur; silinirken öznitelikler geri görünür', async () => {
  const g = new THREE.BoxGeometry(), names = Object.keys(g.attributes), upload3 = () => { for (const k in g.attributes) upload(g.attributes[k]); upload(g.index); }; once(g); once(g); let left = null; g.addEventListener('dispose', () => { left = Object.keys(g.attributes); }); // three'nin kendi silicisi de sonradan eklenir
  upload3(); assert.deepEqual(Object.keys(g.attributes), names, 'dolaşma bitmeden kapanmaz'); await null; assert.deepEqual(Object.keys(g.attributes), []); for (const k of names) assert.ok(g.attributes[k].isBufferAttribute, k); g.dispose(); assert.deepEqual(left, names);
  const m = new THREE.BoxGeometry(); m.setAttribute('akan', new THREE.BufferAttribute(new Float32Array(72), 3).setUsage(THREE.DynamicDrawUsage)); once(m); attributes(m).forEach(a => a.usage === THREE.StaticDrawUsage && upload(a)); await null; assert.equal(Object.keys(m.attributes).length, 4, 'değişeni olan ağ hep dolaşılır');
});

test('geometri: yüklenince durağan öznitelikler boşalır, değişenler ve sınırlar kalır', async () => {
  const g = new THREE.BoxGeometry(2, 2, 2), live = new THREE.BufferAttribute(new Float32Array(72), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('akan', live); once(g);
  const n = g.attributes.position.count; assert.ok(attributes(g).every(a => a.array.length), 'yüklenmeden silinmez'); attributes(g).forEach(upload);
  assert.equal(g.attributes.position.array.length, 0); assert.equal(g.index.array.length, 0); assert.equal(g.attributes.position.count, n, 'çizim adedi kalır'); assert.equal(live.array.length, 72); assert.ok(Math.abs(g.boundingSphere.radius - Math.sqrt(3)) < 1e-6);
  const v = g.attributes.position.version, w = await warned(() => { g.attributes.position.needsUpdate = true; live.needsUpdate = true; }); assert.equal(w.length, 1, 'yeniden yükleme isteği yutulur ve söylenir'); assert.equal(g.attributes.position.version, v); assert.equal(live.version, 1);
});

test('doku: yüklenince veri, resim ya da tuval bırakılır, ölçü kalır', async () => {
  const data = new Uint8Array(64), t = onceTexture(new THREE.DataTexture(data, 4, 4)); t.needsUpdate = true; upload(t); assert.equal(data.length, 0); assert.deepEqual([t.image.width, t.image.height, t.image.data], [4, 4, null]); upload(t); assert.equal((await warned(() => { t.needsUpdate = true; })).length, 1);
  let closed = 0; const b = onceTexture(new THREE.Texture({ width: 8, height: 2, close() { closed++; } })); upload(b); assert.equal(closed, 1); assert.equal(b.image.width, 8);
  const cv = { width: 32, height: 16, getContext() {} }, c = onceTexture(new THREE.Texture(cv)); upload(c); assert.deepEqual([cv.width, cv.height, c.image.width], [0, 0, 32]);
});

test('eşya sürüsü: listesi büyüyünce de çizilir, köşe sırası bırakılmaz', () => {
  const sw = new Swarm(), box = new THREE.BoxGeometry(), n = box.attributes.position.count, B = { p: [...box.attributes.position.array], n: [...box.attributes.normal.array], c: new Array(n * 3).fill(1), f: new Array(n * 4).fill(0), u: [...box.attributes.uv.array], i: [...box.index.array] };
  const t = sw.type([{ from: 0, buf: B }], 900); for (let i = 0; i < 5000; i++) sw.add(t, new THREE.Matrix4().makeTranslation(i % 100 - 50, 0, -10 - Math.floor(i / 100))); sw.finish({ name: 'deneme', material: new THREE.MeshBasicMaterial() });
  const g = sw.mesh.geometry, c = new THREE.PerspectiveCamera(120, 2, 0.1, 900), cap = sw.mesh.userData.list.cap; c.position.set(0, 2, 40); c.updateMatrixWorld(); onceAll([sw.mesh]); attributes(g).forEach(upload); // ilk çizim: köşeler karta gider
  sw.update(c); assert.ok(sw.mesh.userData.list.cap > cap, 'liste büyüdü'); assert.equal(g.attributes.position.array.length, PIECE * 3); assert.equal(g.attributes.normal.array.length, PIECE * 12); // büyüyen ağ baştan yüklenir: veri yerinde değilse kasabanın bütün eşyası kaybolur
});

test('telefon dünyası: her şey yüklenip bırakıldıktan sonra zemin, çarpışma ve ayrıntı seçimi aynen çalışır', async () => {
  const quality = { level: 'mid', foliage: 0.65 }, scene = new THREE.Scene(), ground = new Ground(), plans = [mountain.plan(), town.plan()], mats = createMaterials(quality), land = buildTerrain({ scene, ground, mats, plans, quality });
  const batch = new Batch(80), kit = createKit({ scene, batch, ground, quality: { ...quality, shadows: true }, mats }), ctx = { scene, batch, ground, quality, mats, kit, plans }; town.build(ctx); const b = mountain.build(ctx); await Promise.all([land.ready, b.ready, batch.flush(scene, mats, quality).ready, kit.flush()]);
  onceAll([...scene.children]); const list = new Set(); scene.traverse(o => { if (o.geometry) attributes(o.geometry).forEach(a => list.add(a)); });
  const eyes = [[160, 58, -20], [40, 20, 30], [-60, 6, 10], [420, 170, 60], [300, 120, 200]], cams = eyes.map(([x, y, z]) => { const c = new THREE.PerspectiveCamera(60, 2, 0.1, 900); c.position.set(x, y, z); c.lookAt(x - 40, y - 12, z + 9); c.updateMatrixWorld(); return c; });
  /** Her bakışta çizilecek karo aralıkları ve eşya sayıları; zeminde sık bir örnekleme. */
  const look = () => cams.map(c => { pickTiles(scene, c); kit.update(0.016, { camera: c, player: { pos: c.position } }); batch.lod.update(c.position); land.lod.update(c.position); let s = 0; scene.traverse(o => { const T = o.userData.tiles; if (T && o.isMesh) for (let k = 0; k < T.n; k++) s += T.c[k]; else if (o.isMesh && o.visible) s += o.geometry.instanceCount === Infinity ? 0 : o.geometry.instanceCount || 0; }); return s; });
  const feel = () => { const r = [], o = {}; for (let x = -100; x < 460; x += 17) for (let z = -120; z < 260; z += 19) { const y = ground.height(x, z, 400); ground.collide(x, z, 0.5, y + 0.3, y + 1.8, o); r.push(+y.toFixed(4), o.hit ? 1 : 0); } return r; };
  look(); const tiles = look(), floor = feel(), kept = new Map([...list].map(a => [a, a.array.length])), before = [...list].reduce((s, a) => s + a.array.byteLength, 0);
  const w = await warned(() => { for (const a of list) upload(a); assert.deepEqual(look(), tiles); assert.deepEqual(feel(), floor); look(); }); assert.deepEqual(w, [], 'bırakılan veriyi yeniden isteyen var');
  let after = 0; for (const a of list) { after += a.array.byteLength; assert.equal(a.array.length, a.usage === THREE.StaticDrawUsage ? 0 : kept.get(a)); }
  assert.ok(tiles.every(n => n > 1000), 'çizim ' + tiles); assert.ok(before > 15e6 && after < 1.5e6, `ağ belleği ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
});
