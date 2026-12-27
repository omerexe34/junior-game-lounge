// Pişmiş dünya (world/pismis.js, tools/pisir.mjs): kayıt → paket → açma → yükleme döngüsü tarayıcısız. Paketten kurulan dünya, hesaplananla aynı mı? Paket eksik, eski, bozuk ya da yavaşsa oyun dünyayı kendisi kuruyor mu?
import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { resolveObjectURL } from 'node:buffer'; import { deflateSync, inflateSync } from 'node:zlib'; import { build } from 'esbuild'; import { ROOT, workers } from '../tools/build.mjs'; import { decode, encode, pack, unpack } from '../src/core/paket.js'; import { how, wrap } from '../tools/pisir.mjs';
const tape = globalThis.__pisir = {}; // dünya kurulurken buraya da yazılır (pismis.js keep); içe aktarmadan önce konmalı
const THREE = await import('three'), { Ground, meshed } = await import('../src/core/ground.js'), { LEVELS } = await import('../src/core/quality.js'), { createWorld } = await import('../src/world/index.js'), { createLife } = await import('../src/world/life.js'), { regrow } = await import('../src/world/terrain-set.js'), { openBaked: shut } = await import('../src/world/pismis.js'); delete globalThis.__pisir;
/** Sayfadaki hâli: işçi kodu yazı olarak içinde. */
const { openBaked, readBaked } = await import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents: "export { openBaked } from './src/world/pismis.js'; export { readBaked } from './src/world/pismis-oku.js';", resolveDir: ROOT }, bundle: true, write: false, format: 'esm', logLevel: 'error', plugins: [workers(true)] })).outputFiles[0].text).toString('base64'));
const dice = (s => () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 1013904223 | 0) >>> 0) / 4294967296)(7);

test('sayı paketi: her tür, her yol, her kayıt boyu bit bit geri gelir; yuvarlanan sayı payını aşmaz', () => {
  const around = (a, o) => { const [h, b] = pack(a, o, u => deflateSync(u).length), [r, n] = unpack(JSON.parse(JSON.stringify(h)), b, 0); assert.equal(n, b.length); assert.equal(r.constructor, a.constructor); assert.equal(r.length, a.length); return r; };
  for (const T of [Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array]) for (const s of [1, 3, 4]) for (const o of [{}, { way: 1 }, { way: [0, 1] }, { way: 3 }, { f: -1, way: [0, 1] }, { f: 1024 }, { f: 1024, way: [0, 1] }, { way: 4, row: 20 }, { way: [0, 1, 4], row: 20, mix: 1 }, { way: [1, 4], row: 20, step: 3 }]) {
    const real = T === Float32Array || T === Float64Array, bits = T.BYTES_PER_ELEMENT * 8, byte = bits === 8; if (o.f > 0 && !real) continue; if ((o.row || o.step) && !byte || o.mix && s < 3 || o.step && T === Int8Array) continue;
    const a = T.from({ length: 1200 }, () => (real ? (dice() - 0.5) * 700 : T.name[0] === 'I' ? Math.floor((dice() - 0.5) * 2 ** Math.min(bits, 30)) : Math.floor(dice() * 2 ** Math.min(bits, 31)))); if (o.way === 3) a.copyWithin(600, 0, 600); a[0] = 0; if (byte) a[1] = T === Uint8Array ? 255 : 127;
    const r = around(a, { s, ...o }), e = o.f > 0 ? 0.501 / o.f + 1e-4 * (T === Float32Array) : o.step ? 1 : 0; for (let i = 0; i < a.length; i++) assert.ok(e ? Math.abs(r[i] - a[i]) <= e : Object.is(r[i], a[i]), `${T.name} ${s} ${JSON.stringify(o)} ${a[i]} ${r[i]}`); if (o.step) assert.deepEqual([r[0], r[1]], [0, 255]);
  }
  const I = new Uint16Array(3000); let top = 0; for (let i = 0; i < I.length; i++) I[i] = !top || dice() < 0.3 ? top++ : Math.floor(top * dice()); assert.deepEqual(around(I, { way: 2 }), I); assert.throws(() => pack(new Uint16Array(8), { step: 3 }), /yalnız baytta/);
});
test('ağaç: sayı, yazı, boş, sonsuz ve diziler yerine oturur; işlev ya da sınıf örneği sessizce kaybolmaz', () => {
  const t = { a: [1, 'x', null, Infinity, -Infinity, { b: new Float32Array([1.5, 2.25, -3]), c: new Uint8Array([1, 2, 255]) }], d: true, e: { f: [[0, 45], [1, 2]] }, bos: new Float32Array(0) }; assert.deepEqual(decode(encode(t)).tree, t); assert.ok(Number.isNaN(decode(encode({ y: NaN })).tree.y));
  for (const bad of [{ f() {} }, { m: new Map() }, { v: new THREE.Vector3() }]) assert.throws(() => encode(bad), /pakete giremez/);
});

