// Sürüş hissi: gerçek kasabada, tuş girdisiyle. Yeni oyuncunun yaşayacağı durumlar.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { makeWorld, rider, DEFAULT_LOADOUT, PRO_LOADOUT, wrap, clamp, rng } from './feel-world.mjs';
import { STAIRS } from '../src/world/town-plan.js'; import { createCamera } from '../src/game/camera.js'; import { VIEW, runUp, viewRoom } from '../src/game/missions-aim.js'; import { behindGate } from '../src/game/missions-modes.js'; import { planGardens } from '../src/world/town-houses.js';
const { ground, world } = makeWorld(), T = id => world.transfers.find(t => t.id === id);
/** Tuşların core/input.js'teki karşılığı. */
const W = { pedal: true, pitch: -1, moveY: 1 }, S = { brake: 1, pitch: 1, moveY: -1 };
/** Kalkıştan L m geride durup yalnız pedal + yönle transfere gir; hop: dudakta zıpla; air(p, t): havadaki ek girdi. */
function transfer(id, { lo = DEFAULT_LOADOUT, L = 12, hop = false, air, each, hold = false } = {}) {
  const t = T(id), r = rider(ground, lo), { ph, p } = r, s = Math.sin(t.from.yaw), k = Math.cos(t.from.yaw); let y = t.from.y, left = false, at = 0; for (let d = 0; d <= L; d += 0.25) y = ground.height(t.from.x - s * d, t.from.z - k * d, y + 0.35);
  ph.place(t.from.x - s * L, y, t.from.z - k * L, t.from.yaw, 0); let done = null; r.ev.length = 0;
  r.run(14, () => {
    const dx = p.pos.x - t.from.x, dz = p.pos.z - t.from.z, d = dx * s + dz * k, e = wrap(t.from.yaw - clamp((dx * k - dz * s) * 0.25, -0.4, 0.4) - p.yaw), tl = (0.5 - d) / Math.max(2, p.speed);
    each?.(p, r); left ||= p.airborne && d > 0.3; if (left && p.airborne) at += 1 / 60; const l = r.ev.find(v => v.k === 'land'); if (l && d > 1.2) { done = l; return false; } r.ev.length = 0; if (l) left = false; if (p.mode === 'crash') return false;
    return { ...(d < 0.5 || hold ? W : null), steer: !left && Math.abs(e) > 0.03 ? clamp(e * 4, -1, 1) : 0, jump: hop && tl < 0.45 && tl > 0.03, ...(left && air ? air(p, at) : null) };
  }); return { land: done, crash: p.mode === 'crash', p, t };
}

