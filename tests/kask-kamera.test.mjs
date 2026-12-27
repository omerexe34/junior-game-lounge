/** Kask kamerası: kolların kesik ucu ve bedenin geri kalanı görüntüye girmez, yakın kesme düzlemi kolu kesmez, siperlik kenarda kalır, görüntü sallanmaz, görünüm değişince sıçramaz. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { makeWorld } from './feel-world.mjs'; import { createGame } from './feel-bots.mjs';
import { createAvatar } from '../src/game/avatar.js'; import { createCamera } from '../src/game/camera.js'; import { ITEMS, DEFAULT_LOADOUT, byId } from '../src/data/catalog.js'; import { gozOf } from '../src/game/aksiyon-goz.js';
import { SCALE } from '../src/models/rider-build.js'; import { RIM, VISOR } from '../src/models/rider-rig.js';
const { createCamera: eski } = process.env.ESKI ? await import(process.env.ESKI) : {}, W = makeWorld(), TRICKS = ['barspin', 'nohander', 'superman', 'tailwhip', 'cancan', 'onehand', 'xup'];
const tr = W.world.transfers.find(t => t.id === 'c2'), SCENE = {
  merdiven: [[4.4, 59.8, -44, 0, 7], () => ({}), 3], viraj: [[10, 46.15, 4, 1.57, 8], (P, t) => ({ steer: t < 0.9 ? 1 : -1 }), 1.7], tekteker: [[10, 46.15, 4, 1.57, 7], () => ({ manual: true, pedal: true }), 1.2],
  uçuş: [[tr.from.x - Math.sin(tr.from.yaw) * 4, tr.from.y, tr.from.z - Math.cos(tr.from.yaw) * 4, tr.from.yaw, tr.minSpeed * 1.12], P => ({ pedal: P.grounded && P.speed < tr.minSpeed * 1.12 && !P.landInfo }), 2.6],
};
const DUZ = [[10, 46.15, 4, 1.57, 6], () => ({ pedal: true }), 1.2];
function play(name, { lo = {}, trick = null, head = 50, make = createCamera, mode = () => 3, cihaz = null } = {}, each) {
  const [place, input, sec] = SCENE[name] || DUZ, g = createGame(W, { level: 'kolay', auto: false, lo: { ...DEFAULT_LOADOUT, ...lo } }), P = g.P, camera = new PerspectiveCamera(60, 844 / 390, 0.12, 300), cam = make({ camera, ground: W.ground, input: { lookX: 0, lookY: 0 } }); cam.head = head; if (cihaz) { cam.goz = gozOf(byId[cihaz]); cam.chin = true; }
  const A = createAvatar({ scene: new Scene(), ground: W.ground, quality: { level: 'mid' }, player: P, loadout: { ...DEFAULT_LOADOUT, ...lo }, cam, fx: { scrape() {} }, isDemo: () => false }), dt = 1 / 60; g.ph.place(...place); cam.mode = mode(0); cam.snap(P);
  for (let t = 0, i = 0; t < sec; t += dt, i++) { const x = input(P, t); if (trick && P.airborne) x.trick = trick; g.frame(x, dt); if (P.mode !== 'ride') break; A.pose(dt); cam.mode = mode(t); cam.update(dt, P, A.headWorld()); A.rider.see(cam.inside ? camera : null, cam.chin, cam.stick); camera.updateMatrixWorld(); each({ P, A, cam, camera, t, i }); }
}
const p = new Vector3();
/** Çizilen her köşeyi kameranın uzayına taşır: fn(x, y, z, kemik, üçgen sırası). */
function eachVertex(A, camera, fn) {
  const M = A.rider.rig.skeleton.boneMatrices, view = camera.matrixWorldInverse.clone().multiply(A.rider.group.matrixWorld);
  for (const m of A.rider.group.children) {
    const g = m.geometry, I = g.index.array, P = g.attributes.position.array, b = g.attributes.skinIndex.array, w = g.attributes.skinWeight.array, { start, count } = g.drawRange; let last = null;
    for (let i = start; i < start + count; i++) { const v = I[i] * 4, x = P[v] * SCALE / 32767, y = P[v + 1] * SCALE / 32767, z = P[v + 2] * SCALE / 32767; p.set(0, 0, 0); for (let j = v; j < v + 4; j++) if (w[j]) { const o = b[j] * 16, k = w[j] / 255; p.x += k * (M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12]); p.y += k * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); p.z += k * (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]); } p.applyMatrix4(view); fn(p.x, p.y, -p.z, b[v], i); }
  }
}
const ids = (slot, key) => [...new Map(ITEMS.filter(i => i.slot === slot).map(i => [key(i), i.id])).values()];

