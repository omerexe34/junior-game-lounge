// Ev üreteci bütçe dökümü: node dev/kit-tris.mjs
import * as THREE from 'three'; import { Ground } from '../src/core/ground.js'; import { Batch } from '../src/world/batch.js'; import { createKit } from '../src/world/kit.js'; import { PROPS } from '../src/world/kit-props.js'; import { Sculpt } from '../src/world/kit-mesh.js';
const k = createKit({ scene: new THREE.Scene(), batch: new Batch(), ground: new Ground(), quality: {}, mats: {} }), L = []; for (let s = 1; s <= 120; s++) L.push([k.house({ x: 0, y: 0, z: 0, w: 7 + (s % 4), d: 8, floors: 1 + (s % 3), yaw: 0, seed: s, wall: s % 3 ? 'plaster' : 'stoneWall' }).tris, s, 1 + (s % 3)]);
L.sort((a, b) => b[0] - a[0]); console.log('ev en çok', L.slice(0, 8).map(l => l.join('/')).join(' '), 'ortanca', L[60][0]);
console.log(Object.entries(PROPS).map(([n, d]) => { const f = far => { const S = new Sculpt(); d.build(S, far); return S.tris(); }; return n + ' ' + f(false) + (d.far ? '/' + f(true) : ''); }).join(', '));