test('ışınlanılan her yerde arkada kameraya yer var ve hiçbir servis durağı avlunun içinde değil', () => {
  const tight = [];
  const all = [['başlangıç', world.spawn], ...world.shuttleStops.map(s => [s.id, s]), ...world.races.map(r => [r.id, behindGate(r.points[0], ground)]), ...world.scoreZones.map(z => [z.id, { ...z, yaw: z.yaw || 0 }]), ...world.transfers.map(t => [t.id, runUp(ground, t.from)])];
  for (const [id, q] of all) { const r = viewRoom(ground, q); if (r < VIEW) tight.push(id + ' ' + r.toFixed(1)); } assert.deepEqual(tight, [], 'kamera tepeye kalkar, yol görünmez');
  for (const s of world.shuttleStops) for (const g of planGardens()) assert.ok(Math.abs(s.x - g.x) > g.w / 2 + 0.5 || Math.abs(s.z - g.z) > g.d / 2 + 0.5, s.id + ' avluda');
});
test('başlangıç bisikletiyle kasaba transferleri durarak kalkıp yalnız tuşlarla geçilir', () => {
  for (const id of ['c9', 'c8', 'c5', 'c3', 'roof10', 'roof8', 'elbow10', 'elbow5', 'zip8', 'mavna']) { const r = transfer(id, { L: 7.5 }); assert.ok(r.land && !r.crash, `${id}: ${r.crash ? 'kaza' : 'inmedi'}`); }
});
test('W basılı kalkmak öne takla başlatmaz', () => {
  for (const id of ['c9', 'roof10', 'c5', 'elbow8']) { const r = transfer(id, { hop: id === 'c5', hold: true }); assert.ok(r.land && !r.crash, id); assert.equal(Math.abs(Math.round(r.land.flip / 6.283)), 0, `${id} takla ${r.land.flip}`); }
});
test('yeni oyuncu ilk transferlerde S tutarak ters takla atabilir', () => {
  let ok = 0; const ids = ['c9', 'c8', 'c5', 'c3', 'roof10', 'roof8', 'elbow8', 'mavna']; let bad = '';
  for (const id of ids) { const r = transfer(id, { L: 7.5, hop: true, air: (p, t) => t > 0.1 ? S : null }); if (r.land && !r.crash && Math.round(r.land.flip / 6.283) >= 1) ok++; else bad += ` ${id}:${r.crash ? 'kaza' : r.land?.flip}`; } assert.ok(ok >= ids.length - 1, `${ok}/${ids.length}${bad}`);
});
test('200 rastgele sürüş: yerin altına düşmez, kaza sebebi hep görünür bir şeydir', () => {
  const R = rng(4242), starts = [...world.zones, ...world.transfers.map(t => t.from)].filter(q => q.z > -140), why = {}; 
  for (let q = 0; q < 200; q++) {
    const s = starts[Math.floor(R() * starts.length)], r = rider(ground), { ph, p } = r, y = ground.height(s.x, s.z, (s.y ?? 80) + 1); ph.place(s.x, y, s.z, R() * 6.28, 0); let steer = 0, n = 0, jump = 0, brake = 0, top = p.pos.y;
    r.run(12, () => {
      if (--n < 0) { n = 15 + R() * 60; steer = R() < 0.45 ? 0 : R() * 2 - 1; jump = R() < 0.15 ? 14 : 0; brake = R() < 0.12 ? 1 : 0; } jump--; if (p.grounded) top = p.pos.y; else top = Math.max(top, p.pos.y);
      const h = ground.height(p.pos.x, p.pos.z, p.pos.y + 1.2); assert.ok(p.pos.y > h - 0.9, `yer altı ${p.pos.toArray().map(v => v.toFixed(1))} zemin ${h.toFixed(1)}`); if (p.mode === 'crash') return false; return { pedal: !brake, brake, steer, jump: jump > 0 };
    });
    const c = r.crash(); if (c) { why[c.reason] = (why[c.reason] || 0) + 1; if (/Duvara|Engele|Araca/.test(c.reason)) assert.ok(c.impact > 6, `${c.reason} ${c.impact.toFixed(1)} m/sn`); if (c.reason === 'Çok sert indin') assert.ok(top - p.pos.y > 2.6, `${(top - p.pos.y).toFixed(1)} m düşüşte kaza`); }
  } assert.ok(!Object.keys(why).some(k => /devrildin|saplandı|yarım/.test(k)), `hareketsiz sürüşte takla kazası ${JSON.stringify(why)}`);
});
test('merdivenden inmek ve merdiven sonundan düze çıkmak kaza yaptırmaz', () => {
  for (const v of [4, 7, 10]) { const r = rider(ground); const s = STAIRS.find(s => s.id === 'c4'); r.ph.place(s.x, s.y, s.z - 4, 0, v); r.run(6, p => p.mode === 'ride' && p.pos.z < s.bottom.z + 5 && { pedal: true }); assert.equal(r.crash(), undefined, `v ${v}`); }
});

