// node dev/mountain-map.mjs cikti.png [x0 z0 x1 z1 ölçek] : eşyükselti + hatlar
import { baseHeight } from '../src/world/layout.js'; import { Img } from './mountain-png.mjs';
const [out, X0 = -300, Z0 = -550, X1 = 300, Z1 = -130, S = 1.8] = process.argv.slice(2).map((v, i) => i ? +v : v);
const im = new Img((X1 - X0) * S, (Z1 - Z0) * S); let H = baseHeight, paths = {}, extra = null;
try { const L = await import('../src/world/mountain-lines.js'); paths = L.LINES; } catch (e) { console.log(e.message); }
if (process.env.H) { const m = await import('../src/world/mountain.js'); const p = m.plan(); H = (x, z) => { let y = baseHeight(x, z); for (const q of p.mods) if (x >= q.bounds.x0 && x <= q.bounds.x1 && z >= q.bounds.z0 && z <= q.bounds.z1) y = q.fn(x, z, y); return y; }; }
const hh = new Float32Array(im.w * im.h); for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) hh[j * im.w + i] = H(X0 + i / S, Z0 + j / S);
for (let j = 0; j < im.h - 1; j++) for (let i = 0; i < im.w - 1; i++) {
  const y = hh[j * im.w + i], a = hh[j * im.w + i + 1], b = hh[(j + 1) * im.w + i], sh = Math.max(90, Math.min(255, 205 + ((y - a) * 0.7 + (y - b)) * -70 * S / 1.8)); im.px(i, j, [sh, sh, sh * 0.92]);
  for (const st of [5, 25]) if (Math.floor(y / st) !== Math.floor(a / st) || Math.floor(y / st) !== Math.floor(b / st)) im.px(i, j, st === 25 ? [120, 60, 20] : [190, 150, 110]);
}
for (let x = Math.ceil(X0 / 50) * 50; x < X1; x += 50) for (let j = 0; j < im.h; j += 6) im.px((x - X0) * S, j, [0, 0, 255], x === 0 ? 1 : .4);
for (let z = Math.ceil(Z0 / 50) * 50; z < Z1; z += 50) for (let i = 0; i < im.w; i += 6) im.px(i, (z - Z0) * S, [0, 0, 255], z === -500 ? 1 : .4);
const COL = { cam: [20, 90, 220], sarikiz: [10, 10, 10], kaz: [220, 40, 30], road: [150, 130, 90] };
for (const [k, L] of Object.entries(paths)) { const o = {}, p = L.path; for (let s = 0; s < p.length; s += .4) { p.at(s, o); im.dot((o.x - X0) * S, (o.z - Z0) * S, L.w * S / 2 * .8, COL[k] || [120, 40, 160], .5); }
  console.log(k, p.length.toFixed(0), 'm'); if (process.argv.includes('-v') || process.env.V) p.legs.forEach((l, i) => { p.at(l.s0, o); const a = H(o.x, o.z), q = p.at(l.s1, {}), b = H(q.x, q.z); console.log(`  leg${i} s ${l.s0.toFixed(0)}-${l.s1.toFixed(0)} (${l.len.toFixed(0)}) (${o.x.toFixed(0)},${o.z.toFixed(0)}) y ${a.toFixed(0)}->${b.toFixed(0)}`); }); }
im.save(out); console.log(im.w, im.h);
