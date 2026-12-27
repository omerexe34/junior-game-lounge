import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACTS, N, figure } from '../src/world/crowd-pose.js';
import { LOOKS, OLCU, OWN_DYE, PARK, PHOTO, POSES, SEATED, STANDING, dyeOf, held } from '../src/world/crowd-looks.js';
import { parkPerson } from '../src/world/park-people.js';
import { Sculpt } from '../src/world/kit-sculpt.js';
import { FORM, rigMesh } from '../src/world/life-rig.js';
import { people } from '../src/world/life-pack.js';

const b = readFileSync(new URL('../assets/halk.bin', import.meta.url)), M = Object.fromEntries(JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).kisi.map(k => [k.ad, k]));

test('kişiler: her görünümün bedeni, her duruşun tavrı ve donmuş biçimi vardır', () => {
  for (const l of LOOKS) { assert.ok(M[l.body], l.body); assert.ok(ACTS[l.act], l.act); }
  POSES.forEach(([, a], i) => { const s = new Float64Array(N); for (const t of [0, 1.7, 40]) { ACTS[a](s, t, 1); assert.ok(s.every(Number.isFinite), a); } const S = new Sculpt(); parkPerson(S, i, 0); assert.ok(S.buf.i.length / 3 <= 384 && S.buf.i.length > 300, `${a} ${S.buf.i.length / 3}`); });
});
test('kişiler: parktakiler yarışın kalabalığına karışmaz', () => { const P = Object.values(PARK); assert.ok(P.length >= 11); for (const i of [...SEATED, ...STANDING]) assert.ok(!P.includes(i)); });
test('kişiler: eşyanın ölçüsü bedenin ölçüsüdür, eşya eldedir', () => {
  for (const [ad, q] of Object.entries(OLCU)) { const D = figure(Float32Array.from(M[ad].piv.flat()), M[ad].boy); [D.mid[1], D.mid[2], D.reach, D.k].forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 0.004, `${ad} ${i}: ${v.toFixed(3)}`)); }
  for (const a of ['oku', 'trompet', 'saks', 'gitar', 'puset']) { const h = held({ x: 5, y: 2, z: -3, yaw: 1, tip: PARK[a] }); assert.ok(h && Math.hypot(h.x - 5, h.z + 3) < 0.4 && h.y > 2.7 && h.y < 3.7, a); }
});
test('kişiler: donmuşa verilen kendi rengi modelin rengidir, yarışta ikiz dört ayrı renk giyer', () => {
  for (const { body, renk } of [...LOOKS, PHOTO]) if (!renk?.[1]) assert.equal(OWN_DYE[body] || '#ffffff', M[body].renk[1] || '#ffffff', body); // tutmazsa canlısı yerini alırken gömleği renk değiştirir
  for (const tip of STANDING) assert.ok(new Set(Array.from({ length: 40 }, (_, i) => dyeOf({ x: i * 1.7, z: i * 2.3, tip }))).size >= 3, `${tip}`);
});
test('kişiler: köşeler karta gittikten sonra da canlının giysisi boyanır', () => {
  const points = Object.fromEntries(Object.entries(FORM).map(([k, [n]]) => [k, k === 'color' ? new Uint8Array(3 * n) : new Float32Array(3 * n)])), ix = Uint16Array.of(0, 1, 2), m = rigMesh({ bones: 1, points, levels: [[ix, ix, ix, ix]], dyes: { 0: { v: Uint32Array.of(1), shade: Uint8Array.of(200, 100, 50) } } }, 'sınav', null);
  for (const a of Object.values(m.geometry.attributes)) a.onUploadCallback(); m.dye(0, [1, 0.5, 1]); assert.deepEqual([...m.geometry.attributes.color.array.slice(4, 7)], [200, 50, 50]); assert.equal(m.geometry.attributes.position.array.length, 0);
});
test('kişiler: hiçbir kademede başın tepesi açık kalmaz', () => { // saçın ya da şapkanın üst sıraları düşerse kafa kesik durur, öteki sınavlar bunu görmez
  const bad = [];
  for (const [ad, k] of Object.entries(people())) if (!/^(kedi|marti|guv)/.test(ad)) k.kad.slice(0, 3).forEach(({ p, i }, d) => {
    let top = 0; const x = k.piv[6], z = k.piv[8] - 0.02; // başın ortasından inen dik ışının değdiği en yüksek yer
    for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], ux = p[b] - p[a], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vz = p[c + 2] - p[a + 2], q = ux * vz - uz * vx; if (Math.abs(q) < 1e-9) continue; const u = ((x - p[a]) * vz - (z - p[a + 2]) * vx) / q, v = (ux * (z - p[a + 2]) - uz * (x - p[a])) / q; if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1])); }
    if (top < k.boy * 0.97) bad.push(`${ad} ${d}: ${(top / k.boy).toFixed(2)}`);
  });
  assert.deepEqual(bad, []);
});
