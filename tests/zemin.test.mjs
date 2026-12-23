// Telefon zemininin işçide yapılan boyası: temas gölgesi (contact-bake.js) ve yol kenarları (ground-bake.js). Tarayıcısız, saf hesap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Ground } from '../src/core/ground.js';
import { BOUNDS } from '../src/world/layout.js';
import { bakeContact, contactBuffers, packSolids, stainGround } from '../src/world/contact-bake.js';
import { softenEdges } from '../src/world/ground-bake.js';
import * as THREE from 'three';
import { SHARED, createMaterials } from '../src/world/materials.js';
import { lodMaterial } from '../src/world/nature.js';

const W = BOUNDS.x1 - BOUNDS.x0, H = BOUNDS.z1 - BOUNDS.z0, nx = W / 2 + 1, nz = H / 2 + 1;
/** Yüksekliği f(x, z) olan arazi. */
const field = f => { const data = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = f(BOUNDS.x0 + i * 2, BOUNDS.z0 + j * 2); return { nx, nz, data }; };
const at = (r, x, z) => r.dark[Math.floor(z - BOUNDS.z0) * r.W + Math.floor(x - BOUNDS.x0)] / 255;

test('temas gölgesi: duvar dibi koyu, üç metre ötesi aydınlık; düz yamaç kararmaz', () => {
  const g = new Ground(); g.addBox({ x: 0, z: 0, w: 10, d: 0.5, y0: 4, y1: 9 }); g.addBox({ x: 40, z: 0, w: 6, d: 6, y0: 9, y1: 12 }); g.addCylinder({ x: 80, z: 0, r: 0.3, y0: 4, y1: 9 }); g.addBox({ x: 120, z: 0, w: 4, d: 0.04, y0: 4, y1: 6 });
  const r = bakeContact({ hm: field(() => 5), solids: packSolids(g.solids, 'yol'), W, H });
  assert.ok(at(r, 0, 0.5) > 0.35, `duvar dibi ${at(r, 0, 0.5)}`); assert.ok(at(r, 0, 0.5) > at(r, 0, 1.5) && at(r, 0, 1.5) > at(r, 0, 2.5), 'uzaklaştıkça açılır'); assert.equal(at(r, 0, 3.5), 0); assert.equal(at(r, 40, 0), 0, 'havadaki parça zemini karartmaz'); assert.ok(at(r, 80, 0) > 0.3, 'ağaç dibi'); assert.ok(at(r, 120, 0) < 0.01, 'tel çit iz bırakmaz');
  let top = 0; for (const v of r.dark) top = Math.max(top, v); assert.ok(top <= 0.67 * 255, 'hiçbir yer kapkara değil');
  const slope = bakeContact({ hm: field((x, z) => x * 0.6), solids: new Float32Array(0), W, H }); assert.ok(at(slope, 10, 10) < 0.02 && at(slope, -90, -200) < 0.02, 'yamaç');
  const pit = bakeContact({ hm: field((x, z) => (x > 0 ? 8 : 0)), solids: new Float32Array(0), W, H }); assert.ok(at(pit, -2.5, 0) > 0.05 && at(pit, 6, 0) < 0.02, 'setin dibi koyu, üstü değil');
});

test('temas gölgesi: meydanın üstündeki duvar meydanı karartır, meydanın kendisi iz bırakmaz', () => {
  const g = new Ground(); g.addBox({ x: 0, z: 0, w: 40, d: 40, y0: 0, y1: 6, tag: 'yol' }); g.addBox({ x: 0, z: 0, w: 10, d: 0.5, y0: 6, y1: 9 });
  const r = bakeContact({ hm: field(() => 5.9), solids: packSolids(g.solids, 'yol'), W, H }); assert.ok(at(r, 0, 0.5) > 0.3); assert.equal(at(r, 12, 12), 0);
});