const cam = () => { const c = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 100); return { c, C: createCamera({ camera: c, ground, input: { lookX: 0, lookY: 0 } }) }; };
test('kamera: uzun hareketli uçuşta yana açılır, inişten önce toplanır, duvara girmez', () => {
  const { c, C } = cam(); let max = 0, end = 9, init = false; const back = new THREE.Vector3();
  const r = transfer('c2', { lo: PRO_LOADOUT, L: 8, hop: true, air: (p, t) => t > 0.1 && t < 0.6 ? { trick: 'superman' } : null, each: p => { if (!init) { C.snap(p); init = true; } C.update(1 / 60, p); max = Math.max(max, Math.abs(C.side)); if (p.airborne) end = Math.abs(C.side); back.copy(c.position); assert.ok(!ground.inside(back.x, back.y, back.z), 'kamera katının içinde'); } });
  assert.ok(r.land && !r.crash); assert.ok(max > 0.3 && max < 0.75, `yana ${max.toFixed(2)}`); assert.ok(end < max * 0.75, `inişte ${end.toFixed(2)} / ${max.toFixed(2)}`);
});
test('kamera: sırt duvardayken yapışmaz, oyuncuyu yukarıdan ya da yandan görür', () => {
  const { c, C } = cam(), r = rider(ground); r.ph.place(26, 49.8, -98.38, 0, 0); r.step({}); C.snap(r.p); for (let t = 0; t < 1.5; t += 1 / 60) { r.step({}); C.update(1 / 60, r.p); }
  assert.ok(!C.near); assert.ok(c.position.distanceTo(r.p.pos) > 1.8, c.position.distanceTo(r.p.pos).toFixed(2)); assert.ok(!ground.inside(c.position.x, c.position.y, c.position.z));
});
test('kamera: tentenin ve şemsiyenin bezine girmez, önceden ve yumuşakça yaklaşır', () => {
  let rides = 0, frames = 0, inside = 0; const bad = [];
  for (const q of ground.shades) for (const dir of [1, -1]) {
    const { c, C } = cam(), r = rider(ground), yaw = Math.atan2(q.c, -q.s) + (dir < 0 ? Math.PI : 0), fx = Math.sin(yaw), fz = Math.cos(yaw), off = q.hd < 0.9 ? 0.1 : 1.25, x = q.x + q.s * off, z = q.z + q.c * off, y = ground.height(x, z, q.y0), p0 = r.p.pos, hit = {}; // yerel x boyunca; şemsiyede masanın yanından
    const run = [6, 5, 4, 3].find(l => { for (let d = 0; d <= l; d += 0.5) { const px = x - fx * d, pz = z - fz * d; if (Math.abs(ground.height(px, pz, y + 0.6) - y) > 0.4 || ground.collide(px, pz, 0.35, y + 0.36, y + 1.4, hit).hit) return false; } return true; }); if (!run) continue; // duvarın içine konan sürücüyü fizik dışarı atar: ölçülen, kameranın değil onun sıçraması olurdu
    r.ph.place(x - fx * run, y + 0.05, z - fz * run, yaw, 6.5); C.snap(r.p); let last = null, cut = 0, near = 9, n = 0, k = 0;
    r.run(2.2, p => { C.update(1 / 60, p); near = Math.min(near, Math.hypot(p.pos.x - x, p.pos.z - z)); const d = c.position.distanceTo(p.pos); if (last !== null) cut = Math.max(cut, Math.abs(d - last)); last = d; const dx = c.position.x - q.x, dz = c.position.z - q.z; n++; if (Math.abs(dx * q.c - dz * q.s) < q.hw - 0.15 && Math.abs(dx * q.s + dz * q.c) < q.hd - 0.15 && c.position.y > q.y0 + 0.15 && c.position.y < q.y1 - 0.15) k++; return { pedal: p.speed < 6.5, steer: Math.max(-1, Math.min(1, wrap(yaw - p.yaw) * 2)) }; });
    if (near > 0.7 || r.crash() || Math.hypot(p0.x - x, p0.z - z) < 4) continue; rides++; frames += n; inside += k; if (cut > 0.3) bad.push(`${x.toFixed(0)},${z.toFixed(0)}: bir karede ${cut.toFixed(2)} m`);
  }
  assert.ok(rides > 40, `${rides} geçiş`); assert.ok(inside < frames * 0.012, `bezin içinde ${inside}/${frames} kare`); assert.deepEqual(bad, []);
});
test('sıkışınca ipucu bayrağı kalkar, geri gidince kurtulur', () => {
  const r = rider(ground); r.ph.place(26, 49.8, -98.2, Math.PI, 0); let hint = false; r.run(5, p => { hint ||= !!p.stuck; return !hint && { pedal: true }; }); assert.ok(hint, 'ipucu yok'); const a = r.p.pos.clone(); r.run(2.5, { brake: 1 }); const d = r.p.pos.distanceTo(a); assert.ok(d > 1.5, `geri ${d.toFixed(2)}`);
});

