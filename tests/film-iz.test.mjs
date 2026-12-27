import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HEAD, between, createReel, createTrack, screw } from '../src/game/film-iz.js';
import { pickGrade } from '../src/game/film-cizim.js';
import { createFinisher } from '../src/game/film-hazir.js';

const near = (a, b, e = 1e-4, m = '') => { for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < e, `${m} [${i}] ${a[i]} ≠ ${b[i]}`); }, M = () => new THREE.Matrix4();
const wheel = (x, a) => M().makeTranslation(x, 0.35, 0).multiply(M().makeRotationZ(a)).elements;
test('ara kare katı harekettir: hızla dönen teker küçülmez, ekseninden kaymaz', () => {
  const o = new Float32Array(16); for (const [a, k] of [[0.8, 0.5], [2.4, 0.3], [-1.9, 0.75]]) { screw(wheel(5, 0.3), wheel(5, 0.3 + a), k, o); near(o, wheel(5, 0.3 + a * k), 1e-5, 'yerinde dönen'); }
  screw(wheel(5, 0), wheel(5.2, 1), 0.5, o); const c = [o[12], o[13]]; assert.ok(Math.hypot(c[0] - 5.1, c[1] - 0.35) < 0.03, 'ilerlerken ' + c); near([Math.hypot(o[0], o[1], o[2])], [1]); const A = M().compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion(0.1, 0.2, 0.3, 0.9).normalize(), new THREE.Vector3(1.5, 0.8, 1)), B = M().compose(new THREE.Vector3(1.1, 2.1, 3), new THREE.Quaternion(0.4, 0.1, 0.3, 0.8).normalize(), new THREE.Vector3(1.5, 0.8, 1)); screw(A.elements, B.elements, 0, o); near(o, A.elements, 1e-5); screw(A.elements, B.elements, 1, o); near(o, B.elements, 1e-5);
  const flat = m => [0, 1, 2].flatMap(r => [0, 1, 2, 3].map(c => m[c * 4 + r])), q = new Float32Array(12); between(new Float32Array(flat(wheel(5, 0))), new Float32Array(flat(wheel(5, 2))), 0.5, q, 12); near(q, flat(wheel(5, 1)), 1e-5, 'satır düzeni');
});