test('temas gölgesi bütçesi: nokta başına bir bayt, işçiden kopyasız döner, bütün dünya çabuk hesaplanır', () => {
  const g = new Ground(); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 10000; i++) i % 2 ? g.addCylinder({ x: (R() - 0.5) * 600, z: (R() - 0.7) * 800, r: 0.3, y0: 4, y1: 9 }) : g.addBox({ x: (R() - 0.5) * 600, z: (R() - 0.7) * 800, w: 1 + R() * 8, d: 0.4 + R() * 3, y0: 4, y1: 6 + R() * 4, yaw: R() * 6 }); // dünyadaki katı sayısı kadar
  const job = structuredClone({ hm: field(() => 5), solids: packSolids(g.solids, 'yol'), W, H }), t = performance.now(), r = bakeContact(job), ms = performance.now() - t; assert.equal(r.dark.length, W * H); assert.ok(ms < 1500, `${ms.toFixed(0)} ms`);
  const moved = structuredClone(r, { transfer: contactBuffers(r) }); assert.equal(moved.dark.length, W * H); assert.equal(r.dark.length, 0);
  const base = new Uint8Array(W * H * 4).fill(200); stainGround(base, moved.dark); let o = moved.dark.findIndex(v => v > 60) * 4; assert.ok(base[o] < 190 && base[o] > 100 && base[o + 3] === 200, 'renk kararır, sert zemin payı değişmez'); o = moved.dark.findIndex(v => v === 0) * 4; assert.equal(base[o], 200);
});

test('yol kenarı: testere dişi erir, çizgi yerinde kalır, iki metrelik patika silinmez, tek nokta kaybolur', () => {
  const W = 64, H = 64, base = new Uint8Array(W * H * 4), set = (x, y, hard) => base.set(hard ? [150, 140, 130, 255] : [90, 110, 50, 0], (y * W + x) * 4), share = (x, y) => base[(y * W + x) * 4 + 3] / 255;
  const line = y => 20 + y * 0.4; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(x, y, (x & ~1) + 1 < line((y & ~1) + 1)); for (let y = 0; y < H; y++) { set(56, y, true); set(57, y, true); } set(50, 10, true); // eğik yol (2 m'lik basamaklar), iki metrelik patika, tek nokta
  const cross = y => { for (let x = 5; x < 54; x++) { const a = share(x, y), b = share(x + 1, y); if (a >= 0.5 && b < 0.5) return x + 0.5 + (a - 0.5) / (a - b); } return NaN; }, wobble = () => { let m = 0; for (let y = 6; y < H - 6; y++) m = Math.max(m, Math.abs(cross(y) - line(y + 0.5))); return m; };
  const before = wobble(), rgb = base.slice(0, 3); softenEdges({ W, H, base }); const after = wobble(); assert.ok(after < before * 0.62 && after < 1.1, `sapma ${before.toFixed(2)} -> ${after.toFixed(2)} m`);
  assert.ok(share(56, 30) > 0.55 && share(57, 30) > 0.55, 'patika duruyor'); assert.ok(share(50, 10) < 0.4, 'tek nokta kayboldu'); assert.deepEqual(base.slice(0, 3), rgb, 'sınırdan uzakta renk aynı');
  const o = (30 * W + 55) * 4; assert.ok(base[o] > 95 && base[o] < 145, 'kenarda renk de geçişli');
});

test('yaprak ve ağaç geçişi: çok örnekli ekranda gerçekten saydamlaşır, değilse kenarından yenir; nokta deseni yoktur', () => {
  const screen = antialias => ({ getContextAttributes: () => ({ antialias }), capabilities: { getMaxAnisotropy: () => 4 } }), code = m => { const L = THREE.ShaderLib.standard, s = { uniforms: {}, vertexShader: L.vertexShader, fragmentShader: L.fragmentShader }; m.onBeforeCompile(s); return s; };
  for (const soft of [true, false]) {
    const mats = createMaterials({ level: 'low' }, screen(soft)); assert.equal(SHARED.msaa, soft); assert.equal(mats.leafcard.alphaToCoverage, soft);
    for (const role of ['yakin', 'yer', 'uzak']) {
      const m = lodMaterial(null, 40, 9, role, true, 0.05), s = code(m), f = s.fragmentShader; assert.equal(m.alphaToCoverage, soft); assert.ok(!f.includes('gl_FragCoord'), 'ekran uzayında desen yok'); assert.ok(s.vertexShader.includes('vFade =') && (role === 'uzak' || s.vertexShader.includes('vFade *=')), 'köşe kodu yerine oturdu');
      const cut = f.indexOf('#include <alphatest_fragment>'), at = f.lastIndexOf('vFade'); assert.ok(cut > 0 && (soft ? at > cut : at < cut), `${role}: pay ${soft ? 'sınamadan sonra' : 'sınamadan önce'} uygulanır`);
    }
  }
  assert.ok(THREE.ShaderChunk.map_fragment.includes('vec4 sampledDiffuseColor'), 'yeni three sürümünde dokunun ham alfası hâlâ bu addadır'); assert.ok(THREE.ShaderChunk.alphatest_fragment.includes('ALPHA_TO_COVERAGE'));
});
