import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, constants } from 'node:zlib';
import { Sculpt } from '../src/world/kit-mesh.js';
import { CARS } from '../src/world/kit-vehicles.js';
import { axles, parkCar } from '../src/world/park-cars.js';
import { Rig, lifeMaterial } from '../src/world/life-rig.js';
import { buildVehicles } from '../src/world/life-traffic.js';
import { Swarm } from '../src/world/swarm.js';
import { inflate } from '../src/models/inflate.js';
import { MeshStandardMaterial, Matrix4 } from 'three';

const ALL = ['sahin', 'hatch', 'kamyonet', 'dolmus', 'scooter'];
const box = p => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); } return [lo, hi]; };

test('taşıtların üç kademesi de sağlam, yere basıyor ve bütçesinde', () => {
  for (const id of ALL) {
    let was = 1e9; [6400, 1500, 720].forEach((most, lod) => {
      const S = new Sculpt(); parkCar(S, id, lod); const B = S.buf, n = B.p.length / 3, tris = B.i.length / 3, [lo, hi] = box(B.p);
      assert.ok(B.p.every(Number.isFinite) && B.n.every(Number.isFinite) && B.c.every(v => v >= 0 && v <= 1), `${id}/${lod} sayılar`); assert.ok(B.i.every(i => i < n), `${id}/${lod} dizin`);
      assert.ok(tris <= most && tris < was * 0.6, `${id}/${lod}: ${tris} üçgen`); was = tris; assert.ok(Math.abs(lo[1]) < 0.03, `${id}/${lod} yere basmıyor: ${lo[1]}`); assert.ok(Math.abs(lo[0] + hi[0]) < 0.25, `${id}/${lod} yana kaymış`);
      for (let i = 0; i < n; i++) { const l = Math.hypot(B.n[i * 3], B.n[i * 3 + 1], B.n[i * 3 + 2]); assert.ok(l > 0.95 && l < 1.05, `${id}/${lod} normal boyu ${l}`); }
    });
  }
});

test('modeller çarpışma ölçülerine uyuyor', () => {
  for (const [id, c] of Object.entries(CARS)) {
    const S = new Sculpt(); parkCar(S, id, 0); const [lo, hi] = box(S.buf.p); assert.ok(Math.abs(hi[2] - lo[2] - c.L) < 0.14, `${id} boyu ${hi[2] - lo[2]} / ${c.L}`); assert.ok(hi[1] < Math.max(...c.top.map(t => t[1])) + 0.35, `${id} yüksekliği`);
    const front = c.plate[0][0]; assert.ok(front >= hi[2] - 0.03 && front < hi[2] + 0.03, `${id} plakası tamponun önünde değil: ${front} / ${hi[2]}`); const { at, r } = axles(id); assert.equal(at.length, 4); for (const [, y] of at) assert.ok(Math.abs(y - r) < 1e-3);
  }
});

test('trafikteki araç: tekerlekler ayrı kemikte, rengi köşesinde, dokusuz', () => {
  const R = new Rig(), D = buildVehicles(R, 5), m = R.mesh('t', lifeMaterial(null)), A = m.geometry.attributes, seen = new Set(); assert.equal(D.length, 5);
  for (let v = 0; v < A.position.count; v++) { seen.add(A.skinIndex.array[v * 4]); assert.equal(A.aFx.array[v * 4 + 1], 0); } assert.ok(A.uv && A.normal); for (const d of D) for (let k = 1; k <= 5; k++) assert.ok(seen.has(d.base + k), `${d.kind} kemik ${k}`);
  for (const d of D) assert.ok(d.axle > 2 && d.axle < 3.6 && d.r > 0.25 && d.bones.n === 6);
});

test('sürüdeki eşya köşeli boyanmaz: three normal adını görür', () => {
  const S = new Sculpt(), w = new Swarm(); parkCar(S, 'scooter', 2); const t = w.type([{ from: 0, buf: S.buf }], 100, { name: 'deneme' }); w.add(t, new Matrix4()); w.finish({ name: 'deneme', material: new MeshStandardMaterial() });
  assert.ok(w.mesh.geometry.attributes.normal, 'normal özniteliği yok: three düz yüzeyli boyar');
});

test('paket açıcı: sıkıştırılmış öbekten sonra gelen ham öbek', () => {
  let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) >> 16 & 255, A = []; for (let k = 0; k < 6; k++) { for (let i = 0; i < 20000 + k * 777; i++) A.push(k & 1 ? rnd() : (i >> 3) & 63); }
  const raw = Uint8Array.from(A); for (const strategy of [constants.Z_DEFAULT_STRATEGY, constants.Z_FIXED, constants.Z_HUFFMAN_ONLY]) for (const level of [1, 6, 9]) { const z = deflateRawSync(raw, { level, strategy, memLevel: 4 }); assert.deepEqual(Buffer.compare(Buffer.from(inflate(z, raw.length)), Buffer.from(raw)), 0, `seviye ${level} yöntem ${strategy}`); }
  assert.equal(inflate(deflateRawSync(raw), 0).length, raw.length);
});

test('lamba ışığı: harita işlemcide de aynı okunur, yalnız dünya çizilirken açıktır', async () => {
  const { LAMP, lampOn, lampOff } = await import('../src/models/lamp-light.js'), { PerspectiveCamera } = await import('three'), cam = new PerspectiveCamera(); cam.position.set(0, 0, 5); cam.updateMatrixWorld();
  const env = { lampAt: (x, y, z, o) => o.set(0.6, 0.8, 0, 0.7) }; lampOn(env, { x: 1, y: 2, z: 3 }, cam); assert.ok(Math.abs(LAMP.value.w - 0.7) < 1e-6 && Math.abs(LAMP.value.x - 0.6) < 1e-6 && Math.abs(LAMP.value.y - 0.8) < 1e-6); lampOff(); assert.equal(LAMP.value.w, 0);
  lampOn({ lampAt: (x, y, z, o) => o.set(0, 1, 0, 0) }, { x: 0, y: 0, z: 0 }, cam); assert.equal(LAMP.value.w, 0);
});