/** Gerçek three nesneleriyle küçük bir sahne; yalnız ekran kartı yoktur. */
function stage() {
  const scene = new THREE.Scene(), ground = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } } })), body = new THREE.Group(), far = new THREE.ShaderMaterial({ uniforms: { uBone: { value: new Float32Array(24) } } }), lite = new THREE.ShaderMaterial({ uniforms: { uTint: { value: new THREE.Color(1, 0, 0) }, uTime: ground.material.uniforms.uTime, uWind: { value: 0 } } }), part = new THREE.Mesh(new THREE.BoxGeometry(), lite), dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), far), late = new THREE.Mesh(new THREE.BoxGeometry(), lite); part.name = 'bisiklet';
  body.add(part); scene.add(ground, body, dust); dust.geometry.setDrawRange(0, 0); const renderer = { info: { programs: [] }, properties: { get: () => ({}) } }, world = { roots: new Set([ground]) }, camera = new THREE.PerspectiveCamera(), P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(1, 2, 3), yaw: 0 };
  const T = createTrack({ scene, renderer, world, self: [body] });
  const pose = i => { ground.material.uniforms.uTime.value = i; camera.position.set(i * 0.1, 2, 0); P.pos.set(i * 0.1, 0, 0); P.yaw = i * 0.2; body.position.x = i * 0.1; part.rotation.z = i * 0.5; lite.uniforms.uTint.value.setRGB(i / 10, 0, 0); far.uniforms.uBone.value[3] = i; dust.visible = i > 4; dust.geometry.setDrawRange(0, i); dust.geometry.attributes.position.array[4] = i; dust.geometry.attributes.position.needsUpdate = true; if (i === 6) scene.add(late); if (i === 9) late.removeFromParent(); scene.updateMatrixWorld(); };
  const env = { hour: 17, n: 0, air(f, i) { for (let k = 0; k < 10; k++) f[i + k] = this.n; this.n++; } }; return { env, far, scene, ground, body, part, lite, dust, late, camera, P, T, pose, world };
}
test('iz: çekilen sahne kare kare geri gelir, arası yumuşaktır; sonunda bugünkü sahne olduğu gibi durur', async () => {
  const s = stage(), { T } = s; T.start(); for (let i = 0; i <= 12; i++) { s.pose(i); T.frame(i * 33, s.camera, 60, 1, s.P, i / 30, s.env); } const tape = T.stop(); assert.ok(tape && tape.frames === 13); assert.ok(tape.bytes < 60e3, tape.bytes + ' bayt');
  s.pose(40); s.scene.updateMatrixWorld(); const now = s.part.matrixWorld.elements.slice(), stay = s.ground.matrixWorld.elements.slice(), extra = new THREE.Mesh(new THREE.BoxGeometry(), s.lite); s.scene.add(extra); const R = createReel(tape, { scene: s.scene, roots: s.world.roots }); R.open();
  const want = (i, k = 0) => M().makeTranslation((i + k) * 0.1, 0, 0).multiply(M().makeRotationZ((i + k) * 0.5)).elements;
  for (const [t, i, k] of [[0, 0, 0], [33, 1, 0], [49.5, 1, 0.5], [33 * 5, 5, 0], [33 * 7, 7, 0], [33 * 9 + 8.25, 9, 0.25], [33 * 12, 12, 0], [900, 12, 0]]) {
    const h = await R.at(t); R.apply(); s.scene.updateMatrixWorld(); near(s.part.matrixWorld.elements, want(i, k), 8e-3, 'an ' + t); assert.ok(Math.abs(h[HEAD.x] - (i + k) * 0.1) < 1e-4); assert.ok(Math.abs(h[HEAD.yaw] - (i + k) * 0.2) < 1e-4); assert.ok(Math.abs(h[HEAD.air + 9] - i - k) < 1e-4, 'hava ve far'); assert.equal(h[HEAD.hour], 17); assert.equal(s.dust.visible, i > 4); if (i > 4) { assert.equal(s.dust.geometry.drawRange.count, i); assert.equal(s.dust.geometry.attributes.position.array[4], i); } if (i > 4) assert.ok(Math.abs(s.far.uniforms.uBone.value[3] - i - k) < 0.51, 'kemik'); assert.ok(Math.abs(s.lite.uniforms.uTint.value.r - i / 10) < 1e-5); assert.equal(s.late.visible, i >= 6 && i < 9 && s.late.visible); assert.equal(extra.visible, false, 'filmden sonra gelen'); assert.equal(s.ground.material.uniforms.uTime.value, 40, 'dünyanın kendi sayısına dokunulmaz');
  }
  R.close(); near(s.part.matrixWorld.elements, now, 1e-6); near(s.ground.matrixWorld.elements, stay); assert.equal(s.dust.geometry.attributes.position.array[4], 40); assert.equal(extra.visible, true); assert.equal(s.lite.uniforms.uTint.value.r, 4); s.scene.remove(extra); s.pose(41); assert.ok(Math.abs(s.body.matrixWorld.elements[12] - 4.1) < 1e-6, 'yine kendi yürür');
});
test('ışınlanmada iki yer arası karışmaz; giysi değişirse iz bırakılır, film yine de vardır', async () => {
  const s = stage(), { T } = s; T.start(); for (let i = 0; i < 8; i++) { s.pose(i < 4 ? i : i + 100); T.frame(i * 33, s.camera, 60, 1, s.P, 0, s.env); } let tape = T.stop(); const R = createReel(tape, { scene: s.scene, roots: s.world.roots }); R.open(); const h = await R.at(33 * 3.5); assert.ok(Math.abs(h[HEAD.x] - 0.3) < 1e-3, 'kesme ' + h[HEAD.x]); assert.equal(h[HEAD.cut], 0); await R.at(33 * 4); assert.equal(R.head[HEAD.cut], 1); R.close();
  s.part.geometry.dispose(); assert.ok(tape.dead); T.start(); for (let i = 0; i < 8; i++) { s.pose(i); if (i === 5) s.part.geometry = new THREE.SphereGeometry(); T.frame(i * 33, s.camera, 60, 1, s.P, 0, s.env); } assert.equal(T.stop(), null);
});
test('boy ve örnek telefonun hızına göre: hızlı telefon 1440p, yavaşı 1080p; bekleme filmin üç katını geçmez', () => {
  const at = ms => pickGrade(30, 1800, (s, n) => 6 + ms * n * (s ? 0.62 : 1)); assert.deepEqual(at(8), [0, 4]); assert.deepEqual(at(15), [0, 2]); assert.deepEqual(at(40), [0, 1]); assert.deepEqual(at(90), [1, 1]);
});
test('gönderilecek film: önce izinden, olmazsa çekilenden; ses konamazsa sessiz, vazgeçilirse hiçbiri', async () => {
  const shot = { id: 5, at: 1, kind: 'video' }, raw = new Blob(['ham'], { type: 'video/webm' }), good = new Blob(['iyi'], { type: 'video/mp4' }), best = Object.assign(new Blob(['en iyi'], { type: 'video/mp4' }), { w: 2560, h: 1440, ms: 1 }), err = n => Object.assign(new Error(n), { name: n }), tape = () => ({ bytes: 1, ms: 1000, dead: '', drop() { this.gone = true; } }); let swaps = 0, asked = [];
  const make = (studio, plain) => createFinisher({ album: { file: async () => raw, async swap() { swaps++; return true; } }, studio, plain }), ok = { ready: async () => true, make: async () => best };
  let F = make(ok, async (b, o) => { asked.push(!!o.mute); return good; }); assert.equal((await F.make(shot)).blob, good, 'izi yok'); F = make(ok, async () => good); F.keep(5, tape()); assert.equal((await F.make(shot, { quick: true })).best, false); const r = await F.make(shot); assert.equal(r.blob, best); assert.equal(swaps, 1); assert.equal(await F.make(shot), r, 'ikinci kez beklenmez');
  F = make({ ...ok, make: async () => { throw err('EncodingError'); } }, async () => good); F.keep(5, tape()); assert.equal((await F.make(shot)).blob, good, 'çizilemezse çekilen'); F = make({ ...ok, make: async () => { throw err('AbortError'); } }, async () => good); F.keep(5, tape()); await assert.rejects(F.make(shot), { name: 'AbortError' });
  F = make(ok, async (b, o) => { if (!o.mute) throw err('NoAac'); return good; }); assert.deepEqual((({ blob, said }) => [blob, said])(await F.make(shot)), [good, 'mute']); F = make(ok, async () => { throw err('NoH264'); }); assert.equal((await F.make(shot)).said, 'webm'); F = make(ok, async () => { throw new Error('x'); }); await assert.rejects(F.make(shot), { name: 'BadFilm' });
  let boy = null; F = make({ ...ok, make: async (t, o) => { boy = o.sizes.map(q => q[1]); return best; } }, async () => good); F.keep(5, tape()); await F.make(shot, { room: 6.8e7 }); assert.deepEqual(boy, [1080], 'yer azsa küçük boy'); F = make(ok, async () => good); F.keep(5, tape()); assert.equal((await F.make(shot, { room: 5e7 })).blob, good, 'hiç yoksa çekilen');
  const L = Array.from({ length: 9 }, () => tape()); L.forEach((q, i) => F.keep(i, q)); assert.equal(L.filter(q => q.gone).length, 3); assert.ok(F.can(8) && !F.can(0));
});
