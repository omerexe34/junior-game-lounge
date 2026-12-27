// Gök örtüsü dilim dilim pişer (world/lite-sky.js): bulut ya da saat değişirken komşu dilimler birbirinden ayrı kalırsa bulutun ortasında dimdik bir dikiş görünür.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createPhoneSky } from '../src/world/lite-sky.js';

function sky() {
  const V3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), C = () => ({ value: new THREE.Color(0.8, 0.8, 0.8) }), U = { uZenith: C(), uMid: C(), uHorizon: C(), uGlow: C(), uGlowK: { value: 1 }, uCloudLit: C(), uCloudDark: C(), uSunCol: C(), uSunDir: V3(0.3, 0.8, 0.5), uMoonDir: V3(0, 1, 0), uSunFlat: { value: new THREE.Vector2(0.5, 0.86) }, uCloudT: { value: 0 }, uBulut: { value: 0.42 }, uNight: { value: 0 }, uMacro: { value: null }, uWater: { value: null } };
  const strips = new Float64Array(16); let target = null, bakes = 0; const renderer = { autoClear: true, getRenderTarget: () => null, setRenderTarget: t => { target = t; }, render() { const s = target?.scissor; if (!target?.scissorTest) return; bakes++; const w = target.width / 16; for (let i = Math.round(s.x / w); i < Math.round((s.x + s.z) / w); i++) strips[i] = U.uBulut.value; } };
  const g = () => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3)); b.setIndex([0, 1, 2]); b.userData.rows = [[0, 1]]; return b; };
  const o = createPhoneSky({ renderer, root: new THREE.Group(), U, level: 'mid', landGeometry: g(), seaGeometry: g(), faceLand() {} }), seam = () => { let m = 0; for (let i = 0; i < 16; i++) m = Math.max(m, Math.abs(strips[i] - strips[(i + 1) % 16])); return m; }; return { U, o, seam, get bakes() { return bakes; }, zero() { bakes = 0; } };
}

test('bulut artarken komşu dilimlerin arası göze görünmez; ışınlanınca örtü o karede baştan pişer; duran gökte dilim sekiz karede birdir', () => {
  const s = sky(), step = () => { s.U.uCloudT.value += 1 / 60; s.o.update(); }; for (let i = 0; i < 200; i++) step(); s.zero(); for (let i = 0; i < 80; i++) step(); assert.equal(s.bakes, 10);
  let worst = 0; for (let i = 0; i < 450; i++) { s.U.uBulut.value = 0.42 + 0.58 * i / 450; step(); worst = Math.max(worst, s.seam()); } assert.ok(worst < 0.03, `Maçka'ya sürerken dikiş ${worst.toFixed(3)}`); // 60 m'de dolar (macka.js), 8 m/sn
  for (let i = 0; i < 300; i++) step(); s.U.uBulut.value = 0.42; step(); assert.equal(s.seam(), 0, 'ışınlanınca dikiş kaldı');
});
