// Sürü (world/swarm.js): dokuya sıkıştırılan biçimler ve örnek listesi, gölgelendiricinin yaptığı açılımla geri okunup aslıyla karşılaştırılır.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { Swarm, PIECE, solidOnly } from '../src/world/swarm.js'; import { Sculpt, compose } from '../src/world/kit-mesh.js'; import { PROPS } from '../src/world/kit-props.js'; import { rng } from '../src/core/math.js';

const V = PIECE * 3, f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer), toF = u => { u32[0] = u; return f32[0]; }, sn = v => Math.max(-1, ((v & 0xffff) << 16 >> 16) / 32767);
/** swarmRead() gölgelendirici kodunun işlemcideki eşi: listedeki j. parçanın k. köşesi. */
function corner(sw, list, j, k, leaf) {
  const o = j * 8, L = list.out, D = sw.uniforms.uSwarm.value.image.data, t = (L[o + 3] * V + k) * 4, q = new THREE.Quaternion(sn(L[o + 4]), sn(L[o + 4] >>> 16), sn(L[o + 5]), sn(L[o + 5] >>> 16));
  const s = [0, 10, 20].map(b => ((L[o + 6] >>> b) & 1023) * 0.004), p = [D[t] & 65535, D[t] >>> 16, D[t + 1] & 65535].map((v, i) => (v - 32768) / 2000 * s[i]);
  let nx = ((D[t + 1] >>> 16) & 255) / 127.5 - 1, ny = (D[t + 1] >>> 24) / 127.5 - 1; const nz = 1 - Math.abs(nx) - Math.abs(ny), h = Math.max(-nz, 0); nx += nx >= 0 ? -h : h; ny += ny >= 0 ? -h : h;
  return { p: new THREE.Vector3(...p).applyQuaternion(q).add(new THREE.Vector3(toF(L[o]), toF(L[o + 1]), toF(L[o + 2]))), n: new THREE.Vector3(nx / s[0], ny / s[1], nz / s[2]).normalize().applyQuaternion(q), uv: leaf ? [((D[t + 3] >>> 16) & 255) / 64, (D[t + 3] >>> 24) / 64] : null, rgb: [0, 8, 16].map(b => (((D[t + 2] >>> b) & 255) / 255) ** 2) };
}
const camera = (x, y, z, yaw = 0, fov = 60) => { const c = new THREE.PerspectiveCamera(fov, 844 / 390, 0.12, 2600); c.position.set(x, y, z); c.rotation.y = yaw; c.updateMatrixWorld(); c.updateProjectionMatrix(); return c; };
const buf = (type, key) => { const S = new Sculpt(); PROPS[type].build(S, false); return S.bufs[key]; };

