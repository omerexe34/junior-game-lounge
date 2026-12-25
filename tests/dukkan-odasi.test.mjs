// Dükkân odasının ömrü (ui/room.js): başlıkta ve sürüşte kurulmaz, dükkân açılınca karelere yayılır, çıkınca ekran kartındaki her şeyi geri verir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { WAIT } from '../src/core/slice.js';
import { clear, createRoom } from '../src/ui/room.js';

/** Ekran kartında ne duruyor: three'nin dispose olayını sayar. */
function watch(...list) { const gone = new Set(); for (const o of list) o.addEventListener('dispose', () => gone.add(o)); return gone; }
const mesh = (mat, geo = new THREE.BoxGeometry()) => new THREE.Mesh(geo, mat);

test('oda bırakılınca kendi geometri, malzeme, doku, ışık ve çizim hedefleri gider; oyunla ortak olan kalır', () => {
  const world = new THREE.Scene(), room = new THREE.Scene(), skin = new THREE.Texture(), atlas = new THREE.Texture(), cv = { width: 64, height: 64, getContext() {} }, paint = new THREE.CanvasTexture(cv), rt = new THREE.WebGLRenderTarget(8, 8), shade = new THREE.WebGLRenderTarget(8, 8, { depthTexture: new THREE.DepthTexture(8, 8) });
  const both = new THREE.MeshBasicMaterial({ map: skin }), raw = new THREE.RawShaderMaterial({ uniforms: { uMap: { value: atlas }, uShade: { value: [shade.depthTexture, skin] }, uN: { value: 3 } } }), own = new THREE.MeshBasicMaterial({ map: paint }), dark = new THREE.MeshDepthMaterial();
  const lamp = new THREE.SpotLight(); lamp.castShadow = true; world.add(mesh(both)); const a = mesh(raw), b = mesh([own, both]); b.customDepthMaterial = dark; room.add(new THREE.Group().add(a), b, mesh(both), lamp); room.environment = rt.texture;
  const gone = watch(skin, atlas, paint, rt, shade, both, raw, own, dark, a.geometry, b.geometry, world.children[0].geometry); let steps = 0; for (const s of clear(room, world)) steps++;
  for (const [name, o] of Object.entries({ atlas, paint, rt, shade, raw, own, dark, ga: a.geometry, gb: b.geometry })) assert.ok(gone.has(o), name + ' kaldı'); for (const o of [skin, both, world.children[0].geometry]) assert.ok(!gone.has(o), 'ortak olan atıldı'); assert.equal(cv.width, 0); assert.ok(steps > 12, 'parça parça');
});

/** Sahte oda: `n` adımlık kuruluş, ortasında bir kare ekran kartını bekler. */
function fake(n = 40) {
  const log = { made: 0, loadouts: [] }; return { log, make() { log.made++; const scene = new THREE.Scene(), map = new THREE.Texture(); scene.add(mesh(new THREE.MeshBasicMaterial({ map }))); log.gone = watch(map); log.map = map; let waited = false; return { scene, resize(w, h) { log.size = [w, h]; }, setLoadout(l) { log.loadouts.push(l); }, *boot(now) { for (let i = 0; i < n; i++) { if (i === n >> 1 && !now() && !waited) { waited = true; yield WAIT; } yield; } } }; } };
}
test('dükkân açılınca oda karelere yayılarak kurulur, ilerleme hiç geri gitmez; hemen dönülürse hazırdır, bir dakika sonra bırakılır', () => {
  const F = fake(), seen = [], R = createRoom({ renderer: {}, quality: {}, scene: new THREE.Scene(), progress: k => seen.push(k), make: F.make }); R.resize(800, 400);
  for (let i = 0; i < 500; i++) R.rest(1); assert.equal(F.log.made, 0, 'açılmadan kurulmaz'); assert.equal(R.work('a', 0), false); assert.equal(F.log.made, 1); assert.deepEqual(F.log.size, [800, 400]); let frames = 1; while (!R.work('a', 0) && frames < 200) frames++;
  assert.ok(R.ready && frames >= 41 && frames < 60, 'kare ' + frames); assert.equal(seen[0], 0); assert.equal(seen.at(-1), 1); for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1]);
  for (let i = 0; i < 59; i++) R.rest(1); assert.ok(R.work('a', 0), 'bir dakika dolmadan dönen beklemez'); for (let i = 0; i < 59; i++) R.rest(1); assert.ok(R.show); for (let i = 0; i < 300; i++) R.rest(1); assert.equal(R.show, null); assert.ok(!R.ready && F.log.gone.has(F.log.map));
  seen.length = 0; R.work('b', 0); while (!R.work('b', 0)); assert.equal(F.log.made, 2); assert.ok(seen.at(-2) > 0.9, 'ikinci kuruluşun ilerlemesi ilkinden ölçülür'); assert.deepEqual(F.log.loadouts, ['a', 'b']);
});
test('yarıda bırakılan kuruluş kaldığı yerden sürer; bırakılırken dönülürse yeni oda kurulur; araçlar tek seferde bitirir', () => {
  const F = fake(), R = createRoom({ renderer: {}, quality: {}, scene: new THREE.Scene(), make: F.make }); R.work('a', 0); R.work('a', 0); R.rest(5); while (!R.work('a', 0)); assert.equal(F.log.made, 1);
  R.rest(61); assert.equal(R.show, null); const old = F.log; assert.equal(R.work('a', 0), false); assert.ok(old.gone, 'eskisi bitirildi'); assert.equal(F.log.made, 2); assert.equal(R.work('a'), true, 'ms verilmezse beklemez');
});
test('oda başlıkta ve sürüşte hazırlanmaz: main.js onu yalnız dükkân ya da garaj açıkken kurar', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'); assert.equal(src.match(/shopWork\(/g).length, 3, 'tanım, araçların tek seferlik kurulumu ve döngü'); assert.match(src, /if \(room && !lost\) shopWork\(ROOM\)/); assert.match(src, /if \(room\) \{\s+if \(manualStep\) shopWork\(\)/); assert.match(src, /return;.*\n    \} shopRoom\.rest\(real\);/);
});