const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), set: () => true, apply: () => any, construct: () => any }); // ekran kartı yok: çizim çağrıları boşa gider
const card = () => { const own = { capabilities: { getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, shadowMap: {}, compile() {} }; return new Proxy(own, { get: (o, k) => (k in o ? o[k] : any), set: (o, k, v) => { o[k] = v; return true; } }); };
const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? t => ({ width: t.length * 24 }) : () => {}), set: () => true }); // laf balonlarının yazı kalemi
const level = 'low', raise = async hot => { const scene = new THREE.Scene(), ground = new Ground(), world = await createWorld({ scene, ground, renderer: card(), quality: { level, ...LEVELS[level] }, baked: Promise.resolve(hot) }); await world.ready; globalThis.document = { createElement: () => ({ getContext: () => pen }) }; const street = new THREE.Scene(), life = createLife({ scene: street, world, ground, quality: { level, ...LEVELS[level] } }); delete globalThis.document; return { scene, ground, world, street, life }; };
const open = file => { const n = file.readUInt32LE(4), { parts } = JSON.parse(file.subarray(8, 8 + n)); return Object.fromEntries(Object.entries(parts).map(([k, [at, size, raw]]) => { const u = inflateSync(file.subarray(8 + n + at, 8 + n + at + size)); assert.equal(u.length, raw); const { tree } = decode(new Uint8Array(u)); if (tree.cuts) tree.meshes = Promise.resolve(regrow(tree)); return [k, tree.top ? meshed(tree) : tree]; })); };
const real = await raise(null), { file } = wrap(tape, 'a1b2c3d4e5f60718', level), copy = await raise(open(file));