test('biçim, dönüş, ölçek ve renk kayıpsıza yakın okunur', () => {
  for (const [type, key] of [['lamba', 'fx'], ['tree_olive0', 'leaf'], ['tekne', 'fx']]) {
    const B = buf(type, key), I = solidOnly(B), sw = new Swarm(), leaf = key === 'leaf', t = sw.type([{ from: 0, buf: B }], 400, { leaf }), M = compose(new THREE.Matrix4(), 31.27, 12.5, -44.1, 0.7, 0.2, -0.3, 1.1, 0.9, 1.3); sw.add(t, M, '#c8302a'); sw.finish({ name: 'x', material: null });
    const c = camera(31, 14, -30); sw.update(c); const list = sw.mesh.userData.list, nm = new THREE.Matrix3().getNormalMatrix(M); assert.ok(I.length > B.i.length * 0.8); assert.equal(list.n, Math.ceil(I.length / 3 / PIECE)); /* alansız üçgen çizilmez */ assert.equal(sw.mesh.geometry.instanceCount, list.n); let worst = 0, bend = 1;
    for (let i = 0; i < I.length; i++) { const v = I[i], q = corner(sw, list, Math.floor(i / V), i % V, leaf), p = new THREE.Vector3(B.p[v * 3], B.p[v * 3 + 1], B.p[v * 3 + 2]).applyMatrix4(M), n = new THREE.Vector3(B.n[v * 3], B.n[v * 3 + 1], B.n[v * 3 + 2]).applyMatrix3(nm).normalize(); worst = Math.max(worst, p.distanceTo(q.p)); bend = Math.min(bend, n.dot(q.n)); if (leaf) assert.deepEqual(q.uv, [B.u[v * 2], B.u[v * 2 + 1]]); for (let j = 0; j < 3; j++) assert.ok(Math.abs(q.rgb[j] - Math.min(1, B.c[v * 3 + j])) < 0.01, 'renk'); }
    assert.ok(worst < 0.025, `${type} konum sapması ${worst}`); assert.ok(bend > 0.997, `${type} normal ${bend}`); // ölçek 0.004 adımlıdır: 8 m'lik ağaçta 2 cm
  }
});
test('görüş konisindeki hiçbir eşya eksik kalmaz; koninin dışı ve uzağı listeye girmez', () => {
  const r = rng(4), sw = new Swarm(), t = sw.type([{ from: 0, buf: buf('bank', 'fx') }, { from: 20, buf: buf('duba', 'fx') }], 60), P = []; for (let i = 0; i < 3000; i++) { const p = [r.range(-120, 120), r.range(0, 20), r.range(-120, 120)]; P.push(p); sw.add(t, compose(new THREE.Matrix4(), ...p, r() * 6)); } sw.finish({ name: 'x', material: null });
  const c = camera(0, 5, 0), fr = new THREE.Frustum(), v = new THREE.Vector3(), key = p => p.map(q => Math.fround(q)).join('|'); let drawn = 0, fills = 0;
  for (let f = 0; f < 240; f++) { // kamera sürüşteki gibi kayar ve döner; liste her karede yenilenmez ama hep yeterlidir
    c.position.x += 0.14; c.position.z += Math.sin(f * 0.05) * 0.1; c.rotation.y += Math.sin(f * 0.03) * 0.02; c.updateMatrixWorld(); if (sw.update(c)) fills++; const L = sw.mesh.userData.list, seen = new Set(); for (let j = 0; j < L.n; j++) seen.add([0, 1, 2].map(k => toF(L.out[j * 8 + k])).join('|'));
    fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); for (const p of P) { v.set(...p); if (fr.containsPoint(v) && v.distanceTo(c.position) < 57) { drawn++; assert.ok(seen.has(key(p)), `kare ${f}: görünen eşya listede yok`); } } assert.ok(seen.size < P.length * 0.45, 'ayıklama çalışmıyor ' + seen.size);
  }
  assert.ok(drawn > 5000); assert.ok(fills < 60, 'liste çok sık kuruldu: ' + fills);
});
test('yakındaki ayrıntılı, uzaktaki sade kademeyi alır; menzil kısılınca azalır', () => {
  const sw = new Swarm(), t = sw.type([{ from: 0, buf: buf('lamba', 'fx') }, { from: 30, buf: buf('duba', 'fx') }], 100), a = sw.types[t].levels; for (const z of [-10, -50, -90, -130]) sw.add(t, compose(new THREE.Matrix4(), 0, 0, z)); sw.finish({ name: 'x', material: null }); const c = camera(0, 1, 0), L = sw.mesh.userData.list, firsts = () => { const o = {}; for (let j = 0; j < L.n; j++) { const z = toF(L.out[j * 8 + 2]); o[z] = Math.min(o[z] ?? 1e9, L.out[j * 8 + 3]); } return o; };
  sw.update(c); assert.deepEqual(firsts(), { '-10': a[0].first, '-50': a[1].first, '-90': a[1].first }); sw.setReach(0.6); sw.update(c); assert.deepEqual(firsts(), { '-10': a[0].first, '-50': a[1].first });
  sw.move(3, compose(new THREE.Matrix4(), 0, 0, -20)); sw.update(c); assert.equal(firsts()['-20'], a[1].first); // taşınan eşya yeni yerinde
});