test('denizden dönüş hep karaya çıkar: işaret suda, rıhtım dudağında ya da kayıtsızken döngüye girmez', () => {
  for (const [x, y, z, drive] of [[106, -2.6, 183.8, false], [0, -7.2, 270, false], [30, 2.6, 176, true]]) {
    const r = rider(ground), { ph, p } = r, s = world.spawn; ph.place(s.x, s.y, s.z, s.yaw); r.run(0.5, {}); ph.clearSafe(); ph.place(x, y, z, 0); r.ev.length = 0; r.run(6, drive ? { pedal: true } : {});
    const n = r.ev.filter(e => e.k === 'splash').length; assert.ok(n <= 4, `${x},${z}: ${n} kez denize uçtu`); if (!drive) assert.ok(p.pos.y > 0.3, `hâlâ suda ${p.pos.y}`); ph.respawn(2); assert.ok(p.pos.y > 0.3);
  }
});
test('inince boşluğa düşülmez', () => {
  for (const [x, y, z] of [[26.1, 29.1, 30], [87.9, 28.6, 37.3], [-73.2, 42.5, -36.2]]) for (let k = 0; k < 8; k++) { const r = rider(ground), { ph, p } = r; ph.place(x, y, z, k * Math.PI / 4); r.run(0.4, {}); const y0 = p.pos.y; if (p.mode !== 'ride' || !ph.dismount()) continue; r.run(1.5, {}); assert.ok(y0 - p.pos.y < 1.2, `${x},${z} yön ${k}: ${(y0 - p.pos.y).toFixed(1)} m düştü`); }
});
test('tentenin altında zıplayan yaya yana itilmez', () => {
  const S = ground.solids.filter(s => s.noSide); assert.ok(S.length > 8, 'tente yok'); let n = 0;
  for (const s of S) { const r = rider(ground), { ph, p } = r, y = ground.height(s.x, s.z, s.y0 - 0.3); if (s.y0 - y > 3.2 || s.y0 - y < 1.9) continue; ph.place(s.x, y, s.z, s.yaw); if (!ph.dismount()) continue; p.pos.set(s.x, y, s.z); r.run(0.3, {}); let px = p.pos.x, pz = p.pos.z; r.run(1, () => { const d = Math.hypot(p.pos.x - px, p.pos.z - pz); assert.ok(d < 0.2, `${d.toFixed(2)} m sıçrama`); px = p.pos.x; pz = p.pos.z; return { jump: true }; }); n++; } assert.ok(n > 5, 'denenen tente ' + n);
});
test('superman sonuna kadar basılı tutulsa da inişten önce toplanır', () => {
  let bad = ''; for (const id of ['c9', 'c3', 'c8', 'c5', 'roof10', 'c2', 'roof8', 'mavna']) for (const hop of [false, true]) { const r = transfer(id, { L: 7.5, hop, air: () => ({ trick: 'superman' }) }); if (r.crash) bad += ` ${id}${hop ? '+zıpla' : ''}`; } assert.equal(bad, '');
});