test('bütün kask, gözlük ve eldivenlerde: hiçbir parça yakın düzlemde kesilmez, siperlik ve çerçeve kenarda kalır', () => {
  const looks = [...ids('helmet', i => i.style + i.model + i.hat).map(helmet => ({ helmet, goggles: 'go_yok' })), ...ids('goggles', i => i.style + i.model).map(goggles => ({ goggles })), ...ids('gloves', i => i.style + i.model).map(gloves => ({ gloves }))];
  for (const lo of looks) for (const name in SCENE) play(name, { lo }, ({ A, camera, cam, i }) => {
    if (i % 25 !== 20) return; assert.ok(cam.inside); const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect; let near = 9, low = 1, where = '';
    eachVertex(A, camera, (x, y, z, b) => { if (z < 0.02) { return; } const u = x / z / tx, v = y / z / ty; if (Math.abs(u) > 1 || Math.abs(v) > 1) return; if (z < near) near = z; if (b === VISOR || (b === RIM && Math.abs(u) < 0.8)) if (v < low) { low = v; where = b === VISOR ? 'siperlik' : 'çerçeve'; } });
    assert.ok(near > camera.near, `${JSON.stringify(lo)} ${name}: ${near.toFixed(3)} m`); assert.ok(low > 0.76, `${JSON.stringify(lo)} ${name}: ${where} ekranın ${((1 - low) * 50).toFixed(0)}% inine sarkıyor`);
  });
});
test('eller ekrandadır: kısa ve uzun bisiklette, düz yolda ve merdivende; ufuk da görünür', () => {
  for (const bike of ['marti', 'cakal', 'kartal']) for (const name of ['düz', 'merdiven']) {
    let n = 0, out = 0; play(name, { lo: { bike } }, ({ A, camera, t }) => { if (t < 0.2) return; n++; if (['gripL', 'gripR'].some(k => p.copy(A.bike.points[k]).applyMatrix4(A.vf.matrixWorld).project(camera).y < -0.95)) out++; camera.getWorldDirection(p).setY(0).setLength(200).add(camera.position).project(camera); assert.ok(p.y < 0.8, `${bike} ${name}: ufuk ${p.y.toFixed(2)}`); });
    assert.ok(out < n * 0.2, `${bike} ${name}: eller karelerin ${Math.round(out / n * 100)}% kadarında ekranın altında`);
  }
});
test('kolun kesik ucu ekrana girmez; eller elcikte kalır', () => {
  for (const [name, trick] of [['merdiven'], ['viraj'], ['tekteker'], ['uçuş'], ...TRICKS.map(t => ['uçuş', t])]) play(name, { trick }, ({ A, P, camera, i }) => {
    if (i % 6) return; const J = A.rider.rig.J, S = camera, ty = Math.tan(S.fov * Math.PI / 360); for (let s = 0; s < 2; s++) { p.copy(J.E[s]).sub(J.S[s]).setLength(0.06).add(J.S[s]).applyMatrix4(A.vf.matrixWorld).applyMatrix4(S.matrixWorldInverse); const out = p.z > -0.05 || p.y < p.z * ty * 1.02 || Math.abs(p.x) > -p.z * ty * S.aspect; assert.ok(out, `${name} ${trick || ''} omuz ${s} ekranda: ${p.toArray().map(v => v.toFixed(2))}`); }
    if (!P.trick) for (let s = 0; s < 2; s++) { const d = J.W[s].distanceTo(s ? A.bike.points.gripR : A.bike.points.gripL); assert.ok(d < 0.13, `${name} el ${s} ${d.toFixed(3)} m`); }
  });
});
const UP = new Vector3(0, 1, 0);
/** Görüntünün saniyede kaç derece titrediği: bakışın hızından, onun yavaş akışı (gaze) ve virajda bisikletin kendi dönüşü çıkarılır. */
function shake(name, opt) { const w = new Vector3(), was = new Vector3(), flow = new Vector3(), d = new Vector3(); let sum = 0, n = 0, top = 0; play(name, opt, ({ camera, t, P }) => { camera.getWorldDirection(w); if (name === 'viraj') w.applyAxisAngle(UP, -P.yaw); if (t > 0.3 && !(name === 'viraj' && t > 1.2)) { // sonra kaldırıma çarpar
      d.subVectors(w, was).multiplyScalar(60 * 57.3); flow.lerp(d, 0.12); const e = d.clone().sub(flow).length(); sum += e; n++; top = Math.max(top, d.length()); } was.copy(w); }); return [sum / n, top]; }
