// tools/models/look.mjs'nin sahnesi: bir kuşanımı bisikletiyle birlikte birkaç kameradan tek resme çizer.
import { studio } from '../../dev/bike-foto.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createBike } from '../../src/models/bike.js';
import { image, imageNames } from '../../src/models/images.js';
import { createRider } from '../../src/models/rider.js';
import { HERO } from '../../src/models/lamp-light.js';
import { DEFAULT_LOADOUT, PRO_LOADOUT, byId } from '../../src/data/catalog.js';

export const CAMS = {
  on: [[1.5, 1.25, 1.9], [0, 0.85, 0], 36], arka: [[-1.0, 1.75, -2.4], [0, 0.85, 0], 36], yan: [[2.9, 1.0, 0.1], [0, 0.8, 0], 36], sol: [[-2.9, 1.0, 0.1], [0, 0.8, 0], 36], oyun: [[0, 2.1, -4.6], [0, 1.0, 0.4], 40],
  govde: [[0.9, 1.5, 1.35], [0, 1.18, 0.05], 30], sirt: [[-0.7, 1.75, -1.5], [0, 1.15, -0.1], 30], bas: [[0.42, 1.58, 1.05], [0, 1.42, 0.28], 17], basYan: [[1.15, 1.5, 0.35], [0, 1.42, 0.25], 17], basArka: [[-0.55, 1.75, -0.75], [0, 1.42, 0.2], 19],
  // ürün çekimi (kask, gözlük): bağlama uzayında başın çevresi; yan: sağ yan, burun sağda (mağaza fotoğrafı gibi)
  kYan: [[-2.6, 1.645, 0.075], [0, 1.645, 0.075], 9.4], kOn: [[1.55, 1.80, 2.10], [0, 1.640, 0.060], 9.0], kCephe: [[0, 1.66, 2.75], [0, 1.640, 0.060], 8.4], kArka: [[-1.25, 1.95, -2.25], [0, 1.650, 0.040], 9.0], kSirt: [[0, 1.90, -2.60], [0, 1.655, 0.040], 8.6], kUst: [[-0.9, 4.0, -0.35], [0, 1.650, 0.075], 9.6],
  bacak: [[1.3, 0.75, 0.9], [0.05, 0.55, -0.05], 26], bacakArka: [[-1.0, 0.8, -1.3], [0, 0.55, -0.1], 26], ayak: [[0.75, 0.55, 0.45], [0.12, 0.3, -0.1], 24], el: [[0.75, 1.3, 0.85], [0.3, 1.0, 0.35], 18],
};
/** head true: yalnız kask, gözlük ve yüz (başka parça yok), bağlama duruşunda. grid true: her kuşanım her kameradan ayrı karede (satır: kuşanım). */
const HEAD = { kask: 1, kaskb: 1, kaskc: 1, gozluk: 1, aksiyon: 1 };
export default async function ({ THREE, scene, camera, renderer, size, Q }) {
  if (Q.head) Object.assign(Q, { bike: false, floor: false, bind: true, grid: true, step: 4, bg: Q.bg || '#e6e8ea', env: Q.env ?? 0.9 });
  await Promise.all(imageNames.map(n => image(n).ready));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = Q.env ?? 0.6; scene.background = new THREE.Color(Q.bg || '#aeb9bd');
  const s = new THREE.DirectionalLight('#fff1d8', Q.sunK ?? 2.6); s.position.set(...(Q.sun || [2.6, 5, 3])); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); for (const e of ['left', 'right', 'top', 'bottom']) s.shadow.camera[e] = (e === 'left' || e === 'bottom' ? -1 : 1) * (Q.head ? 0.4 : 2); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.01; scene.add(s);
  if (Q.floor !== false) { const f = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#a9a294', roughness: 0.95 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f); }
  if (Q.hero) HERO.value.set(...(Array.isArray(Q.hero) ? Q.hero : [0.45, 0.24])); // oyundaki dolgu ve kenar ışığı
  const sets = Q.sets || [Q.wear || {}], step = Q.step || 1.3, lv = Q.lv || 'high', opt = { quality: { level: lv }, game: !!Q.game, ...(lv !== 'high' && { light: studio(Q.env ?? 0.62, Q.sunK ?? 2.6) }) }, line = [];
  for (const [i, w] of sets.entries()) {
    const l = { ...(Q.pro ? PRO_LOADOUT : DEFAULT_LOADOUT), ...w }; for (const [k, v] of Object.entries(l)) if (typeof v === 'string' && !byId[v]) console.warn('katalogda yok:', k, v); const x = (i - (sets.length - 1) / 2) * step, g = new THREE.Group(); g.position.x = x; scene.add(g);
    const bike = createBike(l, opt); bike.update({ crank: 0.3, ...Q.motion }); if (Q.bike !== false) g.add(bike.group); let r = null;
    if (Q.rider !== false) { r = createRider(l, { ...opt, lod: Q.lod || 0, look: Q.look, only: Q.head ? (s, n) => HEAD[s] || (Q.yuz !== false && s === 'ten' && (n === 'bas' || n === 'boyun')) : null }); for (let k = 0; k < (Q.adim || 1); k++) r.update({ dt: 1 / 60, mode: 'ride', bike, crouch: 0.2, speed: 8, grounded: true, ...(Q.poses?.[i] || Q.pose) }); if (Q.bind) for (let k = 0; k < r.rig.pos.length; k++) r.rig.set(k, r.rig.bindPos[k], r.rig.bindQ[k]); g.add(r.group); }
    line.push(`${bike.tris || '-'} + ${r ? r.tris : '-'}`);
  }
  if (Q.dbg) scene.traverse(o => { const m = o.material; if (!o.isMesh || !m || !m.onBeforeCompile || !/surucu|bisiklet|bike/.test(o.name)) return; const f = m.onBeforeCompile; m.onBeforeCompile = (sh, re) => { f(sh, re); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `${Q.dbg}\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'dbg' + o.name; m.needsUpdate = true; });
  console.log('üçgen (bisiklet + sürücü):', line.join(' | ')); await new Promise(z => setTimeout(z, 300));
  const own = Q.cams.map(c => (typeof c === 'string' ? CAMS[c] : c)), X = i => (i - (sets.length - 1) / 2) * step, cams = Q.grid ? sets.flatMap((_, i) => own.map(([p, a, f]) => [[p[0] + X(i), p[1], p[2]], [a[0] + X(i), a[1], a[2]], f, X(i)])) : own, cols = Q.cols || (Q.grid ? own.length : Math.min(cams.length, 3)), w = size[0] / cols, h = size[1] / Math.ceil(cams.length / cols);
  return { render() {
    renderer.setScissorTest(true); cams.forEach(([p, a, fov, sx], i) => { if (sx !== undefined) { const d = Q.sun || [2.6, 5, 3]; s.position.set(a[0] + d[0], 1.65 + d[1], 0.05 + d[2]); s.target.position.set(a[0], 1.65, 0.05); s.target.updateMatrixWorld(); } const x = (i % cols) * w, y = size[1] - (Math.floor(i / cols) + 1) * h; renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); camera.aspect = w / h; camera.position.set(...p); camera.lookAt(...a); camera.fov = fov; camera.updateProjectionMatrix(); renderer.render(scene, camera); });
  } };
}
