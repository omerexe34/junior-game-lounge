// Takip kamerası hiçbir yerde katı cismin içine ya da suyun altına girmez. Yerleri çizerek tarama (dev/cizim-tara.mjs) bulur, buraya eklenir.
import test from 'node:test'; import assert from 'node:assert/strict'; import { PerspectiveCamera } from 'three';
import { makeWorld } from './feel-world.mjs'; import { createGame, DT } from './feel-bots.mjs'; import { createCamera } from '../src/game/camera.js';
const W = makeWorld();
/** x, z'ye konup sürülür; ard arda iki karedir (0,3 sn arayla) cismin ya da suyun içindeyse o yer döner. */
function ride(x, y, z, yaw, v, sec, input = () => ({ pedal: true }), level = 'kolay') {
  const g = createGame(W, { level }), camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), cam = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0, zoom: 1 } }); g.ph.place(x, y, z, yaw, v); cam.snap(g.P); let bad = 0, first = null, low = 9;
  for (let t = 0, n = 0; t < sec; t += DT, n++) { g.frame(input(t, g.P)); cam.update(DT, g.P); const e = camera.position; low = Math.min(low, e.y); if (n % 6 === 5) { if (W.ground.inside(e.x, e.y, e.z) || e.y < 0.2) { if (++bad >= 3 && !first) first = `${t.toFixed(1)} sn: kamera ${e.x.toFixed(1)},${e.y.toFixed(2)},${e.z.toFixed(1)} sürücü ${g.P.pos.x.toFixed(1)},${g.P.pos.y.toFixed(2)},${g.P.pos.z.toFixed(1)} ${g.P.mode}`; } else bad = 0; } }
  return first && `${x},${z},${yaw.toFixed(1)}: ${first}`;
}
test('rıhtımdan denize düşerken kamera suyun altına girmez', () => {
  const out = []; for (let x = -60; x <= 60; x += 12) for (const yaw of [0, 0.5, Math.PI]) for (const v of [2.5, 8]) { const z = 172, y = W.ground.height(x, z, 20); if (y > 1) out.push(ride(x, y, z, yaw, v, 5)); } assert.deepEqual(out.filter(Boolean), []);
});
test('denize savrulan sürücüyü izleyen kaza kamerası suyun üstünde kalır', () => {
  const g = createGame(W, { level: 'kolay' }), camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), cam = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0, zoom: 1 } }); g.ph.place(-7, 2.6, 171, 0, 8); cam.snap(g.P); let low = 9;
  const doll = Object.create(g.P, { mode: { value: 'crash' }, pos: { value: g.P.pos.clone() }, vel: { value: g.P.vel.clone().set(0, 0, 5) } }); // avatar.js crashView: kamera bisikleti değil bebeği izler
  for (let t = 0; t < 4; t += DT) { doll.pos.z = 171 + Math.min(13, t * 7); doll.pos.y = t < 0.6 ? 3 : Math.max(-4, 3 - (t - 0.6) * 5); cam.update(DT, doll); low = Math.min(low, camera.position.y); } assert.ok(low >= 0.39, `kamera ${low.toFixed(2)} m`);
});
test('duvar dibine düşeni izleyen kamera duvarın içine girmez', () => {
  const g = createGame(W, { level: 'kolay' }), bad = [];
  for (const [x, y, z, yaw] of [[-105.29, 46.15, -8.64, 4.34], [228, 38.01, -62.15, 4.34], [228, 38.01, -62.15, 5.54], [228, 38.03, -62.35, 4.34], [228, 38.03, -62.35, 5.54]]) {
    const camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), cam = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0, zoom: 1 } }); g.ph.place(x, y, z, yaw, 0.1); cam.snap(g.P);
    const doll = { ...g.P, mode: 'crash', pos: g.P.pos.clone().set(x, y + 0.3, z), vel: g.P.vel.clone().set(Math.sin(yaw) * 3, 0, Math.cos(yaw) * 3) }; let deep = 0; for (let t = 0; t < 0.8; t += DT * 2) { cam.update(DT * 2, doll); const e = camera.position; if (W.ground.inside(e.x, e.y, e.z)) deep++; } if (deep > 3) bad.push(`${[x, y, z, yaw].join()}: ${deep} kare`);
  } assert.deepEqual(bad, []);
});