test('görüntünün sallanması: merdivende ince titreşim, inişte kısa çöküş; "baş hareketi" sıfırken daha sakin', () => {
  for (const name of ['merdiven', 'uçuş', 'viraj']) { const [a, at] = shake(name), [z] = shake(name, { head: 0 }), [c] = shake(name, { head: 100 }); if (process.env.OLC) console.log(name, 'orta', a.toFixed(1), 'en hızlı', at.toFixed(0), '| 0:', z.toFixed(1), '| 100:', c.toFixed(1), '°/sn', eski ? '| eski ' + shake(name, { make: eski }).map(v => v.toFixed(1)).join(' en hızlı ') : ''); assert.ok(a < 35 && z <= a + 0.1 && a <= c + 0.3, `${name} ${z} ${a} ${c}`); assert.ok(at < 175, `${name} en hızlı ${at}`); }
});
test('görünüm değişirken görüntü sıçramaz, baş ve gövde yalnız gözün içindeyken gizlidir', () => {
  const w = new Vector3(), was = new Vector3(), at = new Vector3(); let far = 0, turn = 0, seen = 0; play('viraj', { mode: t => (t > 0.4 && t < 1 ? 3 : 0) }, ({ A, camera, cam, P, i }) => { camera.getWorldDirection(w); if (i > 5) { far = Math.max(far, camera.position.distanceTo(at)); turn = Math.max(turn, w.angleTo(was) * 57.3); } at.copy(camera.position); was.copy(w); if (!cam.inside && !cam.near) assert.ok(camera.position.distanceTo(A.headWorld()) > 0.45, 'başın içinden bakıyor'); if (cam.inside) { seen++; assert.ok(camera.position.distanceTo(P.pos) < 2.6); } });
  assert.ok(far < 0.75 && turn < 9, `bir karede ${far.toFixed(2)} m, ${turn.toFixed(1)}°`); assert.ok(seen > 15);
});
test('kazada görüntü gözden sıçramadan çıkar', () => {
  const at = new Vector3(), w = new Vector3(), was = new Vector3(); let done = false; play('merdiven', {}, ({ camera, cam, P, i }) => {
    if (i !== 60 || done) return; done = true; const F = { mode: 'crash', pos: P.pos.clone(), vel: P.vel.clone(), yaw: 0, pitch: 0, lean: 0, speed: 0, airTime: 0, grounded: true, airborne: false }; at.copy(camera.position); camera.getWorldDirection(was); assert.ok(cam.inside);
    for (let k = 0; k < 60; k++) { F.pos.addScaledVector(F.vel, 1 / 60); F.vel.multiplyScalar(0.95); cam.update(1 / 60, F, null); camera.getWorldDirection(w); const d = camera.position.distanceTo(at), a = w.angleTo(was) * 57.3; assert.ok(k > 0 || cam.near, 'kazanın ilk karesinde kaskın içi'); assert.ok(!cam.inside && d < 0.75 && a < 9, `${k}. karede ${d.toFixed(2)} m, ${a.toFixed(1)}°`); at.copy(camera.position); was.copy(w); }
    assert.ok(at.distanceTo(F.pos) > 1.5);
  }); assert.ok(done);
});
test('takla ve geri geri iniş: baş gövdeyle döner, sonra yine yola bakar', () => {
  const w = new Vector3(), was = new Vector3(), camera = new PerspectiveCamera(60, 844 / 390, 0.12, 300);
  for (const fps of [60, 20]) for (const [flip, half] of [[1, 0], [2, 0], [-1, 0], [0, 1], [0, -1]]) {
    const cam = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0 } }), dt = 1 / fps, air = 0.8 * (Math.abs(flip) || 1), P = { mode: 'ride', pos: new Vector3(10, 48, 4), vel: new Vector3(0, 0, 8), yaw: 0, turn: 0, pitch: 0, lean: 0, speed: 8, airborne: false, grounded: true, flip: 0, spin: 0, steer: 0, manual: 0, airTime: 0 }, head = P.pos.clone(); head.y += 1.6; cam.mode = 3; cam.snap(P); let roofs = 0, side = 0, name = `${fps} kare/sn, takla ${flip}, yarım dönüş ${half}`;
    for (let t = 0; t < air + 0.9; t += dt) {
      const k = Math.min(1, t / air); P.airborne = k < 1; P.grounded = !P.airborne; if (P.airborne) { P.pitch = P.flip = flip * k * 2 * Math.PI; P.yaw = P.spin = half * k * Math.PI; } else { if (P.spin) { P.turn = -half * Math.PI; P.yaw = 0; } else P.turn *= Math.exp(-8 * dt); P.pitch = P.flip = P.spin = 0; }
      cam.update(dt, P, head); camera.getWorldDirection(w); if (camera.matrixWorld.elements[5] < 0) roofs++; was.set(Math.sin(P.yaw + P.turn), 0, Math.cos(P.yaw + P.turn)); if (half) side = Math.max(side, w.clone().setY(0).angleTo(was) * 57.3);
    }
    assert.ok(!flip || roofs > 3, name + ': baş ters dönmedi'); assert.ok(w.y < 0 && w.y > -0.5 && w.z > 0.85, `${name}: ${w.toArray().map(v => v.toFixed(2))}`); assert.ok(side < 75, `${name}: baş gövdeden ${side.toFixed(0)}° geride`);
  }
});
test('göz bisikletle birlikte gider: kare hızı düşünce ya da düzensizleşince geride kalmaz', () => {
  const g = createGame(W, { level: 'kolay', auto: false }), P = g.P, flat = { height: () => 0, normal: (x, z, y, n) => n.set(0, 1, 0), cover: () => 0, collide() {} }, A = createAvatar({ scene: new Scene(), ground: flat, quality: { level: 'low' }, player: P, loadout: DEFAULT_LOADOUT, cam: { yaw: 0 }, fx: {}, isDemo: () => false }), fark = [];
  P.pos.set(0, 0, 0); P.vel.set(0, 0, 10); P.speed = 10; P.grounded = true; for (let i = 0; i < 200; i++) { const dt = i > 120 ? [1 / 60, 1 / 20, 1 / 30][i % 3] : 1 / 60; P.pos.z += 10 * dt; A.pose(dt); const h = A.headWorld(); if (i > 100) fark.push(h.z - P.pos.z); }
  const oynama = Math.max(...fark) - Math.min(...fark); assert.ok(oynama < 0.03, `göz ${oynama.toFixed(3)} m ileri geri oynuyor`);
});

