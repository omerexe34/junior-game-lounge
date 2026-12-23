// Zeminin üstündekiler: temas gölgesi (contact-bake.js). Tarayıcısız, saf hesap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Ground } from '../src/core/ground.js';
import { BOUNDS } from '../src/world/layout.js';
import { bakeContact, contactBuffers, packSolids, stainGround } from '../src/world/contact-bake.js';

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