test('paketten açılan zemin bit bit aynı: yükseklik, malzeme, cisim, çarpışma, kaplama payı', () => {
  const { ground: g } = real, { ground: h } = copy, a = {}, b = {}, c = {}, d = {}; assert.equal(h.solids.length, g.solids.length); assert.equal(h.nt, g.nt); assert.ok(g.solids.length > 7000 && g.nt > 60000); assert.deepEqual(h.shades, g.shades);
  g.solids.forEach((p, i) => assert.deepEqual(h.solids[i], p, 'dump cismin bütün alanlarını yazmıyor')); assert.deepEqual([h.nt, h.skin.nt, h.sheets, h.triGrid.size], [g.nt, g.skin.nt, g.sheets, g.triGrid.size]); for (const [k, c] of g.triGrid) assert.deepEqual([...h.triGrid.get(k)], c);
  for (let i = 0; i < 60000; i++) {
    const x = i & 1 ? -150 + dice() * 285 : -300 + dice() * 600, z = i & 1 ? -135 + dice() * 335 : -560 + dice() * 740, top = g.terrainY(x, z) + dice() * 9, y = g.height(x, z, top, a); assert.equal(h.height(x, z, top, b), y); assert.equal(b.mat, a.mat); assert.equal(b.solid?.id, a.solid?.id); assert.equal(b.solid?.tag, a.solid?.tag);
    if (i % 4) continue; g.collide(x, z, 0.35, y + 0.3, y + 1.7, c); h.collide(x, z, 0.35, y + 0.3, y + 1.7, d); assert.deepEqual([d.hit, d.x, d.z], [c.hit, c.x, c.z]); assert.equal(h.cover(x, z, y), g.cover(x, z, y));
  }
});
test('hazır zemine sonradan yüzey de cisim de eklenir', () => {
  const small = () => { const g = new Ground(); g.log = []; g.addSurface([0, 1, 0, 0, 1, 4, 4, 1, 0], [0, 1, 2], 'dirt', 'a'); g.addBox({ x: 9, z: 9, w: 2, d: 2, y0: 0, y1: 1 }); return g; }, a = small(), b = new Ground(); b.load(meshed(a.dump())); assert.equal(b.skin, undefined);
  for (const g of [a, b]) { g.addSurface([0, 2, 0, 0, 2, 9, 9, 2, 0], [0, 1, 2], 'stone', 'b'); g.addBox({ x: 1, z: 1, w: 1, d: 1, y0: 0, y1: 3 }); } const p = {}, q = {}; for (let i = 0; i < 900; i++) { const x = dice() * 11, z = dice() * 11, top = dice() * 4; assert.equal(b.height(x, z, top, q), a.height(x, z, top, p)); assert.deepEqual(q, p); }
});
test('görev noktaları, yollar, hatlar ve yerler aynı', () => {
  const lists = w => Object.fromEntries(Object.entries(w).filter(([k]) => !['ready', 'env', 'mats', 'roots', 'update', 'setDetail', 'takeLife', 'showFan', 'setZoom'].includes(k))), a = lists(real.world), b = lists(copy.world); assert.ok(a.transfers.length > 5 && a.races.length > 3 && a.walkPaths.length > 3); for (const k in a) assert.deepEqual(b[k], a[k], k); assert.deepEqual(Object.keys(b), Object.keys(a));
});
test('çizilecek ağlar aynı; konum yarım milimetre, doku yeri bir milimetre içinde', () => {
  const kind = o => [o.parent?.name, o.type, o.name, o.geometry?.attributes.position?.count, o.geometry?.index?.count].join('|'), list = s => { const L = []; s.traverse(o => L.push(o)); return L.map(o => [kind(o), o]).sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0)).map(q => q[1]); }, /* işçilerden gelenler sahneye gelişigüzel sırayla girer */ A = list(real.scene), B = list(copy.scene); assert.deepEqual(B.map(kind), A.map(kind)); assert.deepEqual(B.map(o => [o.type, o.name, o.castShadow, o.receiveShadow, o.visible]), A.map(o => [o.type, o.name, o.castShadow, o.receiveShadow, o.visible])); let meshes = 0, points = 0;
  A.forEach((o, i) => {
    const q = B[i], g = o.geometry, h = q.geometry; if (!g) return; meshes++; assert.deepEqual(Object.keys(h.attributes), Object.keys(g.attributes)); if (o.userData.tiles) for (const k of ['nodes', 'shade', 'b', 'big']) k === 'b' ? q.userData.tiles.b.forEach((v, n) => assert.ok(Math.abs(v - o.userData.tiles.b[n]) < 1e-9)) : assert.deepEqual(q.userData.tiles[k], o.userData.tiles[k]);
    if (o.isSwarm) return assert.deepEqual(q.userData.list.n, o.userData.list.n); assert.deepEqual(h.index?.array, g.index?.array); points += g.attributes.position.count;
    for (const [k, a] of Object.entries(g.attributes)) { const b = h.attributes[k], e = k === 'position' ? 0.5 / 1024 : k === 'uv' ? 0.5 / 512 : /^a(Soft|Hard)$/.test(k) ? 1 : 0; assert.equal(b.count, a.count); assert.equal(b.normalized, a.normalized); assert.equal(b.itemSize, a.itemSize); assert.equal(b.array.constructor, a.array.constructor); for (let n = 0; n < a.array.length; n++) if (Math.abs(b.array[n] - a.array[n]) > e + 4e-5) assert.fail(`${o.name}.${k} ${n}: ${a.array[n]} ${b.array[n]}`); }
  }); assert.ok(meshes > 20 && points > 3e5, `${meshes} ağ, ${points} köşe`);
});
test('canlılar aynı: kişi, hayvan, araç, tekne; bütün kademeleri ve üç dakikalık yürüyüşleri', () => {
  assert.equal(copy.world.takeLife(), null, 'hazır veri bir kez alınır'); assert.deepEqual(copy.life.stats, real.life.stats); const cam = new THREE.PerspectiveCamera(), P = { mode: 'ride', pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, speed: 0, airborne: false, height: 0, spin: 0, flip: 0, airTime: 0 };
  for (const [name, { levels }] of [['canlilar', tape.canli.soft], ['araclar', tape.canli.hard]]) {
    const a = real.street.getObjectByName(name), b = copy.street.getObjectByName(name); assert.ok(a.geometry.attributes.position.count > 2e4, name); assert.equal(b.tris, a.tris);
    for (const [k, p] of Object.entries(a.geometry.attributes)) { const q = b.geometry.attributes[k], e = k === 'position' ? 1.6e-4 : 0; assert.deepEqual([q.count, q.itemSize, q.normalized, q.array.constructor], [p.count, p.itemSize, p.normalized, p.array.constructor], k); for (let i = 0; i < p.array.length; i++) if (Math.abs(q.array[i] - p.array[i]) > e) assert.fail(`${name}.${k} ${i}: ${p.array[i]} ${q.array[i]}`); }
    for (const lod of [1, 2, 3]) { for (const m of [a, b]) { for (let i = 0; i < m.shown.length; i++) m.show(i, Math.min(lod, levels[i].length)); m.commit(9); } assert.deepEqual(b.geometry.index.array, a.geometry.index.array, `${name} ${lod}. kademe`); assert.deepEqual(b.geometry.drawRange, a.geometry.drawRange); }
  }
  for (let t = 0; t < 180; t += 0.1) { P.pos.set(10 + Math.sin(t / 9) * 30, 27, 18 + Math.cos(t / 7) * 30); cam.position.copy(P.pos).y += 3; cam.updateMatrixWorld(); for (const w of [real, copy]) w.life.update(0.1, { camera: cam, player: P, time: t }); }
  const at = w => [w.life.walkers.list, w.life.cats.cats, w.life.traffic.cars].map(L => L.map(q => [q.x, q.y, q.z, q.yaw])); assert.deepEqual(at(copy), at(real)); for (const name of ['canlilar', 'araclar']) assert.deepEqual(copy.street.getObjectByName(name).boneData, real.street.getObjectByName(name).boneData, name);
});
test('eşya sürüsü ve oyun verisi pakette bit bit saklanır', () => {
  const hot = open(file); for (const k of ['esya', 'izgara', 'veri-dag', 'veri-kasaba', 'ibre']) assert.deepEqual(hot[k], structuredClone(tape[k]), k); assert.ok(how('yer', 'box').every(o => !o.f), 'çarpışma kutuları yuvarlanmaz');
});