const TAM = { helmet: 'he_dh' };
/** Kameranın çizdiği nokta (project) fıçıdan sonra ekranın neresindedir (dikey -1..1)? */
function bent(q, goz, oran) { const x = q.x * oran, y = q.y, rs = Math.hypot(x, y), R2 = oran * oran + 1, k = goz.fici / R2, s = 1 / (1 + k * R2); let r = rs; for (let i = 0; i < 40; i++) r = rs / ((1 + k * r * r) * s); return y / rs * r; }
test('aksiyon kameraları: ufuk her cihazda görüntüdedir, hiçbir parça yakın düzlemde kesilmez; 360 sürücüyü bütün gösterir, duvara girmez', () => {
  for (const c of ITEMS.filter(i => i.slot === 'camera' && i.price && i.id !== 'ca_hero12')) for (const [name, trick] of [['düz'], ['merdiven'], ['tekteker'], ['uçuş', 'tabletop']]) {
    let n = 0, sky = 0, near = 9, top = -9, head = 9, foot = 9; play(name, { cihaz: c.id, trick, lo: { ...TAM, camera: c.id }, mode: () => 4 }, ({ A, P, cam, camera, t, i }) => {
      if (t < 0.3) return; assert.ok(cam.film, c.id); assert.equal(cam.inside, c.id !== 'ca_x5'); n++; camera.getWorldDirection(p).setY(0).setLength(300).add(camera.position).project(camera); if (p.y < 0.95) sky++;
      if (cam.stick) { assert.ok(!W.ground.inside(camera.position.x, camera.position.y, camera.position.z), 'duvarın içinde'); const h = A.headWorld(), g = gozOf(byId[c.id]), b = bent(p.copy(h).setY(h.y + 0.15).project(camera), g, camera.aspect), a = bent(p.copy(P.pos).project(camera), g, camera.aspect); top = Math.max(top, b); head = Math.min(head, b); foot = Math.min(foot, a); if (!process.env.OLC) assert.ok(b < 0.3 && b > -0.5 && a > -1 && a < b, `${name}: sürücü karede değil: baş ${b.toFixed(2)} teker ${a.toFixed(2)}`); return; }
      if (i % 20) return; const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect; eachVertex(A, camera, (x, y, z) => { if (z > 0.02 && Math.abs(x / z / tx) < 1 && Math.abs(y / z / ty) < 1) near = Math.min(near, z); }); assert.ok(near > camera.near, `${c.id} ${name}: ${near.toFixed(3)} m`);
    }); if (process.env.OLC && foot < 9) console.log(name, 'baş', head.toFixed(2), top.toFixed(2), 'teker', foot.toFixed(2), 'ufuk', sky / n); assert.ok(n > 20 && sky > n * 0.9, `${c.id} ${name}: ufuk karelerin ${Math.round(sky / n * 100)}% kadarında`);
  }
});
test('360: tepedeki cihaz kendi görüntüsünde çizilmez, dışarıdan bakınca çizilir; çubuk duvarda kısalır', () => {
  play('düz', { cihaz: 'ca_x5', lo: { ...TAM, camera: 'ca_x5' }, mode: () => 4 }, ({ A, cam, camera, i }) => { if (i !== 30) return; const g = A.rider.group.children.find(m => m.name === 'surucu-takim').geometry, n = () => g.drawRange.count, a = n(); A.rider.see(null); assert.ok(n() - a > 250 * 3 && n() - a < 400 * 3, `${(n() - a) / 3} üçgen`); assert.ok(cam.stick); });
  const duvar = { ...W.ground, ray: () => 1.2, shade: () => 9, height: W.ground.height.bind(W.ground) }, camera = new PerspectiveCamera(60, 2.2, 0.12, 300), P = { mode: 'ride', pos: new Vector3(10, 46.15, 4), vel: new Vector3(), yaw: 0, turn: 0, pitch: 0, lean: 0, speed: 0, grounded: true, airborne: false, spin: 0, flip: 0, steer: 0, airTime: 0 }, cam = createCamera({ camera, ground: Object.setPrototypeOf(duvar, Object.getPrototypeOf(W.ground)), input: { lookX: 0, lookY: 0 } });
  cam.mode = 4; cam.goz = gozOf(byId.ca_x5); cam.chin = true; cam.snap(P); for (let i = 0; i < 30; i++) cam.update(1 / 60, P, P.pos.clone().setY(47.7)); const d = camera.position.distanceTo(new Vector3(10, 47.6, 4)); assert.ok(d > 0.69 && d < 1.05, `çubuk ${d.toFixed(2)} m`);
});
