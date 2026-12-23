import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { createFx } from '../src/game/fx.js';

test('lastik izi, süspansiyon çökmüş bisikletin değil zeminin üstüne çizilir', () => {
  const scene = new THREE.Scene(), up = (x, z) => 3 + 0.2 * z, fx = createFx({ scene, renderer: { domElement: { height: 720 } }, ground: { height: up, cover: () => 0.01 } });
  const P = { mode: 'ride', grounded: true, mat: 'trail', speed: 9, skid: 0.6, yaw: 0, pitch: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 9), from: new THREE.Vector3() };
  for (let i = 0; i < 40; i++) { P.pos.z = i * 0.15; P.pos.y = up(0, P.pos.z) - 0.05; fx.update(1 / 60, P); }
  const g = scene.getObjectByName('iz').geometry, p = g.attributes.position.array, a = g.attributes.aA.array; let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > 0) { n++; const h = p[i * 3 + 1] - up(0, p[i * 3 + 2]); assert.ok(h > 0.02 && h < 0.05, `iz zeminden ${(h * 100).toFixed(1)} cm`); } assert.ok(n > 20, 'iz çizildi');
});