/** Tarayıcının yerine: sayfanın özeti, dosyayı parça parça veren ağ ve parçaları açan işçi. lazy: işçi arazinin ağlarını örmez, sırası gelince boş yanıt verir. */
function browser({ stamp = 'a1b2c3d4e5f60718', bytes = file, status = 200, wait = 0, chunk = 1 << 18, lazy = false } = {}) {
  const seen = { asked: 0, opened: 0, closed: 0, warned: [] }; globalThis.document = { baseURI: 'https://oyun.test/a/index.html', querySelector: () => ({ content: stamp }) }; const warn = console.warn; console.warn = (...a) => seen.warned.push(a.join(' '));
  globalThis.fetch = async (url, { signal }) => { seen.asked++; seen.url = String(url); let at = 0; return new Response(status === 200 ? new ReadableStream({ async pull(c) { if (signal.aborted) return c.error(new Error('bırakıldı')); if (at >= bytes.length) return c.close(); await new Promise(r => setTimeout(r, wait)); c.enqueue(new Uint8Array(bytes.subarray(at, at += chunk))); } }) : null, { status }); };
  globalThis.Worker = class {
    constructor(url) { seen.opened++; this.up = resolveObjectURL(url).text().then(code => { this.self = { postMessage: r => this.onmessage?.({ data: structuredClone(r) }) }; vm.runInNewContext(code, { self: this.self, Blob, Response, DecompressionStream, TextDecoder, setTimeout }); }); }
    postMessage(m) { this.up.then(() => this.self.onmessage({ data: lazy && m.job === 'ag' ? { job: new Uint8Array(3) } : m })); } terminate() { seen.closed++; }
  };
  seen.end = () => { console.warn = warn; for (const k of ['document', 'fetch', 'Worker']) delete globalThis[k]; }; return seen;
}
test('paket indirilir: sayfanın yanından ister, erken haber verir, bütün parçaları açar, işçileri kapatır', async () => {
  const seen = browser(); try { const w = openBaked(level); assert.equal(await w.found, true); const hot = await w; assert.equal(seen.url, `https://oyun.test/a/dunya-${level}.bin`); const want = open(file); for (const h of [hot, want]) h.arazi.meshes = await h.arazi.meshes; assert.ok(want.arazi.meshes.length > 8); assert.deepEqual(Object.keys(hot).sort(), Object.keys(want).sort()); for (const k in want) assert.deepEqual(hot[k], want[k], k); assert.equal(seen.closed, 2); assert.deepEqual(seen.warned, []); } finally { seen.end(); }
});
test('araziyi ören işçi yarıda kalırsa ağlar burada örülür', async () => {
  const seen = browser({ lazy: true }); try { const { arazi } = await openBaked(level); assert.deepEqual(await arazi.meshes, await open(file).arazi.meshes); assert.equal(seen.closed, 2); assert.deepEqual(seen.warned, []); } finally { seen.end(); }
});
test('sayfanın başında başlayan okuma sürdürülür; kademe başkaysa bırakılır, dosya yeniden istenir', async () => {
  const seen = browser(); try { globalThis.__dunya = readBaked(level); await new Promise(r => setTimeout(r, 30)); const w = openBaked(level); assert.equal(globalThis.__dunya, null); assert.equal(await w.found, true); assert.ok((await w).esya); assert.equal(seen.asked, 1);
    const other = globalThis.__dunya = readBaked('mid'); assert.ok((await openBaked(level)).esya); assert.equal(await other.hot, null); assert.equal(seen.asked, 3); globalThis.__dunya = readBaked(level); await globalThis.__dunya.found; const half = globalThis.__dunya; assert.equal(await openBaked('mid'), null); assert.equal(await half.hot, null); assert.deepEqual([seen.opened, seen.closed], [10, 10], 'yarıda kalanın işçileri de kapandı'); assert.deepEqual(seen.warned, [], 'vazgeçmek uyarı değildir');
  } finally { seen.end(); }
});
test('kullanılamayan pakette hata yok, dünya burada kurulur: dosya yok, başka derleme, başka kademe, yarım, bozuk, yabancı dosya', async () => {
  const bad = Buffer.from(file); bad[Math.floor(file.length * 0.4)] ^= 255; const cases = { yok: { status: 404 }, eski: { stamp: 'ffffffffffffffff' }, yarim: { bytes: file.subarray(0, file.length - 5000) }, bozuk: { bytes: bad }, yabanci: { bytes: Buffer.from('<!DOCTYPE html><title>404</title> böyle bir dosya yok') }, bos: { bytes: Buffer.alloc(0) } };
  for (const [name, o] of Object.entries(cases)) { const seen = browser(o); try { const w = openBaked(level), hot = await w; assert.equal(hot, null, name); assert.equal(await w.found, name === 'yarim' || name === 'bozuk', name); } finally { seen.end(); } }
  const seen = browser(); try { assert.equal(await openBaked('mid'), null, 'düşük kademenin dosyası ortaya verilmez'); assert.equal(seen.asked, 1); assert.equal(await openBaked('high'), null); assert.equal(seen.asked, 1, 'masaüstü yolunda dosya hiç istenmez'); document.baseURI = 'file:///sdcard/index.html'; assert.equal(await openBaked(level), null); assert.equal(await shut(level), null, 'pişirirken paket açılmaz'); assert.equal(seen.asked, 1); } finally { seen.end(); }
});
test('ağ yavaşsa beklenmez', async () => {
  const wait = 150, chunk = 1 << 15, all = file.length / chunk * wait, seen = browser({ wait, chunk }), t = performance.now(); try { assert.ok(all > 15000); assert.equal(await openBaked(level), null); assert.ok(performance.now() - t < all / 2, `${Math.round(performance.now() - t)} ms bekledi`); } finally { seen.end(); }
});
