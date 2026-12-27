/**
 * Sahneyi kim dolduruyor: tarayıcı ve ekran kartı olmadan, node'da kurulan dünyanın (canlılarla birlikte) her ağından seçilen bakışlarda kaç üçgen çizileceği. Oyuncunun kendisi ve öteki sürücüler yoktur.
 *   node --import ./tools/node-assets.mjs dev/liman-ucgen.mjs mid [--dok] [--karo]   (--dok: tek çizimlik eşya sürülerindeki her türün üçgeni, sayısı, kademeleri; --karo: karolu ağların uzaklık bandı başına üçgeni)
 */
import * as THREE from 'three';
import { Ground } from '../src/core/ground.js';
import { LEVELS } from '../src/core/quality.js';
import { createWorld } from '../src/world/index.js';
import { createLife } from '../src/world/life.js';
import { PIECE, Swarm } from '../src/world/swarm.js';
import { MAX_LEVELS } from '../src/world/swarm-build.js';
const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), set: () => true, apply: () => any, construct: () => any });
const card = () => { const own = { capabilities: { getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, shadowMap: {}, compile() {} }; return new Proxy(own, { get: (o, k) => (k in o ? o[k] : any), set: (o, k, v) => { o[k] = v; return true; } }); };
const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? t => ({ width: t.length * 24 }) : () => {}), set: () => true });
const dok = process.argv.includes('--dok'), karo = process.argv.includes('--karo'), herd = new Set(); let tally = {}; { const { push, take } = Swarm.prototype; Swarm.prototype.take = function (d) { herd.add(this); return take.call(this, d); }; Swarm.prototype.push = function (list, k, l) { if (dok && list === this.mesh.userData.list) { const t = this.kind[k], n = this.types[t].name || this.types[t].key || t, L = l % MAX_LEVELS, e = tally[n] ||= [0, 0, {}], q = this.types[t].levels[L]?.count / 3 || this.many[l] * PIECE; e[0] += this.many[l] * PIECE; e[1]++; e[2][L] = (e[2][L] || 0) + 1; e[3] = this.types[t].levels.map(v => [Math.round(v.from || 0), this.many[t * MAX_LEVELS + this.types[t].levels.indexOf(v)] * PIECE]); } push.call(this, list, k, l); }; }
const level = process.argv[2] || 'mid', quality = { ...LEVELS[level], level: LEVELS[level].level || level }, scene = new THREE.Scene(), ground = new Ground(), world = await createWorld({ scene, ground, renderer: card(), quality }); await world.ready;
globalThis.document = { createElement: () => ({ getContext: () => pen }) }; const life = createLife({ scene, world, ground, quality }); delete globalThis.document;
{ let n = 0, big = 0, i32 = 0; for (const m of scene.userData.tiles) { const I = m.geometry.index.array; n++; big += I.byteLength; i32 += I instanceof Uint32Array; } console.log(`karolu ağ ${n} (${i32} tanesi 32 bit), dizinleri ${(big / 1e6).toFixed(1)} MB`); }
const cam = new THREE.PerspectiveCamera(66, 844 / 390, 0.12, 2600), T = i => world.transfers[i % world.transfers.length].from, y = (x, z) => ground.height(x, z, 400);
const SPOTS = { yukari: { x: 0, y: y(0, 172), z: 172, yaw: 3.14 }, dogus: world.spawn, dukkan: world.places.shop, tr2: T(2), tr8: T(8), tr14: T(14), tr20: T(20) };
for (const [name, p] of Object.entries(SPOTS)) {
  const yaw = p.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw), P = { mode: 'ride', pos: new THREE.Vector3(p.x, p.y, p.z), vel: new THREE.Vector3(), yaw, speed: 0, airborne: false, height: 0, spin: 0, flip: 0, airTime: 0 }; cam.position.set(p.x - s * 4.6, p.y + 2.1, p.z - c * 4.6); cam.lookAt(p.x + s * 3, p.y + 1, p.z + c * 3); cam.updateMatrixWorld();
  for (let i = 0; i < 40; i++) { const v = { camera: cam, player: P, time: i / 20 }; world.update(0.05, v); life.update(0.05, v); } scene.updateMatrixWorld(); if (dok) { tally = {}; for (const w of herd) { w.key.x = 1e9; w.update(cam, true); } } scene.onBeforeRender({ getCurrentViewport: v => v.set(0, 0, 1600, 740) }, scene, cam);
  const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), L = []; let all = 0;
  scene.traverseVisible(o => { if (!o.isMesh && !o.isPoints) return; if (o.frustumCulled && o.geometry.attributes.position && !f.intersectsObject(o)) return; const g = o.geometry; let n = 0; if (o.isBatchedMesh) for (let i = 0; i < o._multiDrawCount; i++) n += o._multiDrawCounts[i] / 3; else { const m = g.index ? g.index.count : g.attributes.position?.count || 0; n = Math.max(0, Math.min(m, g.drawRange.start + g.drawRange.count) - g.drawRange.start) / 3; if (g.isInstancedBufferGeometry) n *= g.instanceCount; else if (o.isInstancedMesh) n *= o.count; } if (n > 0) { L.push([n, (o.parent?.name || '-') + '/' + (o.name || o.type) + '|' + (o.material.name || '')]); all += n; } });
  console.log(`== ${name} ${Math.round(all)} üçgen, ${L.length} ağ, ${scene.userData.tiles.reduce((n, m) => n + (m.visible ? m._multiDrawCount : 0), 0)} aralık`); for (const [n, k] of L.sort((a, b) => b[0] - a[0]).slice(0, 12)) console.log(String(Math.round(n)).padStart(8), k);
  if (karo) { // karolu ağlar: uzaklık bandı başına üçgen (seçilen düğümün kutusuna uzaklık)
    const H = {}, D = [14, 30, 55, 95, 160, 260, 1e9], eye = cam.position; for (const m of scene.userData.tiles) { if (!m.visible) continue; const T = m.userData.tiles, runs = []; const walk = q => { if (q.kids && q.open) return q.kids.forEach(walk); const b = q.b, d = Math.hypot(Math.max(b[0] - eye.x, 0, eye.x - b[3]), Math.max(b[1] - eye.y, 0, eye.y - b[4]), Math.max(b[2] - eye.z, 0, eye.z - b[5])), r = q.run[q.k], R = r.length ? Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]) : [[r.d, r.s[8] - r.d]]; for (const [a, n] of R) runs.push([a, a + n, D.findIndex(v => d < v)]); }; T.nodes.forEach(walk); const h = H[m.name] ||= [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < T.n; i++) for (const [a, b, k] of runs) h[k] += Math.max(0, Math.min(b, T.s[i] + T.c[i]) - Math.max(a, T.s[i])) / 3; } for (const [k, h] of Object.entries(H)) console.log('   karo', k.padEnd(14), h.map((v, i) => `<${D[i] > 1e8 ? 'son' : D[i]}: ${Math.round(v)}`).join('  '));
  }
  if (dok) for (const [n, e] of Object.entries(tally).sort((a, b) => b[1][0] - a[1][0]).slice(0, 28)) console.log(String(e[0]).padStart(12), String(e[1]).padStart(5), n, JSON.stringify(e[2]), JSON.stringify(e[3]));
}
process.exit(0);
